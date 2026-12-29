import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Cable,
  CheckCircle2,
  Link2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { formatModuleCode } from '../lib/shieldEngine';
import {
  endpointKey,
  getConductorColor,
  getModuleTerminals,
  getNodeDisplayLabel,
  getSystemBuses,
  guessWireConductor,
  guessWireSection,
  type TerminalDef,
  type WiringAnalysis,
  type WiringFinding,
} from '../lib/wiringEngine';
import type {
  DinModule,
  ShieldConfig,
  ShieldWire,
  WireConductor,
  WireEndpoint,
  WireStyle,
} from '../types/electrical';

interface WiringEditorProps {
  shield: ShieldConfig;
  selectedModuleId: string | null;
  onSelectModule: (id: string | null) => void;
  wiringAnalysis: WiringAnalysis;
  onChangeWires: (nextWires: ShieldWire[]) => void;
  onAutoWire: () => void;
  onClearWires: () => void;
}

type LayerFilter = 'all' | 'L1' | 'L2' | 'L3' | 'N' | 'PE' | 'errors';

interface TerminalPos {
  nodeId: string;
  terminal: TerminalDef;
  x: number;
  y: number;
}

interface PlacedNode {
  id: string;
  label: string;
  sub: string;
  x: number;
  y: number;
  w: number;
  h: number;
  isBus: boolean;
  busKind?: 'incomer' | 'pe' | 'n_main' | 'n_rcd';
  mod?: DinModule;
  terminals: TerminalPos[];
}

const CONDUCTOR_OPTIONS: WireConductor[] = ['L1', 'L2', 'L3', 'N', 'PE', 'PEN', 'DC+', 'DC-'];
const SECTION_OPTIONS = [1.5, 2.5, 4, 6, 10, 16];

function matchesLayer(w: ShieldWire, filter: LayerFilter, errorWireIds: Set<string>): boolean {
  if (filter === 'all') return true;
  if (filter === 'errors') return errorWireIds.has(w.id);
  if (filter === 'PE') return w.conductor === 'PE' || w.conductor === 'PEN';
  return w.conductor === filter;
}

function buildOrthogonalPath(
  from: TerminalPos,
  to: TerminalPos,
  laneIdx: number,
  style: WireStyle,
  leftGutter: number,
  rightGutter: number,
): string {
  const fromDir = from.terminal.side === 'top' ? -1 : 1;
  const toDir = to.terminal.side === 'top' ? -1 : 1;

  // Bus comb: crisp horizontal line right next to the top terminals
  if (style === 'comb' && Math.abs(from.y - to.y) < 6) {
    const combY = from.y + fromDir * 14;
    return `M ${from.x} ${from.y} V ${combY} H ${to.x} V ${to.y}`;
  }

  const spread = ((laneIdx % 7) - 3) * 5;
  const stub = 18;
  const startChannelY = from.y + fromDir * (stub + (laneIdx % 5) * 6);
  const endChannelY = to.y + toDir * (stub + ((laneIdx + 2) % 5) * 6);

  // Same horizontal band / channel
  if (Math.abs(from.y - to.y) < 8 && fromDir === toDir) {
    const y = from.y + fromDir * (20 + (laneIdx % 6) * 5);
    return `M ${from.x} ${from.y} V ${y} H ${to.x} V ${to.y}`;
  }

  // Adjacent channel (e.g., bus row directly to rail 0 top, or bottom of rail r to top of rail r+1)
  if (Math.abs(from.y - to.y) < 110) {
    const midY = (from.y + to.y) / 2 + spread;
    return `M ${from.x} ${from.y} V ${midY} H ${to.x} V ${to.y}`;
  }

  // Inter-rail jump: route cleanly through side gutter to avoid cutting through module bodies
  const useLeft = (from.x + to.x) / 2 < (leftGutter + rightGutter) / 2;
  const gutterX = useLeft
    ? leftGutter - 12 - (laneIdx % 5) * 5
    : rightGutter + 12 + (laneIdx % 5) * 5;
  return `M ${from.x} ${from.y} V ${startChannelY} H ${gutterX} V ${endChannelY} H ${to.x} V ${to.y}`;
}

export function WiringEditor({
  shield,
  selectedModuleId,
  onSelectModule,
  wiringAnalysis,
  onChangeWires,
  onAutoWire,
  onClearWires,
}: WiringEditorProps) {
  const wires = useMemo(() => shield.wires ?? [], [shield.wires]);

  const [layer, setLayer] = useState<LayerFilter>('all');
  const [onlySelectedMod, setOnlySelectedMod] = useState(false);
  const [pendingFrom, setPendingFrom] = useState<WireEndpoint | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [highlightFinding, setHighlightFinding] = useState<WiringFinding | null>(null);

  // Defaults for newly created wires
  const [defaultConductor, setDefaultConductor] = useState<WireConductor | 'auto'>('auto');
  const [defaultSection, setDefaultSection] = useState<number | 'auto'>('auto');
  const [defaultStyle, setDefaultStyle] = useState<WireStyle>('wire');

  // Quick-connect form (keyboard & narrow mobile fallback)
  const [quickFromKey, setQuickFromKey] = useState('');
  const [quickToKey, setQuickToKey] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingFrom(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const buses = useMemo(() => getSystemBuses(shield), [shield]);

  // Compute deterministic SVG geometry
  const layout = useMemo(() => {
    const padX = 54;
    const unitW = shield.modulesPerRail >= 18 ? 56 : 64;
    const modGap = 6;
    const modH = 114;
    const busY = 24;
    const busH = 58;
    const channelH = 66;
    const railStartY = busY + busH + channelH;
    const railPitch = modH + channelH;

    // 1. Measure rail widths
    let maxRailWidth = shield.modulesPerRail * unitW;
    for (let r = 0; r < shield.railCount; r++) {
      const railMods = shield.modules.filter((m) => m.railIndex === r);
      const total = railMods.reduce((acc, m) => acc + Math.max(1, m.modules) * unitW, 0);
      if (total > maxRailWidth) maxRailWidth = total;
    }

    // 2. Layout system buses horizontally
    const busGap = 16;
    let busCursorX = padX;
    const busNodes: PlacedNode[] = buses.map((bus) => {
      const w = Math.max(118, bus.terminals.length * 36 + 24);
      const y = busY;
      const x = busCursorX;
      busCursorX += w + busGap;

      const terminals: TerminalPos[] = bus.terminals.map((t, idx) => ({
        nodeId: bus.id,
        terminal: t,
        x: x + ((idx + 1) * w) / (bus.terminals.length + 1),
        y: y + busH,
      }));
      return {
        id: bus.id,
        label: bus.label,
        sub: bus.kind === 'incomer' ? 'Питание' : bus.kind === 'pe' ? '⏚' : 'Шина N',
        x,
        y,
        w,
        h: busH,
        isBus: true,
        busKind: bus.kind,
        terminals,
      };
    });

    const contentWidth = Math.max(maxRailWidth, busCursorX - padX - busGap);
    const svgW = Math.max(820, contentWidth + padX * 2);

    // 3. Layout DIN rail modules
    const modNodes: PlacedNode[] = [];
    const railBands: { railIdx: number; y: number; h: number }[] = [];

    for (let r = 0; r < shield.railCount; r++) {
      const railY = railStartY + r * railPitch;
      railBands.push({ railIdx: r, y: railY, h: modH });
      const railMods = shield.modules.filter((m) => m.railIndex === r);
      let cursorX = padX;
      for (const mod of railMods) {
        const outerW = Math.max(1, mod.modules) * unitW;
        const w = Math.max(46, outerW - modGap);
        const x = cursorX + modGap / 2;
        cursorX += outerW;

        const modTerms = getModuleTerminals(mod);
        const topTerms = modTerms.filter((t) => t.side === 'top');
        const bottomTerms = modTerms.filter((t) => t.side === 'bottom');
        const terminals: TerminalPos[] = [
          ...topTerms.map((t, idx) => ({
            nodeId: mod.id,
            terminal: t,
            x: x + ((idx + 1) * w) / (topTerms.length + 1),
            y: railY,
          })),
          ...bottomTerms.map((t, idx) => ({
            nodeId: mod.id,
            terminal: t,
            x: x + ((idx + 1) * w) / (bottomTerms.length + 1),
            y: railY + modH,
          })),
        ];

        modNodes.push({
          id: mod.id,
          label: mod.label,
          sub: formatModuleCode(mod),
          x,
          y: railY,
          w,
          h: modH,
          isBus: false,
          mod,
          terminals,
        });
      }
    }

    const svgH = railStartY + shield.railCount * railPitch + 24;
    const nodes = [...busNodes, ...modNodes];
    const termMap = new Map<string, TerminalPos>();
    for (const n of nodes) {
      for (const t of n.terminals) {
        termMap.set(`${n.id}::${t.terminal.id}`, t);
      }
    }

    return {
      svgW,
      svgH,
      padX,
      rightEdge: svgW - padX,
      nodes,
      railBands,
      termMap,
    };
  }, [shield, buses]);

  const terminalOptions = useMemo(() => {
    const opts: { key: string; label: string }[] = [];
    for (const n of layout.nodes) {
      for (const t of n.terminals) {
        opts.push({
          key: `${n.id}::${t.terminal.id}`,
          label: `${n.label} → ${t.terminal.label}${t.terminal.side === 'top' ? ' (верх)' : n.isBus ? '' : ' (низ)'}`,
        });
      }
    }
    return opts;
  }, [layout.nodes]);

  const selectedWire = wires.find((w) => w.id === selectedWireId) ?? null;

  const createWire = (from: WireEndpoint, to: WireEndpoint) => {
    if (from.nodeId === to.nodeId && from.terminalId === to.terminalId) return;
    // Prevent exact duplicate wire
    const exists = wires.some(
      (w) =>
        (w.from.nodeId === from.nodeId &&
          w.from.terminalId === from.terminalId &&
          w.to.nodeId === to.nodeId &&
          w.to.terminalId === to.terminalId) ||
        (w.from.nodeId === to.nodeId &&
          w.from.terminalId === to.terminalId &&
          w.to.nodeId === from.nodeId &&
          w.to.terminalId === from.terminalId),
    );
    if (exists) {
      setPendingFrom(null);
      return;
    }

    const conductor = defaultConductor === 'auto' ? guessWireConductor(shield, from, to) : defaultConductor;
    const sectionMm2 = defaultSection === 'auto' ? guessWireSection(shield, from, to, conductor) : defaultSection;
    const newWire: ShieldWire = {
      id: `w-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      from,
      to,
      conductor,
      sectionMm2,
      style: defaultStyle,
    };
    onChangeWires([...wires, newWire]);
    setSelectedWireId(newWire.id);
    setPendingFrom(null);
  };

  const handleTerminalTap = (nodeId: string, terminalId: string) => {
    const ep: WireEndpoint = { nodeId, terminalId };
    if (!pendingFrom) {
      setPendingFrom(ep);
      setSelectedWireId(null);
      if (!nodeId.startsWith('sys:')) onSelectModule(nodeId);
      return;
    }
    if (pendingFrom.nodeId === nodeId && pendingFrom.terminalId === terminalId) {
      setPendingFrom(null);
      return;
    }
    createWire(pendingFrom, ep);
  };

  const handleQuickConnect = () => {
    if (!quickFromKey || !quickToKey || quickFromKey === quickToKey) return;
    const [fNode, fTerm] = quickFromKey.split('::');
    const [tNode, tTerm] = quickToKey.split('::');
    if (!fNode || !fTerm || !tNode || !tTerm) return;
    createWire({ nodeId: fNode, terminalId: fTerm }, { nodeId: tNode, terminalId: tTerm });
  };

  const updateWire = (id: string, patch: Partial<ShieldWire>) => {
    onChangeWires(wires.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  };

  const deleteWire = (id: string) => {
    onChangeWires(wires.filter((w) => w.id !== id));
    if (selectedWireId === id) setSelectedWireId(null);
  };

  const visibleWires = useMemo(() => {
    return wires.filter((w) => {
      if (!matchesLayer(w, layer, wiringAnalysis.errorWireIds)) return false;
      if (onlySelectedMod && selectedModuleId) {
        if (w.from.nodeId !== selectedModuleId && w.to.nodeId !== selectedModuleId) return false;
      }
      return true;
    });
  }, [wires, layer, wiringAnalysis.errorWireIds, onlySelectedMod, selectedModuleId]);

  const highlightWireSet = useMemo(() => new Set(highlightFinding?.wireIds ?? []), [highlightFinding]);
  const highlightNodeSet = useMemo(() => new Set(highlightFinding?.nodeIds ?? []), [highlightFinding]);

  return (
    <div className="wiring-layout">
      <div className="wiring-main">
        {/* Toolbar */}
        <div className="card wiring-toolbar">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={onAutoWire}>
              <Sparkles size={14} />
              Авторазводка по схеме
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={wires.length === 0}
              onClick={() => {
                onClearWires();
                setSelectedWireId(null);
                setPendingFrom(null);
              }}
            >
              <Trash2 size={14} />
              Очистить провода
            </button>
            <span className="badge badge-neutral mono">Соединений: {wires.length}</span>
            {wiringAnalysis.errorCount > 0 && (
              <span className="badge badge-danger mono">Ошибок: {wiringAnalysis.errorCount}</span>
            )}
            {wiringAnalysis.errorCount === 0 && wires.length > 0 && (
              <span className="badge badge-ok mono">КЗ и ошибок нет ✓</span>
            )}
          </div>

          <div className="wiring-filters">
            {([
              ['all', 'Все'],
              ['L1', 'L1'],
              ['L2', 'L2'],
              ['L3', 'L3'],
              ['N', 'N'],
              ['PE', 'PE / PEN'],
              ['errors', `Ошибки (${wiringAnalysis.errorWireIds.size})`],
            ] as [LayerFilter, string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`pill-btn ${layer === key ? 'active' : ''}`}
                onClick={() => setLayer(key)}
              >
                {label}
              </button>
            ))}
            <label className="wiring-check-pill">
              <input
                type="checkbox"
                checked={onlySelectedMod}
                onChange={(e) => setOnlySelectedMod(e.target.checked)}
              />
              Только выбранный модуль
            </label>
          </div>

          <div className="wiring-defaults-bar">
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>Новый провод:</span>
            <select
              className="select mono"
              aria-label="Проводник нового провода"
              value={defaultConductor}
              onChange={(e) => setDefaultConductor(e.target.value as WireConductor | 'auto')}
            >
              <option value="auto">Цвет: Авто</option>
              {CONDUCTOR_OPTIONS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              className="select mono"
              aria-label="Сечение нового провода"
              value={defaultSection}
              onChange={(e) => setDefaultSection(e.target.value === 'auto' ? 'auto' : Number(e.target.value))}
            >
              <option value="auto">ПуГВ: Авто</option>
              {SECTION_OPTIONS.map((s) => (
                <option key={s} value={s}>{s} мм²</option>
              ))}
            </select>
            <select
              className="select"
              aria-label="Тип соединения"
              value={defaultStyle}
              onChange={(e) => setDefaultStyle(e.target.value as WireStyle)}
            >
              <option value="wire">Провод ПуГВ</option>
              <option value="comb">Гребёнка</option>
            </select>
          </div>
        </div>

        {pendingFrom && (
          <div className="callout info wiring-pending-banner">
            <Link2 size={18} className="callout-icon" />
            <div style={{ flex: 1 }}>
              <strong>Выберите вторую клемму</strong> (источник:{' '}
              <span className="mono">
                {getNodeDisplayLabel(shield, pendingFrom.nodeId)} · {pendingFrom.terminalId}
              </span>
              )
            </div>
            <button type="button" className="btn btn-sm" onClick={() => setPendingFrom(null)}>
              <X size={14} /> Отмена
            </button>
          </div>
        )}

        {/* Interactive SVG Canvas */}
        <div className="card wiring-canvas-card">
          <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginBottom: 8 }}>
            Нажмите на клемму-источник, затем на клемму-приёмник. Клик по проводу — изменить сечение/цвет или удалить.
          </div>
          <div className="wiring-canvas-wrap">
            <svg
              className="wiring-svg"
              viewBox={`0 0 ${layout.svgW} ${layout.svgH}`}
              width={layout.svgW}
              height={layout.svgH}
              role="img"
              aria-label={`Схема проводки щита ${shield.name}`}
            >
              {/* Rail metal backgrounds */}
              {layout.railBands.map((band) => (
                <g key={band.railIdx}>
                  <rect
                    x={layout.padX - 18}
                    y={band.y + band.h / 2 - 14}
                    width={layout.svgW - (layout.padX - 18) * 2}
                    height={28}
                    rx={4}
                    className="wiring-rail-metal"
                  />
                  <text
                    x={layout.padX - 24}
                    y={band.y + band.h / 2 + 4}
                    textAnchor="end"
                    fontFamily="JetBrains Mono, monospace"
                    fontSize="10"
                    fontWeight="700"
                    fill="#64748b"
                  >
                    {`Р${band.railIdx + 1}`}
                  </text>
                </g>
              ))}

              {/* Nodes (system buses + DIN modules) */}
              {layout.nodes.map((node) => {
                const isSelected = !node.isBus && node.id === selectedModuleId;
                const hasErr = wiringAnalysis.errorNodeIds.has(node.id) || highlightNodeSet.has(node.id);
                const phaseColor = node.mod
                  ? node.mod.phase === 'L1'
                    ? '#8d4b18'
                    : node.mod.phase === 'L2'
                      ? '#1f262e'
                      : node.mod.phase === 'L3'
                        ? '#64748b'
                        : '#c2410c'
                  : node.busKind === 'pe'
                    ? '#16a34a'
                    : node.busKind === 'n_main' || node.busKind === 'n_rcd'
                      ? '#1d65c1'
                      : '#1e2d3d';

                return (
                  <g
                    key={node.id}
                    onClick={() => {
                      if (!node.isBus) onSelectModule(node.id);
                    }}
                    style={{ cursor: node.isBus ? 'default' : 'pointer' }}
                  >
                    <rect
                      x={node.x}
                      y={node.y}
                      width={node.w}
                      height={node.h}
                      rx={6}
                      className={`wiring-node-box ${node.isBus ? 'is-bus' : ''} ${isSelected ? 'is-selected' : ''} ${hasErr ? 'is-error' : ''}`}
                    />
                    <rect x={node.x + 1} y={node.y + 1} width={node.w - 2} height={5} rx={3} fill={phaseColor} />
                    <text
                      x={node.x + node.w / 2}
                      y={node.y + (node.isBus ? 21 : 38)}
                      textAnchor="middle"
                      fontFamily="JetBrains Mono, monospace"
                      fontSize={node.isBus ? '9.5' : '9.5'}
                      fontWeight="800"
                      className="wiring-node-title"
                    >
                      {(() => {
                        const raw = node.isBus ? node.label : node.sub;
                        const max = node.isBus ? 18 : Math.max(7, Math.floor(node.w / 6.3));
                        return raw.length > max ? `${raw.slice(0, max - 1)}…` : raw;
                      })()}
                    </text>
                    <text
                      x={node.x + node.w / 2}
                      y={node.y + (node.isBus ? 35 : 56)}
                      textAnchor="middle"
                      fontFamily="sans-serif"
                      fontSize="8.8"
                      className="wiring-node-sub"
                    >
                      {(() => {
                        if (node.isBus) return node.sub;
                        const max = Math.max(7, Math.floor(node.w / 6.2));
                        return node.label.length > max ? `${node.label.slice(0, max - 1)}…` : node.label;
                      })()}
                    </text>
                    {!node.isBus && node.mod && node.mod.cableSection ? (
                      <text
                        x={node.x + node.w / 2}
                        y={node.y + 74}
                        textAnchor="middle"
                        fontFamily="JetBrains Mono, monospace"
                        fontSize="8"
                        fill="#64748b"
                      >
                        {`${node.mod.cableSection} мм²`}
                      </text>
                    ) : null}
                  </g>
                );
              })}

              {/* Wires layer */}
              {visibleWires.map((w, idx) => {
                const fromPos = layout.termMap.get(`${w.from.nodeId}::${w.from.terminalId}`);
                const toPos = layout.termMap.get(`${w.to.nodeId}::${w.to.terminalId}`);
                if (!fromPos || !toPos) return null;

                const d = buildOrthogonalPath(
                  fromPos,
                  toPos,
                  idx,
                  w.style ?? 'wire',
                  layout.padX,
                  layout.rightEdge,
                );
                const isSelected = w.id === selectedWireId;
                const isErr = wiringAnalysis.errorWireIds.has(w.id);
                const isHi = highlightWireSet.has(w.id);
                const color = isErr ? '#dc2626' : getConductorColor(w.conductor);
                const strokeWidth = w.style === 'comb' ? 4.5 : isSelected || isErr || isHi ? 3.5 : 2.3;

                return (
                  <g
                    key={w.id}
                    className={`wiring-wire-group ${isSelected ? 'is-selected' : ''} ${isErr ? 'is-error' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedWireId(w.id);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <path d={d} fill="none" stroke="transparent" strokeWidth={11} />
                    {(isSelected || isErr || isHi) && (
                      <path
                        d={d}
                        fill="none"
                        stroke={isErr ? 'rgba(220, 38, 38, 0.32)' : 'rgba(198, 107, 43, 0.36)'}
                        strokeWidth={strokeWidth + 4}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    )}
                    <path
                      d={d}
                      fill="none"
                      stroke={color}
                      strokeWidth={strokeWidth}
                      strokeDasharray={w.conductor === 'PE' ? '6,3' : w.conductor === 'PEN' ? '8,2,2,2' : undefined}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}

              {/* Terminals layer (always on top so every port is easily clickable) */}
              {layout.nodes.flatMap((node) =>
                node.terminals.map((t) => {
                  const key = `${node.id}::${t.terminal.id}`;
                  const isPending =
                    pendingFrom?.nodeId === node.id && pendingFrom.terminalId === t.terminal.id;
                  const count = wiringAnalysis.terminalWireCounts.get(key) ?? 0;
                  const fill =
                    t.terminal.role === 'pe'
                      ? '#16a34a'
                      : t.terminal.role === 'neutral' || t.terminal.role === 'coil_n'
                        ? '#1d65c1'
                        : t.terminal.role === 'dc_pos'
                          ? '#dc2626'
                          : t.terminal.role === 'dc_neg'
                            ? '#334155'
                            : t.terminal.role === 'coil_l'
                              ? '#b45309'
                              : '#475569';
                  const labelY = t.terminal.side === 'top' ? t.y + 16 : t.y - 10;

                  return (
                    <g
                      key={key}
                      className={`wiring-terminal ${isPending ? 'is-pending' : ''}`}
                      role="button"
                      tabIndex={0}
                      aria-label={`Клемма ${t.terminal.label} на ${node.label}${count > 0 ? `, проводов: ${count}` : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTerminalTap(node.id, t.terminal.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleTerminalTap(node.id, t.terminal.id);
                        }
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      <circle cx={t.x} cy={t.y} r={12} fill="transparent" />
                      {isPending && (
                        <circle
                          cx={t.x}
                          cy={t.y}
                          r={10}
                          fill="rgba(198, 107, 43, 0.25)"
                          stroke="#c66b2b"
                          strokeWidth={2}
                        />
                      )}
                      <circle
                        cx={t.x}
                        cy={t.y}
                        r={6.2}
                        fill={count > 0 ? fill : '#f8fafc'}
                        stroke={isPending ? '#c66b2b' : fill}
                        strokeWidth={2}
                      />
                      <text
                        x={t.x}
                        y={labelY}
                        textAnchor="middle"
                        fontFamily="JetBrains Mono, monospace"
                        fontSize="7.4"
                        fontWeight="700"
                        className="wiring-term-label"
                      >
                        {t.terminal.label}
                      </text>
                    </g>
                  );
                }),
              )}
            </svg>
          </div>
        </div>
      </div>

      {/* Right / Bottom Sidebar */}
      <aside className="wiring-sidebar">
        {/* 1. Connection validation findings */}
        <div className="card">
          <h3 className="card-title" style={{ fontSize: '0.94rem', marginBottom: 10 }}>
            <Cable size={16} color="var(--copper)" />
            Проверка соединений
          </h3>
          <div className="audit-list">
            {wiringAnalysis.findings.map((f) => (
              <div
                key={f.id}
                className={`audit-item ${f.severity} ${highlightFinding?.id === f.id ? 'is-highlighted' : ''}`}
                style={{ cursor: f.wireIds?.length || f.nodeIds?.length ? 'pointer' : 'default' }}
                onClick={() => {
                  if (f.wireIds?.length || f.nodeIds?.length) {
                    setHighlightFinding((prev) => (prev?.id === f.id ? null : f));
                  }
                }}
              >
                {f.severity === 'error' && <AlertCircle size={15} className="callout-icon" color="var(--danger)" />}
                {f.severity === 'warning' && <AlertTriangle size={15} className="callout-icon" color="var(--warn)" />}
                {f.severity === 'pass' && <CheckCircle2 size={15} className="callout-icon" color="var(--ok)" />}
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.8rem' }}>{f.title}</div>
                  <div style={{ fontSize: '0.75rem', opacity: 0.9, marginTop: 2 }}>{f.detail}</div>
                  {f.ruleRef && <span className="badge badge-neutral mono" style={{ marginTop: 4 }}>{f.ruleRef}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 2. Selected Wire Editor */}
        {selectedWire && (
          <div className="card">
            <div className="card-header" style={{ marginBottom: 8 }}>
              <h3 className="card-title" style={{ fontSize: '0.92rem' }}>Выбранный провод</h3>
              <button type="button" className="btn btn-sm" onClick={() => deleteWire(selectedWire.id)}>
                <Trash2 size={13} /> Удалить
              </button>
            </div>
            <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)', marginBottom: 10 }}>
              {getNodeDisplayLabel(shield, selectedWire.from.nodeId)}:{selectedWire.from.terminalId} ↔{' '}
              {getNodeDisplayLabel(shield, selectedWire.to.nodeId)}:{selectedWire.to.terminalId}
            </div>
            <div className="inspector-fields">
              <div className="field">
                <label>Проводник</label>
                <select
                  className="select mono"
                  value={selectedWire.conductor}
                  onChange={(e) => updateWire(selectedWire.id, { conductor: e.target.value as WireConductor })}
                >
                  {CONDUCTOR_OPTIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Сечение (мм²)</label>
                <select
                  className="select mono"
                  value={selectedWire.sectionMm2}
                  onChange={(e) => updateWire(selectedWire.id, { sectionMm2: Number(e.target.value) })}
                >
                  {SECTION_OPTIONS.map((s) => (
                    <option key={s} value={s}>{s} мм²</option>
                  ))}
                </select>
              </div>
              <div className="field full">
                <label>Тип перемычки</label>
                <select
                  className="select"
                  value={selectedWire.style ?? 'wire'}
                  onChange={(e) => updateWire(selectedWire.id, { style: e.target.value as WireStyle })}
                >
                  <option value="wire">Провод ПуГВ</option>
                  <option value="comb">Гребёнка PIN/FORK</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* 3. Quick-connect form */}
        <div className="card">
          <h3 className="card-title" style={{ fontSize: '0.9rem', marginBottom: 8 }}>
            <Link2 size={15} color="var(--copper)" />
            Быстрое соединение
          </h3>
          <div style={{ display: 'grid', gap: 8 }}>
            <div className="field">
              <label htmlFor="quick-from">Откуда</label>
              <select
                id="quick-from"
                className="select"
                value={quickFromKey}
                onChange={(e) => setQuickFromKey(e.target.value)}
              >
                <option value="">Выберите клемму…</option>
                {terminalOptions.map((o) => (
                  <option key={o.key} value={o.key}>{o.label}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="quick-to">Куда</label>
              <select
                id="quick-to"
                className="select"
                value={quickToKey}
                onChange={(e) => setQuickToKey(e.target.value)}
              >
                <option value="">Выберите клемму…</option>
                {terminalOptions.map((o) => (
                  <option key={o.key} value={o.key}>{o.label}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!quickFromKey || !quickToKey || quickFromKey === quickToKey}
              onClick={handleQuickConnect}
            >
              + Соединить
            </button>
          </div>
        </div>

        {/* 4. Wire list */}
        <div className="card">
          <h3 className="card-title" style={{ fontSize: '0.9rem', marginBottom: 8 }}>
            Список проводов ({wires.length})
          </h3>
          <div className="wiring-list">
            {wires.length === 0 && (
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                Пока пусто. Нажмите «Авторазводка по схеме» или кликните две клеммы.
              </div>
            )}
            {wires.map((w) => {
              const isErr = wiringAnalysis.errorWireIds.has(w.id);
              const isSelected = w.id === selectedWireId;
              return (
                <div
                  key={w.id}
                  className={`wiring-list-row ${isSelected ? 'is-selected' : ''} ${isErr ? 'is-error' : ''}`}
                >
                  <button
                    type="button"
                    className="wiring-list-pick"
                    onClick={() => setSelectedWireId(w.id)}
                  >
                    <span
                      className="wiring-color-dot"
                      style={{ background: isErr ? '#dc2626' : getConductorColor(w.conductor) }}
                    />
                    <span className="wiring-list-text">
                      <strong>{w.conductor}</strong> · {w.sectionMm2} мм²{w.style === 'comb' ? ' (греб.)' : ''}
                      <br />
                      <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--ink-muted)' }}>
                        {getNodeDisplayLabel(shield, w.from.nodeId).slice(0, 12)}:{w.from.terminalId} →{' '}
                        {getNodeDisplayLabel(shield, w.to.nodeId).slice(0, 12)}:{w.to.terminalId}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label={`Удалить провод ${endpointKey(w.from)}`}
                    onClick={() => deleteWire(w.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </aside>
    </div>
  );
}
