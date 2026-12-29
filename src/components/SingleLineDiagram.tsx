import { useRef, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { formatModuleCode } from '../lib/shieldEngine';
import type { DinModule, ShieldAnalysis, ShieldConfig } from '../types/electrical';

interface SingleLineDiagramProps {
  shield: ShieldConfig;
  analysis: ShieldAnalysis;
}

function escapeXml(str: string): string {
  return str.replace(/[<>&'"]/g, (ch) => {
    switch (ch) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case '"': return '&quot;';
      default: return '&apos;';
    }
  });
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

export function SingleLineDiagram({ shield, analysis }: SingleLineDiagramProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dateStr] = useState(() => new Date().toISOString().slice(0, 10));

  const incomerDevices = shield.modules.filter((m) =>
    ['load_switch', 'ats', 'spd', 'meter', 'voltage_relay', 'priority_relay', 'dc_psu'].includes(m.kind),
  );
  const groupRcds = shield.modules.filter((m) => m.kind === 'rcd');
  const selectiveRcds = groupRcds.filter((r) => (r.rcdLeakageMa ?? 30) >= 100);
  const regularRcds = groupRcds.filter((r) => (r.rcdLeakageMa ?? 30) < 100);
  const rcdIds = new Set(regularRcds.map((r) => r.id));

  const outgoingAll = shield.modules.filter((m) => m.kind === 'mcb' || m.kind === 'rcbo');

  interface BranchGroup {
    id: string;
    title: string;
    sub: string;
    rcd?: DinModule;
    lines: DinModule[];
  }

  const groups: BranchGroup[] = [];
  for (const rcd of regularRcds) {
    const children = outgoingAll.filter((m) => m.kind === 'mcb' && m.parentRcdId === rcd.id);
    if (children.length > 0 || regularRcds.length > 0) {
      groups.push({
        id: rcd.id,
        title: rcd.label,
        sub: `${rcd.ratedCurrent}А/${rcd.rcdLeakageMa ?? 30}мА ${rcd.rcdType ?? 'A'}`,
        rcd,
        lines: children,
      });
    }
  }

  const directLines = outgoingAll.filter((m) => m.kind === 'rcbo' || !m.parentRcdId || !rcdIds.has(m.parentRcdId));
  if (directLines.length > 0) {
    groups.push({
      id: 'direct-group',
      title: 'Прямые / АВДТ / Неоткл.',
      sub: 'Своя дифзащита или спецлинии',
      lines: directLines,
    });
  }

  const totalCols = Math.max(
    4,
    groups.reduce((acc, g) => acc + Math.max(1, g.lines.length), 0) + (groups.length > 1 ? groups.length - 1 : 0) * 0.35,
  );
  const colW = 104;
  const padX = 48;
  const svgW = Math.max(820, Math.round(totalCols * colW + padX * 2));

  // Precompute x-positions for groups and columns
  const groupPositions: { group: BranchGroup; startX: number; endX: number; centerX: number; lineXs: number[] }[] = [];
  let cursorX = padX;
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
    cursorX += 26;
  }

  const upstreamYStart = 76;
  const upstreamRowH = 44;
  const upstreamCount = Math.min(incomerDevices.length + selectiveRcds.length, 8);
  const mainBusY = upstreamYStart + Math.max(1, upstreamCount) * upstreamRowH + 46;
  const groupBusY = mainBusY + 96;
  const lineBottomY = groupBusY + 215;
  const stampY = lineBottomY + 42;
  const svgH = stampY + 94;

  const centerMainX = svgW / 2;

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

  return (
    <div className="card print-target">
      <div className="card-header no-print">
        <div>
          <h2 className="card-title">Однолинейная электрическая схема (ГОСТ)</h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
            Генерируется автоматически из вашей сборки (буквенно-цифровые коды по ГОСТ 2.710-81 / ГОСТ 2.755-87). Можно скачать как векторный SVG или распечатать на A4.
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
          <text x="24" y="34" fontFamily="JetBrains Mono, monospace" fontSize="14" fontWeight="700" fill="#1e2d3d">
            {escapeXml(`ОДНОЛИНЕЙНАЯ СХЕМА: ${shield.name}`)}
          </text>
          <text x={svgW - 24} y="34" textAnchor="end" fontFamily="JetBrains Mono, monospace" fontSize="11" fill="#475569">
            {`${shield.phases === 3 ? '3Ф 400/230В' : '1Ф 230В'} · ${shield.earthing} · Ввод ${shield.incomerCurve}${shield.incomerRating}`}
          </text>
          <line x1="8" y1="46" x2={svgW - 8} y2="46" stroke="#cbd5e1" strokeWidth="1" />

          {/* Supply feeder & Earthing */}
          <line x1={centerMainX} y1="54" x2={centerMainX} y2={mainBusY} stroke="#1e2d3d" strokeWidth="2.5" />
          <polygon points={`${centerMainX - 5},62 ${centerMainX + 5},62 ${centerMainX},72`} fill="#1e2d3d" />
          <text x={centerMainX + 12} y="66" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700" fill="#c2410c">
            {`Ввод ${shield.incomerCurve}${shield.incomerRating} (${shield.phases === 3 ? '3×' : ''}${shield.incomerRating} А)`}
          </text>

          {/* Earthing symbol */}
          <g transform={`translate(${centerMainX - 180}, 62)`}>
            <line x1="0" y1="12" x2="178" y2="12" stroke="#1d8a4b" strokeWidth="1.5" strokeDasharray="5,3" />
            <line x1="0" y1="12" x2="0" y2="30" stroke="#1d8a4b" strokeWidth="2" />
            <line x1="-12" y1="30" x2="12" y2="30" stroke="#1d8a4b" strokeWidth="2" />
            <line x1="-8" y1="35" x2="8" y2="35" stroke="#1d8a4b" strokeWidth="2" />
            <line x1="-4" y1="40" x2="4" y2="40" stroke="#1d8a4b" strokeWidth="2" />
            <text x="16" y="8" fontFamily="JetBrains Mono, monospace" fontSize="9.5" fontWeight="700" fill="#15803d">
              {shield.earthing === 'TN-C-S' ? 'PEN → PE + N (до ВН)' : 'Локальный контур TT'}
            </text>
          </g>

          {/* Upstream devices chain */}
          {[...incomerDevices, ...selectiveRcds].slice(0, 8).map((dev, idx) => {
            const y = upstreamYStart + 22 + idx * upstreamRowH;
            return (
              <g key={dev.id}>
                <rect
                  x={centerMainX - 18}
                  y={y - 12}
                  width="36"
                  height="24"
                  rx="3"
                  fill={dev.kind === 'spd' ? '#fff7ed' : dev.kind === 'ats' ? '#fef3c7' : '#f1f5f9'}
                  stroke="#1e2d3d"
                  strokeWidth="1.5"
                />
                <text
                  x={centerMainX}
                  y={y + 4}
                  textAnchor="middle"
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="9"
                  fontWeight="700"
                  fill="#1e2d3d"
                >
                  {dev.kind === 'load_switch' ? 'QS' :
                   dev.kind === 'ats' ? 'ATS' :
                   dev.kind === 'spd' ? 'FV' :
                   dev.kind === 'meter' ? 'Wh' :
                   dev.kind === 'voltage_relay' ? 'KV' :
                   dev.kind === 'priority_relay' ? 'OM' :
                   dev.kind === 'dc_psu' ? 'DC' : 'QD-S'}
                </text>
                <text x={centerMainX + 28} y={y + 4} fontFamily="JetBrains Mono, monospace" fontSize="10.5" fontWeight="700" fill="#0f172a">
                  {formatModuleCode(dev)}
                </text>
                <text x={centerMainX - 28} y={y + 4} textAnchor="end" fontFamily="sans-serif" fontSize="10.5" fill="#334155">
                  {dev.label.slice(0, 28)}
                </text>
              </g>
            );
          })}

          {/* Main distribution busbar */}
          {groupPositions.length > 0 && (
            <>
              <line
                x1={groupPositions[0].centerX}
                y1={mainBusY}
                x2={groupPositions[groupPositions.length - 1].centerX}
                y2={mainBusY}
                stroke="#1e2d3d"
                strokeWidth="3.5"
              />
              <text x="20" y={mainBusY - 6} fontFamily="JetBrains Mono, monospace" fontSize="9.5" fontWeight="700" fill="#475569">
                {`Шина L${shield.phases === 3 ? '1/L2/L3' : '1'} + N (ПуГВ ${analysis.recommendedInternalWireMm2} мм²)`}
              </text>
            </>
          )}

          {/* Group RCDs and outgoing branches */}
          {groupPositions.map(({ group, centerX, lineXs }) => {
            const busStart = lineXs[0];
            const busEnd = lineXs[lineXs.length - 1];
            const hasRcd = Boolean(group.rcd);

            return (
              <g key={group.id}>
                {/* Vertical drop from main bus to group */}
                <line x1={centerX} y1={mainBusY} x2={centerX} y2={groupBusY} stroke={hasRcd ? phaseStroke(group.rcd!.phase) : '#1e2d3d'} strokeWidth="2" />

                {/* Group RCD block */}
                {hasRcd ? (
                  <g>
                    <rect
                      x={centerX - 30}
                      y={mainBusY + 26}
                      width="60"
                      height="38"
                      rx="4"
                      fill="#eff6ff"
                      stroke="#1d4ed8"
                      strokeWidth="1.8"
                    />
                    <text x={centerX} y={mainBusY + 42} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="800" fill="#1e3a8a">
                      {`УЗО ${group.rcd!.ratedCurrent}А`}
                    </text>
                    <text x={centerX} y={mainBusY + 56} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fontWeight="700" fill="#1d4ed8">
                      {`${group.rcd!.rcdLeakageMa ?? 30}мА ${group.rcd!.rcdType ?? 'A'}`}
                    </text>
                    <text x={centerX} y={mainBusY + 76} textAnchor="middle" fontFamily="sans-serif" fontSize="9.5" fontWeight="700" fill="#1e293b">
                      {group.title.slice(0, 20)}
                    </text>
                  </g>
                ) : (
                  <text x={centerX} y={mainBusY + 52} textAnchor="middle" fontFamily="sans-serif" fontSize="10" fontWeight="700" fill="#475569">
                    {group.title}
                  </text>
                )}

                {/* Group busbar */}
                <line x1={busStart - 16} y1={groupBusY} x2={busEnd + 16} y2={groupBusY} stroke={hasRcd ? '#1d4ed8' : '#334155'} strokeWidth="2.5" />

                {/* Outgoing branches */}
                {group.lines.map((line, lIdx) => {
                  const x = lineXs[lIdx];
                  const col = phaseStroke(line.phase);
                  const isRcbo = line.kind === 'rcbo';
                  const shortName = line.label.length > 15 ? `${line.label.slice(0, 14)}…` : line.label;

                  return (
                    <g key={line.id}>
                      <line x1={x} y1={groupBusY} x2={x} y2={groupBusY + 24} stroke={col} strokeWidth="1.6" />
                      {/* Breaker symbol */}
                      <rect
                        x={x - 10}
                        y={groupBusY + 24}
                        width="20"
                        height="34"
                        rx="2"
                        fill={isRcbo ? '#eff6ff' : '#ffffff'}
                        stroke={col}
                        strokeWidth="1.5"
                      />
                      <line x1={x - 6} y1={groupBusY + 49} x2={x + 6} y2={groupBusY + 32} stroke={col} strokeWidth="1.6" />
                      {isRcbo && (
                        <circle cx={x} cy={groupBusY + 49} r="3" fill="none" stroke="#1d4ed8" strokeWidth="1.2" />
                      )}
                      <line x1={x} y1={groupBusY + 58} x2={x} y2={groupBusY + 114} stroke={col} strokeWidth="1.6" />
                      {/* Arrow tip */}
                      <polygon points={`${x - 3.5},${groupBusY + 110} ${x + 3.5},${groupBusY + 110} ${x},${groupBusY + 118}`} fill={col} />

                      {/* Phase badge */}
                      <rect x={x - 13} y={groupBusY + 6} width="26" height="12" rx="3" fill={col} />
                      <text x={x} y={groupBusY + 15} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="7.5" fontWeight="700" fill="#ffffff">
                        {line.phase}
                      </text>

                      {/* Rating */}
                      <text x={x} y={groupBusY + 72} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="9.5" fontWeight="800" fill="#0f172a">
                        {isRcbo
                          ? `ДИФ ${line.curve ?? 'B'}${line.ratedCurrent}${line.poles >= 3 ? ` ${line.poles}P` : ''}`
                          : `${line.curve ?? 'B'}${line.ratedCurrent}${line.poles >= 2 ? ` ${line.poles}P` : ''}`}
                      </text>
                      {isRcbo && (
                        <text x={x} y={groupBusY + 83} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="7.8" fill="#1d4ed8">
                          {`${line.rcdLeakageMa ?? 30}мА ${line.rcdType ?? 'A'}`}
                        </text>
                      )}
                      {/* Cable */}
                      <text x={x} y={groupBusY + 95} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.2" fill="#475569">
                        {line.cableSection ? `${line.poles >= 3 ? '5' : '3'}×${line.cableSection}` : '—'}
                      </text>
                      {/* Power */}
                      <text x={x} y={groupBusY + 106} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="8.2" fill="#475569">
                        {line.powerKw ? `${line.powerKw} кВт` : ''}
                      </text>

                      {/* Label */}
                      <text x={x} y={groupBusY + 132} textAnchor="middle" fontFamily="sans-serif" fontSize="9" fontWeight="700" fill="#0f172a">
                        {escapeXml(shortName)}
                      </text>
                      {line.room && (
                        <text x={x} y={groupBusY + 145} textAnchor="middle" fontFamily="sans-serif" fontSize="8" fill="#64748b">
                          {escapeXml(line.room.slice(0, 14))}
                        </text>
                      )}
                      {/* Special markers */}
                      {(line.isWetZone || line.isNonDisconnectable || line.loadPriority === 'non_priority' || line.supplyVoltage === 24 || line.supplyVoltage === 12) && (
                        <text x={x} y={groupBusY + 160} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="7.5" fontWeight="700" fill="#c2410c">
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
            <text x={centerMainX} y={mainBusY + 50} textAnchor="middle" fontFamily="sans-serif" fontSize="13" fill="#64748b">
              Добавьте автоматы, УЗО или дифавтоматы на DIN-рейки, чтобы построить схему.
            </text>
          )}

          {/* GOST-style bottom title block (штамп) */}
          <g transform={`translate(8, ${stampY})`}>
            <rect x="0" y="0" width={svgW - 16} height="86" fill="#f8fafc" stroke="#1e2d3d" strokeWidth="1.5" />
            <line x1="0" y1="28" x2={svgW - 16} y2="28" stroke="#1e2d3d" strokeWidth="1" />
            <line x1="0" y1="56" x2={svgW - 16} y2="56" stroke="#1e2d3d" strokeWidth="1" />
            <line x1={svgW - 260} y1="0" x2={svgW - 260} y2="86" stroke="#1e2d3d" strokeWidth="1" />
            <line x1={svgW - 130} y1="28" x2={svgW - 130} y2="86" stroke="#1e2d3d" strokeWidth="1" />

            <text x="14" y="19" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700" fill="#1e2d3d">
              {`Проект: ${shield.name}`}
            </text>
            <text x="14" y="46" fontFamily="JetBrains Mono, monospace" fontSize="10" fill="#334155">
              {`Модули: ${analysis.usedModules}/${analysis.totalSlots} M (резерв ${analysis.reservePct}%) · Бокс ≥ ${analysis.recommendedBoxModules} M · ПуГВ ${analysis.recommendedInternalWireMm2} мм²`}
            </text>
            <text x="14" y="75" fontFamily="JetBrains Mono, monospace" fontSize="10" fill="#334155">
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
