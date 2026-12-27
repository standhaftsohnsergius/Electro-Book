import { useMemo, useState } from 'react';
import { AlertTriangle, Calculator, CheckCircle2, Gauge, Ruler, ShieldCheck, Zap } from 'lucide-react';
import {
  calculateCableAndBreaker,
  checkWireDiameter,
  estimateEarthingByKettle,
  evaluateRcdProtection,
} from '../lib/electricalCalc';

type CalcTab = 'cable' | 'diameter' | 'rcd' | 'relay' | 'earthing';

export function Calculators() {
  const [tab, setTab] = useState<CalcTab>('cable');

  // 1. Cable & voltage drop state
  const [powerKw, setPowerKw] = useState(3.5);
  const [phases, setPhases] = useState<1 | 3>(1);
  const [material, setMaterial] = useState<'cu' | 'al'>('cu');
  const [lengthM, setLengthM] = useState(25);
  const [cosPhi, setCosPhi] = useState(0.95);
  const [maxDropPct, setMaxDropPct] = useState(5);
  const [mounting, setMounting] = useState<'concealed' | 'open'>('concealed');

  // 2. Wire diameter check state
  const [declaredSection, setDeclaredSection] = useState(2.5);
  const [measuredDiameter, setMeasuredDiameter] = useState(1.74);

  // 3. RCD protection state
  const [rcdIncomerA, setRcdIncomerA] = useState(25);
  const [rcdNominalA, setRcdNominalA] = useState(40);
  const [rcdLeakageMa, setRcdLeakageMa] = useState<10 | 30 | 100 | 300>(30);
  const [rcdBreakersText, setRcdBreakersText] = useState('10, 16, 16, 16');

  // 4. Voltage relay presets state
  const [gridQuality, setGridQuality] = useState<'new' | 'typical' | 'weak'>('typical');
  const [hasCompressor, setHasCompressor] = useState(true);

  // 5. Earthing kettle test state
  const [kettlePowerW, setKettlePowerW] = useState(2000);
  const [voltageLN, setVoltageLN] = useState(228);
  const [voltageLPE, setVoltageLPE] = useState(218);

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
    () => evaluateRcdProtection(rcdIncomerA, rcdNominalA, parsedBreakers, rcdLeakageMa),
    [rcdIncomerA, rcdNominalA, parsedBreakers, rcdLeakageMa],
  );

  const earthingRes = useMemo(
    () => estimateEarthingByKettle(kettlePowerW, voltageLN, voltageLPE),
    [kettlePowerW, voltageLN, voltageLPE],
  );

  const relayRec = useMemo(() => {
    const base =
      gridQuality === 'new'
        ? { uMin: 195, uMax: 252, offHighSec: '0,04–0,1 с', offLowSec: '1–5 с', note: 'Стабильная городская или новая сеть (ГОСТ 230 В ±10% = 207–253 В).' }
        : gridQuality === 'typical'
          ? { uMin: 190, uMax: 255, offHighSec: '0,04–0,1 с', offLowSec: '2–5 с', note: 'Оптимальный универсальный баланс: не ловит ложных отключений и спасает от обрыва нуля.' }
          : { uMin: 175, uMax: 258, offHighSec: '0,04–0,1 с', offLowSec: '5–10 с', note: 'Для слабого сельского стояка с просадками до 185–195 В (если просадки глубже — нужен стабилизатор на критичную технику).' };

    return {
      ...base,
      reconnectSec: hasCompressor ? '180–300 с (3–5 мин)' : '10–15 с',
      reconnectHint: hasCompressor
        ? 'Обязательная пауза для выравнивания давления в компрессоре холодильника / кондиционера.'
        : 'Для освещения и электроники без компрессоров достаточно короткой задержки.',
    };
  }, [gridQuality, hasCompressor]);

  return (
    <div>
      <section className="page-hero">
        <div>
          <h1>Инженерные калькуляторы электрика</h1>
          <p>
            Быстрые проверенные расчёты прямо на объекте или при проектировании: сечение кабеля и падение напряжения,
            проверка жилы штангенциркулем (ГОСТ vs ТУ), правила защиты УЗО, уставки реле напряжения и оценка заземления.
          </p>
        </div>
        <div className="hero-metrics">
          <div className="metric-chip">
            <div className="metric-chip-val">5 расчётов</div>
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
          <Calculator size={15} />
          Кабель, АВ и падение ΔU
        </button>
        <button type="button" className={`pill-btn ${tab === 'diameter' ? 'active' : ''}`} onClick={() => setTab('diameter')}>
          <Ruler size={15} />
          Диаметр ↔ Сечение (ГОСТ/ТУ)
        </button>
        <button type="button" className={`pill-btn ${tab === 'rcd' ? 'active' : ''}`} onClick={() => setTab('rcd')}>
          <ShieldCheck size={15} />
          Проверка правила УЗО
        </button>
        <button type="button" className={`pill-btn ${tab === 'relay' ? 'active' : ''}`} onClick={() => setTab('relay')}>
          <Gauge size={15} />
          Уставки реле напряжения
        </button>
        <button type="button" className={`pill-btn ${tab === 'earthing' ? 'active' : ''}`} onClick={() => setTab('earthing')}>
          <Zap size={15} />
          Оценка контура («чайник»)
        </button>
      </div>

      {/* 1. CABLE & VOLTAGE DROP */}
      {tab === 'cable' && (
        <div className="calc-grid">
          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 14 }}>Исходные данные линии</h2>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
              {[
                { label: 'Розетки 3,5 кВт (25 м)', p: 3.5, ph: 1 as const, l: 25, drop: 5 },
                { label: 'Свет 0,6 кВт (30 м)', p: 0.6, ph: 1 as const, l: 30, drop: 3 },
                { label: 'Варочная 7,2 кВт (15 м)', p: 7.2, ph: 1 as const, l: 15, drop: 5 },
                { label: 'Ввод в дом 15 кВт 3Ф (40 м)', p: 15, ph: 3 as const, l: 40, drop: 5 },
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
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="inspector-fields">
              <div className="field">
                <label>Мощность нагрузки (кВт)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="50"
                  className="input mono"
                  value={powerKw}
                  onChange={(e) => setPowerKw(Number(e.target.value) || 0.1)}
                />
              </div>
              <div className="field">
                <label>Сеть</label>
                <select className="select" value={phases} onChange={(e) => setPhases(Number(e.target.value) as 1 | 3)}>
                  <option value={1}>1 фаза (230 В)</option>
                  <option value={3}>3 фазы (400 В)</option>
                </select>
              </div>
              <div className="field">
                <label>Материал жилы</label>
                <select className="select" value={material} onChange={(e) => setMaterial(e.target.value as 'cu' | 'al')}>
                  <option value="cu">Медь (Cu, ВВГнг-LS)</option>
                  <option value="al">Алюминий (Al, СИП/АВБШв)</option>
                </select>
              </div>
              <div className="field">
                <label>Длина кабеля в один конец (м)</label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  className="input mono"
                  value={lengthM}
                  onChange={(e) => setLengthM(Number(e.target.value) || 1)}
                />
              </div>
              <div className="field">
                <label>Способ прокладки</label>
                <select
                  className="select"
                  value={mounting}
                  onChange={(e) => setMounting(e.target.value as 'concealed' | 'open')}
                >
                  <option value="concealed">Скрыто / в гофре / пучке</option>
                  <option value="open">Открыто на воздухе</option>
                </select>
              </div>
              <div className="field">
                <label>Допустимое падение ΔU</label>
                <select
                  className="select mono"
                  value={maxDropPct}
                  onChange={(e) => setMaxDropPct(Number(e.target.value))}
                >
                  <option value={3}>≤ 3% (освещение)</option>
                  <option value={5}>≤ 5% (розетки / силовые)</option>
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
                  onChange={(e) => setCosPhi(Number(e.target.value))}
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
                  ? `Сечение увеличено с ${cableRes.minSectionByCurrent} до ${cableRes.recommendedSection} мм² из-за длины трассы (${lengthM} м), чтобы уложиться в ΔU ≤ ${maxDropPct}%.`
                  : `Запаса сечения ${cableRes.recommendedSection} мм² достаточно и по току, и по падению напряжения.`}
              </div>

              <div className="result-kpi-grid">
                <div className="result-kpi">
                  <div className="result-kpi-label">Расчётный ток</div>
                  <div className="result-kpi-value">{cableRes.currentA} А</div>
                </div>
                <div className="result-kpi">
                  <div className="result-kpi-label">Падение напряжения ΔU</div>
                  <div className="result-kpi-value">
                    {cableRes.voltageDropV} В ({cableRes.voltageDropPct}%)
                  </div>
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

            {!cableRes.dropOk && (
              <div className="callout warn">
                <AlertTriangle size={18} className="callout-icon" />
                <div>
                  Даже на 25 мм² падение напряжения превышает {maxDropPct}% — линия слишком длинная для выбранной мощности.
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. WIRE DIAMETER CHECK (GOST vs TU) */}
      {tab === 'diameter' && (
        <div className="calc-grid">
          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>Проверка «честного» сечения жилы</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
              Замерьте диаметр голой медной моножилы штангенциркулем или микрометром — формула{' '}
              <code className="mono">S = π · d² / 4</code> сразу покажет, не продали ли вам заниженный «ТУ-кабель».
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
                  onChange={(e) => setMeasuredDiameter(Number(e.target.value) || 0.5)}
                />
              </div>
            </div>

            <div style={{ marginTop: 14, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={() => { setDeclaredSection(2.5); setMeasuredDiameter(1.78); }}>
                Честный ГОСТ 2,5 (Ø 1,78)
              </button>
              <button type="button" className="btn btn-sm" onClick={() => { setDeclaredSection(2.5); setMeasuredDiameter(1.52); }}>
                «ТУ-обман» 2,5 (Ø 1,52)
              </button>
              <button type="button" className="btn btn-sm" onClick={() => { setDeclaredSection(1.5); setMeasuredDiameter(1.38); }}>
                Честный ГОСТ 1,5 (Ø 1,38)
              </button>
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
              </div>
            </div>

            <div className={`callout ${wireRes.verdict === 'gost' ? 'ok' : wireRes.verdict === 'borderline' ? 'warn' : 'danger'}`}>
              {wireRes.verdict === 'gost' ? (
                <CheckCircle2 size={18} className="callout-icon" />
              ) : (
                <AlertTriangle size={18} className="callout-icon" />
              )}
              <div>{wireRes.verdictText}</div>
            </div>
          </div>
        </div>
      )}

      {/* 3. RCD PROTECTION CHECK */}
      {tab === 'rcd' && (
        <div className="calc-grid">
          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>Калькулятор защиты УЗО (3 правила)</h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
              УЗО не имеет защиты от сверхтока — оно должно быть защищено либо вводным автоматом (≤ номинала УЗО),
              либо суммой нижестоящих автоматов (≤ номинала УЗО).
            </p>
            <div className="inspector-fields">
              <div className="field">
                <label>Вводной автомат (А)</label>
                <select className="select mono" value={rcdIncomerA} onChange={(e) => setRcdIncomerA(Number(e.target.value))}>
                  {[16, 20, 25, 32, 40, 50, 63].map((v) => (
                    <option key={v} value={v}>{v} А</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Номинал УЗО (А)</label>
                <select className="select mono" value={rcdNominalA} onChange={(e) => setRcdNominalA(Number(e.target.value))}>
                  {[16, 25, 40, 63, 80].map((v) => (
                    <option key={v} value={v}>{v} А</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Ток утечки УЗО</label>
                <select
                  className="select mono"
                  value={rcdLeakageMa}
                  onChange={(e) => setRcdLeakageMa(Number(e.target.value) as 10 | 30 | 100 | 300)}
                >
                  <option value={10}>10 мА (влажные)</option>
                  <option value={30}>30 мА (жильё)</option>
                  <option value={100}>100 мА (S)</option>
                  <option value={300}>300 мА (S)</option>
                </select>
              </div>
              <div className="field">
                <label>Автоматы после УЗО (через запятую)</label>
                <input
                  className="input mono"
                  value={rcdBreakersText}
                  onChange={(e) => setRcdBreakersText(e.target.value)}
                  placeholder="10, 16, 16, 16"
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="result-highlight">
              <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>Результат проверки защиты УЗО</div>
              <div className="result-big">
                {rcdRes.isProtected ? 'УЗО ЗАЩИЩЕНО ✓' : 'УЗО НЕ ЗАЩИЩЕНО ✕'}
              </div>
              <div className="result-kpi-grid">
                <div className="result-kpi">
                  <div className="result-kpi-label">Сумма нижестоящих АВ</div>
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
                <select
                  className="select"
                  value={gridQuality}
                  onChange={(e) => setGridQuality(e.target.value as 'new' | 'typical' | 'weak')}
                >
                  <option value="new">Новая городская / стабильная ТП (220–242 В)</option>
                  <option value="typical">Обычная квартира или коттеджный посёлок</option>
                  <option value="weak">Слабый стояк / СНТ / деревня с просадками до 185–195 В</option>
                </select>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: '0.88rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={hasCompressor}
                  onChange={(e) => setHasCompressor(e.target.checked)}
                />
                На этой фазе есть холодильник, морозильник или кондиционер (компрессор)
              </label>
            </div>
          </div>

          <div className="result-highlight">
            <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>Рекомендуемые настройки реле</div>
            <div className="result-big">
              {relayRec.uMin} В … {relayRec.uMax} В
            </div>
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
            <div className="callout danger" style={{ marginBottom: 14 }}>
              <AlertTriangle size={18} className="callout-icon" />
              <div>
                <strong>Строго по ТБ:</strong> на время замера отсоедините контур от домашней шины PE (чтобы не подать потенциал
                на корпуса бытовых приборов!), не подпускайте никого к штырям заземления и измеряйте изолированными щупами.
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
                  onChange={(e) => setKettlePowerW(Number(e.target.value) || 1000)}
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
                  onChange={(e) => setVoltageLN(Number(e.target.value) || 220)}
                />
              </div>
              <div className="field">
                <label>Напряжение на нагрузке L – PE (В)</label>
                <input
                  type="number"
                  min="30"
                  max="260"
                  className="input mono"
                  value={voltageLPE}
                  onChange={(e) => setVoltageLPE(Number(e.target.value) || 100)}
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="result-highlight">
              <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>Ориентировочное сопротивление контура Rз</div>
              <div className="result-big">≈ {earthingRes.estimatedResistanceOhm} Ом</div>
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

            <div className={`callout ${earthingRes.status === 'good' ? 'ok' : earthingRes.status === 'acceptable_tt' ? 'warn' : 'danger'}`}>
              {earthingRes.status === 'good' ? <CheckCircle2 size={18} className="callout-icon" /> : <AlertTriangle size={18} className="callout-icon" />}
              <div>{earthingRes.verdict}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
