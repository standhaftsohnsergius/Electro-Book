import { useState } from 'react';
import { Printer } from 'lucide-react';
import { formatModuleCode, getNeutralCrossSlots } from '../lib/shieldEngine';
import type { DinModule, ShieldAnalysis, ShieldConfig } from '../types/electrical';

interface DoorScheduleProps {
  shield: ShieldConfig;
  analysis: ShieldAnalysis;
}

function inferRoomLabel(mod: DinModule): string {
  if (mod.room?.trim()) return mod.room.trim();
  const s = mod.label.toLowerCase();
  if (/кухн|духов|посудом|вароч|холодильн|фартук|свч/.test(s)) return 'Кухня';
  if (/ванн|сануз|стирал|парн|бойлер/.test(s)) return 'Санузел / Мокрая зона';
  if (/спальн/.test(s)) return 'Спальня';
  if (/гостин/.test(s)) return 'Гостиная';
  if (/корид/.test(s)) return 'Коридор';
  if (/улиц|террас|ворот/.test(s)) return 'Улица';
  if (/верстак|станк|мастерск/.test(s)) return 'Мастерская';
  if (/роутер|кот[её]л|автоматик|опс|умн/.test(s)) return 'Щитовая / Техзона';
  if (mod.kind === 'smart_relay') return 'Щитовая / Техзона';
  if (/1 этаж/.test(s)) return '1 этаж';
  if (/2 этаж|комнат/.test(s)) return '2 этаж / Комнаты';
  if (
    ['load_switch', 'voltage_relay', 'meter', 'spd', 'cross_module', 'terminals', 'contactor', 'ats', 'priority_relay', 'dc_psu', 'rcd'].includes(
      mod.kind,
    )
  ) {
    return 'Ввод / Щит';
  }
  return '—';
}

function formatDoorCable(mod: DinModule, isMeteringIncomer: boolean): string {
  if (!mod.cableSection) return '—';
  if (mod.supplyVoltage === 12 || mod.supplyVoltage === 24) return `2×${mod.cableSection} мм²`;
  if (isMeteringIncomer && mod.poles === 3) return `4×${mod.cableSection} мм²`;
  return `${mod.poles >= 3 ? '5' : '3'}×${mod.cableSection} мм²`;
}

export function DoorSchedule({ shield, analysis }: DoorScheduleProps) {
  const [dateStr] = useState(() => new Date().toLocaleDateString('ru-RU'));
  const rcdMap = new Map(
    shield.modules.filter((m) => m.kind === 'rcd').map((r) => [r.id, r]),
  );
  const neutralCrossSlots = getNeutralCrossSlots(shield);
  const isMetering = (shield.purpose ?? (shield.id === 'preset-pole-3f-15kw' ? 'metering' : 'distribution')) === 'metering';
  const groupRcds = shield.modules.filter((m) => m.kind === 'rcd' && (m.rcdLeakageMa ?? 30) < 100);
  const enclosureBusCodes = new Map<string, string>();
  let encIdx = 1;
  for (const r of groupRcds) {
    if (!neutralCrossSlots.has(r.id)) {
      enclosureBusCodes.set(r.id, `N${encIdx++}`);
    }
  }

  const orderedModules = [...shield.modules].sort((a, b) => a.railIndex - b.railIndex);

  return (
    <div className="card print-target">
      <div className="card-header no-print">
        <div>
          <h2 className="card-title">Табличка групп на дверцу щита (A4 / A5)</h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
            Распечатайте, заламинируйте и приклейте на внутреннюю сторону дверцы — чтобы любой сразу знал, что отключать.
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
          <Printer size={14} />
          Распечатать табличку / PDF
        </button>
      </div>

      <div className="door-schedule-sheet">
        <div className="door-schedule-head">
          <div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: 4 }}>{shield.name}</h3>
            <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
              Сеть: <strong>{shield.phases === 3 ? '3Ф 400/230 В' : '1Ф 230 В'}</strong> · Ввод:{' '}
              <strong>{shield.incomerCurve}{shield.incomerRating}</strong> · Заземление:{' '}
              <strong>{shield.earthing}</strong> · Тип:{' '}
              <strong>{isMetering ? 'ЩУ' : 'ЩР'}</strong>
            </div>
          </div>
          <div style={{ textAlign: 'right', fontSize: '0.76rem' }} className="mono">
            <div>Сборка: {dateStr}</div>
            <div>Занято: {analysis.usedModules}/{analysis.totalSlots} M</div>
            <div>Pрасч: {analysis.totalDemandKw} кВт</div>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table door-schedule-table">
            <thead>
              <tr>
                <th>№</th>
                <th>Рейка</th>
                <th>Аппарат</th>
                <th>Фаза</th>
                <th>Группа УЗО / Шина N</th>
                <th>Кабель</th>
                <th>Помещение</th>
                <th>Линия / Потребитель</th>
                <th>Метки</th>
              </tr>
            </thead>
            <tbody>
              {orderedModules.map((mod, idx) => {
                const parent = mod.parentRcdId ? rcdMap.get(mod.parentRcdId) : undefined;
                const ownSlot = mod.kind === 'rcd' ? neutralCrossSlots.get(mod.id) : undefined;
                const ownBusCode = mod.kind === 'rcd' ? enclosureBusCodes.get(mod.id) : undefined;
                const parentSlot = parent ? neutralCrossSlots.get(parent.id) : undefined;
                const parentBusCode = parent ? enclosureBusCodes.get(parent.id) : undefined;
                const isMeteringIncomer =
                  isMetering &&
                  mod.kind === 'mcb' &&
                  (mod.poles >= 3 || (shield.phases === 1 && mod.poles === 2 && mod.ratedCurrent >= shield.incomerRating));

                let groupCell = '—';
                if (parent) {
                  groupCell = parentSlot
                    ? `${parent.label} · N${parentSlot.slotIndex} (4×N)`
                    : parentBusCode
                      ? `${parent.label} · ${parentBusCode}`
                      : parent.label;
                } else if (ownSlot) {
                  groupCell = `Шина N${ownSlot.slotIndex} (4×N)`;
                } else if (ownBusCode) {
                  groupCell = `Шина ${ownBusCode} (изол.)`;
                } else if (mod.kind === 'cross_module' && mod.crossMode === 'neutrals') {
                  const mapped: string[] = [];
                  for (const [rcdId, s] of neutralCrossSlots.entries()) {
                    if (s.crossModId === mod.id) {
                      const r = rcdMap.get(rcdId);
                      mapped.push(`N${s.slotIndex}: ${r ? r.label.slice(0, 14) : 'УЗО'}`);
                    }
                  }
                  groupCell = mapped.length > 0 ? mapped.join('; ') : 'Свободно';
                }

                const tags: string[] = [];
                if (mod.isWetZone) tags.push('Влажн.');
                if (mod.isNonDisconnectable) tags.push('24/7');
                if (mod.loadPriority === 'non_priority') tags.push('Неприор.');
                if (mod.supplyVoltage === 12 || mod.supplyVoltage === 24) tags.push(`${mod.supplyVoltage}V DC`);
                if (mod.isLowVoltageOrSecurity) tags.push('ОПС');
                if (mod.isAutomationSupply) tags.push('Авт.');
                if (mod.kind === 'cross_module' && mod.crossMode === 'neutrals') tags.push('4×N');

                return (
                  <tr key={mod.id}>
                    <td className="mono">{idx + 1}</td>
                    <td className="mono">Р{mod.railIndex + 1} ({mod.modules}M)</td>
                    <td className="mono" style={{ whiteSpace: 'nowrap' }}><strong>{formatModuleCode(mod)}</strong></td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }} className="mono">
                        <span className={`phase-dot phase-${mod.phase}`} />
                        {mod.phase}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.76rem' }}>{groupCell}</td>
                    <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                      {formatDoorCable(mod, isMeteringIncomer)}
                    </td>
                    <td style={{ fontSize: '0.8rem' }}>{inferRoomLabel(mod)}</td>
                    <td><strong>{mod.label}</strong></td>
                    <td className="mono" style={{ fontSize: '0.74rem' }}>{tags.join(', ') || '—'}</td>
                  </tr>
                );
              })}
              {orderedModules.length === 0 && (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
                    В щите пока нет модулей.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="door-schedule-footer">
          <strong>Памятка владельцу:</strong> Нажимайте кнопку <strong>«TEST»</strong> на каждом УЗО и дифавтомате{' '}
          <strong>1 раз в 6 месяцев</strong> (при отключённых нагрузках). При сработке автомата или УЗО — не включайте его повторно при запахе гари или следах нагрева.
        </div>
      </div>
    </div>
  );
}
