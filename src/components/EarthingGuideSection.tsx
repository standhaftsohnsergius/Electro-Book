import { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Home,
  ShieldAlert,
  ShieldCheck,
  Trees,
} from 'lucide-react';
import {
  CONTOUR_COMPARISON,
  CONTOUR_RULES,
  EARTHING_LETTER_DECODER,
  EARTHING_SCENARIOS,
  EARTHING_SYSTEMS_TABLE,
  type EarthingScenarioId,
} from '../data/earthingGuide';
import { EarthingVisualAtlas } from './diagrams/EarthingVisualDiagrams';

function ScenarioSvg({ scenarioId }: { scenarioId: EarthingScenarioId }) {
  if (scenarioId === 'apt-old-no-pe') {
    return (
      <svg viewBox="0 0 820 260" role="img" aria-label="Безопасная схема квартиры без земли в этажном щитке и запрещённые приёмы">
        {/* Safe top lane */}
        <rect x="10" y="10" width="800" height="140" rx="10" fill="#ecfdf5" stroke="#15803d" strokeWidth="2" />
        <text x="26" y="32" fontSize="12" fontWeight="800" fill="#166534">
          ✓ ПРАВИЛЬНО В СТАРОМ ФОНДЕ (TN-C БЕЗ ЗЕМЛИ В ЩИТКЕ)
        </text>

        {/* Riser */}
        <rect x="24" y="48" width="136" height="84" rx="8" fill="#ffffff" stroke="#1e2d3d" strokeWidth="1.8" />
        <text x="92" y="70" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1e2d3d">Этажный щит</text>
        <text x="92" y="88" textAnchor="middle" fontSize="10" fill="#52606d">Только 2 жилы:</text>
        <text x="92" y="106" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#8d4b18">L (фаза)</text>
        <text x="92" y="122" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1b65b8">N / PEN (общий)</text>

        <line x1="160" y1="80" x2="216" y2="80" stroke="#8d4b18" strokeWidth="3" />
        <line x1="160" y1="106" x2="216" y2="106" stroke="#1b65b8" strokeWidth="3" />

        {/* Apartment panel */}
        <rect x="216" y="44" width="218" height="92" rx="8" fill="#ffffff" stroke="#15803d" strokeWidth="2" />
        <text x="325" y="64" textAnchor="middle" fontSize="11" fontWeight="800" fill="#166534">Щиток квартиры</text>
        <text x="325" y="82" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1e2d3d">ВН → РН (190–255 В)</text>
        <text x="325" y="100" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1b65b8">УЗО 30 мА (тип A, мех.)</text>
        <text x="325" y="118" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#0f766e">+ УЗО 10 мА (ванная / бойлер)</text>

        {/* 3-core cable with isolated PE */}
        <line x1="434" y1="74" x2="554" y2="74" stroke="#8d4b18" strokeWidth="2.8" />
        <line x1="434" y1="92" x2="554" y2="92" stroke="#1b65b8" strokeWidth="2.8" />
        <line x1="452" y1="112" x2="538" y2="112" stroke="#16a34a" strokeWidth="2.8" strokeDasharray="6 4" />
        <rect x="444" y="107" width="12" height="10" rx="2" fill="#dc2626" />
        <rect x="534" y="107" width="12" height="10" rx="2" fill="#dc2626" />
        <text x="494" y="65" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#334155">ВВГнг-LS 3×2,5</text>
        <text x="494" y="128" textAnchor="middle" fontSize="8.6" fontWeight="700" fill="#166534">PE изолирована</text>
        <text x="494" y="140" textAnchor="middle" fontSize="8.6" fontWeight="700" fill="#166534">с 2 сторон!</text>

        {/* Socket / Load */}
        <rect x="554" y="48" width="238" height="84" rx="8" fill="#ffffff" stroke="#1e2d3d" strokeWidth="1.8" />
        <text x="673" y="69" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1e2d3d">Розетка / Стиралка / Бойлер</text>
        <text x="673" y="88" textAnchor="middle" fontSize="9.8" fill="#334155">L и N подключены. PE ждёт ремонта стояка.</text>
        <text x="673" y="106" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#166534">При касании корпуса: ток утечки →</text>
        <text x="673" y="121" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#166534">УЗО сработает за ~0,02 с и спасёт!</text>

        {/* Forbidden bottom boxes */}
        <g transform="translate(10, 166)">
          <rect x="0" y="0" width="256" height="82" rx="9" fill="#fef2f2" stroke="#dc2626" strokeWidth="2" />
          <text x="14" y="22" fontSize="11" fontWeight="800" fill="#991b1b">✕ ЗАПРЕЩЕНО: «зануление»</text>
          <circle cx="56" cy="52" r="16" fill="#fff" stroke="#334155" strokeWidth="1.6" />
          <text x="56" y="56" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1b65b8">N</text>
          <path d="M56 36 C78 24, 96 24, 96 36" fill="none" stroke="#dc2626" strokeWidth="3" />
          <text x="108" y="47" fontSize="9.2" fontWeight="700" fill="#991b1b">Перемычка N→PE</text>
          <text x="108" y="61" fontSize="8.8" fill="#7f1d1d">Обрыв нуля = 230 В</text>
          <text x="108" y="73" fontSize="8.8" fill="#7f1d1d">прямо на корпусе!</text>
        </g>

        <g transform="translate(282, 166)">
          <rect x="0" y="0" width="256" height="82" rx="9" fill="#fef2f2" stroke="#dc2626" strokeWidth="2" />
          <text x="14" y="22" fontSize="11" fontWeight="800" fill="#991b1b">✕ ЗАПРЕЩЕНО: на трубы</text>
          <rect x="24" y="40" width="60" height="14" rx="4" fill="#94a3b8" />
          <line x1="36" y1="30" x2="72" y2="66" stroke="#dc2626" strokeWidth="3" />
          <line x1="72" y1="30" x2="36" y2="66" stroke="#dc2626" strokeWidth="3" />
          <text x="98" y="45" fontSize="9.2" fontWeight="700" fill="#991b1b">Вода / отопление / газ</text>
          <text x="98" y="59" fontSize="8.8" fill="#7f1d1d">У соседей пластиковые</text>
          <text x="98" y="71" fontSize="8.8" fill="#7f1d1d">вставки — убьёт током!</text>
        </g>

        <g transform="translate(554, 166)">
          <rect x="0" y="0" width="256" height="82" rx="9" fill="#fef2f2" stroke="#dc2626" strokeWidth="2" />
          <text x="14" y="22" fontSize="11" fontWeight="800" fill="#991b1b">✕ ЗАПРЕЩЕНО: штырь с окна</text>
          <line x1="42" y1="32" x2="42" y2="70" stroke="#16a34a" strokeWidth="3" strokeDasharray="4 3" />
          <line x1="28" y1="70" x2="56" y2="70" stroke="#dc2626" strokeWidth="3" />
          <text x="72" y="45" fontSize="9.2" fontWeight="700" fill="#991b1b">Самодельное TT в МКД</text>
          <text x="72" y="59" fontSize="8.8" fill="#7f1d1d">Разность потенциалов с</text>
          <text x="72" y="71" fontSize="8.8" fill="#7f1d1d">арматурой и стояками дома</text>
        </g>
      </svg>
    );
  }

  if (scenarioId === 'apt-new') {
    return (
      <svg viewBox="0 0 820 200" role="img" aria-label="Схема заземления TN-S в современной квартире с коробкой ДСУП">
        <rect x="16" y="34" width="160" height="122" rx="10" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="2" />
        <text x="96" y="58" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e3a8a">Этажный щиток</text>
        <text x="96" y="78" textAnchor="middle" fontSize="10" fill="#334155">5-проводный стояк:</text>
        <text x="96" y="96" textAnchor="middle" fontSize="10" fontWeight="700" fill="#8d4b18">L1, L2, L3</text>
        <text x="96" y="114" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1b65b8">Шина N (на изоляторе)</text>
        <text x="96" y="132" textAnchor="middle" fontSize="10" fontWeight="700" fill="#15803d">Шина PE (на корпусе)</text>

        <line x1="176" y1="74" x2="270" y2="74" stroke="#8d4b18" strokeWidth="3" />
        <line x1="176" y1="100" x2="270" y2="100" stroke="#1b65b8" strokeWidth="3" />
        <line x1="176" y1="130" x2="270" y2="130" stroke="#16a34a" strokeWidth="3.5" />

        <rect x="270" y="34" width="210" height="122" rx="10" fill="#ffffff" stroke="#1e2d3d" strokeWidth="2" />
        <text x="375" y="58" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e2d3d">Квартирный щит</text>
        <text x="375" y="78" textAnchor="middle" fontSize="10" fill="#334155">ВН → РН → Групп. УЗО (A)</text>
        <text x="375" y="98" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1b65b8">Отдельные шины N под УЗО</text>
        <text x="375" y="124" textAnchor="middle" fontSize="10" fontWeight="700" fill="#15803d">Общая шина PE</text>
        <text x="375" y="142" textAnchor="middle" fontSize="9.2" fill="#52606d">(N и PE не соединять!)</text>

        <line x1="480" y1="74" x2="565" y2="74" stroke="#8d4b18" strokeWidth="2.8" />
        <line x1="480" y1="100" x2="565" y2="100" stroke="#1b65b8" strokeWidth="2.8" />
        <line x1="480" y1="130" x2="565" y2="130" stroke="#16a34a" strokeWidth="3.5" />

        <rect x="565" y="24" width="236" height="72" rx="9" fill="#f8fafc" stroke="#1e2d3d" strokeWidth="1.8" />
        <text x="683" y="48" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1e2d3d">Розетки, плита, стиралка</text>
        <text x="683" y="68" textAnchor="middle" fontSize="9.8" fill="#475569">Корпуса сидят на шине PE — при пробое</text>
        <text x="683" y="83" textAnchor="middle" fontSize="9.8" fill="#15803d" fontWeight="700">сразу сработает УЗО (≤30/10 мА)</text>

        <rect x="565" y="110" width="236" height="68" rx="9" fill="#ecfdf5" stroke="#15803d" strokeWidth="2" />
        <text x="683" y="132" textAnchor="middle" fontSize="10.2" fontWeight="800" fill="#166534">ДСУП (ГОСТ Р 50571.7.701-2024)</text>
        <text x="683" y="150" textAnchor="middle" fontSize="9.3" fill="#166534">≥2,5/4 мм² Cu: ванна + трубы +</text>
        <text x="683" y="164" textAnchor="middle" fontSize="9.3" fill="#166534">полотенцесушитель + инсталляция → PE</text>
      </svg>
    );
  }

  if (scenarioId === 'house-tt') {
    return (
      <svg viewBox="0 0 820 205" role="img" aria-label="Схема TT для частного дома и дачи">
        <rect x="16" y="26" width="166" height="96" rx="9" fill="#fff7ed" stroke="#c2410c" strokeWidth="2" />
        <text x="99" y="52" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#9a3412">Старая / голая ВЛ</text>
        <text x="99" y="72" textAnchor="middle" fontSize="10" fill="#7c2d12">L1, L2, L3 + рабочий N</text>
        <text x="99" y="94" textAnchor="middle" fontSize="9.6" fontWeight="700" fill="#9a3412">С нулём линии PE НЕ</text>
        <text x="99" y="109" textAnchor="middle" fontSize="9.6" fontWeight="700" fill="#9a3412">соединять нигде!</text>

        {/* Phase + N lines from pole to house input */}
        <line x1="182" y1="62" x2="238" y2="62" stroke="#8d4b18" strokeWidth="3" />
        <line x1="182" y1="88" x2="238" y2="88" stroke="#1b65b8" strokeWidth="3" />

        <rect x="238" y="26" width="222" height="96" rx="9" fill="#fef2f2" stroke="#b91c1c" strokeWidth="2" />
        <text x="349" y="50" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#991b1b">Ввод TT в щит дома</text>
        <text x="349" y="70" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#1e2d3d">1. Рубильник 4P (рвёт N!)</text>
        <text x="349" y="88" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#991b1b">2. УЗО 100/300 мА S (1 ступень)</text>
        <text x="349" y="106" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#991b1b">3. УЗО 30/10 мА A (2 ступень)</text>

        {/* Phase + N lines from input RCD to house shield loads */}
        <line x1="460" y1="62" x2="516" y2="62" stroke="#8d4b18" strokeWidth="3" />
        <line x1="460" y1="88" x2="516" y2="88" stroke="#1b65b8" strokeWidth="3" />

        {/* House shield box (N isolated from PE) */}
        <rect x="516" y="22" width="144" height="106" rx="9" fill="#ffffff" stroke="#1e2d3d" strokeWidth="2" />
        <text x="588" y="46" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1e2d3d">Щит дома</text>
        <text x="588" y="66" textAnchor="middle" fontSize="9.6" fill="#8d4b18">L → автоматы</text>
        <text x="588" y="85" textAnchor="middle" fontSize="9.6" fill="#1b65b8">N → шины УЗО</text>
        <text x="588" y="106" textAnchor="middle" fontSize="9.6" fontWeight="700" fill="#dc2626">N ≠ PE (изолированы!)</text>

        {/* Separate isolation badge between house shield N and local PE */}
        <rect x="668" y="54" width="24" height="40" rx="5" fill="#fef2f2" stroke="#dc2626" strokeWidth="1.5" />
        <text x="680" y="72" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#dc2626">✕</text>
        <text x="680" y="86" textAnchor="middle" fontSize="7" fontWeight="700" fill="#991b1b">N/PE</text>

        {/* Independent local PE contour box */}
        <rect x="700" y="26" width="106" height="96" rx="9" fill="#ecfdf5" stroke="#15803d" strokeWidth="2" />
        <text x="753" y="48" textAnchor="middle" fontSize="10.2" fontWeight="800" fill="#166534">Своя PE</text>
        <text x="753" y="66" textAnchor="middle" fontSize="8.8" fill="#166534">Шина PE и СУП</text>
        <text x="753" y="82" textAnchor="middle" fontSize="8.8" fill="#166534">→ корпуса</text>
        <text x="753" y="98" textAnchor="middle" fontSize="8.8" fill="#166534">приборов</text>
        <text x="753" y="113" textAnchor="middle" fontSize="8.4" fontWeight="700" fill="#166534">Rз ≤ 166 Ом*</text>

        {/* Local ground rod straight down from independent PE box */}
        <line x1="753" y1="122" x2="753" y2="156" stroke="#15803d" strokeWidth="3" />
        <line x1="728" y1="156" x2="778" y2="156" stroke="#15803d" strokeWidth="3" />
        <line x1="736" y1="164" x2="770" y2="164" stroke="#15803d" strokeWidth="2.5" />
        <line x1="744" y1="172" x2="762" y2="172" stroke="#15803d" strokeWidth="2" />
        <text x="753" y="189" textAnchor="middle" fontSize="8.8" fontWeight="700" fill="#166534">Свой контур у дома</text>

        {/* Legend pill explaining * */}
        <rect x="16" y="146" width="644" height="44" rx="8" fill="#fef3c7" stroke="#d97706" strokeWidth="1.5" />
        <text x="338" y="164" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#92400e">
          В схеме TT ток замыкания на корпус течёт через землю и обязан отключиться УЗО (автомат не выбьет!).
        </text>
        <text x="338" y="180" textAnchor="middle" fontSize="9.1" fill="#92400e">
          *Для УЗО 300 мА: Rз ≤ 50 В / 0,3 А = 166 Ом (для 30 мА — ≤ 1666 Ом); на практике стремятся к ≤ 30 Ом.
        </text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 820 190" role="img" aria-label="Схема TN-C-S для частного дома с делением PEN и СУП">
      <rect x="16" y="28" width="175" height="96" rx="9" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="2" />
      <text x="103" y="54" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e3a8a">Новая ВЛ / СИП-4</text>
      <text x="103" y="74" textAnchor="middle" fontSize="10" fill="#334155">L1, L2, L3 + PEN</text>
      <text x="103" y="94" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#1e3a8a">≥16 мм² Al / ≥10 мм² Cu</text>
      <text x="103" y="110" textAnchor="middle" fontSize="9.5" fill="#475569">Повторные земли на ВЛ</text>

      <line x1="191" y1="76" x2="256" y2="76" stroke="#15803d" strokeWidth="3.5" strokeDasharray="8 4" />
      <rect x="256" y="28" width="218" height="96" rx="9" fill="#ecfdf5" stroke="#15803d" strokeWidth="2.2" />
      <text x="365" y="54" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#166534">Точка деления PEN / ГЗШ</text>
      <text x="365" y="74" textAnchor="middle" fontSize="10" fontWeight="700" fill="#166534">СТРОГО ДО вводного АВ и УЗО!</text>
      <text x="365" y="94" textAnchor="middle" fontSize="9.8" fill="#166534">РБП-95 + повторный контур</text>
      <text x="365" y="110" textAnchor="middle" fontSize="9.8" fill="#166534">Дальше N и PE не соединять</text>

      <line x1="365" y1="124" x2="365" y2="156" stroke="#15803d" strokeWidth="3" />
      <line x1="340" y1="156" x2="390" y2="156" stroke="#15803d" strokeWidth="3" />
      <line x1="348" y1="164" x2="382" y2="164" stroke="#15803d" strokeWidth="2.5" />
      <line x1="356" y1="172" x2="374" y2="172" stroke="#15803d" strokeWidth="2" />

      <line x1="474" y1="76" x2="546" y2="76" stroke="#1e2d3d" strokeWidth="3" />
      <rect x="546" y="28" width="254" height="96" rx="9" fill="#ffffff" stroke="#1e2d3d" strokeWidth="2" />
      <text x="673" y="54" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e2d3d">Щит дома + СУП</text>
      <text x="673" y="74" textAnchor="middle" fontSize="10" fill="#334155">ВН → РН (L1/L2/L3) → УЗО тип A</text>
      <text x="673" y="94" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#15803d">К ГЗШ: трубы, котёл, фундамент,</text>
      <text x="673" y="110" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#15803d">скважина (основная СУП)</text>
    </svg>
  );
}

export function EarthingGuideSection() {
  const [scenarioId, setScenarioId] = useState<EarthingScenarioId>('apt-old-no-pe');
  const activeScenario = EARTHING_SCENARIOS.find((s) => s.id === scenarioId) ?? EARTHING_SCENARIOS[0];

  const badgeClass =
    activeScenario.badgeTone === 'ok'
      ? 'badge-ok'
      : activeScenario.badgeTone === 'warn'
        ? 'badge-warn'
        : activeScenario.badgeTone === 'steel'
          ? 'badge-steel'
          : 'badge-danger';

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {/* 1. Interactive House vs Apartment Scenario Picker */}
      <div className="card">
        <h2 className="section-heading">
          <Home size={20} color="var(--copper)" />
          Какое заземление выбрать: частный дом vs квартира (и если земли нет!)
        </h2>
        <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
          Выберите ваш случай — покажем правильную схему, что делать по шагам и какие опасные «народные советы» категорически запрещены.
        </p>

        <div className="pill-bar" style={{ marginBottom: 14 }}>
          {EARTHING_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              className={`pill-btn ${scenarioId === sc.id ? 'active' : ''}`}
              onClick={() => setScenarioId(sc.id)}
            >
              {sc.id === 'house-tncs' && <Home size={14} />}
              {sc.id === 'house-tt' && <Trees size={14} />}
              {sc.id === 'apt-new' && <Building2 size={14} />}
              {sc.id === 'apt-old-no-pe' && <ShieldAlert size={14} />}
              {sc.tabLabel}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <h3 style={{ fontSize: '1.02rem', fontWeight: 800 }}>{activeScenario.title}</h3>
          <span className={`badge ${badgeClass}`}>{activeScenario.verdict}</span>
        </div>
        <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', marginBottom: 12 }}>
          <strong>Когда это ваш случай:</strong> {activeScenario.when}
        </p>

        <div className="diagram-svg-wrap" style={{ marginBottom: 14 }}>
          <ScenarioSvg scenarioId={activeScenario.id} />
        </div>

        <div className="grid-2">
          <div className="callout ok" style={{ flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800 }}>
              <CheckCircle2 size={17} />
              Что делать правильно
            </div>
            <ol style={{ paddingLeft: 18, display: 'grid', gap: 5, fontSize: '0.84rem' }}>
              {activeScenario.steps.map((st, idx) => (
                <li key={idx}>{st}</li>
              ))}
            </ol>
          </div>

          <div className="callout danger" style={{ flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800 }}>
              <AlertTriangle size={17} />
              Опасные ошибки и запреты
            </div>
            <ul style={{ paddingLeft: 18, display: 'grid', gap: 5, fontSize: '0.84rem' }}>
              {activeScenario.warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* 2. Interactive Visual Atlas: Connection, Contour, SUP/DSUP & Testing */}
      <EarthingVisualAtlas />

      {/* 3. All 5 Earthing Systems + Letter Decoder */}
      <div className="card">
        <h2 className="section-heading">
          <ShieldCheck size={20} color="var(--copper)" />
          Все 5 систем заземления (ГОСТ 30331.1-2013 / ПУЭ 1.7.3) и расшифровка букв
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8, marginBottom: 14 }}>
          {EARTHING_LETTER_DECODER.map((item) => (
            <div key={`${item.pos}-${item.letter}`} className="legend-row" style={{ background: 'var(--bg-canvas)', padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)' }}>
              <span className="legend-code">{item.letter}</span>
              <span style={{ fontSize: '0.78rem' }}>
                <strong>{item.pos}:</strong> {item.meaning}
              </span>
            </div>
          ))}
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Система</th>
                <th>Проводники</th>
                <th>Где применяется</th>
                <th>Плюсы</th>
                <th>Риски и требования</th>
              </tr>
            </thead>
            <tbody>
              {EARTHING_SYSTEMS_TABLE.map((row) => (
                <tr key={row.code}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className={`badge badge-${row.badgeTone} mono`}>{row.code}</span>
                  </td>
                  <td style={{ fontSize: '0.82rem' }}>{row.conductors}</td>
                  <td style={{ fontSize: '0.82rem' }}>{row.whereUsed}</td>
                  <td style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>{row.pros}</td>
                  <td style={{ fontSize: '0.82rem' }}>{row.risksAndReqs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Ground Contour Types & СУП/ДСУП */}
      <div className="card">
        <h3 className="card-title" style={{ marginBottom: 10 }}>
          Какой контур делать в частном доме: штыревой vs классический «треугольник»
        </h3>
        <div className="grid-2" style={{ marginBottom: 12 }}>
          {CONTOUR_COMPARISON.map((c) => (
            <div key={c.name} className="anatomy-card" style={{ background: 'var(--bg-canvas)' }}>
              <strong style={{ fontSize: '0.94rem' }}>{c.name}</strong>
              <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                <strong>Конструкция:</strong> {c.construction}
              </p>
              <p style={{ fontSize: '0.82rem', color: 'var(--ok)' }}>
                <strong>Плюсы:</strong> {c.pros}
              </p>
              <p style={{ fontSize: '0.82rem', color: 'var(--warn)' }}>
                <strong>Минусы:</strong> {c.cons}
              </p>
            </div>
          ))}
        </div>

        <div className="callout warn">
          <AlertTriangle size={18} className="callout-icon" />
          <ul style={{ paddingLeft: 18, display: 'grid', gap: 4, fontSize: '0.83rem' }}>
            {CONTOUR_RULES.map((rule, i) => (
              <li key={i}>{rule}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
