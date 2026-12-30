import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  calculateBackupPower,
  calculateConduitFill,
  calculateEvCharger,
  calculateRoomLighting,
  calculateShortCircuit,
  calculateStabilizer,
  calculateUnderfloorHeating,
  type ConduitCableEntry,
} from '../lib/advancedCalc';

export type AdvancedCalcKey = 'backup' | 'floor' | 'ev' | 'stabilizer' | 'isc' | 'conduit';

interface AdvancedCalculatorsProps {
  active: AdvancedCalcKey;
}

export function AdvancedCalculators({ active }: AdvancedCalculatorsProps) {
  // Backup / UPS / ATS state
  const [bkMode, setBkMode] = useState<'generator' | 'ups'>('generator');
  const [bkPhases, setBkPhases] = useState<1 | 3>(1);
  const [bkLoadKw, setBkLoadKw] = useState(3.2);
  const [bkPump, setBkPump] = useState(true);
  const [bkHours, setBkHours] = useState(4);
  const [bkBattV, setBkBattV] = useState<12 | 24 | 48>(24);
  const [bkDod, setBkDod] = useState(80);
  const [bkIncomer, setBkIncomer] = useState(25);

  const bkRes = useMemo(
    () =>
      calculateBackupPower({
        mode: bkMode,
        phases: bkPhases,
        essentialLoadKw: bkLoadKw,
        hasPumpOrFridge: bkPump,
        autonomyHours: bkHours,
        batteryVoltage: bkBattV,
        dodPct: bkDod,
        incomerA: bkIncomer,
      }),
    [bkMode, bkPhases, bkLoadKw, bkPump, bkHours, bkBattV, bkDod, bkIncomer],
  );

  // Underfloor heating state
  const [fhArea, setFhArea] = useState(12);
  const [fhFurn, setFhFurn] = useState(30);
  const [fhWm2, setFhWm2] = useState(150);
  const [fhHours, setFhHours] = useState(8);
  const [fhDuty, setFhDuty] = useState(45);
  const [fhTariff, setFhTariff] = useState(6.5);

  const fhRes = useMemo(
    () =>
      calculateUnderfloorHeating({
        totalAreaM2: fhArea,
        furniturePct: fhFurn,
        specificPowerWm2: fhWm2,
        hoursPerDay: fhHours,
        dutyCyclePct: fhDuty,
        tariffRub: fhTariff,
      }),
    [fhArea, fhFurn, fhWm2, fhHours, fhDuty, fhTariff],
  );

  // EV charger state
  const [evPower, setEvPower] = useState<3.7 | 7.4 | 11 | 22>(11);
  const [evBatt, setEvBatt] = useState(65);
  const [evIncomer, setEvIncomer] = useState(25);
  const [evPhases, setEvPhases] = useState<1 | 3>(3);
  const [evLen, setEvLen] = useState(20);
  const [evBaseKw, setEvBaseKw] = useState(4.5);

  const evRes = useMemo(
    () =>
      calculateEvCharger({
        chargerPowerKw: evPower,
        batteryKwh: evBatt,
        houseIncomerA: evIncomer,
        housePhases: evPhases,
        lengthM: evLen,
        baseLoadKw: evBaseKw,
      }),
    [evPower, evBatt, evIncomer, evPhases, evLen, evBaseKw],
  );

  // Stabilizer state
  const [stLoadW, setStLoadW] = useState(2800);
  const [stMinU, setStMinU] = useState(165);
  const [stSurge, setStSurge] = useState(true);
  const [stKind, setStKind] = useState<'electronics' | 'boiler_fridge' | 'workshop'>('boiler_fridge');

  const stRes = useMemo(
    () =>
      calculateStabilizer({
        totalLoadW: stLoadW,
        minInputVoltageV: stMinU,
        hasMotorSurge: stSurge,
        loadKind: stKind,
      }),
    [stLoadW, stMinU, stSurge, stKind],
  );

  // Short-circuit state
  const [scGrid, setScGrid] = useState(0.35);
  const [scFeederLen, setScFeederLen] = useState(25);
  const [scFeederSec, setScFeederSec] = useState(16);
  const [scFeederMat, setScFeederMat] = useState<'cu' | 'al'>('al');
  const [scLineLen, setScLineLen] = useState(20);
  const [scLineSec, setScLineSec] = useState(2.5);
  const [scBreaker, setScBreaker] = useState(16);

  const scRes = useMemo(
    () =>
      calculateShortCircuit({
        gridImpedanceOhm: scGrid,
        feederLengthM: scFeederLen,
        feederSectionMm2: scFeederSec,
        feederMaterial: scFeederMat,
        lineLengthM: scLineLen,
        lineSectionMm2: scLineSec,
        breakerRatingA: scBreaker,
      }),
    [scGrid, scFeederLen, scFeederSec, scFeederMat, scLineLen, scLineSec, scBreaker],
  );

  // Conduit fill & lighting state
  const [cables, setCables] = useState<ConduitCableEntry[]>([
    { label: 'ВВГнг 3×2,5 (Ø ~10 мм)', outerDiameterMm: 10, count: 2 },
    { label: 'ВВГнг 3×1,5 (Ø ~8,5 мм)', outerDiameterMm: 8.5, count: 1 },
    { label: 'UTP Cat6 (Ø ~6 мм)', outerDiameterMm: 6, count: 0 },
  ]);
  const [ltArea, setLtArea] = useState(18);
  const [ltLux, setLtLux] = useState(150);
  const [ltLm, setLtLm] = useState(650);
  const [ltLedW, setLtLedW] = useState(72);

  const conduitRes = useMemo(() => calculateConduitFill(cables), [cables]);
  const lightRes = useMemo(
    () => calculateRoomLighting({ areaM2: ltArea, targetLux: ltLux, fixtureLumens: ltLm, ledStripWatts: ltLedW }),
    [ltArea, ltLux, ltLm, ltLedW],
  );

  if (active === 'backup') {
    return (
      <div className="calc-grid">
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 12 }}>Резерв: ИБП / Генератор и схема АВР (I-0-II)</h2>
          <div className="inspector-fields">
            <div className="field">
              <label>Источник резерва</label>
              <select className="select" value={bkMode} onChange={(e) => setBkMode(e.target.value as 'generator' | 'ups')}>
                <option value="generator">Генератор (бензин/дизель/инвертор)</option>
                <option value="ups">ИБП + аккумуляторы (LiFePO4 / AGM)</option>
              </select>
            </div>
            <div className="field">
              <label>Фазность резервной группы</label>
              <select className="select" value={bkPhases} onChange={(e) => setBkPhases(Number(e.target.value) as 1 | 3)}>
                <option value={1}>1 фаза (оптимально для дома)</option>
                <option value={3}>3 фазы (нужен 4P I-0-II)</option>
              </select>
            </div>
            <div className="field">
              <label>Мощность критичных нагрузок (кВт)</label>
              <input
                type="number"
                step="0.1"
                min="0.2"
                max="20"
                className="input mono"
                value={bkLoadKw}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setBkLoadKw(Number.isFinite(v) && v >= 0.2 ? v : 0.2);
                }}
              />
            </div>
            <div className="field">
              <label>Вводной автомат дома (А)</label>
              <select className="select mono" value={bkIncomer} onChange={(e) => setBkIncomer(Number(e.target.value))}>
                {[16, 25, 32, 40, 50, 63].map((v) => <option key={v} value={v}>{v} А</option>)}
              </select>
            </div>
            {bkMode === 'ups' && (
              <>
                <div className="field">
                  <label>Время автономии (часов)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="48"
                    className="input mono"
                    value={bkHours}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setBkHours(Number.isFinite(v) && v >= 0.5 ? v : 0.5);
                    }}
                  />
                </div>
                <div className="field">
                  <label>Напряжение АКБ</label>
                  <select className="select mono" value={bkBattV} onChange={(e) => setBkBattV(Number(e.target.value) as 12 | 24 | 48)}>
                    <option value={12}>12 В</option>
                    <option value={24}>24 В</option>
                    <option value={48}>48 В</option>
                  </select>
                </div>
                <div className="field full">
                  <label>Тип АКБ (глубина разряда DoD: {bkDod}%)</label>
                  <select className="select" value={bkDod} onChange={(e) => setBkDod(Number(e.target.value))}>
                    <option value={80}>LiFePO4 (DoD 80%, ресурс 4000+ циклов)</option>
                    <option value={50}>AGM / GEL (DoD 50%, бюджетно)</option>
                  </select>
                </div>
              </>
            )}
            <label className="full" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={bkPump} onChange={(e) => setBkPump(e.target.checked)} />
              В резерве есть холодильник, скважинный насос или компрессор
            </label>
          </div>

          <div className="diagram-svg-wrap" style={{ marginTop: 14 }}>
            <svg viewBox="0 0 600 180" width="600" height="180" role="img" aria-label="Схема подключения перекидного рубильника I-0-II">
              <rect x="14" y="20" width="130" height="52" rx="8" fill="#e2e8f0" stroke="#1e2d3d" strokeWidth="2" />
              <text x="79" y="42" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700" fill="#1e2d3d">СЕТЬ 230/400В</text>
              <text x="79" y="58" textAnchor="middle" fontFamily="sans-serif" fontSize="10" fill="#475569">Ввод + РН</text>

              <rect x="14" y="108" width="130" height="52" rx="8" fill="#fef3c7" stroke="#b45309" strokeWidth="2" />
              <text x="79" y="130" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700" fill="#92400e">
                {bkMode === 'ups' ? 'ИБП + АКБ' : 'ГЕНЕРАТОР'}
              </text>
              <text x="79" y="146" textAnchor="middle" fontFamily="sans-serif" fontSize="10" fill="#92400e">от {bkRes.recommendedGeneratorKva} кВА</text>

              <line x1="144" y1="46" x2="232" y2="75" stroke="#1e2d3d" strokeWidth="2.5" />
              <line x1="144" y1="134" x2="232" y2="105" stroke="#b45309" strokeWidth="2.5" />

              <rect x="232" y="54" width="136" height="72" rx="8" fill="#1e2d3d" />
              <text x="300" y="80" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="12" fontWeight="800" fill="#ffffff">I — 0 — II</text>
              <text x="300" y="98" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="10" fill="#fbbf24">{bkRes.switchPoles}P · {bkRes.recommendedSwitchA} А</text>
              <text x="300" y="114" textAnchor="middle" fontFamily="sans-serif" fontSize="9.5" fill="#cbd5e1">с разрывом N!</text>

              <line x1="368" y1="90" x2="438" y2="90" stroke="#15803d" strokeWidth="3" />
              <rect x="438" y="48" width="146" height="84" rx="8" fill="#ecfdf5" stroke="#15803d" strokeWidth="2" />
              <text x="511" y="76" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700" fill="#065f46">РЕЗЕРВНЫЕ</text>
              <text x="511" y="92" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700" fill="#065f46">ЛИНИИ ДОМА</text>
              <text x="511" y="112" textAnchor="middle" fontFamily="sans-serif" fontSize="9.5" fill="#047857">Котёл · Свет · Насос</text>
            </svg>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="result-highlight">
            <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>
              {bkMode === 'generator' ? 'Мощность генератора (с запасом)' : 'Параметры ИБП и батареи'}
            </div>
            <div className="result-big">
              {bkMode === 'generator'
                ? `≥ ${bkRes.recommendedGeneratorKva} кВА`
                : `${bkRes.requiredBatteryAh} А·ч (${bkBattV} В)`}
            </div>
            <div className="result-kpi-grid">
              <div className="result-kpi">
                <div className="result-kpi-label">Рубильник I-0-II</div>
                <div className="result-kpi-value">{bkRes.switchPoles}P · {bkRes.recommendedSwitchA} А</div>
              </div>
              <div className="result-kpi">
                <div className="result-kpi-label">Кабель от резерва (Cu)</div>
                <div className="result-kpi-value">≥ {bkRes.backupCableCuMm2} мм²</div>
              </div>
              {bkMode === 'ups' && (
                <>
                  <div className="result-kpi">
                    <div className="result-kpi-label">Мощность инвертора ИБП</div>
                    <div className="result-kpi-value">≥ {bkRes.recommendedGeneratorKva} кВА</div>
                  </div>
                  <div className="result-kpi">
                    <div className="result-kpi-label">Запас энергии АКБ</div>
                    <div className="result-kpi-value">≈ {bkRes.requiredBatteryWh} Вт·ч</div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="callout warn">
            <AlertTriangle size={18} className="callout-icon" />
            <ul style={{ paddingLeft: 16, display: 'grid', gap: 5, fontSize: '0.84rem' }}>
              {bkRes.notes.map((n, i) => <li key={i}>{n}</li>)}
            </ul>
          </div>
        </div>
      </div>
    );
  }

  if (active === 'floor') {
    return (
      <div className="calc-grid">
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 12 }}>Расчёт электрического тёплого пола</h2>
          <div className="inspector-fields">
            <div className="field">
              <label>Общая площадь комнаты (м²)</label>
              <input
                type="number"
                step="0.5"
                min="1"
                max="100"
                className="input mono"
                value={fhArea}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setFhArea(Number.isFinite(v) && v >= 1 ? v : 1);
                }}
              />
            </div>
            <div className="field">
              <label>Занято мебелью / сантехникой (%)</label>
              <input
                type="number"
                step="5"
                min="0"
                max="70"
                className="input mono"
                value={fhFurn}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setFhFurn(Number.isFinite(v) ? Math.min(70, Math.max(0, v)) : 0);
                }}
              />
            </div>
            <div className="field">
              <label>Удельная мощность</label>
              <select className="select mono" value={fhWm2} onChange={(e) => setFhWm2(Number(e.target.value))}>
                <option value={120}>120 Вт/м² (комфорт, жилая)</option>
                <option value={150}>150 Вт/м² (стандарт, кухня/санузел)</option>
                <option value={180}>180 Вт/м² (балкон / 1-й этаж)</option>
                <option value={200}>200 Вт/м² (лоджия, основное тепло)</option>
              </select>
            </div>
            <div className="field">
              <label>Часов работы в сутки</label>
              <input
                type="number"
                min="0"
                max="24"
                className="input mono"
                value={fhHours}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setFhHours(Number.isFinite(v) ? Math.min(24, Math.max(0, v)) : 0);
                }}
              />
            </div>
            <div className="field">
              <label>Коэффициент включения (%)</label>
              <input
                type="number"
                min="10"
                max="100"
                step="5"
                className="input mono"
                value={fhDuty}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setFhDuty(Number.isFinite(v) ? Math.min(100, Math.max(10, v)) : 40);
                }}
              />
            </div>
            <div className="field">
              <label>Тариф (₽ / кВт·ч)</label>
              <input
                type="number"
                min="0"
                max="50"
                step="0.5"
                className="input mono"
                value={fhTariff}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setFhTariff(Number.isFinite(v) && v >= 0 ? v : 0);
                }}
              />
            </div>
          </div>
          <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginTop: 12 }}>
            Совет по монтажу: датчик температуры обязательно укладывайте в отдельную гладкую гофру Ø16 мм с плавным поворотом, чтобы его можно было заменить без вскрытия плитки.
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="result-highlight">
            <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>Мощность нагрева и защита линии</div>
            <div className="result-big">{fhRes.totalPowerW} Вт · АВ {fhRes.recommendedBreakerA} А</div>
            <div className="result-kpi-grid">
              <div className="result-kpi">
                <div className="result-kpi-label">Чистая площадь обогрева</div>
                <div className="result-kpi-value">{fhRes.heatedAreaM2} м²</div>
              </div>
              <div className="result-kpi">
                <div className="result-kpi-label">Ток / Кабель Cu</div>
                <div className="result-kpi-value">{fhRes.currentA} А / {fhRes.recommendedCableMm2} мм²</div>
              </div>
              <div className="result-kpi">
                <div className="result-kpi-label">Расход в месяц</div>
                <div className="result-kpi-value">≈ {fhRes.monthlyKwh} кВт·ч</div>
              </div>
              <div className="result-kpi">
                <div className="result-kpi-label">Примерно в месяц</div>
                <div className="result-kpi-value">≈ {fhRes.monthlyCostRub.toLocaleString('ru-RU')} ₽</div>
              </div>
            </div>
          </div>

          <div className={`callout ${fhRes.exceedsSingleCircuit ? 'danger' : fhRes.needsContactor ? 'warn' : 'ok'}`}>
            {fhRes.needsContactor || fhRes.exceedsSingleCircuit ? <AlertTriangle size={18} className="callout-icon" /> : <CheckCircle2 size={18} className="callout-icon" />}
            <div>
              {fhRes.exceedsSingleCircuit ? (
                <>
                  <strong>Превышена мощность одной линии (&gt; 32 А / 6 мм² Cu):</strong> разбейте обогрев на несколько независимых зон с отдельными автоматами и контакторами ({fhRes.recommendedContactorA} А+).{' '}
                </>
              ) : fhRes.needsContactor ? (
                <>
                  <strong>Ток близок или выше лимита терморегулятора (16 А):</strong> подключайте через модульный контактор на <strong>{fhRes.recommendedContactorA} А</strong> либо делите пол на несколько регуляторов.{' '}
                </>
              ) : (
                'Обычный терморегулятор на 16 А справится напрямую. '
              )}
              {fhRes.rcdNote}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (active === 'ev') {
    return (
      <div className="calc-grid">
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 12 }}>Зарядная станция для электромобиля (EV Wallbox)</h2>
          <div className="inspector-fields">
            <div className="field">
              <label>Мощность зарядки (кВт)</label>
              <select className="select mono" value={evPower} onChange={(e) => setEvPower(Number(e.target.value) as 3.7 | 7.4 | 11 | 22)}>
                <option value={3.7}>3,7 кВт (1Ф · 16 А)</option>
                <option value={7.4}>7,4 кВт (1Ф · 32 А)</option>
                <option value={11}>11 кВт (3Ф · 16 А)</option>
                <option value={22}>22 кВт (3Ф · 32 А)</option>
              </select>
            </div>
            <div className="field">
              <label>Ёмкость батареи авто (кВт·ч)</label>
              <input
                type="number"
                min="20"
                max="150"
                className="input mono"
                value={evBatt}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setEvBatt(Number.isFinite(v) && v >= 5 ? v : 5);
                }}
              />
            </div>
            <div className="field">
              <label>Вводной автомат дома (А)</label>
              <select className="select mono" value={evIncomer} onChange={(e) => setEvIncomer(Number(e.target.value))}>
                {[16, 25, 32, 40, 50, 63].map((v) => <option key={v} value={v}>{v} А</option>)}
              </select>
            </div>
            <div className="field">
              <label>Сеть дома</label>
              <select className="select" value={evPhases} onChange={(e) => setEvPhases(Number(e.target.value) as 1 | 3)}>
                <option value={3}>3 фазы (400 В)</option>
                <option value={1}>1 фаза (230 В)</option>
              </select>
            </div>
            <div className="field">
              <label>Длина кабеля до Wallbox (м)</label>
              <input
                type="number"
                min="1"
                max="150"
                className="input mono"
                value={evLen}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setEvLen(Number.isFinite(v) && v >= 1 ? v : 1);
                }}
              />
            </div>
            <div className="field">
              <label>Базовая нагрузка дома (кВт)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="30"
                className="input mono"
                value={evBaseKw}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setEvBaseKw(Number.isFinite(v) && v >= 0 ? v : 0);
                }}
              />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="result-highlight">
            <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>Выделенная линия под зарядную станцию</div>
            <div className="result-big">
              {evRes.recommendedCableCuMm2} мм² Cu · АВ C{evRes.recommendedBreakerA}
            </div>
            <div className="result-kpi-grid">
              <div className="result-kpi">
                <div className="result-kpi-label">Ток / Фазность</div>
                <div className="result-kpi-value">{evRes.currentA} А ({evRes.phasesUsed}Ф)</div>
              </div>
              <div className="result-kpi">
                <div className="result-kpi-label">Падение ΔU</div>
                <div className="result-kpi-value">{evRes.voltageDropPct}%</div>
              </div>
              <div className="result-kpi" style={{ gridColumn: '1 / -1' }}>
                <div className="result-kpi-label">Время зарядки (10% → 90%)</div>
                <div className="result-kpi-value">≈ {evRes.chargeTimeHours} ч</div>
              </div>
            </div>
          </div>

          {evRes.phaseIncompatible && (
            <div className="callout danger">
              <AlertTriangle size={18} className="callout-icon" />
              <div style={{ fontSize: '0.85rem' }}>
                <strong>Несовместимость с однофазным вводом:</strong> станция на {evPower} кВт рассчитана на 3 фазы (400 В).
                На 1-фазной сети выберите 3,7 или 7,4 кВт либо подайте заявку на увеличение мощности и 3-фазный ввод.
              </div>
            </div>
          )}

          {!evRes.dropOk && (
            <div className="callout warn">
              <AlertTriangle size={18} className="callout-icon" />
              <div style={{ fontSize: '0.85rem' }}>
                Даже при {evRes.recommendedCableCuMm2} мм² Cu падение напряжения ({evRes.voltageDropPct}%) превышает 3% — сократите длину линии или выберите кабель большего сечения.
              </div>
            </div>
          )}

          <div className={`callout ${!evRes.headroomOk ? 'danger' : evRes.dlmRecommended ? 'warn' : 'ok'}`}>
            {!evRes.headroomOk || evRes.dlmRecommended ? <AlertTriangle size={18} className="callout-icon" /> : <CheckCircle2 size={18} className="callout-icon" />}
            <div style={{ fontSize: '0.85rem' }}>
              {evRes.phaseIncompatible
                ? 'Выбранная станция требует 3 фазы, а ввод 1-фазный. '
                : !evRes.headroomOk
                  ? 'Вводной автомат перегружен — без динамической балансировки DLM вводной АВ отключится! '
                  : evRes.dlmRecommended
                    ? 'Запас по вводному автомату минимален (> 85% загрузки) — рекомендуется станция с балансировкой мощности (DLM / CT-клещи) или реле приоритета. '
                    : 'Мощности ввода хватает с комфортным запасом. '}
              {evRes.rcdRecommendation}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (active === 'stabilizer') {
    const clampedStMinU = Math.min(230, Math.max(90, stMinU));
    return (
      <div className="calc-grid">
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 12 }}>Подбор стабилизатора напряжения (учёт просадок)</h2>
          <div className="inspector-fields">
            <div className="field">
              <label>Суммарная мощность нагрузки (Вт)</label>
              <input
                type="number"
                step="50"
                min="50"
                max="20000"
                className="input mono"
                value={stLoadW}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setStLoadW(Number.isFinite(v) && v >= 0 ? v : 0);
                }}
              />
            </div>
            <div className="field">
              <label>Минимальное входное напряжение (В)</label>
              <input
                type="number"
                step="5"
                min="90"
                max="230"
                className="input mono"
                value={stMinU}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setStMinU(Number.isFinite(v) ? Math.min(230, Math.max(90, v)) : 170);
                }}
              />
            </div>
            <div className="field full">
              <label>Тип защищаемой техники</label>
              <select className="select" value={stKind} onChange={(e) => setStKind(e.target.value as 'electronics' | 'boiler_fridge' | 'workshop')}>
                <option value="boiler_fridge">Газовый котёл / холодильник / электроника</option>
                <option value="electronics">Сервер / аудио / медтехника</option>
                <option value="workshop">Мастерская / дача / неприхотливые приборы</option>
              </select>
            </div>
            <label className="full" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={stSurge} onChange={(e) => setStSurge(e.target.checked)} />
              Есть двигатели / компрессоры (пусковой запас ×1,5)
            </label>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="result-highlight">
            <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>Рекомендуемый номинал стабилизатора</div>
            <div className="result-big">≥ {stRes.standardNominalKva} кВА</div>
            <div className="result-kpi-grid">
              <div className="result-kpi">
                <div className="result-kpi-label">Расчётная полная мощность</div>
                <div className="result-kpi-value">{stRes.recommendedVa} ВА</div>
              </div>
              <div className="result-kpi">
                <div className="result-kpi-label">Сохранение мощности при {clampedStMinU} В</div>
                <div className="result-kpi-value">×{stRes.deratingFactor}</div>
              </div>
            </div>
          </div>

          <div className="callout info">
            <div>
              <strong>Рекомендуемый тип: {stRes.recommendedType}.</strong> {stRes.comparisonNote}{' '}
              Принято в расчёте: cos φ = <strong>{stRes.cosPhiUsed}</strong>, номинал сети 230 В (ГОСТ 29322-2014).
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (active === 'isc') {
    return (
      <div className="calc-grid">
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 12 }}>Ток короткого замыкания (Iкз) и выбор кривой B / C / D</h2>
          <div className="inspector-fields">
            <div className="field">
              <label>Сопротивление внешней сети (Ом)</label>
              <input
                type="number"
                step="0.05"
                min="0.1"
                max="2"
                className="input mono"
                value={scGrid}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setScGrid(Number.isFinite(v) && v >= 0.05 ? v : 0.05);
                }}
              />
            </div>
            <div className="field">
              <label>Номинал автомата линии (А)</label>
              <select className="select mono" value={scBreaker} onChange={(e) => setScBreaker(Number(e.target.value))}>
                {[6, 10, 16, 20, 25, 32, 40].map((v) => <option key={v} value={v}>{v} А</option>)}
              </select>
            </div>
            <div className="field">
              <label>Длина ввода (м)</label>
              <input
                type="number"
                min="0"
                max="300"
                className="input mono"
                value={scFeederLen}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setScFeederLen(Number.isFinite(v) && v >= 0 ? v : 0);
                }}
              />
            </div>
            <div className="field">
              <label>Ввод: сечение (мм²) и металл</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <select className="select mono" value={scFeederSec} onChange={(e) => setScFeederSec(Number(e.target.value))}>
                  {[4, 6, 10, 16, 25].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <select className="select" value={scFeederMat} onChange={(e) => setScFeederMat(e.target.value as 'cu' | 'al')}>
                  <option value="al">Al</option>
                  <option value="cu">Cu</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label>Длина отходящей линии Cu (м)</label>
              <input
                type="number"
                min="1"
                max="200"
                className="input mono"
                value={scLineLen}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setScLineLen(Number.isFinite(v) && v >= 1 ? v : 1);
                }}
              />
            </div>
            <div className="field">
              <label>Сечение линии Cu (мм²)</label>
              <select className="select mono" value={scLineSec} onChange={(e) => setScLineSec(Number(e.target.value))}>
                {[1.5, 2.5, 4, 6, 10].map((s) => <option key={s} value={s}>{s} мм²</option>)}
              </select>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="result-highlight">
            <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>Минимальный ток 1Ф КЗ (горячий провод)</div>
            <div className="result-big">≈ {scRes.iscMinA} А</div>
            <div className="result-kpi-grid">
              <div className="result-kpi">
                <div className="result-kpi-label">Сопротивление петли Z</div>
                <div className="result-kpi-value">{scRes.totalLoopOhm} Ом</div>
              </div>
              <div className="result-kpi">
                <div className="result-kpi-label">Кривая B (порог {scRes.curveBMaxA} А)</div>
                <div className="result-kpi-value">{scRes.curveBOk ? 'СРАБОТАЕТ ✓' : 'МАЛО ✕'}</div>
              </div>
              <div className="result-kpi">
                <div className="result-kpi-label">Кривая C (порог {scRes.curveCMaxA} А)</div>
                <div className="result-kpi-value">{scRes.curveCOk ? 'СРАБОТАЕТ ✓' : 'МАЛО ✕'}</div>
              </div>
              <div className="result-kpi">
                <div className="result-kpi-label">Кривая D (порог {scRes.curveDMaxA} А)</div>
                <div className="result-kpi-value">{scRes.curveDOk ? 'СРАБОТАЕТ ✓' : 'МАЛО ✕'}</div>
              </div>
            </div>
          </div>

          <div className={`callout ${scRes.curveCOk ? 'ok' : scRes.curveBOk ? 'warn' : 'danger'}`}>
            {scRes.curveCOk ? <CheckCircle2 size={18} className="callout-icon" /> : <AlertTriangle size={18} className="callout-icon" />}
            <div>{scRes.recommendation}</div>
          </div>

          <div className="callout info">
            <div style={{ fontSize: '0.82rem' }}>
              Расчёт ориентирован на методику <strong>ГОСТ Р 50571.16 / МЭК 60909-0</strong> (минимальный ток 1Ф КЗ <strong>L–N</strong> при{' '}
              <code>c_min = 0,95</code> и нагретых жилах); пороги мгновенного расцепления <strong>5 / 10 / 20 × In</strong> — по{' '}
              <strong>ГОСТ IEC 60898-1-2020</strong> (с запасом ×1,15). В системе <strong>TT</strong> ток замыкания <strong>L–PE</strong>{' '}
              через контур земли обычно составляет всего <strong>4–15 А</strong>: автомат его не отключит — обязательна <strong>2-ступенчатая защита УЗО</strong> (ПУЭ 1.7.59).
            </div>
          </div>
        </div>
      </div>
    );
  }

  // active === 'conduit' (conduit fill + lighting)
  const hasAnyCable = conduitRes.totalCableAreaMm2 > 0;
  return (
    <div className="grid-2">
      <div className="card">
        <h2 className="card-title" style={{ marginBottom: 10 }}>Заполнение гофры / кабель-канала (правило ≤ 40%)</h2>
        <div style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
          {cables.map((c, idx) => (
            <div key={c.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontSize: '0.86rem' }}>{c.label}</span>
              <input
                type="number"
                min="0"
                max="20"
                aria-label={`Количество ${c.label}`}
                className="input mono"
                style={{ width: 72 }}
                value={c.count}
                onChange={(e) => {
                  const val = Math.max(0, Math.min(20, Math.floor(Number(e.target.value) || 0)));
                  setCables((prev) => prev.map((it, i) => (i === idx ? { ...it, count: val } : it)));
                }}
              />
            </div>
          ))}
        </div>

        <div className={`callout ${!hasAnyCable ? 'info' : conduitRes.hasValidOption && !conduitRes.hasMixedVoltage ? 'ok' : 'danger'}`} style={{ marginBottom: 10 }}>
          {!hasAnyCable || (conduitRes.hasValidOption && !conduitRes.hasMixedVoltage) ? (
            <CheckCircle2 size={18} className="callout-icon" />
          ) : (
            <AlertTriangle size={18} className="callout-icon" />
          )}
          <div>
            {!hasAnyCable ? (
              'Укажите хотя бы один кабель, чтобы подобрать гофру или кабель-канал.'
            ) : (
              <>
                Суммарная площадь кабелей: <strong className="mono">{conduitRes.totalCableAreaMm2} мм²</strong>.
                Рекомендация: <strong>{conduitRes.recommendedName}</strong>.
              </>
            )}
          </div>
        </div>

        {conduitRes.hasMixedVoltage && (
          <div className="callout danger" style={{ marginBottom: 12 }}>
            <AlertTriangle size={18} className="callout-icon" />
            <div style={{ fontSize: '0.83rem' }}>
              <strong>Силовые 230 В и слаботочка (UTP/витая пара) в одной трубе запрещены</strong> без сплошной перегородки или разнесения по трассам (ПУЭ 2.1.16, ГОСТ Р 50571.5.52 п. 528.1) — риск наводок и пробоя изоляции.
            </div>
          </div>
        )}

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Труба / Канал</th><th>Заполнение</th><th>Норма ≤40%</th></tr>
            </thead>
            <tbody>
              {conduitRes.options.map((o) => (
                <tr key={o.name}>
                  <td>{o.name}</td>
                  <td className="mono">{o.fillPct}%</td>
                  <td>
                    <span className={`badge ${o.fitsRule40 ? 'badge-ok' : 'badge-danger'}`}>
                      {o.fitsRule40 ? 'ОК' : 'Тесно'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title" style={{ marginBottom: 10 }}>Расчёт освещения комнаты и БП для LED-лент</h2>
        <div className="inspector-fields" style={{ marginBottom: 14 }}>
          <div className="field">
            <label>Площадь комнаты (м²)</label>
            <input
              type="number"
              min="1"
              max="150"
              className="input mono"
              value={ltArea}
              onChange={(e) => {
                const v = Number(e.target.value);
                setLtArea(Number.isFinite(v) && v >= 1 ? v : 1);
              }}
            />
          </div>
          <div className="field">
            <label>Норма освещённости (СП 52.13330.2016 / СанПиН)</label>
            <select className="select mono" value={ltLux} onChange={(e) => setLtLux(Number(e.target.value))}>
              <option value={50}>50 лк (коридор, санузел, кладовая — мин. норма СП 52)</option>
              <option value={150}>150 лк (гостиная, спальня, кухня — норма СП 52)</option>
              <option value={200}>200 лк (детская комната — норма СП 52)</option>
              <option value={300}>300 лк (кабинет, библиотека, рабочая зона — норма СП 52)</option>
              <option value={500}>500 лк (мастерская, верстак, точные работы)</option>
            </select>
          </div>
          <div className="field">
            <label>Поток 1 светильника (лм)</label>
            <input
              type="number"
              step="50"
              min="100"
              max="5000"
              className="input mono"
              value={ltLm}
              onChange={(e) => {
                const v = Number(e.target.value);
                setLtLm(Number.isFinite(v) && v >= 100 ? v : 100);
              }}
            />
          </div>
          <div className="field">
            <label>Суммарная LED-лента (Вт)</label>
            <input
              type="number"
              step="6"
              min="0"
              max="500"
              className="input mono"
              value={ltLedW}
              onChange={(e) => {
                const v = Number(e.target.value);
                setLtLedW(Number.isFinite(v) && v >= 0 ? v : 0);
              }}
            />
          </div>
        </div>

        <div className="result-highlight">
          <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>Требуемый световой поток и светильники</div>
          <div className="result-big">{lightRes.requiredLumens} лм · {lightRes.fixtureCount} шт.</div>
          <div className="result-kpi-grid">
            <div className="result-kpi">
              <div className="result-kpi-label">БП для LED (+30% запас)</div>
              <div className="result-kpi-value">{lightRes.recommendedPsuWatts > 0 ? `≥ ${lightRes.recommendedPsuWatts} Вт` : '—'}</div>
            </div>
            <div className="result-kpi">
              <div className="result-kpi-label">Ток ленты (24 В / 12 В)</div>
              <div className="result-kpi-value">{lightRes.recommendedLedCurrent24vA} А / {lightRes.recommendedLedCurrent12vA} А</div>
            </div>
          </div>
        </div>

        {ltLedW > 0 && (
          <div className="callout warn" style={{ marginTop: 12 }}>
            <AlertTriangle size={18} className="callout-icon" />
            <div style={{ fontSize: '0.82rem' }}>
              <strong>Падение напряжения на DC-линии:</strong> ленту подключайте <strong>параллельно отрезками по ≤ 5 м</strong> (или двусторонней подпиткой на 24 В). При токе 12 В &gt; 5 А используйте кабель <strong>1,5–2,5 мм²</strong> (до 5 м) и защищайте каждую ветку своим предохранителем / DC-автоматом; 24 В даёт вдвое меньший ток и в 4 раза меньшие потери.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
