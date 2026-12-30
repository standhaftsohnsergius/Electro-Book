import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Cable,
  Calculator,
  Car,
  CheckCircle2,
  Flame,
  Gauge,
  HelpCircle,
  Ruler,
  ShieldCheck,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import { CALC_LEGEND_ITEMS } from '../data/builderHelp';
import {
  calculateCableAndBreaker,
  checkWireDiameter,
  estimateEarthingByKettle,
  evaluateRcdProtection,
} from '../lib/electricalCalc';
import { AdvancedCalculators, type AdvancedCalcKey } from './AdvancedCalculators';

type CalcTab = 'cable' | 'diameter' | 'rcd' | 'relay' | 'earthing' | AdvancedCalcKey;
type LoadPresetKind = 'resistive' | 'mixed' | 'motor' | 'manual';

export function Calculators() {
  const [tab, setTab] = useState<CalcTab>('cable');
  const [showCalcHelp, setShowCalcHelp] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem('electro-book:calc-help-open:v1');
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('electro-book:calc-help-open:v1', showCalcHelp ? '1' : '0');
    } catch {
      // ignore
    }
  }, [showCalcHelp]);

  // 1. Cable & voltage drop state
  const [powerKw, setPowerKw] = useState(3.5);
  const [phases, setPhases] = useState<1 | 3>(1);
  const [material, setMaterial] = useState<'cu' | 'al'>('cu');
  const [lengthM, setLengthM] = useState(25);
  const [loadKind, setLoadKind] = useState<LoadPresetKind>('resistive');
  const [cosPhi, setCosPhi] = useState(1.0);
  const [maxDropPct, setMaxDropPct] = useState(5);
  const [mounting, setMounting] = useState<'concealed' | 'open'>('concealed');

  // 2. Wire diameter check state
  const [declaredSection, setDeclaredSection] = useState(2.5);
  const [measuredDiameter, setMeasuredDiameter] = useState(1.74);

  // 3. RCD protection state
  const [rcdIncomerA, setRcdIncomerA] = useState(25);
  const [rcdNominalA, setRcdNominalA] = useState(40);
  const [rcdLeakageMa, setRcdLeakageMa] = useState<10 | 30 | 100 | 300>(30);
  const [rcdPolesMode, setRcdPolesMode] = useState<'2P' | '4P'>('2P');
  const [rcd4pBranchMode, setRcd4pBranchMode] = useState<'1P' | '3P'>('1P');
  const [rcdBreakersText, setRcdBreakersText] = useState('10, 16, 16, 16');

  // 4. Voltage relay presets state
  const [gridQuality, setGridQuality] = useState<'new' | 'typical' | 'weak'>('typical');
  const [hasCompressor, setHasCompressor] = useState(true);

  // 5. Earthing kettle test state
  const [kettlePowerW, setKettlePowerW] = useState(2000);
  const [voltageLN, setVoltageLN] = useState(228);
  const [voltageLPE, setVoltageLPE] = useState(218);

  const handleLoadKindChange = (kind: LoadPresetKind) => {
    setLoadKind(kind);
    if (kind === 'resistive') setCosPhi(1.0);
    else if (kind === 'mixed') setCosPhi(0.95);
    else if (kind === 'motor') setCosPhi(0.8);
  };

  const cableRes = useMemo(
    () =>
      calculateCableAndBreaker({
        powerKw,
        phases,
        material,
        lengthM,
        cosPhi,
        maxDropPct,
        mounting,
      }),
    [powerKw, phases, material, lengthM, cosPhi, maxDropPct, mounting],
  );

  const wireRes = useMemo(
    () => checkWireDiameter(measuredDiameter, declaredSection),
    [measuredDiameter, declaredSection],
  );

  const parsedBreakers = useMemo(
    () =>
      rcdBreakersText
        .split(/[\s,;+]+/)
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0),
    [rcdBreakersText],
  );

  const rcdRes = useMemo(
    () =>
      evaluateRcdProtection(
        rcdIncomerA,
        rcdNominalA,
        parsedBreakers,
        rcdLeakageMa,
        rcdPolesMode,
        rcdPolesMode === '4P' && rcd4pBranchMode === '3P' ? parsedBreakers.map(() => '3P' as const) : undefined,
      ),
    [rcdIncomerA, rcdNominalA, parsedBreakers, rcdLeakageMa, rcdPolesMode, rcd4pBranchMode],
  );

  const earthingRes = useMemo(
    () => estimateEarthingByKettle(kettlePowerW, voltageLN, voltageLPE),
    [kettlePowerW, voltageLN, voltageLPE],
  );

  const relayRec = useMemo(() => {
    const weakMin = hasCompressor ? 185 : 175;
    const base =
      gridQuality === 'new'
        ? { uMin: 195, uMax: 255, offHighSec: '0,04–0,1 с', offLowSec: '1–5 с', note: 'Стабильная городская или новая сеть (ГОСТ 230 В ±10% = 207–253 В; порог 255 В исключает ложные отключения на верхней границе нормы).' }
        : gridQuality === 'typical'
          ? { uMin: 190, uMax: 255, offHighSec: '0,04–0,1 с', offLowSec: '2–5 с', note: 'Оптимальный универсальный баланс: не ловит ложных отключений и спасает от обрыва нуля.' }
          : { uMin: weakMin, uMax: 258, offHighSec: '0,04–0,1 с', offLowSec: '5–10 с', note: hasCompressor ? 'С компрессорами не опускайте порог ниже 185 В (при 175 В момент падает на 42% и мотор перегревается!). При более глубоких просадках ставьте стабилизатор.' : 'Для слабого сельского стояка с просадками до 185–195 В (если просадки глубже — нужен стабилизатор на критичную технику).' };

    return {
      ...base,
      reconnectSec: hasCompressor ? '180–300 с (3–5 мин)' : '10–15 с',
      reconnectHint: hasCompressor
        ? 'Обязательная пауза для выравнивания давления в компрессоре холодильника / кондиционера.'
        : 'Для освещения и электроники без компрессоров достаточно короткой задержки.',
    };
  }, [gridQuality, hasCompressor]);

  const isAdvancedTab = ['backup', 'floor', 'ev', 'stabilizer', 'isc', 'conduit'].includes(tab);

  return (
    <div>
      <section className="page-hero">
        <div>
          <h1>Инженерные калькуляторы электрика</h1>
          <p>
            11 практических расчётов прямо на объекте или при проектировании: от кабеля, УЗО и уставок РН
            до резервного питания (АВР), тёплого пола, EV-зарядки, стабилизатора, тока КЗ и заполнения гофры.
          </p>
        </div>
        <div className="hero-metrics">
          <div className="metric-chip">
            <div className="metric-chip-val">11 расчётов</div>
            <div className="metric-chip-label">ПУЭ-7 и ГОСТ</div>
          </div>
          <div className="metric-chip">
            <div className="metric-chip-val">Офлайн</div>
            <div className="metric-chip-label">без интернета</div>
          </div>
        </div>
      </section>

      <div className="pill-bar">
        <button type="button" className={`pill-btn ${tab === 'cable' ? 'active' : ''}`} onClick={() => setTab('cable')}>
          <Calculator size={15} /> Кабель и ΔU
        </button>
        <button type="button" className={`pill-btn ${tab === 'diameter' ? 'active' : ''}`} onClick={() => setTab('diameter')}>
          <Ruler size={15} /> ГОСТ / ТУ
        </button>
        <button type="button" className={`pill-btn ${tab === 'rcd' ? 'active' : ''}`} onClick={() => setTab('rcd')}>
          <ShieldCheck size={15} /> Правило УЗО
        </button>
        <button type="button" className={`pill-btn ${tab === 'relay' ? 'active' : ''}`} onClick={() => setTab('relay')}>
          <Gauge size={15} /> Уставки РН
        </button>
        <button type="button" className={`pill-btn ${tab === 'earthing' ? 'active' : ''}`} onClick={() => setTab('earthing')}>
          <Zap size={15} /> Заземление
        </button>
        <button type="button" className={`pill-btn ${tab === 'backup' ? 'active' : ''}`} onClick={() => setTab('backup')}>
          <BatteryCharging size={15} /> Резерв / АВР
        </button>
        <button type="button" className={`pill-btn ${tab === 'floor' ? 'active' : ''}`} onClick={() => setTab('floor')}>
          <Flame size={15} /> Тёплый пол
        </button>
        <button type="button" className={`pill-btn ${tab === 'ev' ? 'active' : ''}`} onClick={() => setTab('ev')}>
          <Car size={15} /> EV-зарядка
        </button>
        <button type="button" className={`pill-btn ${tab === 'stabilizer' ? 'active' : ''}`} onClick={() => setTab('stabilizer')}>
          <SlidersHorizontal size={15} /> Стабилизатор
        </button>
        <button type="button" className={`pill-btn ${tab === 'isc' ? 'active' : ''}`} onClick={() => setTab('isc')}>
          <Zap size={15} /> Ток КЗ (B/C/D)
        </button>
        <button type="button" className={`pill-btn ${tab === 'conduit' ? 'active' : ''}`} onClick={() => setTab('conduit')}>
          <Cable size={15} /> Гофра и Свет
        </button>
        <span className="pill-spacer" style={{ flex: 1 }} />
        <button
          type="button"
          className={`btn btn-sm ${showCalcHelp ? 'btn-primary' : ''}`}
          onClick={() => setShowCalcHelp((v) => !v)}
          aria-expanded={showCalcHelp}
        >
          <HelpCircle size={14} />
          Как пользоваться
        </button>
      </div>

      {showCalcHelp && (
        <div className="card help-guide-card no-print">
          <div className="card-header" style={{ marginBottom: 8 }}>
            <h3 className="card-title" style={{ fontSize: '0.93rem' }}>
              <HelpCircle size={16} color="var(--copper)" />
              Как работать с калькуляторами и читать обозначения
            </h3>
            <button type="button" className="btn btn-sm" onClick={() => setShowCalcHelp(false)}>
              Скрыть
            </button>
          </div>
          <ul style={{ paddingLeft: 18, fontSize: '0.82rem', color: 'var(--ink-secondary)', display: 'grid', gap: 4, marginBottom: 10 }}>
            <li><strong>Быстрый старт:</strong> выбирайте готовые кнопки-примеры (например, «Чайник / Бойлер 3,5 кВт») и подставляйте свою длину и мощность — итог пересчитывается мгновенно.</li>
            <li><strong>Запас и предупреждения:</strong> жёлтые/красные плашки показывают ограничения (перегрев, просадка ΔU, предел контактов терморегулятора, обязательный тип УЗО).</li>
            <li><strong>Связь с конструктором:</strong> полученные номиналы кабеля, автомата и УЗО сразу вносите в раздел «Конструктор щита», где аудит ПУЭ перепроверит всю схему целиком.</li>
          </ul>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', paddingTop: 8, borderTop: '1px dashed var(--border-strong)' }}>
            {CALC_LEGEND_ITEMS.map((item) => (
              <div key={item.code} className="legend-row">
                <span className="legend-code">{item.code}</span>
                <span>{item.meaning}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 1. CABLE & VOLTAGE DROP */}
      {tab === 'cable' && (
        <div className="calc-grid">
          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 14 }}>Исходные данные линии</h2>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
              {[
                { label: 'Чайник / Бойлер 3,5 кВт (cos φ=1)', p: 3.5, ph: 1 as const, l: 20, drop: 5, lk: 'resistive' as const, cf: 1.0 },
                { label: 'Розетки смешанные 3,5 кВт', p: 3.5, ph: 1 as const, l: 25, drop: 5, lk: 'resistive' as const, cf: 1.0 },
                { label: 'Свет 0,6 кВт (30 м)', p: 0.6, ph: 1 as const, l: 30, drop: 3, lk: 'mixed' as const, cf: 0.95 },
                { label: 'Варочная 7,2 кВт (15 м)', p: 7.2, ph: 1 as const, l: 15, drop: 5, lk: 'resistive' as const, cf: 1.0 },
                { label: 'Ввод в дом 15 кВт 3Ф (40 м)', p: 15, ph: 3 as const, l: 40, drop: 5, lk: 'mixed' as const, cf: 0.95 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setPowerKw(preset.p);
                    setPhases(preset.ph);
                    setLengthM(preset.l);
                    setMaxDropPct(preset.drop);
                    setLoadKind(preset.lk);
                    setCosPhi(preset.cf);
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="inspector-fields">
              <div className="field">
                <label>Мощность нагрузки (кВт)</label>
                <input type="number" step="0.1" min="0.1" max="50" className="input mono" value={powerKw} onChange={(e) => { const v = Number(e.target.value); setPowerKw(Number.isFinite(v) ? Math.max(0, v) : 0); }} />
              </div>
              <div className="field">
                <label>Сеть</label>
                <select className="select" value={phases} onChange={(e) => setPhases(Number(e.target.value) as 1 | 3)}>
                  <option value={1}>1 фаза (230 В)</option>
                  <option value={3}>3 фазы (400 В)</option>
                </select>
              </div>
              <div className="field full">
                <label>Характер нагрузки (определяет cos φ)</label>
                <select className="select" value={loadKind} onChange={(e) => handleLoadKindChange(e.target.value as LoadPresetKind)}>
                  <option value="resistive">Активная: ТЭН, чайник, бойлер, плита (cos φ = 1,0)</option>
                  <option value="mixed">Смешанная: розетки дома / офиса (cos φ = 0,95)</option>
                  <option value="motor">Двигатель / насос / кондиционер (cos φ = 0,80)</option>
                  <option value="manual">Задать cos φ вручную</option>
                </select>
              </div>
              <div className="field">
                <label>Материал жилы</label>
                <select className="select" value={material} onChange={(e) => setMaterial(e.target.value as 'cu' | 'al')}>
                  <option value="cu">Медь (Cu, ВВГнг-LS)</option>
                  <option value="al">Алюминий (Al, СИП/АВБШв, ≥16 мм²)</option>
                </select>
              </div>
              <div className="field">
                <label>Длина кабеля в один конец (м)</label>
                <input type="number" min="1" max="500" className="input mono" value={lengthM} onChange={(e) => { const v = Number(e.target.value); setLengthM(Number.isFinite(v) ? Math.max(0, v) : 0); }} />
              </div>
              <div className="field">
                <label>Способ прокладки</label>
                <select className="select" value={mounting} onChange={(e) => setMounting(e.target.value as 'concealed' | 'open')}>
                  <option value="concealed">Скрыто / в гофре (метод B2, 1 кабель)</option>
                  <option value="open">Открыто на воздухе</option>
                </select>
              </div>
              <div className="field">
                <label>Допустимое падение ΔU</label>
                <select className="select mono" value={maxDropPct} onChange={(e) => setMaxDropPct(Number(e.target.value))}>
                  <option value={3}>≤ 3% (освещение — ГОСТ / СП 256)</option>
                  <option value={4}>≤ 4% (силовые от ВРУ — СП 256 п. 8.23)</option>
                  <option value={5}>≤ 5% (розетки / прочие — ГОСТ Р 50571.5.52)</option>
                </select>
              </div>
              <div className="field full">
                <label>Коэффициент мощности cos φ ({cosPhi})</label>
                <input
                  type="range"
                  min="0.7"
                  max="1"
                  step="0.05"
                  value={cosPhi}
                  onChange={(e) => {
                    setCosPhi(Number(e.target.value));
                    setLoadKind('manual');
                  }}
                  className="sim-slider"
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="result-highlight">
              <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>Рекомендуемый кабель и автомат</div>
              <div className="result-big">
                {cableRes.recommendedSection} мм² ({material === 'cu' ? 'Cu' : 'Al'}) · АВ {cableRes.recommendedBreakerA} А
              </div>
              <div style={{ fontSize: '0.84rem', opacity: 0.86 }}>
                {cableRes.recommendedSection > cableRes.minSectionByCurrent
                  ? `Сечение увеличено с ${cableRes.minSectionByCurrent} до ${cableRes.recommendedSection} мм² из-за длины трассы (${lengthM} м), чтобы уложиться в ΔU ≤ ${maxDropPct}% (расчёт по нагретой жиле: ρ = ${material === 'cu' ? '0,0225' : '0,036'} Ом·мм²/м).`
                  : `Запаса сечения ${cableRes.recommendedSection} мм² достаточно и по току (${phases}Ф, ГОСТ Р 50571.5.52), и по падению напряжения.`}
              </div>

              <div className="result-kpi-grid">
                <div className="result-kpi">
                  <div className="result-kpi-label">Расчётный ток</div>
                  <div className="result-kpi-value">{cableRes.currentA} А</div>
                </div>
                <div className="result-kpi">
                  <div className="result-kpi-label">Падение напряжения ΔU</div>
                  <div className="result-kpi-value">{cableRes.voltageDropV} В ({cableRes.voltageDropPct}%)</div>
                </div>
                <div className="result-kpi">
                  <div className="result-kpi-label">Допустимый ток кабеля</div>
                  <div className="result-kpi-value">до {cableRes.ampacityA} А</div>
                </div>
                <div className="result-kpi">
                  <div className="result-kpi-label">Мин. сечение по току</div>
                  <div className="result-kpi-value">{cableRes.minSectionByCurrent} мм²</div>
                </div>
              </div>
            </div>

            {material === 'al' && (
              <div className="callout warn">
                <AlertTriangle size={18} className="callout-icon" />
                <div style={{ fontSize: '0.82rem' }}>
                  <strong>Ограничение алюминия:</strong> по <strong>ГОСТ Р 50571.5.52-2011 (табл. 52.2)</strong> и{' '}
                  <strong>ПУЭ 1.7.131</strong> минимальное сечение силовых алюминиевых кабелей, СИП и PEN-проводника —{' '}
                  <strong>16 мм²</strong> (меньшие сечения Al не рекомендуются).
                </div>
              </div>
            )}

            <div className="callout info">
              <div style={{ fontSize: '0.82rem' }}>
                <strong>Почему на 2,5 мм² Cu ставят АВ ≤ 16 А, хотя длительный ток кабеля 20–27 А?</strong>{' '}
                По <strong>ГОСТ Р 50571.4.43-2012 (п. 433.1)</strong> должны выполняться условия{' '}
                <strong>Ib ≤ In ≤ Iz</strong> и <strong>I₂ ≤ 1,45 × Iz</strong> (для бытовых АВ по{' '}
                <strong>ГОСТ IEC 60898-1-2020</strong> ток I₂ = 1,45 × In, поэтому при 16 А это 23,2 А ≤ 1,45 × 20 = 29 А).
                При прокладке 2–4 силовых кабелей вплотную в пучке или в утеплителе (A2) снижайте допустимый ток на{' '}
                <strong>0,65–0,80</strong> (табл. B.52.17), плюс бытовые розетки по <strong>ГОСТ IEC 60884-1</strong> рассчитаны максимум на 16 А.
              </div>
            </div>

            {!cableRes.ampacityOk && (
              <div className="callout danger">
                <AlertTriangle size={18} className="callout-icon" />
                <div>
                  <strong>Превышен диапазон таблицы (≤ {material === 'cu' ? 25 : 35} мм²):</strong> ток линии ({cableRes.currentA} А) или автомат ({cableRes.recommendedBreakerA} А) выше безопасного предела для {cableRes.recommendedSection} мм² {material === 'cu' ? 'Cu' : 'Al'} (длительно {cableRes.ampacityA} А). Перейдите на 3 фазы, разделите нагрузку или подберите кабель большего сечения по ГОСТ 31996 / ГОСТ Р 50571.5.52.
                </div>
              </div>
            )}

            {!cableRes.dropOk && (
              <div className="callout warn">
                <AlertTriangle size={18} className="callout-icon" />
                <div>Даже на максимальном сечении таблицы ({cableRes.recommendedSection} мм²) падение напряжения превышает {maxDropPct}% — линия слишком длинная для выбранной мощности.</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. WIRE DIAMETER CHECK (GOST vs TU) */}
      {tab === 'diameter' && (
        <div className="calc-grid">
          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>Проверка «честного» сечения жилы (ГОСТ 22483-2021)</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
              <strong>ГОСТ 22483-2021</strong> нормирует не геометрический диаметр, а электрическое сопротивление жилы <strong>R₂₀</strong> при 20 °C (Ом/км).
              Замер голой медной моножилы штангенциркулем (<code className="mono">S = π · d² / 4</code>) сразу отсекает заведомо заниженный «ТУ-фальсификат».
            </p>
            <div className="inspector-fields">
              <div className="field">
                <label>Заявленное сечение на бирке</label>
                <select
                  className="select mono"
                  value={declaredSection}
                  onChange={(e) => {
                    const sec = Number(e.target.value);
                    setDeclaredSection(sec);
                    setMeasuredDiameter(Number(Math.sqrt((4 * sec) / Math.PI).toFixed(2)));
                  }}
                >
                  {[1.5, 2.5, 4, 6, 10, 16].map((s) => (
                    <option key={s} value={s}>
                      {s} мм² (эталон Ø {Math.sqrt((4 * s) / Math.PI).toFixed(2)} мм)
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Замеренный диаметр d (мм)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.5"
                  max="6"
                  className="input mono"
                  value={measuredDiameter}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setMeasuredDiameter(Number.isFinite(v) && v >= 0.5 ? v : 0.5);
                  }}
                />
              </div>
            </div>

            <div style={{ marginTop: 14, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={() => { setDeclaredSection(2.5); setMeasuredDiameter(1.78); }}>Честный ГОСТ 2,5 (Ø 1,78)</button>
              <button type="button" className="btn btn-sm" onClick={() => { setDeclaredSection(2.5); setMeasuredDiameter(1.74); }}>На грани 2,5 (Ø 1,74)</button>
              <button type="button" className="btn btn-sm" onClick={() => { setDeclaredSection(2.5); setMeasuredDiameter(1.52); }}>«ТУ-обман» 2,5 (Ø 1,52)</button>
              <button type="button" className="btn btn-sm" onClick={() => { setDeclaredSection(1.5); setMeasuredDiameter(1.38); }}>Честный ГОСТ 1,5 (Ø 1,38)</button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="result-highlight">
              <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>Фактическое сечение жилы</div>
              <div className="result-big">
                {wireRes.measuredSectionMm2} мм²{' '}
                <span style={{ fontSize: '1.05rem', opacity: 0.82 }}>
                  ({wireRes.deviationPct >= 0 ? '+' : ''}{wireRes.deviationPct}%)
                </span>
              </div>
              <div className="result-kpi-grid">
                <div className="result-kpi">
                  <div className="result-kpi-label">Заявлено по бирке</div>
                  <div className="result-kpi-value">{wireRes.declaredSectionMm2} мм²</div>
                </div>
                <div className="result-kpi">
                  <div className="result-kpi-label">Безопасный автомат</div>
                  <div className="result-kpi-value">≤ {wireRes.maxSafeBreakerA} А</div>
                </div>
                <div className="result-kpi">
                  <div className="result-kpi-label">Расчётное R₂₀ (чистая Cu)</div>
                  <div className="result-kpi-value">≈ {wireRes.estimatedR20OhmKm} Ом/км</div>
                </div>
                <div className="result-kpi">
                  <div className="result-kpi-label">Норма ГОСТ 22483-2021</div>
                  <div className="result-kpi-value">
                    {wireRes.gostMaxR20OhmKm !== null ? `≤ ${wireRes.gostMaxR20OhmKm} Ом/км` : '—'}
                  </div>
                </div>
              </div>
            </div>

            <div className={`callout ${wireRes.verdict === 'gost' ? 'ok' : wireRes.verdict === 'borderline' ? 'warn' : 'danger'}`}>
              {wireRes.verdict === 'gost' ? <CheckCircle2 size={18} className="callout-icon" /> : <AlertTriangle size={18} className="callout-icon" />}
              <div>{wireRes.verdictText}</div>
            </div>
          </div>
        </div>
      )}

      {/* 3. RCD PROTECTION CHECK */}
      {tab === 'rcd' && (
        <div className="calc-grid">
          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>Калькулятор защиты УЗО (1Ф / 3Ф по фазам)</h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
              УЗО не имеет защиты от сверхтока — оно должно быть защищено либо вводным автоматом, либо суммой нижестоящих автоматов (для 4P УЗО — отдельно по каждой фазе!).
            </p>
            <div className="inspector-fields">
              <div className="field">
                <label>Тип УЗО (полюсов)</label>
                <select className="select" value={rcdPolesMode} onChange={(e) => setRcdPolesMode(e.target.value as '2P' | '4P')}>
                  <option value="2P">2P (1 фаза)</option>
                  <option value="4P">4P (3 фазы, пофазно)</option>
                </select>
              </div>
              <div className="field">
                <label>Вводной автомат (А)</label>
                <select className="select mono" value={rcdIncomerA} onChange={(e) => setRcdIncomerA(Number(e.target.value))}>
                  {[16, 20, 25, 32, 40, 50, 63].map((v) => <option key={v} value={v}>{v} А</option>)}
                </select>
              </div>
              <div className="field">
                <label>Номинал УЗО (А)</label>
                <select className="select mono" value={rcdNominalA} onChange={(e) => setRcdNominalA(Number(e.target.value))}>
                  {[16, 25, 40, 63, 80].map((v) => <option key={v} value={v}>{v} А</option>)}
                </select>
              </div>
              <div className="field">
                <label>Ток утечки УЗО</label>
                <select className="select mono" value={rcdLeakageMa} onChange={(e) => setRcdLeakageMa(Number(e.target.value) as 10 | 30 | 100 | 300)}>
                  <option value={10}>10 мА (влажные)</option>
                  <option value={30}>30 мА (жильё)</option>
                  <option value={100}>100 мА (S)</option>
                  <option value={300}>300 мА (S)</option>
                </select>
              </div>
              <div className="field full">
                <label>Автоматы после УЗО (через запятую)</label>
                <input className="input mono" value={rcdBreakersText} onChange={(e) => setRcdBreakersText(e.target.value)} placeholder="10, 16, 16, 16" />
                {rcdPolesMode === '4P' && (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>Тип автоматов под 4P УЗО:</span>
                    <button
                      type="button"
                      className={`pill-btn ${rcd4pBranchMode === '1P' ? 'active' : ''}`}
                      onClick={() => setRcd4pBranchMode('1P')}
                    >
                      1P (по очереди L1/L2/L3)
                    </button>
                    <button
                      type="button"
                      className={`pill-btn ${rcd4pBranchMode === '3P' ? 'active' : ''}`}
                      onClick={() => setRcd4pBranchMode('3P')}
                    >
                      3P (на все 3 фазы сразу)
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="result-highlight">
              <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>Результат проверки защиты УЗО ({rcdPolesMode})</div>
              <div className="result-big">{rcdRes.isProtected ? 'УЗО ЗАЩИЩЕНО ✓' : 'УЗО НЕ ЗАЩИЩЕНО ✕'}</div>
              <div className="result-kpi-grid">
                <div className="result-kpi">
                  <div className="result-kpi-label">{rcdPolesMode === '4P' ? 'Макс. сумма на 1 фазе' : 'Сумма нижестоящих АВ'}</div>
                  <div className="result-kpi-value">{rcdRes.sumDownstreamA} А ({parsedBreakers.length} шт.)</div>
                </div>
                <div className="result-kpi">
                  <div className="result-kpi-label">Мин. номинал УЗО</div>
                  <div className="result-kpi-value">≥ {rcdRes.minRecommendedRcdA} А</div>
                </div>
              </div>
            </div>

            <div className={`callout ${rcdRes.isProtected ? 'ok' : 'danger'}`}>
              {rcdRes.isProtected ? <CheckCircle2 size={18} className="callout-icon" /> : <AlertTriangle size={18} className="callout-icon" />}
              <div>{rcdRes.explanation}</div>
            </div>

            {rcdRes.leakageWarning && (
              <div className="callout warn">
                <AlertTriangle size={18} className="callout-icon" />
                <div>{rcdRes.leakageWarning}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. VOLTAGE RELAY SETTINGS */}
      {tab === 'relay' && (
        <div className="calc-grid">
          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>Подбор уставок реле напряжения (ГОСТ 230 В)</h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
              По ГОСТ 29322-2014 номинал сети — <strong>230 В ±10% (207–253 В)</strong>. Подберите оптимальные пороги для вашего
              РН-263Т, RBUZ/ZUBR D2 или УЗМ-51М без ложных срабатываний.
            </p>
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="field">
                <label>Качество вашей электросети</label>
                <select className="select" value={gridQuality} onChange={(e) => setGridQuality(e.target.value as 'new' | 'typical' | 'weak')}>
                  <option value="new">Новая городская / стабильная ТП (220–242 В)</option>
                  <option value="typical">Обычная квартира или коттеджный посёлок</option>
                  <option value="weak">Слабый стояк / СНТ / деревня с просадками до 185–195 В</option>
                </select>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: '0.88rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={hasCompressor} onChange={(e) => setHasCompressor(e.target.checked)} />
                На этой фазе есть холодильник, морозильник или кондиционер (компрессор)
              </label>
            </div>
          </div>

          <div className="result-highlight">
            <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>Рекомендуемые настройки реле</div>
            <div className="result-big">{relayRec.uMin} В … {relayRec.uMax} В</div>
            <div style={{ fontSize: '0.84rem', opacity: 0.88 }}>{relayRec.note}</div>
            <div className="result-kpi-grid">
              <div className="result-kpi">
                <div className="result-kpi-label">Задержка повторного вкл.</div>
                <div className="result-kpi-value">{relayRec.reconnectSec}</div>
              </div>
              <div className="result-kpi">
                <div className="result-kpi-label">Откл. по верху / низу</div>
                <div className="result-kpi-value">{relayRec.offHighSec} / {relayRec.offLowSec}</div>
              </div>
            </div>
            <div style={{ marginTop: 10, fontSize: '0.8rem', opacity: 0.85 }}>{relayRec.reconnectHint}</div>
          </div>
        </div>
      )}

      {/* 5. EARTHING KETTLE CHECK */}
      {tab === 'earthing' && (
        <div className="calc-grid">
          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 10 }}>Бытовая оценка контура заземления («чайник»)</h2>
            <div className="callout warn" style={{ marginBottom: 10 }}>
              <AlertTriangle size={18} className="callout-icon" />
              <div style={{ fontSize: '0.84rem' }}>
                <strong>Важная оговорка:</strong> метод с чайником — это очень грубая бытовая оценка «есть контакт / совсем плохо» (погрешность до ±50% из-за просадки трансформатора и длины линии). Для официального протокола и точной цифры нужен поверенный измеритель сопротивления заземления (ИС-10, MZC-300 и аналоги).
              </div>
            </div>
            <div className="callout danger" style={{ marginBottom: 14 }}>
              <AlertTriangle size={18} className="callout-icon" />
              <div style={{ fontSize: '0.84rem' }}>
                <strong>Строго по ТБ:</strong> на время замера <strong>отсоедините контур от домашней шины PE</strong> (иначе фаза окажется на корпусах приборов!). Тестовую фазу L берите <strong>через АВ 10–16 А ДО УЗО</strong> (иначе УЗО выбьет мгновенно). Не подпускайте людей к штырям; <strong>в многоквартирном доме опыт запрещён!</strong>
              </div>
            </div>
            <div className="inspector-fields">
              <div className="field full">
                <label>Мощность тестовой нагрузки (чайник / обогреватель, Вт)</label>
                <input
                  type="number"
                  step="100"
                  min="500"
                  max="4000"
                  className="input mono"
                  value={kettlePowerW}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setKettlePowerW(Number.isFinite(v) && v >= 100 ? v : 100);
                  }}
                />
              </div>
              <div className="field">
                <label>Напряжение на нагрузке L – N (В)</label>
                <input
                  type="number"
                  min="150"
                  max="260"
                  className="input mono"
                  value={voltageLN}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVoltageLN(Number.isFinite(v) && v >= 50 ? v : 230);
                  }}
                />
              </div>
              <div className="field">
                <label>Напряжение на нагрузке L – PE (В)</label>
                <input
                  type="number"
                  min="1"
                  max="260"
                  className="input mono"
                  value={voltageLPE}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVoltageLPE(Number.isFinite(v) && v >= 1 ? v : 1);
                  }}
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="result-highlight">
              <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>Ориентировочное сопротивление контура Rз</div>
              <div className="result-big">
                {earthingRes.measurementInvalid ? 'Ошибка замера' : `≈ ${earthingRes.estimatedResistanceOhm} Ом`}
              </div>
              <div className="result-kpi-grid">
                <div className="result-kpi">
                  <div className="result-kpi-label">Просадка ΔU (L-N vs L-PE)</div>
                  <div className="result-kpi-value">{earthingRes.deltaVoltageV} В</div>
                </div>
                <div className="result-kpi">
                  <div className="result-kpi-label">Ток через контур</div>
                  <div className="result-kpi-value">{earthingRes.loadCurrentA} А</div>
                </div>
              </div>
            </div>

            <div className={`callout ${earthingRes.measurementInvalid ? 'danger' : earthingRes.status === 'good' ? 'ok' : earthingRes.status === 'acceptable_tt' ? 'warn' : 'danger'}`}>
              {!earthingRes.measurementInvalid && earthingRes.status === 'good' ? <CheckCircle2 size={18} className="callout-icon" /> : <AlertTriangle size={18} className="callout-icon" />}
              <div>{earthingRes.verdict}</div>
            </div>
          </div>
        </div>
      )}

      {/* 6-11. ADVANCED CALCULATORS */}
      {isAdvancedTab && <AdvancedCalculators active={tab as AdvancedCalcKey} />}
    </div>
  );
}
