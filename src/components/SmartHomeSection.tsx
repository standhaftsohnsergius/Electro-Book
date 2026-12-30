import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Cpu, Home, Network, ShieldCheck, Zap } from 'lucide-react';

type SmartDiagram = 'master' | 'monitoring' | 'contactor';

const SMART_HARDWARE = [
  {
    role: '3Ф энергомониторинг (CT-клещи)',
    models: 'Shelly Pro 3EM (LAN/MQTT), Wiren Board WB-MAP3E (Modbus RTU), Eastron SDM630MCT',
    protocol: 'Ethernet / MQTT / Modbus',
    dinWidth: '1–4 M',
    why: 'Не рвут силовые шины! Передают в Home Assistant ток, напряжение, мощность и перекос по L1/L2/L3. Важно: цепи измерения напряжения VA/VB/VC/N защищайте АВ B2–B6 / предохранителями, а токовые трансформаторы на 5 А (напр. SDM630MCT) нельзя размыкать под нагрузкой!',
  },
  {
    role: 'Умные DIN-реле света и розеток',
    models: 'Shelly Pro 4PM / Pro 2PM (LAN), Wiren Board WB-MR6C v.2, KinCony KC868 (ESPHome)',
    protocol: 'LAN / MQTT / RS-485 / ESPHome',
    dinWidth: '2–6 M',
    why: 'Работают локально без облака. Важно: у Shelly Pro 4PM питание и все каналы строго на ОДНОЙ фазе (подача разных фаз L1/L2 вызовет КЗ 400 В!).',
  },
  {
    role: 'Автономные импульсные реле (железный бэкап)',
    models: 'Eltako ES12 / EUD12, Меандр РИО-1 / РИО-2, Finder 20 / 13 серия',
    protocol: 'Сухой контакт / 230 В (без ПО)',
    dinWidth: '1 M',
    why: 'Свет с кнопок в коридоре/проходных точках работает десятилетиями даже если полностью выключен сервер умного дома.',
  },
  {
    role: 'Силовые тихие контакторы (мастер / бойлер)',
    models: 'ABB ESB…N (20/40/63, AC/DC) / EN…N (с рычажком), Hager ESC…S, IEK ARMAT КМ',
    protocol: 'Катушка 230 В AC/DC или 24 В DC',
    dinWidth: '2–3 M',
    why: 'Разделяйте категории по ГОСТ IEC 61095: AC-7a — ТЭНы/свет (полный ток 20–63 А), AC-7b — моторы/насосы (в 2 раза ниже, напр. 9 А у ESB20 и 22 А у ESB40!).',
  },
  {
    role: 'Блоки питания автоматики (12 / 24 В DC)',
    models: 'Mean Well HDR-30 / HDR-60 (DIN), Wiren Board БП, ABB CP-D',
    protocol: 'Питание 12 В / 24 В DC',
    dinWidth: '2–3 M',
    why: 'Закладывайте тепловой запас +25–30% (в тёплом щите 45–55 °C мощность падает). По 230 В — АВ B2–B6, а на выходе 12/24 В DC — свои плавкие вставки/автоматы по ветвям!',
  },
];

export function SmartHomeSection() {
  const [diagram, setDiagram] = useState<SmartDiagram>('master');

  return (
    <div>
      <section className="page-hero">
        <div>
          <h1>Умный дом и автоматика в электрощите</h1>
          <p>
            Как грамотно подружить силовой щит с Home Assistant, локальными DIN-реле, мониторингом фаз и
            мастер-выключателем — чтобы дом оставался отказоустойчивым, тихим и ремонтопригодным без облаков.
          </p>
        </div>
        <div className="hero-metrics">
          <div className="metric-chip">
            <div className="metric-chip-val">Local-First</div>
            <div className="metric-chip-label">LAN / Modbus / Zigbee</div>
          </div>
          <div className="metric-chip">
            <div className="metric-chip-val">B2–B6</div>
            <div className="metric-chip-label">защита цепей катушек</div>
          </div>
          <div className="metric-chip">
            <div className="metric-chip-val">24/7</div>
            <div className="metric-chip-label">неотключаемая шина</div>
          </div>
        </div>
      </section>

      {/* Interactive SVG schematics */}
      <div className="diagram-panel" style={{ marginBottom: 18 }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Cpu size={18} color="var(--copper)" />
              Типовые схемы автоматизации на DIN-рейке
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
              Выберите узел, чтобы посмотреть правильную силовую и управляющую обвязку.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`pill-btn ${diagram === 'master' ? 'active' : ''}`}
              onClick={() => setDiagram('master')}
            >
              Мастер-выключатель + 24/7
            </button>
            <button
              type="button"
              className={`pill-btn ${diagram === 'monitoring' ? 'active' : ''}`}
              onClick={() => setDiagram('monitoring')}
            >
              3Ф мониторинг (CT-клещи)
            </button>
            <button
              type="button"
              className={`pill-btn ${diagram === 'contactor' ? 'active' : ''}`}
              onClick={() => setDiagram('contactor')}
            >
              Умное реле + Контактор
            </button>
          </div>
        </div>

        <div className="diagram-svg-wrap" style={{ marginBottom: 14 }}>
          {diagram === 'master' && (
            <svg viewBox="0 0 820 250" role="img" aria-label="Схема мастер-выключателя и неотключаемой группы">
              {/* Input */}
              <rect x="16" y="76" width="130" height="86" rx="10" fill="#fff" stroke="#1e2d3d" strokeWidth="2" />
              <text x="81" y="106" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e2d3d">Ввод + РН</text>
              <text x="81" y="126" textAnchor="middle" fontSize="10" fill="#52606d">Рубильник 63А</text>
              <text x="81" y="144" textAnchor="middle" fontSize="10" fill="#8d4b18">Кросс-модуль</text>

              {/* Split to Non-disconnectable (top) & Contactor (bottom) */}
              <path d="M 146 100 L 210 100 L 210 52 L 265 52" fill="none" stroke="#1d8a4b" strokeWidth="3" />
              <path d="M 146 132 L 210 132 L 210 176 L 265 176" fill="none" stroke="#8d4b18" strokeWidth="3" />

              {/* Top: 24/7 group */}
              <rect x="265" y="18" width="235" height="72" rx="10" fill="#ecfdf5" stroke="#1d8a4b" strokeWidth="2" />
              <text x="382" y="42" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#166534">Неотключаемая группа (24/7)</text>
              <text x="382" y="60" textAnchor="middle" fontSize="9.8" fill="#166534">Холодильник · Котёл · Насос · ОПС</text>
              <text x="382" y="76" textAnchor="middle" fontSize="9.8" fill="#166534">Роутер · Сервер Home Assistant · БП</text>

              {/* Control breaker B6 */}
              <rect x="545" y="18" width="252" height="72" rx="10" fill="#eff6ff" stroke="#1d63b8" strokeWidth="2" />
              <text x="671" y="42" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1e3a8a">Цепь управления (защита АВ B6)</text>
              <text x="671" y="60" textAnchor="middle" fontSize="9.8" fill="#1e3a8a">Клавиша у двери + реле Home Assistant</text>
              <text x="671" y="76" textAnchor="middle" fontSize="9.5" fill="#1e3a8a">Управляет катушкой A1/A2 контактора</text>

              {/* Control wire down to contactor */}
              <path d="M 671 90 L 671 124 L 382 124 L 382 140" fill="none" stroke="#1d63b8" strokeWidth="2.2" strokeDasharray="5 3" />

              {/* Bottom: Silent Contactor */}
              <rect x="265" y="140" width="235" height="78" rx="10" fill="#fff7ed" stroke="#c66b2b" strokeWidth="2.2" />
              <text x="382" y="164" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#9a3412">Тихий контактор 40–63 А</text>
              <text x="382" y="182" textAnchor="middle" fontSize="9.8" fill="#9a3412">Катушка AC/DC (без гула!)</text>
              <text x="382" y="200" textAnchor="middle" fontSize="9.1" fill="#9a3412">3 НО (рвать только L1–L3, без обрыва N!)</text>

              <line x1="500" y1="179" x2="545" y2="179" stroke="#8d4b18" strokeWidth="3" />

              {/* Disconnectable group */}
              <rect x="545" y="140" width="252" height="78" rx="10" fill="#fff" stroke="#1e2d3d" strokeWidth="2" />
              <text x="671" y="164" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e2d3d">Отключаемая группа</text>
              <text x="671" y="182" textAnchor="middle" fontSize="9.8" fill="#52606d">Весь свет · Утюг · Телевизоры</text>
              <text x="671" y="200" textAnchor="middle" fontSize="9.8" fill="#52606d">Обычные розетки · Вытяжки</text>
            </svg>
          )}

          {diagram === 'monitoring' && (
            <svg viewBox="0 0 820 236" role="img" aria-label="Схема 3-фазного мониторинга энергии через токовые клещи">
              <rect x="18" y="34" width="150" height="162" rx="10" fill="#fff" stroke="#1e2d3d" strokeWidth="2" />
              <text x="93" y="64" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e2d3d">Ввод 3Ф (L1/L2/L3)</text>
              <text x="93" y="88" textAnchor="middle" fontSize="10" fill="#52606d">После рубильника</text>
              <text x="93" y="110" textAnchor="middle" fontSize="10" fill="#52606d">и реле напряжения</text>

              {/* 3 phase wires */}
              <line x1="168" y1="70" x2="530" y2="70" stroke="#8d4b18" strokeWidth="4" />
              <line x1="168" y1="115" x2="530" y2="115" stroke="#1f262e" strokeWidth="4" />
              <line x1="168" y1="160" x2="530" y2="160" stroke="#64748b" strokeWidth="4" />
              <text x="200" y="62" fontSize="10" fontWeight="700" fill="#8d4b18">L1</text>
              <text x="200" y="107" fontSize="10" fontWeight="700" fill="#1f262e">L2</text>
              <text x="200" y="152" fontSize="10" fontWeight="700" fill="#64748b">L3</text>

              {/* Protected voltage-sense taps to monitor */}
              <path d="M 240 70 L 240 24 L 688 24 L 688 42" fill="none" stroke="#1d63b8" strokeWidth="2" strokeDasharray="4 2" />
              <rect x="412" y="12" width="166" height="22" rx="5" fill="#eff6ff" stroke="#1d63b8" strokeWidth="1.4" />
              <text x="495" y="27" textAnchor="middle" fontSize="8.6" fontWeight="700" fill="#1e3a8a">VA/VB/VC/N через АВ B2–B6</text>

              {/* CT Clamps */}
              {[70, 115, 160].map((cy, idx) => (
                <g key={cy}>
                  <ellipse cx={295 + idx * 45} cy={cy} rx="14" ry="18" fill="none" stroke="#c66b2b" strokeWidth="3.5" />
                  <line x1={295 + idx * 45} y1={cy + 18} x2={295 + idx * 45} y2="210" stroke="#c66b2b" strokeWidth="2" strokeDasharray="4 2" />
                </g>
              ))}
              <line x1="295" y1="210" x2="565" y2="210" stroke="#c66b2b" strokeWidth="2" strokeDasharray="4 2" />
              <text x="415" y="203" textAnchor="middle" fontSize="9.6" fontWeight="700" fill="#9a3412">
                Разъёмные CT-клещи (не размыкать 5 А под током!)
              </text>

              {/* Loads */}
              <rect x="530" y="42" width="110" height="136" rx="10" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.8" />
              <text x="585" y="104" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1e2d3d">Кросс-модуль</text>
              <text x="585" y="122" textAnchor="middle" fontSize="9.5" fill="#52606d">и УЗО дома</text>

              {/* Smart Energy Monitor */}
              <rect x="665" y="42" width="138" height="176" rx="10" fill="#ecfdf5" stroke="#1d8a4b" strokeWidth="2.2" />
              <text x="734" y="70" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#166534">3Ф Энергомонитор</text>
              <text x="734" y="92" textAnchor="middle" fontSize="9.8" fill="#166534">Shelly Pro 3EM /</text>
              <text x="734" y="108" textAnchor="middle" fontSize="9.8" fill="#166534">WB-MAP3E</text>
              <text x="734" y="136" textAnchor="middle" fontSize="9.5" fill="#1e2d3d">LAN / MQTT / Modbus</text>
              <rect x="681" y="152" width="106" height="44" rx="6" fill="#1e2d3d" />
              <text x="734" y="172" textAnchor="middle" fontSize="10" fontWeight="700" fill="#4ade80">Home Assistant</text>
              <text x="734" y="187" textAnchor="middle" fontSize="8.8" fill="#cbd5e1">V · A · W · kWh · cos φ</text>
              <line x1="565" y1="210" x2="665" y2="210" stroke="#c66b2b" strokeWidth="2" strokeDasharray="4 2" />
            </svg>
          )}

          {diagram === 'contactor' && (
            <svg viewBox="0 0 820 220" role="img" aria-label="Развязка умного реле и силового контактора">
              <rect x="18" y="34" width="170" height="148" rx="10" fill="#eff6ff" stroke="#1d63b8" strokeWidth="2" />
              <text x="103" y="64" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e3a8a">Умное реле / ПЛК</text>
              <text x="103" y="88" textAnchor="middle" fontSize="9.8" fill="#1e3a8a">Выходной контакт 3–10 А</text>
              <text x="103" y="112" textAnchor="middle" fontSize="9.5" fill="#52606d">Питание от АВ B6</text>
              <text x="103" y="134" textAnchor="middle" fontSize="9.5" fill="#52606d">Клеммы кнопок на DIN</text>

              <line x1="188" y1="108" x2="295" y2="108" stroke="#1d63b8" strokeWidth="2.5" strokeDasharray="6 3" />
              <text x="242" y="96" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1d63b8">Сигнал ~0,05 А</text>
              <text x="242" y="124" textAnchor="middle" fontSize="9" fill="#52606d">на катушку A1/A2</text>

              <rect x="295" y="34" width="215" height="148" rx="10" fill="#fff7ed" stroke="#c66b2b" strokeWidth="2.2" />
              <text x="402" y="64" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#9a3412">Силовой контактор / Реле</text>
              <text x="402" y="88" textAnchor="middle" fontSize="9.6" fill="#9a3412">AC-7a (ТЭН): 20–40 А</text>
              <text x="402" y="106" textAnchor="middle" fontSize="9.1" fontWeight="700" fill="#991b1b">AC-7b (мотор/насос): 9–22 А!</text>
              <text x="402" y="128" textAnchor="middle" fontSize="9.4" fill="#52606d">Защищён АВ B16/C25 и УЗО 30 мА</text>
              <text x="402" y="146" textAnchor="middle" fontSize="8.8" fill="#52606d">(ГОСТ IEC 61095)</text>

              <line x1="510" y1="108" x2="598" y2="108" stroke="#8d4b18" strokeWidth="4" />
              <text x="554" y="96" textAnchor="middle" fontSize="10" fontWeight="700" fill="#8d4b18">до 25 А</text>

              <rect x="598" y="34" width="204" height="148" rx="10" fill="#fff" stroke="#1e2d3d" strokeWidth="2" />
              <text x="700" y="68" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e2d3d">Мощная нагрузка</text>
              <text x="700" y="96" textAnchor="middle" fontSize="10" fill="#52606d">Бойлер · Тёплый пол</text>
              <text x="700" y="116" textAnchor="middle" fontSize="10" fill="#52606d">Электрокотёл · Насос</text>
              <text x="700" y="138" textAnchor="middle" fontSize="10" fill="#52606d">Зарядка авто · Баня</text>
            </svg>
          )}
        </div>

        <div className="grid-2">
          <div className="callout ok">
            <CheckCircle2 size={18} className="callout-icon" />
            <div>
              <strong>Золотое правило отказоустойчивости:</strong> если умный дом или Wi-Fi «лёг», свет должен
              включаться с настенного выключателя, отопление — держать температуру, а контактор мастер-выключателя
              можно обойти силовым байпасом <strong>I–0–II</strong> на полный ток (40–63 А) либо использовать серию с ручным рычажком (напр. <strong>ABB EN…N</strong>, у ESB…N рычажка нет!).
            </div>
          </div>
          <div className="callout warn">
            <AlertTriangle size={18} className="callout-icon" />
            <div>
              <strong>Роутер, Home Assistant и охранная сигнализация (ОПС):</strong> выводите питание сетевого шкафа
              на <strong>отдельное неотключаемое УЗО 30 мА тип A + АВ B6</strong> (либо отдельный АВДТ B6 / 30 мА тип A),
              чтобы утечка на кухне не роняла интернет, но защита человека сохранялась (ГОСТ Р 50571.4.41-2022 п. 411.3.3).
              Без общего УЗО (и <strong>только в TN</strong>, никогда в TT) допустимо подключать лишь строго стационарную ОПС без обычных розеток, если этого требует проект.
            </div>
          </div>
        </div>
      </div>

      {/* Hardware table */}
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-header">
          <h2 className="card-title">
            <Network size={18} color="var(--copper)" />
            Проверенное DIN-оборудование для Home Assistant (без зависимости от облака)
          </h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Назначение</th>
                <th>Проверенные модели</th>
                <th>Интерфейс</th>
                <th>Ширина</th>
                <th>Почему удобно в щите</th>
              </tr>
            </thead>
            <tbody>
              {SMART_HARDWARE.map((item) => (
                <tr key={item.role}>
                  <td><strong>{item.role}</strong></td>
                  <td className="mono" style={{ fontSize: '0.82rem' }}>{item.models}</td>
                  <td><span className="badge badge-steel">{item.protocol}</span></td>
                  <td className="mono">{item.dinWidth}</td>
                  <td style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>{item.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4 design rules for smart shield */}
      <div className="grid-2">
        <div className="card">
          <h3 className="card-title" style={{ marginBottom: 8 }}>
            <Home size={17} color="var(--copper)" />
            Что предусмотреть при ремонте и прокладке кабелей
          </h3>
          <ul style={{ paddingLeft: 18, fontSize: '0.86rem', color: 'var(--ink-secondary)', display: 'grid', gap: 6 }}>
            <li><strong>Глубокие подрозетники (60 мм):</strong> даже если сегодня ставите обычные выключатели, завтра туда легко поместится Zigbee/Matter реле.</li>
            <li><strong>Ноль в подрозетник выключателя:</strong> тяните к выключателю 3 жилы (или звездой в щит) — реле с нулём работают стабильно и не мигают LED-лампами.</li>
            <li><strong>Кабель Ethernet прямо в силовой/слаботочный щит:</strong> для Shelly Pro, контроллера Wiren Board или Modbus-шлюза проводной LAN в 10 раз надёжнее Wi-Fi внутри железного ящика!</li>
            <li><strong>Разделение 230 В и SELV/PELV (ГОСТ Р 50571.4.41-2022 п. 414.4.2):</strong> держите UTP / RS-485 / датчики 12–24 В в отдельных трассах (минимум 5–10 см от силовых пучков) или через сплошную изоляционную перегородку в кабель-канале и DIN-клеммниках.</li>
          </ul>
        </div>
        <div className="card">
          <h3 className="card-title" style={{ marginBottom: 8 }}>
            <ShieldCheck size={17} color="var(--ok)" />
            Безопасность автоматики (узлы №5, №8, №9 из справочника)
          </h3>
          <ul style={{ paddingLeft: 18, fontSize: '0.86rem', color: 'var(--ink-secondary)', display: 'grid', gap: 6 }}>
            <li><strong>Защита цепей управления (AC и DC):</strong> ставьте отдельный АВ <code>B2–B6</code> по стороне 230 В на контроллеры/реле/катушки, а <strong>на отходящие ветки 12/24 В DC</strong> — свои предохранители или DC-автоматы (иначе при КЗ на датчике/ленте выгорит дорожка БП или кабель!).</li>
            <li><strong>Никаких «умных автоматов» вместо настоящих АВ:</strong> китайские Wi-Fi автоматы не заменяют сертифицированный защитный автомат 6 кА и электромеханическое УЗО — ставьте умное реле <em>после</em> нормального автомата.</li>
            <li><strong>Тепловой запас DIN-БП (+25–30%):</strong> при 45–55 °C внутри закрытого щита импульсные БП теряют часть мощности (derating). Оставляйте зазор 0,5–1 модуль с боков и закладывайте корпус на 30% просторнее.</li>
            <li><strong>Защита от протечек:</strong> питание блока защиты от протечек и приводов кранов (12/24 В) вешайте на неотключаемую линию под УЗО/АВДТ 30 мА тип A и с резервным АКБ.</li>
          </ul>
        </div>
      </div>

      <div className="callout info" style={{ marginTop: 16 }}>
        <Zap size={18} className="callout-icon" />
        <div>
          <strong>Попробуйте в конструкторе:</strong> в шаблоне <em>«Частный дом 3Ф 15 кВт»</em> уже добавлены 3Ф энергомонитор,
          автомат защиты автоматики B6, бесшумный мастер-контактор и неотключаемая линия — можно сразу адаптировать схему под свой дом!
        </div>
      </div>
    </div>
  );
}
