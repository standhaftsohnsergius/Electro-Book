import { useRef, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { formatModuleCode, getNeutralCrossSlots } from '../lib/shieldEngine';
import type { DinModule, ShieldAnalysis, ShieldConfig } from '../types/electrical';

interface SingleLineDiagramProps {
  shield: ShieldConfig;
  analysis: ShieldAnalysis;
}

function phaseStroke(phase: DinModule['phase']): string {
  switch (phase) {
    case 'L1': return '#8d4b18';
    case 'L2': return '#1f262e';
    case 'L3': return '#64748b';
    case '3P': return '#c2410c';
    case 'N': return '#1b65b8';
  }
}

function formatCableSpec(mod: DinModule, isMeteringIncomer: boolean): string {
  if (!mod.cableSection) return '—';
  if (mod.supplyVoltage === 12 || mod.supplyVoltage === 24) return `2×${mod.cableSection}`;
  if (isMeteringIncomer && mod.poles === 3) return `4×${mod.cableSection}`;
  return `${mod.poles >= 3 ? '5' : '3'}×${mod.cableSection}`;
}

export function SingleLineDiagram({ shield, analysis }: SingleLineDiagramProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dateStr] = useState(() => new Date().toISOString().slice(0, 10));

  const isMetering = (shield.purpose ?? (shield.id === 'preset-pole-3f-15kw' ? 'metering' : 'distribution')) === 'metering';
  const neutralCrossSlots = getNeutralCrossSlots(shield);
  const neutralCrossMods = shield.modules.filter((m) => m.kind === 'cross_module' && m.crossMode === 'neutrals');

  const meteringIncomer = isMetering
    ? shield.modules.find(
        (m) =>
          m.kind === 'mcb' &&
          (m.poles >= 3 || (shield.phases === 1 && m.poles === 2 && m.ratedCurrent >= shield.incomerRating)),
      )
    : undefined;

  const hasMasterContactor = shield.modules.some((m) => m.kind === 'contactor');
  const vrModules = shield.modules.filter((m) => m.kind === 'voltage_relay');
  const useParallelVrs = vrModules.length > 1 && vrModules.every((v) => v.poles <= 2);

  // Series upstream chain (electrically in series along main supply feeder)
  type UpstreamItem = { kind: 'single'; dev: DinModule } | { kind: 'vr_row'; devs: DinModule[] };
  const upstreamChain: UpstreamItem[] = [
    ...shield.modules.filter((m) => m.kind === 'load_switch').map((dev) => ({ kind: 'single' as const, dev })),
    ...(meteringIncomer ? [{ kind: 'single' as const, dev: meteringIncomer }] : []),
    ...shield.modules.filter((m) => m.kind === 'meter' && m.poles >= 3 && m.modules > 2).map((dev) => ({ kind: 'single' as const, dev })),
    ...shield.modules.filter((m) => m.kind === 'rcd' && (m.rcdLeakageMa ?? 30) >= 100).map((dev) => ({ kind: 'single' as const, dev })),
    ...shield.modules.filter((m) => m.kind === 'ats').map((dev) => ({ kind: 'single' as const, dev })),
    ...(useParallelVrs
      ? [{ kind: 'vr_row' as const, devs: vrModules }]
      : vrModules.map((dev) => ({ kind: 'single' as const, dev }))),
    ...shield.modules.filter((m) => m.kind === 'priority_relay').map((dev) => ({ kind: 'single' as const, dev })),
    ...shield.modules.filter((m) => m.kind === 'cross_module' && m.crossMode !== 'neutrals').map((dev) => ({ kind: 'single' as const, dev })),
    ...shield.modules.filter((m) => m.kind === 'contactor').map((dev) => ({ kind: 'single' as const, dev })),
  ];

  // Parallel side-tap devices (NOT in series on main 230/400V feeder!)
  const parallelTaps = [
    ...shield.modules.filter((m) => m.kind === 'spd'),
    ...shield.modules.filter((m) => m.kind === 'meter' && !(m.poles >= 3 && m.modules > 2)),
    ...shield.modules.filter((m) => m.kind === 'dc_psu'),
  ];

  const regularRcds = shield.modules.filter((m) => m.kind === 'rcd' && (m.rcdLeakageMa ?? 30) < 100);
  const rcdIds = new Set(regularRcds.map((r) => r.id));

  const outgoingAll = shield.modules.filter(
    (m) =>
      (m.kind === 'mcb' && m.id !== meteringIncomer?.id) ||
      m.kind === 'rcbo' ||
      m.kind === 'smart_relay' ||
      m.kind === 'terminals',
  );

  interface BranchGroup {
    id: string;
    title: string;
    sub: string;
    rcd?: DinModule;
    nSlotText?: string;
    isNonDisconnectable?: boolean;
    isDcGroup?: boolean;
    lines: DinModule[];
  }

  const groups: BranchGroup[] = [];
  for (const rcd of regularRcds) {
    const children = outgoingAll.filter((m) => m.kind === 'mcb' && m.parentRcdId === rcd.id);
    const slot = neutralCrossSlots.get(rcd.id);
    groups.push({
      id: rcd.id,
      title: rcd.label,
      sub: `${rcd.ratedCurrent}А/${rcd.rcdLeakageMa ?? 30}мА ${rcd.rcdType ?? 'A'}`,
      rcd,
      nSlotText: slot ? `N${slot.slotIndex} (4×N)` : undefined,
      isNonDisconnectable: Boolean(rcd.isNonDisconnectable),
      lines: children,
    });
  }

  const directAll = outgoingAll.filter(
    (m) => m.kind !== 'mcb' || !m.parentRcdId || !rcdIds.has(m.parentRcdId),
  );
  const dcLines = directAll.filter((m) => m.kind === 'mcb' && (m.supplyVoltage === 12 || m.supplyVoltage === 24));
  const acDirectLines = directAll.filter((m) => !(m.kind === 'mcb' && (m.supplyVoltage === 12 || m.supplyVoltage === 24)));
  const ndDirectLines = hasMasterContactor ? acDirectLines.filter((m) => m.isNonDisconnectable) : [];
  const normDirectLines = hasMasterContactor ? acDirectLines.filter((m) => !m.isNonDisconnectable) : acDirectLines;

  if (ndDirectLines.length > 0) {
    groups.push({
      id: 'direct-nd-group',
      title: 'Неоткл. 24/7 (до КМ)',
      sub: 'Мимо мастер-выключателя',
      isNonDisconnectable: true,
      lines: ndDirectLines,
    });
  }
  if (normDirectLines.length > 0) {
    groups.push({
      id: 'direct-group',
      title: 'Прямые / АВДТ / Автоматика',
      sub: 'Своя дифзащита или доп. цепи',
      lines: normDirectLines,
    });
  }
  if (dcLines.length > 0) {
    groups.push({
      id: 'dc-group',
      title: 'Цепи 12/24 В DC (от БП)',
      sub: 'Вторичная сторона DIN-БП',
      isDcGroup: true,
      lines: dcLines,
    });
  }

  // Order 24/7 groups first (on the left) so their upstream tap above KM never crosses normal groups
  groups.sort((a, b) => Number(Boolean(b.isNonDisconnectable)) - Number(Boolean(a.isNonDisconnectable)));

  const colW = 108;
  const groupGap = 28;
  const padX = 52;
  const rawGroupsW =
    groups.reduce((acc, g) => acc + Math.max(1, g.lines.length) * colW, 0) +
    Math.max(0, groups.length - 1) * groupGap;
  const svgW = Math.max(860, Math.round(rawGroupsW + padX * 2));
  const centerMainX = svgW / 2;

  // Center groups horizontally under centerMainX so main busbar never disconnects
  const groupPositions: { group: BranchGroup; startX: number; endX: number; centerX: number; lineXs: number[] }[] = [];
  let cursorX = Math.max(padX, (svgW - rawGroupsW) / 2);
  for (const g of groups) {
    const count = Math.max(1, g.lines.length);
    const startX = cursorX;
    const lineXs: number[] = [];
    for (let i = 0; i < count; i++) {
      lineXs.push(cursorX + colW / 2);
      cursorX += colW;
    }
    const endX = cursorX;
    groupPositions.push({
      group: g,
      startX,
      endX,
      centerX: (startX + endX) / 2,
      lineXs,
    });
    cursorX += groupGap;
  }

  const upstreamYStart = 88;
  const upstreamRowH = 44;
  const upstreamRows = Math.max(1, upstreamChain.length, parallelTaps.length + 1);
  const kmRowIdx = upstreamChain.findIndex((item) => item.kind === 'single' && item.dev.kind === 'contactor');
  const kmTapY = kmRowIdx >= 0 ? upstreamYStart + 26 + kmRowIdx * upstreamRowH - 22 : -1;
  const mainBusY = upstreamYStart + upstreamRows * upstreamRowH + 44;
  const groupBusY = mainBusY + 112;
  const lineBottomY = groupBusY + 218;
  const stampY = lineBottomY + 28;
  const svgH = stampY + 94;

  const normalPositions = groupPositions.filter((gp) => !(hasMasterContactor && gp.group.isNonDisconnectable) && !gp.group.isDcGroup);
  const ndPositions = groupPositions.filter((gp) => hasMasterContactor && gp.group.isNonDisconnectable);
  const busTargetPositions = normalPositions.length > 0 ? normalPositions : groupPositions;
  const busLeftX =
    busTargetPositions.length > 0 ? Math.min(centerMainX - 20, busTargetPositions[0].centerX) : centerMainX - 60;
  const busRightX =
    busTargetPositions.length > 0
      ? Math.max(centerMainX + 20, busTargetPositions[busTargetPositions.length - 1].centerX)
      : centerMainX + 60;

  const neutralSummary =
    neutralCrossMods.length > 0
      ? `Нули УЗО: кросс 4×N (${neutralCrossMods.map((m) => `4×${m.crossHoles ?? 7}`).join(', ')})`
      : `Изолир. шины N: N0${regularRcds.length > 0 ? ` + ${regularRcds.length} шт.` : ''}`;

  const downloadSvg = () => {
    const el = svgRef.current;
    if (!el) return;
    const serializer = new XMLSerializer();
    const raw = serializer.serializeToString(el);
    const source = raw.includes('xmlns=') ? raw : raw.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${source}`], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${shield.name.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40) || 'shield'}-single-line.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shortTitle = shield.name.length > 44 ? `${shield.name.slice(0, 43)}…` : shield.name;

  return (
    <div className="card print-target">
      <div className="card-header no-print">
        <div>
          <h2 className="card-title">Однолинейная электрическая схема (ГОСТ)</h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
            Генерируется автоматически из вашей сборки (коды по ГОСТ 2.710-81 / ГОСТ 2.755-87). УЗИП, CT-монитор и БП DC
            показаны параллельными ответвлениями, а контактор и кросс-модуль 4×N — на своих местах.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm" onClick={downloadSvg}>
            <Download size={14} />
            Скачать SVG
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
            <Printer size={14} />
            Печать / PDF
          </button>
        </div>
      </div>

      <div className="sld-wrap">
        <svg
          ref={svgRef}
          className="sld-svg"
          viewBox={`0 0 ${svgW} ${svgH}`}
          width={svgW}
          height={svgH}
          role="img"
          aria-label={`Однолинейная схема щита ${shield.name}`}
          style={{ background: '#ffffff', borderRadius: 8, height: 'auto', display: 'block', margin: '0 auto' }}
        >
          {/* Border frame */}
          <rect x="8" y="8" width={svgW - 16} height={svgH - 16} fill="#ffffff" stroke="#1e2d3d" strokeWidth="2" />

          {/* Header title */}
          <text x="24" y="34" fontFamily="JetBrains Mono, monospace" fontSize="13.5" fontWeight="700" fill="#1e2d3d">
            {`ОДНОЛИНЕЙНАЯ СХЕМА: ${shortTitle}`}
          </text>
          <text x={svgW - 24} y="34" textAnchor="end" fontFamily="JetBrains Mono, monospace" fontSize="10.5" fill="#475569">
            {`${shield.phases === 3 ? '3Ф 400/230В' : '1Ф 230В'} · ${shield.earthing} · Ввод ${shield.incomerCurve}${shield.incomerRating}`}
          </text>
          <line x1="8" y1="46" x2={svgW - 8} y2="46" stroke="#cbd5e1" strokeWidth="1" />

          {/* Supply feeder */}
          <line x1={centerMainX} y1="54" x2={centerMainX} y2={mainBusY} stroke="#1e2d3d" strokeWidth="2.5" />
          <polygon points={`${centerMainX - 5},62 ${centerMainX + 5},62 ${centerMainX},72`} fill="#1e2d3d" />
          <text x={centerMainX + 12} y="67" fontFamily="JetBrains Mono, monospace" fontSize="10.5" fontWeight="700" fill="#c2410c">
            {`Ввод ${shield.incomerCurve}${shield.incomerRating} (${shield.phases === 3 ? '3×' : ''}${shield.incomerRating} А)`}
          </text>

          {/* Earthing symbol — TN-C-S bonded before switch; TN-S separate PE from riser; TT isolated local electrode */}
          {shield.earthing === 'TN-C-S' ? (
            <g transform={`translate(${centerMainX - 248}, 60)`}>
              <line x1="0" y1="14" x2="246" y2="14" stroke="#1d8a4b" strokeWidth="1.6" strokeDasharray="5,3" />
              <line x1="0" y1="14" x2="0" y2="28" stroke="#1d8a4b" strokeWidth="2" />
              <line x1="-11" y1="28" x2="11" y2="28" stroke="#1d8a4b" strokeWidth="2" />
              <line x1="-7" y1="33" x2="7" y2="33" stroke="#1d8a4b" strokeWidth="2" />
              <line x1="-3.5" y1="38" x2="3.5" y2="38" stroke="#1d8a4b" strokeWidth="2" />
              <text x="12" y="9" fontFamily="JetBrains Mono, monospace" fontSize="9.2" fontWeight="700" fill="#15803d">
                PEN → PE + N (ГЗШ до ВН)
              </text>
            </g>
          ) : shield.earthing === 'TN-S' ? (
            <g transform={`translate(${centerMainX - 248}, 60)`}>
              <line x1="0" y1="14" x2="180" y2="14" stroke="#1d8a4b" strokeWidth="1.6" />
              <line x1="0" y1="14" x2="0" y2="28" stroke="#1d8a4b" strokeWidth="2" />
              <line x1="-11" y1="28" x2="11" y2="28" stroke="#1d8a4b" strokeWidth="2" />
              <line x1="-7" y1="33" x2="7" y2="33" stroke="#1d8a4b" strokeWidth="2" />
              <line x1="-3.5" y1="38" x2="3.5" y2="38" stroke="#1d8a4b" strokeWidth="2" />
              <text x="12" y="9" fontFamily="JetBrains Mono, monospace" fontSize="9.2" fontWeight="700" fill="#15803d">
                PE (из этажного щита / ВРУ)
              </text>
              <text x="12" y="27" fontFamily="JetBrains Mono, monospace" fontSize="8.3" fill="#475569">
                Раздельно с N, без деления PEN
              </text>
            </g>
          ) : (
            <g transform={`translate(56, 62)`}>
              <line x1="0" y1="12" x2="0" y2="30" stroke="#1d8a4b" strokeWidth="2" />
              <line x1="-12" y1="30" x2="12" y2="30" stroke="#1d8a4b" strokeWidth="2" />
              <line x1="-8" y1="35" x2="8" y2="35" stroke="#1d8a4b" strokeWidth="2" />
              <line x1="-4" y1="40" x2="4" y2="40" stroke="#1d8a4b" strokeWidth="2" />
              <text x="20" y="18" fontFamily="JetBrains Mono, monospace" fontSize="9.2" fontWeight="700" fill="#15803d">
                Контур PE (TT)
              </text>
              <text x="20" y="31" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fill="#dc2626">
                Без связи с нулём N!
              </text>
            </g>
          )}

          {/* Series upstream devices chain (with parallel horizontal row for multiple 1P voltage relays) */}
          {upstreamChain.map((item, idx) => {
            const y = upstreamYStart + 26 + idx * upstreamRowH;
            if (item.kind === 'vr_row') {
              const step = 62;
              const totalW = (item.devs.length - 1) * step;
              const startX = centerMainX - totalW / 2;
              return (
                <g key="vr-parallel-row">
                  <line x1={startX} y1={y - 17} x2={startX + totalW} y2={y - 17} stroke="#1e2d3d" strokeWidth="1.6" />
                  <line x1={startX} y1={y + 17} x2={startX + totalW} y2={y + 17} stroke="#1e2d3d" strokeWidth="1.6" />
                  {item.devs.map((vr, vIdx) => {
                    const vx = startX + vIdx * step;
                    const pCol = phaseStroke(vr.phase);
                    return (
                      <g key={vr.id}>
                        <line x1={vx} y1={y - 17} x2={vx} y2={y + 17} stroke={pCol} strokeWidth="1.5" />
                        <rect x={vx - 26} y={y - 12} width="52" height="24" rx="3" fill="#f8fafc" stroke={pCol} strokeWidth="1.5" />
                        <text x={vx} y={y - 1} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="7.4" fontWeight="700" fill={pCol}>
                          {`KV ${vr.phase}`}
                        </text>
                        <text x={vx} y={y + 9} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="7.2" fill="#0f172a">
                          {`${vr.ratedCurrent}А`}
                        </text>
                      </g>
                    );
                  })}
                  <text x={startX - 34} y={y + 4} textAnchor="end" fontFamily="sans-serif" fontSize="9.5" fill="#334155">
                    РН по фазам
                  </text>
                  <text x={startX + totalW + 34} y={y + 4} fontFamily="JetBrains Mono, monospace" fontSize="9.2" fontWeight="700" fill="#0f172a">
                    {`${item.devs.length}×1Ф (независимо)`}
                  </text>
                </g>
              );
            }

            const dev = item.dev;
            const code =
              dev.kind === 'load_switch' ? 'QS' :
              dev.kind === 'mcb' ? 'QF' :
              dev.kind === 'ats' ? 'ATS' :
              dev.kind === 'meter' ? 'Wh' :
              dev.kind === 'voltage_relay' ? 'KV' :
              dev.kind === 'priority_relay' ? 'OM' :
              dev.kind === 'cross_module' ? 'XT' :
              dev.kind === 'contactor' ? 'KM' : 'QD-S';
            const fill =
              dev.kind === 'ats' ? '#fef3c7' :
              dev.kind === 'contactor' ? '#ecfeff' :
              dev.kind === 'cross_module' ? '#f1f5f9' : '#f8fafc';
            return (
              <g key={dev.id}>
                <rect
                  x={centerMainX - 20}
                  y={y - 12}
                  width="40"
                  height="24"
                  rx="3"
                  fill={fill}
                  stroke="#1e2d3d"
                  strokeWidth="1.5"
                />
                <text
                  x={centerMainX}
                  y={y + 4}
                  textAnchor="middle"
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="8.8"
                  fontWeight="700"
                  fill="#1e2d3d"
                >
                  {code}
                </text>
                <text x={centerMainX + 28} y={y + 4} fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="700" fill="#0f172a">
                  {formatModuleCode(dev)}
                </text>
                <text x={centerMainX - 28} y={y + 4} textAnchor="end" fontFamily="sans-serif" fontSize="10" fill="#334155">
                  {dev.label.length > 26 ? `${dev.label.slice(0, 25)}…` : dev.label}
                </text>
              </g>
            );
          })}

          {/* Non-disconnectable 24/7 tap taken UPSTREAM of master contactor KM */}
          {hasMasterContactor && kmTapY > 0 && ndPositions.length > 0 && (
            <g>
              <circle cx={centerMainX} cy={kmTapY} r="3.5" fill="#c2410c" />
              <line
                x1={centerMainX}
                y1={kmTapY}
                x2={ndPositions[0].centerX}
                y2={kmTapY}
                stroke="#c2410c"
                strokeWidth="2"
                strokeDasharray="6,3"
              />
              <line
                x1={ndPositions[0].centerX}
                y1={kmTapY}
                x2={ndPositions[ndPositions.length - 1].centerX}
                y2={kmTapY}
                stroke="#c2410c"
                strokeWidth="2"
                strokeDasharray="6,3"
              />
              <text
                x={ndPositions[0].centerX}
                y={kmTapY - 6}
                fontFamily="JetBrains Mono, monospace"
                fontSize="8.5"
                fontWeight="700"
                fill="#c2410c"
              >
                Шина 24/7 (до контактора КМ)
              </text>
              {ndPositions.map((np) => (
                <line
                  key={`nd-drop-${np.group.id}`}
                  x1={np.centerX}
                  y1={kmTapY}
                  x2={np.centerX}
                  y2={mainBusY + 20}
                  stroke="#c2410c"
                  strokeWidth="1.8"
                  strokeDasharray="5,3"
                />
              ))}
            </g>
          )}

          {/* Parallel side-tap devices (SPD, CT meter, DC PSU) tapped horizontally from feeder */}
          {parallelTaps.map((dev, idx) => {
            const tapY = upstreamYStart + 36 + idx * 48;
            const boxX = Math.min(svgW - 196, centerMainX + 190);
            const code = dev.kind === 'spd' ? 'FV' : dev.kind === 'meter' ? 'CT/Wh' : 'DC';
            const fill = dev.kind === 'spd' ? '#fff7ed' : dev.kind === 'dc_psu' ? '#fef9c3' : '#f0fdf4';
            return (
              <g key={dev.id}>
                <circle cx={centerMainX} cy={tapY} r="3" fill="#1e2d3d" />
                <line x1={centerMainX} y1={tapY} x2={boxX} y2={tapY} stroke="#64748b" strokeWidth="1.4" strokeDasharray="4,3" />
                <rect x={boxX} y={tapY - 14} width="164" height="28" rx="4" fill={fill} stroke="#1e2d3d" strokeWidth="1.4" />
                <text x={boxX + 8} y={tapY + 4} fontFamily="JetBrains Mono, monospace" fontSize="8.8" fontWeight="800" fill="#0f172a">
                  {code}
                </text>
                <text x={boxX + 42} y={tapY - 1} fontFamily="JetBrains Mono, monospace" fontSize="8.5" fontWeight="700" fill="#0f172a">
                  {formatModuleCode(dev)}
                </text>
                <text x={boxX + 42} y={tapY + 10} fontFamily="sans-serif" fontSize="8.2" fill="#475569">
                  {dev.kind === 'spd' ? 'параллельно (до УЗО) → PE' : dev.kind === 'dc_psu' ? 'питание 12/24V DC' : 'без разрыва шин'}
                </text>
                {dev.kind === 'spd' && (
                  <g transform={`translate(${boxX + 174}, ${tapY})`}>
                    <line x1="-10" y1="0" x2="0" y2="0" stroke="#1d8a4b" strokeWidth="1.6" />
                    <line x1="0" y1="0" x2="0" y2="12" stroke="#1d8a4b" strokeWidth="1.6" />
                    <line x1="-7" y1="12" x2="7" y2="12" stroke="#1d8a4b" strokeWidth="1.6" />
                    <line x1="-4" y1="16" x2="4" y2="16" stroke="#1d8a4b" strokeWidth="1.6" />
                  </g>
                )}
              </g>
            );
          })}

          {/* Main distribution busbar */}
          {groupPositions.length > 0 && normalPositions.length > 0 && (
            <>
              <line
                x1={busLeftX}
                y1={mainBusY}
                x2={busRightX}
                y2={mainBusY}
                stroke="#1e2d3d"
                strokeWidth="3.5"
              />
              <text x={busLeftX} y={mainBusY - 8} fontFamily="JetBrains Mono, monospace" fontSize="9.2" fontWeight="700" fill="#475569">
                {`Шина L${shield.phases === 3 ? '1/L2/L3' : '1'} + N (ПуГВ ${analysis.recommendedInternalWireMm2} мм²) · ${neutralSummary}`}
              </text>
            </>
          )}

          {/* Group RCDs and outgoing branches */}
          {groupPositions.map(({ group, centerX, lineXs }) => {
            const busStart = lineXs[0];
            const busEnd = lineXs[lineXs.length - 1];
            const hasRcd = Boolean(group.rcd);
            const isNdBranch = hasMasterContactor && Boolean(group.isNonDisconnectable);
            const isDcBranch = Boolean(group.isDcGroup);
            const branchStroke = isDcBranch ? '#b45309' : isNdBranch ? '#c2410c' : hasRcd ? phaseStroke(group.rcd!.phase) : '#1e2d3d';

            return (
              <g key={group.id}>
                {/* Vertical drop from main bus (or 24/7 tap above KM) to group */}
                <line
                  x1={centerX}
                  y1={isNdBranch && kmTapY > 0 ? mainBusY + 20 : mainBusY}
                  x2={centerX}
                  y2={groupBusY}
                  stroke={branchStroke}
                  strokeWidth="2"
                  strokeDasharray={isDcBranch ? '5,3' : undefined}
                />

                {/* Group RCD block or direct label pill */}
                {hasRcd ? (
                  <g>
                    <rect
                      x={centerX - 36}
                      y={mainBusY + 20}
                      width="72"
                      height="38"
                      rx="4"
                      fill={isNdBranch ? '#fff7ed' : '#eff6ff'}
                      stroke={isNdBranch ? '#c2410c' : '#1d4ed8'}
                      strokeWidth="1.8"
                    />
                    <text x={centerX} y={mainBusY + 35} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="9.5" fontWeight="800" fill={isNdBranch ? '#9a3412' : '#1e3a8a'}>
                      {`УЗО ${group.rcd!.ratedCurrent}А`}
                    </text>
                    <text x={centerX} y={mainBusY + 49} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.3" fontWeight="700" fill={isNdBranch ? '#c2410c' : '#1d4ed8'}>
                      {`${group.rcd!.rcdLeakageMa ?? 30}мА ${group.rcd!.rcdType ?? 'A'}`}
                    </text>
                    <rect x={centerX - 66} y={mainBusY + 64} width="132" height={group.nSlotText ? 28 : 16} rx="3" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.8" />
                    <text x={centerX} y={mainBusY + 75} textAnchor="middle" fontFamily="sans-serif" fontSize="8.8" fontWeight="700" fill="#1e293b">
                      {group.title.length > 20 ? `${group.title.slice(0, 19)}…` : group.title}
                    </text>
                    {group.nSlotText && (
                      <text x={centerX} y={mainBusY + 87} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="7.6" fontWeight="700" fill="#1d4ed8">
                        {group.nSlotText}
                      </text>
                    )}
                  </g>
                ) : (
                  <g>
                    <rect
                      x={centerX - 88}
                      y={mainBusY + 40}
                      width="176"
                      height="22"
                      rx="4"
                      fill={isDcBranch ? '#fef9c3' : isNdBranch ? '#fff7ed' : '#ffffff'}
                      stroke={isDcBranch ? '#ca8a04' : isNdBranch ? '#c2410c' : '#94a3b8'}
                      strokeWidth="1"
                    />
                    <text x={centerX} y={mainBusY + 54} textAnchor="middle" fontFamily="sans-serif" fontSize="9.2" fontWeight="700" fill="#334155">
                      {group.title}
                    </text>
                  </g>
                )}

                {/* Group busbar */}
                <line x1={busStart - 16} y1={groupBusY} x2={busEnd + 16} y2={groupBusY} stroke={isDcBranch ? '#ca8a04' : isNdBranch ? '#c2410c' : hasRcd ? '#1d4ed8' : '#334155'} strokeWidth="2.5" />

                {/* Outgoing branches */}
                {group.lines.map((line, lIdx) => {
                  const x = lineXs[lIdx];
                  const col = isDcBranch ? '#b45309' : phaseStroke(line.phase);
                  const isRcbo = line.kind === 'rcbo';
                  const isAux = line.kind === 'smart_relay' || line.kind === 'terminals';
                  const shortName = line.label.length > 15 ? `${line.label.slice(0, 14)}…` : line.label;
                  const ratingText = isRcbo
                    ? `ДИФ ${line.curve ?? 'C'}${line.ratedCurrent}${line.poles >= 3 ? ` ${line.poles}P` : ''}`
                    : line.kind === 'smart_relay'
                      ? `SMART ${line.ratedCurrent}А`
                      : line.kind === 'terminals'
                        ? `КЛЕММЫ ${line.modules}M`
                        : `${line.curve ?? 'B'}${line.ratedCurrent}${line.poles >= 2 ? ` ${line.poles}P` : ''}`;

                  return (
                    <g key={line.id}>
                      <line x1={x} y1={groupBusY} x2={x} y2={groupBusY + 24} stroke={col} strokeWidth="1.6" />
                      <rect
                        x={x - 10}
                        y={groupBusY + 24}
                        width="20"
                        height="32"
                        rx="2"
                        fill={isRcbo ? '#eff6ff' : isAux ? '#f1f5f9' : '#ffffff'}
                        stroke={col}
                        strokeWidth="1.5"
                      />
                      {isAux ? (
                        <text x={x} y={groupBusY + 43} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="6.5" fontWeight="800" fill={col}>
                          {line.kind === 'smart_relay' ? 'SR' : 'XT'}
                        </text>
                      ) : (
                        <line x1={x - 6} y1={groupBusY + 48} x2={x + 6} y2={groupBusY + 31} stroke={col} strokeWidth="1.6" />
                      )}
                      {isRcbo && (
                        <circle cx={x} cy={groupBusY + 48} r="2.8" fill="none" stroke="#1d4ed8" strokeWidth="1.2" />
                      )}
                      <line x1={x} y1={groupBusY + 56} x2={x} y2={groupBusY + 70} stroke={col} strokeWidth="1.6" />
                      <polygon points={`${x - 3.5},${groupBusY + 66} ${x + 3.5},${groupBusY + 66} ${x},${groupBusY + 74}`} fill={col} />

                      <rect x={x - 13} y={groupBusY + 6} width="26" height="12" rx="3" fill={col} />
                      <text x={x} y={groupBusY + 15} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="7.5" fontWeight="700" fill="#ffffff">
                        {isDcBranch ? `${line.supplyVoltage}V` : line.phase}
                      </text>

                      <text x={x} y={groupBusY + 90} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="9.2" fontWeight="800" fill="#0f172a">
                        {ratingText}
                      </text>
                      {isRcbo && (
                        <text x={x} y={groupBusY + 102} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="7.8" fill="#1d4ed8">
                          {`${line.rcdLeakageMa ?? 30}мА ${line.rcdType ?? 'A'}`}
                        </text>
                      )}
                      <text x={x} y={groupBusY + (isRcbo ? 114 : 104)} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.2" fill="#475569">
                        {formatCableSpec(line, line.id === meteringIncomer?.id)}
                      </text>
                      {line.powerKw ? (
                        <text x={x} y={groupBusY + (isRcbo ? 126 : 116)} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.2" fill="#475569">
                          {`${line.powerKw} кВт`}
                        </text>
                      ) : null}
                      <text x={x} y={groupBusY + 146} textAnchor="middle" fontFamily="sans-serif" fontSize="8.8" fontWeight="700" fill="#0f172a">
                        {shortName}
                      </text>
                      {line.room && (
                        <text x={x} y={groupBusY + 159} textAnchor="middle" fontFamily="sans-serif" fontSize="8" fill="#64748b">
                          {line.room.slice(0, 14)}
                        </text>
                      )}
                      {(line.isWetZone || line.isNonDisconnectable || line.loadPriority === 'non_priority' || line.supplyVoltage === 24 || line.supplyVoltage === 12) && (
                        <text x={x} y={groupBusY + 174} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="7.5" fontWeight="700" fill="#c2410c">
                          {[
                            line.isWetZone ? 'ВЛАЖН.' : '',
                            line.isNonDisconnectable ? '24/7' : '',
                            line.loadPriority === 'non_priority' ? 'ОМ' : '',
                            line.supplyVoltage === 24 ? '24V' : line.supplyVoltage === 12 ? '12V' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

          {groups.length === 0 && (
            isMetering ? (
              <g>
                <line x1={centerMainX} y1={mainBusY} x2={centerMainX} y2={mainBusY + 86} stroke="#1e2d3d" strokeWidth="2.8" />
                <polygon points={`${centerMainX - 6},${mainBusY + 80} ${centerMainX + 6},${mainBusY + 80} ${centerMainX},${mainBusY + 94}`} fill="#1e2d3d" />
                <text x={centerMainX} y={mainBusY + 118} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="11.5" fontWeight="800" fill="#0f172a">
                  Отходящий кабель в дом → ВРУ (ВБШв / СИП)
                </text>
                <text x={centerMainX} y={mainBusY + 136} textAnchor="middle" fontFamily="sans-serif" fontSize="9.8" fill="#475569">
                  {shield.earthing === 'TT' ? '4 жилы + броня (заземлена только у столба, изолирована у дома)' : '4 или 5 жил · после деления PEN на шине PE (ГЗШ)'}
                </text>
              </g>
            ) : (
              <text x={centerMainX} y={mainBusY + 50} textAnchor="middle" fontFamily="sans-serif" fontSize="13" fill="#64748b">
                Добавьте автоматы, УЗО или дифавтоматы на DIN-рейки, чтобы построить схему.
              </text>
            )
          )}

          {/* GOST-style bottom title block (штамп) */}
          <g transform={`translate(8, ${stampY})`}>
            <rect x="0" y="0" width={svgW - 16} height="86" fill="#f8fafc" stroke="#1e2d3d" strokeWidth="1.5" />
            <line x1="0" y1="28" x2={svgW - 16} y2="28" stroke="#1e2d3d" strokeWidth="1" />
            <line x1="0" y1="56" x2={svgW - 16} y2="56" stroke="#1e2d3d" strokeWidth="1" />
            <line x1={svgW - 260} y1="0" x2={svgW - 260} y2="86" stroke="#1e2d3d" strokeWidth="1" />
            <line x1={svgW - 130} y1="28" x2={svgW - 130} y2="86" stroke="#1e2d3d" strokeWidth="1" />

            <text x="14" y="19" fontFamily="JetBrains Mono, monospace" fontSize="10.8" fontWeight="700" fill="#1e2d3d">
              {`Проект: ${shortTitle}`}
            </text>
            <text x="14" y="46" fontFamily="JetBrains Mono, monospace" fontSize="9.8" fill="#334155">
              {`Модули: ${analysis.usedModules}/${analysis.totalSlots} M (резерв ${analysis.reservePct}%) · Бокс ≥ ${analysis.recommendedBoxModules} M · ПуГВ ${analysis.recommendedInternalWireMm2} мм²`}
            </text>
            <text x="14" y="75" fontFamily="JetBrains Mono, monospace" fontSize="9.8" fill="#334155">
              {`Pуст = ${analysis.totalInstalledKw} кВт · Pрасч = ${analysis.totalDemandKw} кВт · Перекос: ${analysis.maxPhaseImbalancePct}% · Ошибок аудита: ${analysis.errorCount}`}
            </text>

            <text x={svgW - 246} y="19" fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="700" fill="#c2410c">
              Electro-Book v2.0
            </text>
            <text x={svgW - 246} y="46" fontFamily="JetBrains Mono, monospace" fontSize="9.5" fill="#475569">
              {`Заземление: ${shield.earthing}`}
            </text>
            <text x={svgW - 118} y="46" fontFamily="JetBrains Mono, monospace" fontSize="9.5" fill="#475569">
              {`Сеть: ${shield.phases}Ф`}
            </text>
            <text x={svgW - 246} y="75" fontFamily="JetBrains Mono, monospace" fontSize="9.5" fill="#475569">
              {`Дата: ${dateStr}`}
            </text>
            <text x={svgW - 118} y="75" fontFamily="JetBrains Mono, monospace" fontSize="9.5" fill="#475569">
              Лист 1 / 1
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
}
