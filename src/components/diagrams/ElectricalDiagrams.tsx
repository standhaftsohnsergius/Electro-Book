import { useState } from 'react';
import type { EarthingSystem } from '../../types/electrical';

const SIM_STEPS = [
  { label: '5 мА', ma: 5, scenario: 'Естественная фоновая утечка исправного кабеля и техники', kind: 'leakage' as const },
  { label: '10 мА', ma: 10, scenario: 'Утечка во влажной зоне (ванная, тёплый пол, бойлер)', kind: 'leakage' as const },
  { label: '30 мА', ma: 30, scenario: 'Опасная утечка через тело человека (предел жилой защиты)', kind: 'leakage' as const },
  { label: '50 мА', ma: 50, scenario: 'Опасный ток! Выше порога неотпускания (10–15 мА) и близко к фибрилляции (50–80 мА)', kind: 'leakage' as const },
  { label: '80 мА', ma: 80, scenario: 'Смертельно опасный ток (фибрилляция сердца)! Автомат его не видит', kind: 'leakage' as const },
  { label: '1 А (1000 мА)', ma: 1000, scenario: 'Крупная утечка / пробой изоляции на корпус (автомат 16А молчит!)', kind: 'leakage' as const },
  { label: '16 А', ma: 16000, scenario: 'Номинальная рабочая нагрузка линии 2,5 мм² (~3,6 кВт)', kind: 'load' as const },
  { label: '24 А', ma: 24000, scenario: 'Перегрузка (1,5×In): сработает тепловой расцепитель автомата через минуты', kind: 'overload' as const },
  { label: '64 А', ma: 64000, scenario: 'Слабое КЗ (4×In): B16 уже в зоне мгновенной отсечки 3–5×In (вероятно сработает мгновенно, гарантия ≥80 А), C16 ждёт тепловой!', kind: 'short' as const },
  { label: '160 А', ma: 160000, scenario: 'Короткое замыкание (10×In): мгновенно сработают и B16, и C16', kind: 'short' as const },
];

export function CurrentProtectionSimulator() {
  const [stepIndex, setStepIndex] = useState(4);
  const step = SIM_STEPS[stepIndex];

  const rcd10Trips = step.kind === 'leakage' && step.ma >= 10;
  const rcd30Trips = step.kind === 'leakage' && step.ma >= 30;
  const mcbBTripsInstant = step.ma >= 80000;
  const mcbBTripsThermal = step.ma >= 23200 && step.ma < 80000;
  const mcbCTripsInstant = step.ma >= 160000;
  const mcbCTripsThermal = step.ma >= 23200 && step.ma < 160000;

  const statusFill = (tripped: boolean, thermal = false) => {
    if (tripped) return '#1d8a4b';
    if (thermal) return '#d97706';
    return '#cbd5e1';
  };

  const rcdIdleLabel =
    step.kind === 'load'
      ? 'Держит (I(L)=I(N))'
      : step.kind === 'overload'
        ? 'НЕ ВИДИТ ПЕРЕГРУЗ'
        : step.kind === 'short'
          ? 'НЕ РЕАГИРУЕТ НА КЗ'
          : 'Держит';

  return (
    <div className="diagram-panel">
      <div className="card-header">
        <div>
          <h3 className="card-title">Интерактивный симулятор: что и при каком токе сработает</h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
            Двигайте ползунок от утечки 5 мА до КЗ 160 А — видно, почему УЗО и автомат не заменяют, а дополняют друг друга.
          </p>
        </div>
        <span className="badge badge-copper mono">{step.label}</span>
      </div>

      <div style={{ marginBottom: 12 }}>
        <input
          type="range"
          min={0}
          max={SIM_STEPS.length - 1}
          value={stepIndex}
          onChange={(e) => setStepIndex(Number(e.target.value))}
          className="sim-slider"
          aria-label="Выбор величины тока в симуляторе"
        />
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${SIM_STEPS.length}, 1fr)`,
            fontSize: '0.68rem',
            color: 'var(--ink-muted)',
            marginTop: 4,
            textAlign: 'center',
          }}
          className="mono"
        >
          <span>5 мА</span>
          <span>10</span>
          <span>30</span>
          <span>50</span>
          <span>80</span>
          <span>1 А</span>
          <span>16 А</span>
          <span>24 А</span>
          <span>64 А</span>
          <span>160 А</span>
        </div>
      </div>

      <div
        className={`callout ${
          step.ma >= 50 && step.kind === 'leakage'
            ? 'danger'
            : step.kind === 'short' || step.kind === 'overload'
              ? 'warn'
              : 'info'
        }`}
        style={{ marginBottom: 14 }}
      >
        <div>
          <strong className="mono">{step.label}</strong> — {step.scenario}
        </div>
      </div>

      <div className="diagram-svg-wrap">
        <svg viewBox="0 0 760 190" role="img" aria-label="Схема реакции аппаратов защиты на ток">
          <rect x="0" y="0" width="760" height="190" fill="transparent" />
          {[
            {
              x: 16,
              title: 'УЗО 10 мА',
              sub: 'Санузел / мокрые зоны',
              state: rcd10Trips ? (step.ma >= 50 ? 'ОТКЛЮЧИТ (≤0,04 с)' : 'ОТКЛЮЧИТ (≤0,3 с)*') : rcdIdleLabel,
              color: statusFill(rcd10Trips),
            },
            {
              x: 202,
              title: 'УЗО 30 мА',
              sub: 'Защита человека (макс.)',
              state: rcd30Trips ? (step.ma >= 150 ? 'ОТКЛЮЧИТ (≤0,04 с)' : 'ОТКЛЮЧИТ (≤0,3 с)*') : rcdIdleLabel,
              color: statusFill(rcd30Trips),
            },
            {
              x: 388,
              title: 'Автомат B16',
              sub: 'Гарант. отсечка ≥80 А (5×In)',
              state: mcbBTripsInstant
                ? 'МГНОВЕННО (0,01 с)'
                : step.ma >= 48000
                  ? 'ВЕРОЯТНО (3–5×In)'
                  : mcbBTripsThermal
                    ? 'ТЕПЛОВОЙ (минуты)'
                    : 'НЕ СРАБОТАЕТ',
              color: statusFill(mcbBTripsInstant, step.ma >= 48000 || mcbBTripsThermal),
            },
            {
              x: 574,
              title: 'Автомат C16',
              sub: 'Гарант. отсечка ≥160 А (10×In)',
              state: mcbCTripsInstant
                ? 'МГНОВЕННО (0,01 с)'
                : step.ma >= 80000
                  ? 'ВЕРОЯТНО (5–10×In)'
                  : mcbCTripsThermal
                    ? 'ТЕПЛОВОЙ (минуты)'
                    : 'НЕ СРАБОТАЕТ',
              color: statusFill(mcbCTripsInstant, step.ma >= 80000 || mcbCTripsThermal),
            },
          ].map((box) => (
            <g key={box.title} transform={`translate(${box.x}, 18)`}>
              <rect
                width="170"
                height="154"
                rx="12"
                fill="#ffffff"
                stroke={box.color === '#cbd5e1' ? '#cbd5e1' : box.color}
                strokeWidth="2.5"
              />
              <rect x="12" y="12" width="146" height="28" rx="6" fill="#1e2d3d" />
              <text x="85" y="31" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {box.title}
              </text>
              <text x="85" y="60" textAnchor="middle" fill="#52606d" fontSize="10.5" fontFamily="Manrope, sans-serif">
                {box.sub}
              </text>
              <rect x="14" y="84" width="142" height="46" rx="8" fill={box.color} opacity={box.color === '#cbd5e1' ? 0.45 : 0.16} />
              <text
                x="85"
                y="112"
                textAnchor="middle"
                fill={box.color === '#cbd5e1' ? '#475569' : box.color}
                fontSize="11"
                fontWeight="800"
                fontFamily="JetBrains Mono, monospace"
              >
                {box.state}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <p style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', marginTop: 6 }}>
        *По ГОСТ IEC 61008-1 макс. время отключения УЗО при 1×IΔn — ≤ 0,3 с, при 5×IΔn — ≤ 0,04 с (на практике электромеханика срабатывает за ~20–35 мс).
      </p>
    </div>
  );
}

export function EarthingSystemDiagram() {
  const [system, setSystem] = useState<Exclude<EarthingSystem, 'TN-S'>>('TN-C-S');

  return (
    <div className="diagram-panel">
      <div className="card-header">
        <div>
          <h3 className="card-title">Сравнение схем заземления: TN-C-S vs TT</h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
            Переключите схему, чтобы увидеть разницу в подключении нуля, шины PE и требованиях к рубильнику и УЗО.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className={`pill-btn ${system === 'TN-C-S' ? 'active' : ''}`}
            onClick={() => setSystem('TN-C-S')}
          >
            TN-C-S (деление PEN)
          </button>
          <button
            type="button"
            className={`pill-btn ${system === 'TT' ? 'active' : ''}`}
            onClick={() => setSystem('TT')}
          >
            TT (независимый контур)
          </button>
        </div>
      </div>

      <div className="diagram-svg-wrap" style={{ marginBottom: 14 }}>
        {system === 'TN-C-S' ? (
          <svg viewBox="0 0 820 265" role="img" aria-label="Схема заземления TN-C-S">
            <rect x="0" y="0" width="820" height="265" fill="transparent" />
            {/* Source */}
            <rect x="16" y="24" width="126" height="118" rx="10" fill="#fff" stroke="#1e2d3d" strokeWidth="2" />
            <text x="79" y="50" textAnchor="middle" fontSize="12" fontWeight="800" fill="#1e2d3d">ТП / Опора ВЛ</text>
            <text x="79" y="72" textAnchor="middle" fontSize="10.5" fill="#52606d">СИП-4 (≥16 мм² Al)</text>
            <text x="79" y="96" textAnchor="middle" fontSize="11" fontWeight="700" fill="#8d4b18">L1, L2, L3</text>
            <text x="79" y="122" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1b65b8">PEN (совмещён)</text>

            {/* Lines to PEN split */}
            <line x1="142" y1="92" x2="412" y2="92" stroke="#8d4b18" strokeWidth="3.5" />
            <line x1="142" y1="118" x2="225" y2="118" stroke="#1d8a4b" strokeWidth="4" strokeDasharray="8 4" />
            <text x="182" y="109" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1d8a4b">PEN</text>

            {/* PEN Split Busbar */}
            <rect x="225" y="102" width="110" height="72" rx="8" fill="#ecfdf5" stroke="#1d8a4b" strokeWidth="2.5" />
            <text x="280" y="122" textAnchor="middle" fontSize="11" fontWeight="800" fill="#166534">Деление PEN</text>
            <text x="280" y="139" textAnchor="middle" fontSize="9.5" fill="#166534">СТРОГО ДО</text>
            <text x="280" y="153" textAnchor="middle" fontSize="9.5" fill="#166534">рубильника и УЗО</text>

            {/* Re-earthing ground symbol */}
            <line x1="280" y1="174" x2="280" y2="218" stroke="#1d8a4b" strokeWidth="3" />
            <line x1="256" y1="218" x2="304" y2="218" stroke="#1d8a4b" strokeWidth="3" />
            <line x1="264" y1="226" x2="296" y2="226" stroke="#1d8a4b" strokeWidth="2.5" />
            <line x1="272" y1="234" x2="288" y2="234" stroke="#1d8a4b" strokeWidth="2" />
            <text x="280" y="253" textAnchor="middle" fontSize="10" fontWeight="700" fill="#166534">Повторное заземление</text>

            {/* Split N and PE */}
            <line x1="335" y1="118" x2="412" y2="118" stroke="#1b65b8" strokeWidth="3" />
            <text x="372" y="110" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1b65b8">N</text>
            <line x1="335" y1="158" x2="670" y2="158" stroke="#1d8a4b" strokeWidth="3.5" />
            <text x="505" y="150" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1d8a4b">PE (не рвётся нигде!)</text>

            {/* Load switch + RCD */}
            <rect x="412" y="64" width="118" height="74" rx="9" fill="#fff" stroke="#1e2d3d" strokeWidth="2" />
            <text x="471" y="92" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e2d3d">Рубильник</text>
            <text x="471" y="110" textAnchor="middle" fontSize="10" fill="#52606d">3P или 4P (N)</text>
            <text x="471" y="126" textAnchor="middle" fontSize="9.5" fill="#c66b2b">+ РН + УЗО 30 мА</text>

            <line x1="530" y1="92" x2="670" y2="92" stroke="#8d4b18" strokeWidth="3" />
            <line x1="530" y1="118" x2="670" y2="118" stroke="#1b65b8" strokeWidth="3" />

            {/* House load */}
            <rect x="670" y="64" width="132" height="114" rx="10" fill="#fff" stroke="#1e2d3d" strokeWidth="2" />
            <text x="736" y="92" textAnchor="middle" fontSize="12" fontWeight="800" fill="#1e2d3d">Щит дома</text>
            <text x="736" y="114" textAnchor="middle" fontSize="10" fill="#8d4b18">L1/L2/L3 → автоматы</text>
            <text x="736" y="134" textAnchor="middle" fontSize="10" fill="#1b65b8">N → шины УЗО</text>
            <text x="736" y="156" textAnchor="middle" fontSize="10" fill="#1d8a4b">PE → корпуса, СУП</text>
          </svg>
        ) : (
          <svg viewBox="0 0 820 265" role="img" aria-label="Схема заземления TT">
            <rect x="0" y="0" width="820" height="265" fill="transparent" />
            {/* Source */}
            <rect x="16" y="24" width="144" height="118" rx="10" fill="#fff" stroke="#1e2d3d" strokeWidth="2" />
            <text x="88" y="50" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e2d3d">ВЛ (старая / голая)</text>
            <text x="88" y="72" textAnchor="middle" fontSize="10" fill="#52606d">Нет уверенности в PEN</text>
            <text x="88" y="96" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#8d4b18">L1, L2, L3</text>
            <text x="88" y="118" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#1b65b8">N (НЕ связ. с PE!)</text>

            {/* Lines */}
            <line x1="160" y1="92" x2="232" y2="92" stroke="#8d4b18" strokeWidth="3.5" />
            <line x1="160" y1="118" x2="232" y2="118" stroke="#1b65b8" strokeWidth="3.5" />

            {/* 4P Load switch */}
            <rect x="232" y="64" width="120" height="74" rx="9" fill="#fff7ed" stroke="#c66b2b" strokeWidth="2.5" />
            <text x="292" y="90" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#9a3412">Рубильник 4P</text>
            <text x="292" y="108" textAnchor="middle" fontSize="10" fill="#9a3412">Обязательно</text>
            <text x="292" y="124" textAnchor="middle" fontSize="10" fill="#9a3412">рвёт N + L1/L2/L3</text>

            <line x1="352" y1="92" x2="416" y2="92" stroke="#8d4b18" strokeWidth="3" />
            <line x1="352" y1="118" x2="416" y2="118" stroke="#1b65b8" strokeWidth="3" />

            {/* 2-stage RCD */}
            <rect x="416" y="56" width="188" height="88" rx="9" fill="#fef2f2" stroke="#b91c1c" strokeWidth="2.5" />
            <text x="510" y="82" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#991b1b">2-ступенчатое УЗО</text>
            <text x="510" y="102" textAnchor="middle" fontSize="10" fill="#991b1b">1) Вводное 100/300 мА (S)</text>
            <text x="510" y="120" textAnchor="middle" fontSize="10" fill="#991b1b">2) Групповые 30 / 10 мА</text>
            <text x="510" y="135" textAnchor="middle" fontSize="9.2" fill="#7f1d1d">(В TT автомат на землю не выбьет!)</text>

            <line x1="604" y1="92" x2="670" y2="92" stroke="#8d4b18" strokeWidth="3" />
            <line x1="604" y1="118" x2="670" y2="118" stroke="#1b65b8" strokeWidth="3" />

            {/* Isolated local PE */}
            <rect x="670" y="64" width="132" height="114" rx="10" fill="#fff" stroke="#1e2d3d" strokeWidth="2" />
            <text x="736" y="92" textAnchor="middle" fontSize="12" fontWeight="800" fill="#1e2d3d">Щит дома</text>
            <text x="736" y="114" textAnchor="middle" fontSize="10" fill="#8d4b18">L → автоматы</text>
            <text x="736" y="134" textAnchor="middle" fontSize="10" fill="#1b65b8">N изолирован от PE</text>
            <text x="736" y="156" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1d8a4b">Шина PE</text>

            {/* Local ground loop */}
            <line x1="736" y1="178" x2="736" y2="218" stroke="#1d8a4b" strokeWidth="3.5" />
            <line x1="710" y1="218" x2="762" y2="218" stroke="#1d8a4b" strokeWidth="3" />
            <line x1="718" y1="226" x2="754" y2="226" stroke="#1d8a4b" strokeWidth="2.5" />
            <line x1="726" y1="234" x2="746" y2="234" stroke="#1d8a4b" strokeWidth="2" />
            <text x="736" y="253" textAnchor="middle" fontSize="10" fontWeight="700" fill="#166534">Собственный контур у дома</text>

            {/* Prohibition callout */}
            <rect x="200" y="176" width="430" height="44" rx="8" fill="#fef3c7" stroke="#d97706" strokeWidth="1.8" />
            <text x="415" y="196" textAnchor="middle" fontSize="10.2" fontWeight="800" fill="#92400e">
              ВАЖНО: при TT шину N и шину PE НЕ объединяют нигде в доме!
            </text>
            <text x="415" y="211" textAnchor="middle" fontSize="9.3" fill="#92400e">
              Контур дома не связан с землёй опоры ВЛ.
            </text>
          </svg>
        )}
      </div>

      <div className="grid-2">
        <div className="callout info">
          <div>
            <strong>Когда выбирать TN-C-S:</strong> новая линия СИП (≥16 мм² Al) или подземный кабель (≥10 мм² Cu),
            есть повторные заземления на опорах ВЛ. Высокий ток КЗ фаза–PE гарантированно выбивает автомат.
          </div>
        </div>
        <div className="callout warn">
          <div>
            <strong>Когда выбирать TT:</strong> старая голая ВЛ без повторных заземлений, высокий риск обрыва нуля на линии.
            Обязательны <strong>два каскада УЗО</strong> (селективное вводное S + групповые 30/10 мА) и разрыв нуля рубильником 4P.
          </div>
        </div>
      </div>
    </div>
  );
}

export function RcdWiringRulesDiagram() {
  return (
    <div className="diagram-panel">
      <div className="card-header">
        <div>
          <h3 className="card-title">Правило нулей после УЗО: почему нельзя смешивать N</h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
            УЗО сравнивает ток, ушедший по фазе, с током, вернувшимся через ЕГО собственный нулевой полюс.
          </p>
        </div>
      </div>
      <div className="diagram-svg-wrap">
        <svg viewBox="0 0 780 210" role="img" aria-label="Правильное и ошибочное подключение нулей УЗО">
          {/* Left: Correct */}
          <rect x="12" y="12" width="366" height="186" rx="10" fill="#f0fdf4" stroke="#1d8a4b" strokeWidth="2" />
          <text x="195" y="34" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#166534">ПРАВИЛЬНО: своя шина N после каждого УЗО</text>

          <rect x="34" y="54" width="76" height="52" rx="6" fill="#fff" stroke="#1e2d3d" strokeWidth="1.8" />
          <text x="72" y="76" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1e2d3d">УЗО 1</text>
          <text x="72" y="94" textAnchor="middle" fontSize="9.5" fill="#52606d">30 мА (A)</text>

          <rect x="150" y="54" width="64" height="36" rx="6" fill="#fff" stroke="#8d4b18" strokeWidth="1.6" />
          <text x="182" y="76" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1e2d3d">АВ 1.1</text>

          <rect x="150" y="114" width="90" height="28" rx="5" fill="#1b65b8" />
          <text x="195" y="132" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">Шина N1</text>

          <line x1="110" y1="68" x2="150" y2="68" stroke="#8d4b18" strokeWidth="2.5" />
          <line x1="110" y1="92" x2="132" y2="92" stroke="#1b65b8" strokeWidth="2.5" />
          <line x1="132" y1="92" x2="132" y2="128" stroke="#1b65b8" strokeWidth="2.5" />
          <line x1="132" y1="128" x2="150" y2="128" stroke="#1b65b8" strokeWidth="2.5" />

          <line x1="214" y1="72" x2="290" y2="72" stroke="#8d4b18" strokeWidth="2.5" />
          <line x1="240" y1="128" x2="290" y2="128" stroke="#1b65b8" strokeWidth="2.5" />
          <rect x="290" y="60" width="68" height="80" rx="8" fill="#fff" stroke="#166534" strokeWidth="1.8" />
          <text x="324" y="96" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#166534">Нагрузка</text>
          <text x="324" y="114" textAnchor="middle" fontSize="9.5" fill="#166534">I(L) = I(N1)</text>
          <text x="195" y="176" textAnchor="middle" fontSize="10" fontWeight="700" fill="#166534">Токи равны → УЗО работает штатно</text>

          {/* Right: Wrong */}
          <rect x="402" y="12" width="366" height="186" rx="10" fill="#fef2f2" stroke="#dc2626" strokeWidth="2" />
          <text x="585" y="34" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#991b1b">ОШИБКА: ноль взят с общей / чужой шины</text>

          <rect x="424" y="54" width="76" height="52" rx="6" fill="#fff" stroke="#1e2d3d" strokeWidth="1.8" />
          <text x="462" y="76" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1e2d3d">УЗО 1</text>
          <text x="462" y="94" textAnchor="middle" fontSize="9.5" fill="#dc2626">ВЫБЬЕТ!</text>

          <rect x="540" y="54" width="64" height="36" rx="6" fill="#fff" stroke="#8d4b18" strokeWidth="1.6" />
          <text x="572" y="76" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1e2d3d">АВ 1.1</text>

          <rect x="524" y="114" width="114" height="28" rx="5" fill="#dc2626" />
          <text x="581" y="132" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#fff">Общая N / N2</text>

          <line x1="500" y1="68" x2="540" y2="68" stroke="#8d4b18" strokeWidth="2.5" />
          <line x1="604" y1="72" x2="680" y2="72" stroke="#8d4b18" strokeWidth="2.5" />
          <line x1="638" y1="128" x2="680" y2="128" stroke="#dc2626" strokeWidth="2.5" strokeDasharray="5 3" />
          <rect x="680" y="60" width="68" height="80" rx="8" fill="#fff" stroke="#dc2626" strokeWidth="1.8" />
          <text x="714" y="96" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#991b1b">Нагрузка</text>
          <text x="714" y="114" textAnchor="middle" fontSize="9.5" fill="#991b1b">I(N1) = 0!</text>
          <text x="585" y="176" textAnchor="middle" fontSize="10" fontWeight="700" fill="#991b1b">Ток ушёл мимо УЗО1 → мгновенная сработка!</text>
        </svg>
      </div>
    </div>
  );
}
