import { useLayoutEffect, useMemo, useState } from 'react';
import {
  getConductorColor,
  getModuleTerminals,
  getSystemBuses,
  type LiveSimulationResult,
  type WiringAnalysis,
} from '../lib/wiringEngine';
import type {
  ShieldConfig,
  ShieldWire,
  WireEndpoint,
} from '../types/electrical';

export type GhostMode = 'auto' | 'all' | 'stubs';

interface DinRailWiringOverlayProps {
  stageRef: React.RefObject<HTMLDivElement | null>;
  shield: ShieldConfig;
  visibleWires: ShieldWire[];
  ghostMode: GhostMode;
  selectedModuleId: string | null;
  hoveredModuleId: string | null;
  selectedWireId: string | null;
  pendingFrom: WireEndpoint | null;
  wiringAnalysis: WiringAnalysis;
  liveSim: LiveSimulationResult | null;
  simActive: boolean;
  onSelectWire: (wireId: string) => void;
  layoutDeps: unknown;
}

interface Pt {
  x: number;
  y: number;
}

interface MeasuredTerm {
  x: number;
  y: number;
  side: 'top' | 'bottom';
  railIdx: number; // -1 for top busbar strip, 0..N-1 for DIN rails
}

interface StageGeometry {
  w: number;
  h: number;
  busMidY: number;
  railMidY: Record<number, number>;
  terms: Map<string, MeasuredTerm>;
}

function getFerruleColor(sectionMm2: number): string {
  if (sectionMm2 <= 1.5) return '#334155';
  if (sectionMm2 <= 2.5) return '#2563eb';
  if (sectionMm2 <= 4) return '#94a3b8';
  if (sectionMm2 <= 6) return '#eab308';
  if (sectionMm2 <= 10) return '#dc2626';
  return '#16a34a';
}

function pointsToRoundedPath(pts: Pt[], radius = 7): string {
  if (pts.length < 2) return '';
  if (pts.length === 2) {
    return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;
  }

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const len1 = Math.hypot(v1x, v1y);
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 0.5 || len2 < 0.5) {
      d += ` L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
      continue;
    }

    const r = Math.min(radius, len1 / 2, len2 / 2);
    const p1x = curr.x - (v1x / len1) * r;
    const p1y = curr.y - (v1y / len1) * r;
    const p2x = curr.x + (v2x / len2) * r;
    const p2y = curr.y + (v2y / len2) * r;

    d += ` L ${p1x.toFixed(1)} ${p1y.toFixed(1)} Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;
  }

  const last = pts[pts.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

function buildFallbackGeometry(shield: ShieldConfig): StageGeometry {
  const unitPx = shield.modulesPerRail >= 18 ? 48 : 56;
  const terms = new Map<string, MeasuredTerm>();
  const buses = getSystemBuses(shield);
  const busMidY = 28;
  let bx = 24;
  for (const bus of buses) {
    const bw = Math.max(96, bus.terminals.length * 28 + 20);
    bus.terminals.forEach((t, idx) => {
      terms.set(`${bus.id}::${t.id}`, {
        x: bx + ((idx + 1) * bw) / (bus.terminals.length + 1),
        y: 52,
        side: 'bottom',
        railIdx: -1,
      });
    });
    bx += bw + 10;
  }

  const railMidY: Record<number, number> = {};
  let maxW = Math.max(640, bx + 24);
  for (let r = 0; r < shield.railCount; r++) {
    const railTop = 88 + r * 226;
    railMidY[r] = railTop + 98;
    const mods = shield.modules.filter((m) => m.railIndex === r);
    let cx = 24;
    for (const mod of mods) {
      const mw = Math.max(unitPx, mod.modules * unitPx);
      const mt = getModuleTerminals(mod);
      const tops = mt.filter((t) => t.side === 'top');
      const bots = mt.filter((t) => t.side === 'bottom');
      tops.forEach((t, idx) => {
        terms.set(`${mod.id}::${t.id}`, {
          x: cx + ((idx + 1) * mw) / (tops.length + 1),
          y: railTop + 20,
          side: 'top',
          railIdx: r,
        });
      });
      bots.forEach((t, idx) => {
        terms.set(`${mod.id}::${t.id}`, {
          x: cx + ((idx + 1) * mw) / (bots.length + 1),
          y: railTop + 176,
          side: 'bottom',
          railIdx: r,
        });
      });
      cx += mw + 2;
    }
    if (cx + 24 > maxW) maxW = cx + 24;
  }

  return {
    w: maxW,
    h: 88 + shield.railCount * 226 + 24,
    busMidY,
    railMidY,
    terms,
  };
}

export function DinRailWiringOverlay({
  stageRef,
  shield,
  visibleWires,
  ghostMode,
  selectedModuleId,
  hoveredModuleId,
  selectedWireId,
  pendingFrom,
  wiringAnalysis,
  liveSim,
  simActive,
  onSelectWire,
  layoutDeps,
}: DinRailWiringOverlayProps) {
  const [geom, setGeom] = useState<StageGeometry | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const el = stageRef.current;
      if (!el) return;
      const stageRect = el.getBoundingClientRect();
      const stageW = Math.max(el.scrollWidth, stageRect.width);
      const stageH = Math.max(el.scrollHeight, stageRect.height);

      if (stageW < 10 || stageH < 10) {
        setGeom(buildFallbackGeometry(shield));
        return;
      }

      const terms = new Map<string, MeasuredTerm>();
      const pinEls = el.querySelectorAll<HTMLElement>('[data-term-key]');
      pinEls.forEach((pin) => {
        const key = pin.dataset.termKey;
        if (!key) return;
        const r = pin.getBoundingClientRect();
        const side = pin.dataset.termSide === 'bottom' ? 'bottom' : 'top';
        const railIdx = Number(pin.dataset.railIdx ?? -1);
        const yEdge =
          railIdx === -1
            ? r.bottom - stageRect.top + el.scrollTop
            : side === 'top'
              ? r.top - stageRect.top + el.scrollTop + 1
              : r.bottom - stageRect.top + el.scrollTop - 1;
        terms.set(key, {
          x: r.left - stageRect.left + r.width / 2 + el.scrollLeft,
          y: yEdge,
          side,
          railIdx: Number.isFinite(railIdx) ? railIdx : -1,
        });
      });

      const railMidY: Record<number, number> = {};
      el.querySelectorAll<HTMLElement>('[data-rail-band]').forEach((band) => {
        const idx = Number(band.dataset.railBand);
        if (!Number.isFinite(idx)) return;
        const r = band.getBoundingClientRect();
        railMidY[idx] = r.top - stageRect.top + r.height / 2 + el.scrollTop;
      });

      const busBand = el.querySelector<HTMLElement>('[data-bus-band]');
      let busMidY = 28;
      if (busBand) {
        const br = busBand.getBoundingClientRect();
        busMidY = br.top - stageRect.top + br.height / 2 + el.scrollTop;
      }

      setGeom({ w: stageW, h: stageH, busMidY, railMidY, terms });
    };

    measure();
    const raf = window.requestAnimationFrame(measure);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && stageRef.current) {
      ro = new ResizeObserver(() => measure());
      ro.observe(stageRef.current);
    }
    window.addEventListener('resize', measure);

    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [stageRef, shield, layoutDeps]);

  const effectiveGeom = geom ?? buildFallbackGeometry(shield);

  const wireRenderItems = useMemo(() => {
    const items: Array<{
      wire: ShieldWire;
      isComb: boolean;
      combPath?: string;
      stubFromPath?: string;
      stubToPath?: string;
      trunkPath?: string;
      ferruleFrom?: { x: number; y: number; color: string };
      ferruleTo?: { x: number; y: number; color: string };
      color: string;
      isSelected: boolean;
      isErr: boolean;
      isFault: boolean;
      isEnergized: boolean;
      isNeutralLive: boolean;
      showGhost: boolean;
    }> = [];

    const stubLen = 13;

    visibleWires.forEach((w, idx) => {
      const from = effectiveGeom.terms.get(`${w.from.nodeId}::${w.from.terminalId}`);
      const to = effectiveGeom.terms.get(`${w.to.nodeId}::${w.to.terminalId}`);
      if (!from || !to) return;

      const isSelected = w.id === selectedWireId;
      const isErr = wiringAnalysis.errorWireIds.has(w.id);
      const isFault = Boolean(liveSim?.faultWireIds.has(w.id));
      const isEnergized = simActive && Boolean(liveSim?.energizedWireIds.has(w.id));
      const isNeutralLive = simActive && Boolean(liveSim?.neutralLiveWireIds.has(w.id));
      const color = isErr || isFault ? '#dc2626' : getConductorColor(w.conductor);

      const touchesFocus =
        (hoveredModuleId !== null &&
          (w.from.nodeId === hoveredModuleId || w.to.nodeId === hoveredModuleId)) ||
        (selectedModuleId !== null &&
          (w.from.nodeId === selectedModuleId || w.to.nodeId === selectedModuleId)) ||
        (pendingFrom !== null &&
          (w.from.nodeId === pendingFrom.nodeId || w.to.nodeId === pendingFrom.nodeId));

      const showGhost =
        isSelected ||
        isErr ||
        isFault ||
        ghostMode === 'all' ||
        (ghostMode === 'auto' && touchesFocus);

      const dir1 = from.side === 'top' ? -1 : 1;
      const dir2 = to.side === 'top' ? -1 : 1;

      const isComb =
        w.style === 'comb' &&
        from.railIdx === to.railIdx &&
        from.railIdx >= 0 &&
        from.side === to.side;

      if (isComb) {
        const combY = (from.y + to.y) / 2 + dir1 * 10;
        const combPath = `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} V ${combY.toFixed(1)} H ${to.x.toFixed(1)} V ${to.y.toFixed(1)}`;
        items.push({
          wire: w,
          isComb: true,
          combPath,
          color,
          isSelected,
          isErr,
          isFault,
          isEnergized,
          isNeutralLive,
          showGhost: false,
        });
        return;
      }

      const fCol = getFerruleColor(w.sectionMm2);
      const fromStubEnd: Pt = { x: from.x, y: from.y + dir1 * stubLen };
      const toStubEnd: Pt = { x: to.x, y: to.y + dir2 * stubLen };

      // Small curved tuck-back visually hints that the wire dips behind the module bezel
      const tuckShift = idx % 2 === 0 ? 3.5 : -3.5;
      const stubFromPath = pointsToRoundedPath(
        [
          { x: from.x, y: from.y },
          fromStubEnd,
          { x: from.x + tuckShift, y: from.y + dir1 * (stubLen - 4) },
        ],
        4,
      );
      const stubToPath = pointsToRoundedPath(
        [
          { x: to.x, y: to.y },
          toStubEnd,
          { x: to.x - tuckShift, y: to.y + dir2 * (stubLen - 4) },
        ],
        4,
      );

      // Rear trunk routed behind module bodies along DIN-rail midline & left/right cabinet ducts
      const laneOffset = ((idx % 9) - 4) * 4.5;
      const fromBaseY =
        from.railIdx === -1
          ? effectiveGeom.busMidY + ((idx % 5) - 2) * 3.5
          : (effectiveGeom.railMidY[from.railIdx] ?? from.y + 80) + laneOffset;
      const toBaseY =
        to.railIdx === -1
          ? effectiveGeom.busMidY + ((idx % 5) - 2) * 3.5
          : (effectiveGeom.railMidY[to.railIdx] ?? to.y + 80) + laneOffset;

      let trunkPts: Pt[];
      if (from.railIdx === to.railIdx) {
        trunkPts = [
          fromStubEnd,
          { x: from.x, y: fromBaseY },
          { x: to.x, y: fromBaseY },
          toStubEnd,
        ];
      } else {
        const useLeft = (from.x + to.x) / 2 < effectiveGeom.w / 2;
        const ductX = useLeft
          ? Math.max(4, 5 + (idx % 5) * 3.2)
          : Math.min(effectiveGeom.w - 4, effectiveGeom.w - 5 - (idx % 5) * 3.2);
        trunkPts = [
          fromStubEnd,
          { x: from.x, y: fromBaseY },
          { x: ductX, y: fromBaseY },
          { x: ductX, y: toBaseY },
          { x: to.x, y: toBaseY },
          toStubEnd,
        ];
      }

      const trunkPath = pointsToRoundedPath(trunkPts, 7);

      items.push({
        wire: w,
        isComb: false,
        stubFromPath,
        stubToPath,
        trunkPath,
        ferruleFrom: { x: from.x, y: from.y + dir1 * 4.5, color: fCol },
        ferruleTo: { x: to.x, y: to.y + dir2 * 4.5, color: fCol },
        color,
        isSelected,
        isErr,
        isFault,
        isEnergized,
        isNeutralLive,
        showGhost,
      });
    });

    return items;
  }, [
    effectiveGeom,
    visibleWires,
    selectedWireId,
    selectedModuleId,
    hoveredModuleId,
    pendingFrom,
    ghostMode,
    wiringAnalysis.errorWireIds,
    liveSim,
    simActive,
  ]);

  if (visibleWires.length === 0) return null;

  return (
    <>
      {/* Back layer (z-index: 1) — tucks automatically behind opaque DIN modules (z-index: 2) */}
      <svg
        className="din-wires-back"
        width={effectiveGeom.w}
        height={effectiveGeom.h}
        viewBox={`0 0 ${effectiveGeom.w} ${effectiveGeom.h}`}
        aria-hidden="true"
      >
        {wireRenderItems.map((item) => {
          if (item.isComb || !item.trunkPath) return null;
          const dim = simActive && !item.isEnergized && !item.isNeutralLive && !item.isFault && !item.isErr;
          return (
            <path
              key={`back-${item.wire.id}`}
              d={item.trunkPath}
              fill="none"
              stroke={item.color}
              strokeWidth={item.isSelected || item.isErr || item.isFault ? 3.2 : 2.3}
              strokeOpacity={dim ? 0.3 : 0.72}
              strokeDasharray={item.wire.conductor === 'PE' ? '6 3' : item.wire.conductor === 'PEN' ? '8 2 2 2' : undefined}
              strokeLinejoin="round"
              strokeLinecap="round"
              className={item.isEnergized ? 'din-wire-flow' : undefined}
            />
          );
        })}
      </svg>

      {/* Front layer (z-index: 3) — compact НШВИ stubs, comb bars & translucent Ghost Path */}
      <svg
        className="din-wires-front"
        width={effectiveGeom.w}
        height={effectiveGeom.h}
        viewBox={`0 0 ${effectiveGeom.w} ${effectiveGeom.h}`}
        aria-label="Слой компактной проводки и призрачных трасс"
      >
        {wireRenderItems.map((item) => {
          const isDim = simActive && !item.isEnergized && !item.isNeutralLive && !item.isFault && !item.isErr;

          if (item.isComb && item.combPath) {
            return (
              <g
                key={`comb-${item.wire.id}`}
                className="din-wire-stub-hit"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectWire(item.wire.id);
                }}
              >
                <path d={item.combPath} fill="none" stroke="transparent" strokeWidth={11} />
                {(item.isSelected || item.isErr || item.isFault) && (
                  <path
                    d={item.combPath}
                    fill="none"
                    stroke={item.isErr || item.isFault ? 'rgba(220,38,38,0.38)' : 'rgba(198,107,43,0.42)'}
                    strokeWidth={9}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                <path
                  d={item.combPath}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={4.5}
                  strokeOpacity={isDim ? 0.42 : 0.96}
                  strokeLinecap="square"
                  strokeLinejoin="miter"
                  className={item.isEnergized ? 'din-wire-flow-comb' : undefined}
                />
              </g>
            );
          }

          return (
            <g key={`front-${item.wire.id}`}>
              {/* Translucent X-Ray "Ghost Path" — pointer-events: none so levers/TEST buttons remain 100% clickable */}
              {item.showGhost && item.trunkPath && (
                <g
                  className={`din-wire-ghost ${item.isSelected ? 'is-selected' : ''} ${item.isErr || item.isFault ? 'is-fault' : ''}`}
                >
                  {(item.isSelected || item.isErr || item.isFault) && (
                    <path
                      d={item.trunkPath}
                      fill="none"
                      stroke={item.isErr || item.isFault ? 'rgba(220,38,38,0.28)' : 'rgba(198,107,43,0.30)'}
                      strokeWidth={6.5}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  )}
                  <path
                    d={item.trunkPath}
                    fill="none"
                    stroke={item.color}
                    strokeWidth={item.isSelected || item.isErr || item.isFault ? 2.6 : 1.75}
                    strokeOpacity={item.isSelected || item.isErr || item.isFault ? 0.88 : isDim ? 0.18 : 0.40}
                    strokeDasharray={item.isEnergized ? '7 4' : '5 4'}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    className={item.isEnergized ? 'din-wire-flow' : undefined}
                  />
                </g>
              )}

              {/* Short front terminal stubs + НШВИ ferrule collars */}
              {item.stubFromPath && item.stubToPath && (
                <g
                  className="din-wire-stub-hit"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectWire(item.wire.id);
                  }}
                >
                  <path d={item.stubFromPath} fill="none" stroke="transparent" strokeWidth={10} />
                  <path d={item.stubToPath} fill="none" stroke="transparent" strokeWidth={10} />
                  {(item.isSelected || item.isErr || item.isFault) && (
                    <>
                      <path
                        d={item.stubFromPath}
                        fill="none"
                        stroke={item.isErr || item.isFault ? 'rgba(220,38,38,0.4)' : 'rgba(198,107,43,0.45)'}
                        strokeWidth={6.5}
                        strokeLinecap="round"
                      />
                      <path
                        d={item.stubToPath}
                        fill="none"
                        stroke={item.isErr || item.isFault ? 'rgba(220,38,38,0.4)' : 'rgba(198,107,43,0.45)'}
                        strokeWidth={6.5}
                        strokeLinecap="round"
                      />
                    </>
                  )}
                  <path
                    d={item.stubFromPath}
                    fill="none"
                    stroke={item.color}
                    strokeWidth={2.5}
                    strokeOpacity={isDim ? 0.38 : 0.95}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d={item.stubToPath}
                    fill="none"
                    stroke={item.color}
                    strokeWidth={2.5}
                    strokeOpacity={isDim ? 0.38 : 0.95}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {item.ferruleFrom && (
                    <rect
                      x={item.ferruleFrom.x - 2.4}
                      y={item.ferruleFrom.y - 2.5}
                      width={4.8}
                      height={5}
                      rx={1}
                      fill={item.ferruleFrom.color}
                      stroke="#0f172a"
                      strokeWidth={0.5}
                    />
                  )}
                  {item.ferruleTo && (
                    <rect
                      x={item.ferruleTo.x - 2.4}
                      y={item.ferruleTo.y - 2.5}
                      width={4.8}
                      height={5}
                      rx={1}
                      fill={item.ferruleTo.color}
                      stroke="#0f172a"
                      strokeWidth={0.5}
                    />
                  )}
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </>
  );
}
