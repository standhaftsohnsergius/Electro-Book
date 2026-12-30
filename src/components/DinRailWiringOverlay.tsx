import { useId, useLayoutEffect, useMemo, useState } from 'react';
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

export type GhostMode = 'all' | 'focus' | 'off';

interface DinRailWiringOverlayProps {
  stageRef: React.RefObject<HTMLDivElement | null>;
  shield: ShieldConfig;
  visibleWires: ShieldWire[];
  ghostMode: GhostMode;
  selectedModuleId: string | null;
  hoveredModuleId: string | null;
  selectedWireId: string | null;
  highlightWireIds: Set<string>;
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

interface OccluderRect {
  x: number;
  y: number;
  w: number;
  h: number;
  rx: number;
}

interface MeasuredTerm {
  x: number;
  y: number;
  side: 'top' | 'bottom';
  railIdx: number; // -1 for busbars, 0..N-1 for DIN rails
}

interface StageGeometry {
  w: number;
  h: number;
  busBotY: number;
  railTopY: Record<number, number>;
  railBotY: Record<number, number>;
  terms: Map<string, MeasuredTerm>;
  occluders: OccluderRect[];
  textShields: OccluderRect[];
}

function getConductorLaneGroup(conductor: ShieldWire['conductor']): number {
  switch (conductor) {
    case 'L1':
      return 0;
    case 'L2':
      return 1;
    case 'L3':
      return 2;
    case 'N':
      return 3;
    case 'PE':
    case 'PEN':
    case 'DC+':
    case 'DC-':
      return 4;
  }
}

function getGhostStrokeColor(conductor: ShieldWire['conductor'], isErrOrFault: boolean): string {
  if (isErrOrFault) return '#ef4444';
  switch (conductor) {
    case 'L1':
      return '#b45309';
    case 'L2':
      return '#64748b';
    case 'L3':
      return '#707e90';
    case 'N':
      return '#2563eb';
    case 'PE':
    case 'PEN':
      return '#16a34a';
    case 'DC+':
      return '#ef4444';
    case 'DC-':
      return '#64748b';
  }
}

function getFerruleColor(sectionMm2: number): string {
  if (sectionMm2 <= 1.5) return '#334155';
  if (sectionMm2 <= 2.5) return '#2563eb';
  if (sectionMm2 <= 4) return '#94a3b8';
  if (sectionMm2 <= 6) return '#eab308';
  if (sectionMm2 <= 10) return '#dc2626';
  return '#16a34a';
}

function pointsToRoundedPath(pts: Pt[], radius = 6): string {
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
  const occluders: OccluderRect[] = [];
  const buses = getSystemBuses(shield);
  const busBotY = 42;
  let bx = 34;
  for (const bus of buses) {
    const bw = Math.max(96, bus.terminals.length * 28 + 20);
    occluders.push({ x: bx, y: 10, w: bw, h: 32, rx: 6 });
    bus.terminals.forEach((t, idx) => {
      terms.set(`${bus.id}::${t.id}`, {
        x: bx + ((idx + 1) * bw) / (bus.terminals.length + 1),
        y: 42,
        side: 'bottom',
        railIdx: -1,
      });
    });
    bx += bw + 10;
  }

  const railTopY: Record<number, number> = {};
  const railBotY: Record<number, number> = {};
  let maxW = Math.max(640, bx + 24);
  for (let r = 0; r < shield.railCount; r++) {
    const railTop = 82 + r * 244;
    railTopY[r] = railTop + 20;
    railBotY[r] = railTop + 176;
    const mods = shield.modules.filter((m) => m.railIndex === r);
    let cx = 34;
    for (const mod of mods) {
      const mw = Math.max(unitPx, mod.modules * unitPx);
      occluders.push({ x: cx, y: railTop + 20, w: mw, h: 156, rx: 6 });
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
    h: 82 + shield.railCount * 244 + 24,
    busBotY,
    railTopY,
    railBotY,
    terms,
    occluders,
    textShields: [],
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
  highlightWireIds,
  pendingFrom,
  wiringAnalysis,
  liveSim,
  simActive,
  onSelectWire,
  layoutDeps,
}: DinRailWiringOverlayProps) {
  const reactId = useId();
  const safeId = reactId.replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `din-ghost-clip-${safeId}`;
  const maskId = `din-ghost-mask-${safeId}`;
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
        let yEdge: number;
        if (railIdx === -1) {
          const busEl = (pin.closest('.busbar-n-cell') ?? pin.closest('.busbar-strip')) as HTMLElement | null;
          const busRect = busEl?.getBoundingClientRect();
          yEdge = (busRect ? busRect.bottom : r.bottom) - stageRect.top + el.scrollTop;
        } else {
          const modEl = pin.closest('.din-module') as HTMLElement | null;
          const modRect = modEl?.getBoundingClientRect();
          if (modRect) {
            yEdge =
              side === 'top'
                ? modRect.top - stageRect.top + el.scrollTop
                : modRect.bottom - stageRect.top + el.scrollTop;
          } else {
            yEdge =
              side === 'top'
                ? r.top - stageRect.top + el.scrollTop
                : r.bottom - stageRect.top + el.scrollTop;
          }
        }
        terms.set(key, {
          x: r.left - stageRect.left + r.width / 2 + el.scrollLeft,
          y: yEdge,
          side,
          railIdx: Number.isFinite(railIdx) ? railIdx : -1,
        });
      });

      const railTopY: Record<number, number> = {};
      const railBotY: Record<number, number> = {};
      el.querySelectorAll<HTMLElement>('[data-rail-band]').forEach((band) => {
        const idx = Number(band.dataset.railBand);
        if (!Number.isFinite(idx)) return;
        const modEls = band.querySelectorAll<HTMLElement>('.din-module');
        if (modEls.length > 0) {
          let minTop = Infinity;
          let maxBot = -Infinity;
          modEls.forEach((m) => {
            const mr = m.getBoundingClientRect();
            minTop = Math.min(minTop, mr.top - stageRect.top + el.scrollTop);
            maxBot = Math.max(maxBot, mr.bottom - stageRect.top + el.scrollTop);
          });
          railTopY[idx] = minTop;
          railBotY[idx] = maxBot;
        } else {
          const r = band.getBoundingClientRect();
          railTopY[idx] = r.top + 24 - stageRect.top + el.scrollTop;
          railBotY[idx] = r.bottom - 24 - stageRect.top + el.scrollTop;
        }
      });

      const busBand = el.querySelector<HTMLElement>('[data-bus-band]');
      let busBotY = 42;
      if (busBand) {
        const br = busBand.getBoundingClientRect();
        busBotY = br.bottom - stageRect.top + el.scrollTop;
      }

      const occluders: OccluderRect[] = [];
      el.querySelectorAll<HTMLElement>('[data-occluder-box]').forEach((box) => {
        const r = box.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        occluders.push({
          x: r.left - stageRect.left + el.scrollLeft,
          y: r.top - stageRect.top + el.scrollTop,
          w: r.width,
          h: r.height,
          rx: 6,
        });
      });

      const textShields: OccluderRect[] = [];
      el.querySelectorAll<HTMLElement>(
        '.din-label-text, .din-rating, .din-subtag, .din-led-screen, .din-toggle-area, .din-footer-tags',
      ).forEach((node) => {
        const r = node.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        textShields.push({
          x: r.left - stageRect.left + el.scrollLeft - 2,
          y: r.top - stageRect.top + el.scrollTop - 1,
          w: r.width + 4,
          h: r.height + 2,
          rx: 3,
        });
      });

      setGeom({ w: stageW, h: stageH, busBotY, railTopY, railBotY, terms, occluders, textShields });
    };

    measure();
    const raf = window.requestAnimationFrame(measure);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && stageRef.current) {
      ro = new ResizeObserver(() => measure());
      ro.observe(stageRef.current);
      if (stageRef.current.parentElement) {
        ro.observe(stageRef.current.parentElement);
      }
    }
    window.addEventListener('resize', measure);

    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [stageRef, shield, layoutDeps]);

  const effectiveGeom = geom ?? buildFallbackGeometry(shield);

  const spotlightActive =
    hoveredModuleId !== null ||
    selectedWireId !== null ||
    highlightWireIds.size > 0 ||
    pendingFrom !== null;

  const wireRenderItems = useMemo(() => {
    const items: Array<{
      wire: ShieldWire;
      isComb: boolean;
      combPath?: string;
      combTeethPath?: string;
      stubFromPath?: string;
      stubToPath?: string;
      fullPath?: string;
      ferruleFrom?: { x: number; y: number; color: string };
      ferruleTo?: { x: number; y: number; color: string };
      color: string;
      ghostColor: string;
      isGroundStripe: boolean;
      isDarkSheath: boolean;
      isSelected: boolean;
      isHi: boolean;
      isErr: boolean;
      isFault: boolean;
      isEnergized: boolean;
      isNeutralLive: boolean;
      isSpotlighted: boolean;
      ghostOpacity: number;
    }> = [];

    const stubLen = 10;

    const busChanY = (idx: number, g: number) =>
      effectiveGeom.busBotY + 7 + ((g + (idx % 2)) % 5) * 3.0;
    const topChanY = (railIdx: number, idx: number, g: number) =>
      (effectiveGeom.railTopY[railIdx] ?? 100) - 9 - ((g + (idx % 2)) % 6) * 2.8;
    const botChanY = (railIdx: number, idx: number, g: number) =>
      (effectiveGeom.railBotY[railIdx] ?? 260) + 9 + ((g + (idx % 2)) % 6) * 2.8;
    const leftDuctX = (idx: number, g: number) =>
      7 + ((g + (idx % 2)) % 6) * 3.4;

    visibleWires.forEach((w, idx) => {
      const from = effectiveGeom.terms.get(`${w.from.nodeId}::${w.from.terminalId}`);
      const to = effectiveGeom.terms.get(`${w.to.nodeId}::${w.to.terminalId}`);
      if (!from || !to) return;

      const isSelected = w.id === selectedWireId;
      const isHi = highlightWireIds.has(w.id);
      const isErr = wiringAnalysis.errorWireIds.has(w.id);
      const isFault = simActive && Boolean(liveSim?.faultWireIds.has(w.id));
      const isEnergized = simActive && Boolean(liveSim?.energizedWireIds.has(w.id));
      const isNeutralLive = simActive && Boolean(liveSim?.neutralLiveWireIds.has(w.id));
      const color = isErr || isFault ? '#dc2626' : getConductorColor(w.conductor);
      const ghostColor = getGhostStrokeColor(w.conductor, isErr || isFault);
      const isGroundStripe = !isErr && !isFault && (w.conductor === 'PE' || w.conductor === 'PEN');
      const isDarkSheath = !isErr && !isFault && (w.conductor === 'L2' || w.conductor === 'DC-');
      const laneGroup = getConductorLaneGroup(w.conductor);

      const isSpotlighted =
        isSelected ||
        isHi ||
        isErr ||
        isFault ||
        (hoveredModuleId !== null &&
          (w.from.nodeId === hoveredModuleId || w.to.nodeId === hoveredModuleId)) ||
        (pendingFrom !== null &&
          (w.from.nodeId === pendingFrom.nodeId || w.to.nodeId === pendingFrom.nodeId));

      const touchesFocus =
        isSpotlighted ||
        (selectedModuleId !== null &&
          (w.from.nodeId === selectedModuleId || w.to.nodeId === selectedModuleId));

      let ghostOpacity = 0;
      if (isSelected || isHi || isErr || isFault) {
        ghostOpacity = 0.9;
      } else if (isSpotlighted) {
        ghostOpacity = 0.85;
      } else if (ghostMode === 'focus') {
        ghostOpacity = touchesFocus ? 0.68 : 0;
      } else if (ghostMode === 'all') {
        ghostOpacity = touchesFocus ? 0.72 : 0.24;
      }

      const dir1 = from.side === 'top' ? -1 : 1;
      const dir2 = to.side === 'top' ? -1 : 1;

      const isComb =
        w.style === 'comb' &&
        from.railIdx === to.railIdx &&
        from.railIdx >= 0 &&
        from.side === to.side;

      if (isComb) {
        const combY = (from.y + to.y) / 2 + dir1 * 7.5;
        const combPath = `M ${from.x.toFixed(1)} ${combY.toFixed(1)} H ${to.x.toFixed(1)}`;
        const combTeethPath = `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} V ${combY.toFixed(1)} M ${to.x.toFixed(1)} ${to.y.toFixed(1)} V ${combY.toFixed(1)}`;
        items.push({
          wire: w,
          isComb: true,
          combPath,
          combTeethPath,
          color,
          ghostColor,
          isGroundStripe: false,
          isDarkSheath,
          isSelected,
          isHi,
          isErr,
          isFault,
          isEnergized,
          isNeutralLive,
          isSpotlighted,
          ghostOpacity: 0,
        });
        return;
      }

      const fCol = getFerruleColor(w.sectionMm2);
      const stubFromPath = pointsToRoundedPath(
        [{ x: from.x, y: from.y + dir1 * 5.5 }, { x: from.x, y: from.y + dir1 * (stubLen + 2) }],
        2,
      );
      const stubToPath = pointsToRoundedPath(
        [{ x: to.x, y: to.y + dir2 * 5.5 }, { x: to.x, y: to.y + dir2 * (stubLen + 2) }],
        2,
      );

      // Master-electrician corridor routing:
      // - Horizontal bundles ALWAYS stay in corridors outside device faces (busbar / top / bottom channels).
      // - Cross-rail trunks ALWAYS descend cleanly inside the LEFT vertical duct (zero crossing of reserve slots).
      // - Only same-rail opposite-side feeders climb straight vertically behind a module as a crisp Ghost Path.
      let fullPts: Pt[];
      if (from.railIdx === -1 && to.railIdx === -1) {
        const y = busChanY(idx, laneGroup);
        fullPts = [
          { x: from.x, y: from.y },
          { x: from.x, y },
          { x: to.x, y },
          { x: to.x, y: to.y },
        ];
      } else if (from.railIdx === to.railIdx && from.side === to.side) {
        const y =
          from.side === 'top'
            ? topChanY(from.railIdx, idx, laneGroup)
            : botChanY(from.railIdx, idx, laneGroup);
        fullPts = [
          { x: from.x, y: from.y },
          { x: from.x, y },
          { x: to.x, y },
          { x: to.x, y: to.y },
        ];
      } else if (from.railIdx === to.railIdx && from.side !== to.side) {
        const fromY =
          from.side === 'top'
            ? topChanY(from.railIdx, idx, laneGroup)
            : botChanY(from.railIdx, idx, laneGroup);
        const toY =
          to.side === 'top'
            ? topChanY(to.railIdx, idx, laneGroup)
            : botChanY(to.railIdx, idx, laneGroup);
        const climbSign = from.x <= to.x ? -1 : 1;
        const climbX = to.x + climbSign * (8 + (idx % 3) * 2.5);
        fullPts = [
          { x: from.x, y: from.y },
          { x: from.x, y: fromY },
          { x: climbX, y: fromY },
          { x: climbX, y: toY },
          { x: to.x, y: toY },
          { x: to.x, y: to.y },
        ];
      } else {
        const startY =
          from.railIdx === -1
            ? busChanY(idx, laneGroup)
            : from.side === 'top'
              ? topChanY(from.railIdx, idx, laneGroup)
              : botChanY(from.railIdx, idx, laneGroup);
        const endY =
          to.railIdx === -1
            ? busChanY(idx, laneGroup)
            : to.side === 'top'
              ? topChanY(to.railIdx, idx, laneGroup)
              : botChanY(to.railIdx, idx, laneGroup);
        const ductX = leftDuctX(idx, laneGroup);
        fullPts = [
          { x: from.x, y: from.y },
          { x: from.x, y: startY },
          { x: ductX, y: startY },
          { x: ductX, y: endY },
          { x: to.x, y: endY },
          { x: to.x, y: to.y },
        ];
      }

      const fullPath = pointsToRoundedPath(fullPts, 5);

      items.push({
        wire: w,
        isComb: false,
        stubFromPath,
        stubToPath,
        fullPath,
        ferruleFrom: { x: from.x, y: from.y + dir1 * 6.5, color: fCol },
        ferruleTo: { x: to.x, y: to.y + dir2 * 6.5, color: fCol },
        color,
        ghostColor,
        isGroundStripe,
        isDarkSheath,
        isSelected,
        isHi,
        isErr,
        isFault,
        isEnergized,
        isNeutralLive,
        isSpotlighted,
        ghostOpacity,
      });
    });

    return items;
  }, [
    effectiveGeom,
    visibleWires,
    selectedWireId,
    selectedModuleId,
    hoveredModuleId,
    highlightWireIds,
    pendingFrom,
    ghostMode,
    wiringAnalysis.errorWireIds,
    liveSim,
    simActive,
  ]);

  if (visibleWires.length === 0) return null;

  return (
    <>
      {/* Back layer (z-index: 1) — solid 3D insulated wires in dedicated outer corridors & left cable duct */}
      <svg
        className="din-wires-back"
        width={effectiveGeom.w}
        height={effectiveGeom.h}
        viewBox={`0 0 ${effectiveGeom.w} ${effectiveGeom.h}`}
        aria-hidden="true"
      >
        {wireRenderItems.map((item) => {
          if (item.isComb || !item.fullPath) return null;
          const isDim = simActive && !item.isEnergized && !item.isNeutralLive && !item.isFault && !item.isErr;
          const hasFocus = item.isSelected || item.isHi || item.isErr || item.isFault || item.isSpotlighted;
          const baseW = hasFocus ? 3.1 : 2.2;
          const groupOpacity =
            spotlightActive && !item.isSpotlighted
              ? 0.16
              : isDim
                ? 0.32
                : item.isSpotlighted
                  ? 1
                  : 0.94;
          return (
            <g key={`back-${item.wire.id}`} opacity={groupOpacity}>
              {hasFocus && (
                <path
                  d={item.fullPath}
                  fill="none"
                  stroke={item.isErr || item.isFault ? 'rgba(220,38,38,0.34)' : 'rgba(198,107,43,0.34)'}
                  strokeWidth={baseW + 4.2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}
              {/* Outer casing rim for 3D insulation clarity */}
              <path
                d={item.fullPath}
                fill="none"
                stroke={item.isDarkSheath ? 'rgba(226, 232, 240, 0.34)' : 'rgba(15, 23, 34, 0.32)'}
                strokeWidth={baseW + 1.0}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {/* Main solid insulated conductor */}
              <path
                d={item.fullPath}
                fill="none"
                stroke={item.color}
                strokeWidth={baseW}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {/* Authentic green-yellow stripe for PE / PEN */}
              {item.isGroundStripe && (
                <path
                  d={item.fullPath}
                  fill="none"
                  stroke="#facc15"
                  strokeWidth={Math.max(1.1, baseW - 0.6)}
                  strokeDasharray="4 4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}
              {/* Subtle animated live-current shimmer on solid energized wires */}
              {item.isEnergized && (
                <path
                  d={item.fullPath}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.5)"
                  strokeWidth={1.1}
                  strokeDasharray="6 10"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  className="din-wire-flow"
                />
              )}
            </g>
          );
        })}
      </svg>

      {/* Front layer (z-index: 3) — clipped behind-device Ghost Path with 100% clean text cutout + unclipped combs & НШВИ ferrules */}
      <svg
        className="din-wires-front"
        width={effectiveGeom.w}
        height={effectiveGeom.h}
        viewBox={`0 0 ${effectiveGeom.w} ${effectiveGeom.h}`}
        aria-label="Слой клеммных наконечников и призрачных трасс за устройствами"
      >
        <defs>
          <clipPath id={clipId}>
            {effectiveGeom.occluders.map((oc, i) => (
              <rect key={i} x={oc.x} y={oc.y} width={oc.w} height={oc.h} rx={oc.rx} />
            ))}
          </clipPath>
          <mask
            id={maskId}
            maskUnits="userSpaceOnUse"
            x={0}
            y={0}
            width={effectiveGeom.w}
            height={effectiveGeom.h}
          >
            <rect x={0} y={0} width={effectiveGeom.w} height={effectiveGeom.h} fill="black" />
            {effectiveGeom.occluders.map((oc, i) => (
              <rect key={i} x={oc.x} y={oc.y} width={oc.w} height={oc.h} rx={oc.rx} fill="white" />
            ))}
            {effectiveGeom.textShields.map((ts, i) => (
              <rect key={`ts-${i}`} x={ts.x} y={ts.y} width={ts.w} height={ts.h} rx={ts.rx} fill="black" />
            ))}
          </mask>
        </defs>

        {/* Ghost Path clipped STRICTLY to device & busbar rectangles and 100% masked out under text/controls */}
        <g clipPath={`url(#${clipId})`} mask={`url(#${maskId})`} className="din-ghost-layer">
          {wireRenderItems.map((item) => {
            if (item.isComb || !item.fullPath || item.ghostOpacity <= 0) return null;
            const strokeW = item.isSelected || item.isHi || item.isErr || item.isFault || item.isSpotlighted ? 2.5 : 1.75;
            return (
              <g key={`ghost-${item.wire.id}`} className="din-wire-ghost">
                {(item.isSelected || item.isHi || item.isErr || item.isFault) && (
                  <path
                    d={item.fullPath}
                    fill="none"
                    stroke={item.isErr || item.isFault ? 'rgba(239,68,68,0.34)' : 'rgba(240,138,66,0.3)'}
                    strokeWidth={strokeW + 3.4}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}
                <path
                  d={item.fullPath}
                  fill="none"
                  stroke={item.ghostColor}
                  strokeWidth={strokeW}
                  strokeOpacity={item.ghostOpacity}
                  strokeDasharray="5 4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  className={item.isEnergized ? 'din-wire-flow' : undefined}
                />
              </g>
            );
          })}
        </g>

        {/* Unclipped realistic PIN/FORK busbar combs */}
        {wireRenderItems.map((item) => {
          if (!item.isComb || !item.combPath || !item.combTeethPath) return null;
          const isDim = simActive && !item.isEnergized && !item.isNeutralLive && !item.isFault && !item.isErr;
          const combOpacity = spotlightActive && !item.isSpotlighted ? 0.22 : isDim ? 0.45 : 1;
          return (
            <g
              key={`comb-${item.wire.id}`}
              className="din-wire-stub-hit"
              opacity={combOpacity}
              onClick={(e) => {
                e.stopPropagation();
                onSelectWire(item.wire.id);
              }}
            >
              <path d={item.combPath} fill="none" stroke="transparent" strokeWidth={11} />
              <path d={item.combTeethPath} fill="none" stroke="#94a3b8" strokeWidth={2.5} strokeLinecap="square" />
              <path
                d={item.combPath}
                fill="none"
                stroke={item.isSelected || item.isErr || item.isFault ? (item.isErr || item.isFault ? '#dc2626' : '#c66b2b') : '#cbd5e1'}
                strokeWidth={6}
                strokeLinecap="square"
              />
              <path
                d={item.combPath}
                fill="none"
                stroke={item.color}
                strokeWidth={3.2}
                strokeLinecap="square"
                className={item.isEnergized ? 'din-wire-flow' : undefined}
              />
            </g>
          );
        })}

        {/* Unclipped clickable terminal entry ferrules (НШВИ) strictly outside module housings */}
        {wireRenderItems.map((item) => {
          if (item.isComb || !item.stubFromPath || !item.stubToPath) return null;
          return (
            <g
              key={`ferrules-${item.wire.id}`}
              className="din-wire-stub-hit"
              onClick={(e) => {
                e.stopPropagation();
                onSelectWire(item.wire.id);
              }}
            >
              <path d={item.stubFromPath} fill="none" stroke="transparent" strokeWidth={10} />
              <path d={item.stubToPath} fill="none" stroke="transparent" strokeWidth={10} />
              {item.ferruleFrom && (
                <rect
                  x={item.ferruleFrom.x - 2.6}
                  y={item.ferruleFrom.y - 2.8}
                  width={5.2}
                  height={5.6}
                  rx={1}
                  fill={item.ferruleFrom.color}
                  stroke="#0f172a"
                  strokeWidth={0.65}
                />
              )}
              {item.ferruleTo && (
                <rect
                  x={item.ferruleTo.x - 2.6}
                  y={item.ferruleTo.y - 2.8}
                  width={5.2}
                  height={5.6}
                  rx={1}
                  fill={item.ferruleTo.color}
                  stroke="#0f172a"
                  strokeWidth={0.65}
                />
              )}
            </g>
          );
        })}
      </svg>
    </>
  );
}
