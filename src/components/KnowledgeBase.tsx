import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Cpu,
  Info,
  Search,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  ANATOMY_ITEMS,
  CABLE_TABLE,
  CABLE_TYPES_GUIDE,
  KB_CHAPTERS,
  WIRE_COLORS,
} from '../data/knowledgeBase';
import { MANUFACTURER_RECS } from '../data/manufacturers';
import {
  CurrentProtectionSimulator,
  EarthingSystemDiagram,
  RcdWiringRulesDiagram,
} from './diagrams/ElectricalDiagrams';
import {
  AluminumVsCopperTable,
  CrimpingChapter,
  GlossaryChapter,
  QuizChapter,
  SourcesChapter,
} from './KbExtraChapters';
import { EarthingGuideSection } from './EarthingGuideSection';

interface KnowledgeBaseProps {
  onOpenBuilder: () => void;
  onOpenCalculators: () => void;
}

export function KnowledgeBase({ onOpenBuilder, onOpenCalculators }: KnowledgeBaseProps) {
  const [activeChapter, setActiveChapter] = useState<string>('basics');
  const [query, setQuery] = useState('');
  const contentRef = useRef<HTMLDivElement | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const matchingChapters = useMemo(() => {
    if (!normalizedQuery) return KB_CHAPTERS;
    return KB_CHAPTERS.filter(
      (ch) =>
        ch.title.toLowerCase().includes(normalizedQuery) ||
        ch.keywords.toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  const effectiveChapter = useMemo(() => {
    if (!normalizedQuery) return activeChapter;
    if (matchingChapters.some((ch) => ch.id === activeChapter)) return activeChapter;
    return matchingChapters[0]?.id ?? activeChapter;
  }, [activeChapter, matchingChapters, normalizedQuery]);

  return (
    <div>
      <section className="page-hero">
        <div>
          <h1>Справочник по электрике и сборке щитов</h1>
          <p>
            Концентрированная инженерная шпаргалка по ПУЭ-7, ГОСТ 29322-2014 и практике сборки домашних щитов:
            от различий автомата, УЗО и дифавтомата до заземления TN-C-S/TT, обжима ПуГВ и выбора надёжных серий.
          </p>
          <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={onOpenBuilder}>
              <Cpu size={16} />
              Открыть конструктор DIN-щитов
            </button>
            <button type="button" className="btn" onClick={onOpenCalculators}>
              <Zap size={16} />
              Калькуляторы кабеля и УЗО
            </button>
          </div>
        </div>
        <div className="hero-metrics">
          <div className="metric-chip">
            <div className="metric-chip-val">230 / 400 В</div>
            <div className="metric-chip-label">ГОСТ 29322-2014</div>
          </div>
          <div className="metric-chip">
            <div className="metric-chip-val">14 узлов</div>
            <div className="metric-chip-label">анатомия щита</div>
          </div>
          <div className="metric-chip">
            <div className="metric-chip-val">≤ 30 мА</div>
            <div className="metric-chip-label">защита людей</div>
          </div>
        </div>
      </section>

      <div className="kb-layout">
        <aside className="kb-sidebar">
          <div className="kb-search-box">
            <Search size={15} className="kb-search-icon" />
            <input
              type="search"
              className="input"
              placeholder="Поиск: УЗО, TT, НШВИ, 230В..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <nav className="kb-nav-list" aria-label="Разделы справочника">
            {matchingChapters.map((ch) => (
              <button
                key={ch.id}
                type="button"
                className={`kb-nav-item ${effectiveChapter === ch.id ? 'active' : ''}`}
                onClick={() => {
                  setActiveChapter(ch.id);
                  if (window.innerWidth <= 1040 && typeof contentRef.current?.scrollIntoView === 'function') {
                    window.requestAnimationFrame(() => {
                      contentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    });
                  }
                }}
              >
                <span>{ch.shortTitle}</span>
              </button>
            ))}
            {matchingChapters.length === 0 && (
              <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', padding: '8px 6px' }}>
                По запросу «{query}» разделов не найдено. Попробуйте «УЗО», «кабель», «заземление» или «РН».
              </p>
            )}
          </nav>

          <div className="kb-sidebar-cheatsheet" style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink-muted)', marginBottom: 6 }}>
              БЫСТРАЯ ШПАРГАЛКА КАБЕЛЬ → АВТОМАТ
            </div>
            <div className="mono" style={{ fontSize: '0.79rem', display: 'grid', gap: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>1,5 мм² Cu</span>
                <strong>≤ 10 А (свет)</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>2,5 мм² Cu</span>
                <strong>≤ 16 А (розетки)</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>4,0 мм² Cu</span>
                <strong>≤ 25 А</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>6,0 мм² Cu</span>
                <strong>≤ 32 А (плита)</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>10,0 мм² Cu</span>
                <strong>≤ 50 А (ввод)</strong>
              </div>
            </div>
          </div>
        </aside>

        <div ref={contentRef} className="kb-content" style={{ scrollMarginTop: 108 }}>
          {effectiveChapter === 'basics' && (
            <>
              <div className="card">
                <div className="card-header">
                  <h2 className="section-heading" style={{ marginBottom: 0 }}>
                    <BookOpen size={20} color="var(--copper)" />
                    Три кита защиты: Автомат, УЗО и Дифавтомат
                  </h2>
                </div>
                <div className="grid-3">
                  <div className="card" style={{ background: 'var(--bg-canvas)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                      <strong>1. Автомат (АВ)</strong>
                      <span className="badge badge-steel mono">Сверхтоки</span>
                    </div>
                    <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                      Автоматический выключатель защищает <strong>кабель и его изоляцию</strong> от перегрузки и короткого замыкания.
                      Утечку в 0,1 А или даже 1–2 А он «не видит» и не должен отключать.
                    </p>
                  </div>
                  <div className="card" style={{ background: 'var(--bg-canvas)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                      <strong>2. УЗО (ВДТ)</strong>
                      <span className="badge badge-ok mono">Утечки тока</span>
                    </div>
                    <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                      Защищает <strong>человека</strong> от поражения током (порог неотпускания ≈10–15 мА, фибрилляция ≈50–80 мА).
                      <strong> Не имеет защиты от КЗ и перегрузки</strong> — в цепи с УЗО обязательно должен стоять автомат!
                    </p>
                  </div>
                  <div className="card" style={{ background: 'var(--bg-canvas)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                      <strong>3. Дифавтомат (АВДТ)</strong>
                      <span className="badge badge-copper mono">АВ + УЗО (1+2)</span>
                    </div>
                    <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                      Объединяет в одном корпусе обычный автомат и УЗО. Обеспечивает полную защиту <strong>одной линии</strong>{' '}
                      и от сверхтоков, и от утечек. Авария одной линии не отключает соседей.
                    </p>
                  </div>
                </div>
              </div>

              <CurrentProtectionSimulator />

              <div className="card">
                <h3 className="card-title" style={{ marginBottom: 12 }}>
                  <ShieldCheck size={18} color="var(--ok)" />
                  Четыре параметра выбора УЗО (ВДТ)
                </h3>
                <div className="grid-2" style={{ marginBottom: 14 }}>
                  <div>
                    <h4 style={{ fontSize: '0.94rem', marginBottom: 6 }}>1. Номинальный ток контактов (16 / 25 / 40 / 63 / 80 А)</h4>
                    <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                      Обозначается цифрой без буквы кривой (в отличие от автомата B16/C16). Показывает максимальный длительный
                      ток, который выдержат контакты УЗО. УЗО само ток не ограничивает — его защищает автомат!
                    </p>
                  </div>
                  <div>
                    <h4 style={{ fontSize: '0.94rem', marginBottom: 6 }}>2. Ток утечки (порог сработки 0,5–1,0 × IΔn)</h4>
                    <ul style={{ paddingLeft: 18, fontSize: '0.85rem', color: 'var(--ink-secondary)', display: 'grid', gap: 4 }}>
                      <li><strong className="mono">10 мА</strong> — особо влажные зоны (санузел, бойлер, тёплый пол). Вешать 1–2 линии, иначе возможны ложные сработки от естественной утечки.</li>
                      <li><strong className="mono">30 мА</strong> — <strong>максимальный</strong> порог для защиты человека и жилых групп!</li>
                      <li><strong className="mono">100 / 300 мА (S)</strong> — вводное селективное «противопожарное» УЗО.</li>
                    </ul>
                  </div>
                  <div>
                    <h4 style={{ fontSize: '0.94rem', marginBottom: 6 }}>3. Тип тока утечки: AC vs A vs F</h4>
                    <ul style={{ paddingLeft: 18, fontSize: '0.85rem', color: 'var(--ink-secondary)', display: 'grid', gap: 4 }}>
                      <li><strong className="mono">AC</strong> — только синусоидальный переменный ток (пробой ТЭНа, обмотки, перетёртый провод).</li>
                      <li><strong className="mono">A</strong> — переменный + пульсирующий постоянный ток (импульсные БП, LED-лампы, ПК, стиралки, индукция). <strong>Современный стандарт для жилья.</strong></li>
                      <li><strong className="mono">F</strong> — как A + высокочастотные утечки частотных преобразователей (инверторные стиралки, кондиционеры).</li>
                    </ul>
                  </div>
                  <div>
                    <h4 style={{ fontSize: '0.94rem', marginBottom: 6 }}>4. Электромеханическое vs Электронное</h4>
                    <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                      <strong>Электромеханическое</strong> работает от энергии самой утечки — сработает даже при обрыве нуля!
                      <strong> Электронное</strong> питается от сети (усилитель внутри): дешевле, но при обрыве нуля или скачке
                      теряет защиту или сгорает. В домашний щит ставьте электромеханику!
                    </p>
                  </div>
                </div>

                <div className="callout ok" style={{ marginBottom: 14 }}>
                  <CheckCircle2 size={18} className="callout-icon" />
                  <div>
                    <strong>Три железных правила подключения УЗО:</strong>
                    <ol style={{ paddingLeft: 18, marginTop: 4, display: 'grid', gap: 4 }}>
                      <li><strong>Защита по номиналу:</strong> вводной автомат ≤ номиналу УЗО (тогда после УЗО можно сколько угодно линий по току контактов), ЛИБО сумма номиналов нижестоящих автоматов ≤ номиналу УЗО.</li>
                      <li><strong>Изолированные нули:</strong> фаза и ноль каждой линии обязаны идти через <em>одно и то же</em> УЗО. Не смешивайте шины N разных УЗО и общую N!</li>
                      <li><strong>Регламент проверки:</strong> нажимайте кнопку <strong className="mono">TEST</strong> на каждом УЗО не реже раза в 3–6 месяцев (производители рекомендуют раз в месяц), <strong>предварительно отключив автоматы нагрузок</strong>, чтобы не коммутировать под нагрузкой.</li>
                    </ol>
                  </div>
                </div>

                <RcdWiringRulesDiagram />
              </div>

              <div className="card">
                <h3 className="card-title" style={{ marginBottom: 10 }}>
                  Кривые срабатывания автоматов (ВТХ: B, C, D)
                </h3>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Кривая</th>
                        <th>Мгновенная отсечка (КЗ)</th>
                        <th>Пример для 16 А</th>
                        <th>Где применять</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td><strong className="mono">B</strong></td>
                        <td className="mono">3–5 × In</td>
                        <td className="mono">48–80 А</td>
                        <td>Освещение, жилые розетки, старый фонд со слабым стояком (низкий ток КЗ — C может не сработать мгновенно!).</td>
                      </tr>
                      <tr>
                        <td><strong className="mono">C</strong></td>
                        <td className="mono">5–10 × In</td>
                        <td className="mono">80–160 А</td>
                        <td>Универсальный вариант в новых домах и 3Ф сетях с хорошим ТКЗ, насосы, компрессоры, электроинструмент, дифавтоматы.</td>
                      </tr>
                      <tr>
                        <td><strong className="mono">D</strong></td>
                        <td className="mono">10–20 × In</td>
                        <td className="mono">160–320 А</td>
                        <td>Мощные двигатели, станки, сварочные трансформаторы с огромными пусковыми токами (в быту почти не нужен).</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {effectiveChapter === 'anatomy' && (
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="section-heading" style={{ marginBottom: 4 }}>
                    <ShieldCheck size={20} color="var(--copper)" />
                    Анатомия грамотного щита: 14 узлов
                  </h2>
                  <p style={{ fontSize: '0.87rem', color: 'var(--ink-secondary)' }}>
                    Полный чеклист архитектуры надёжного щита, рассчитанного на десятки лет службы без переделок.
                  </p>
                </div>
              </div>

              <div className="anatomy-grid">
                {ANATOMY_ITEMS.map((item) => (
                  <article key={item.num} className="anatomy-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span className="anatomy-num">Узел #{item.num}</span>
                      <span
                        className={`badge ${
                          item.required === 'Обязательно'
                            ? 'badge-ok'
                            : item.required === 'Рекомендуется'
                              ? 'badge-steel'
                              : 'badge-neutral'
                        }`}
                      >
                        {item.required}
                      </span>
                    </div>
                    <h3 style={{ fontSize: '0.97rem', fontWeight: 800, lineHeight: 1.25 }}>{item.title}</h3>
                    <p style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-primary)' }}>{item.summary}</p>
                    <p style={{ fontSize: '0.83rem', color: 'var(--ink-secondary)' }}>{item.details}</p>
                    <div
                      style={{
                        marginTop: 'auto',
                        paddingTop: 8,
                        borderTop: '1px dashed var(--border)',
                        fontSize: '0.79rem',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      <strong>Совет:</strong> {item.tip}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}

          {effectiveChapter === 'earthing' && (
            <>
              <EarthingGuideSection />

              <EarthingSystemDiagram />

              <div className="card">
                <h2 className="section-heading">
                  <ShieldAlert size={20} color="var(--copper)" />
                  Устройство и проверка контура заземления
                </h2>
                <div className="grid-3" style={{ marginBottom: 14 }}>
                  <div className="card" style={{ background: 'var(--bg-canvas)' }}>
                    <strong>1. Выбор места</strong>
                    <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', marginTop: 6 }}>
                      Ищите стабильно влажный грунт (рядом с отмосткой или канавой, но не внутри сточной канавы).
                      Держите контур в стороне от пешеходных дорожек: при серьёзной аварии вокруг электродов возникает{' '}
                      <strong>шаговое напряжение</strong>, которое быстро падает с расстоянием.
                    </p>
                  </div>
                  <div className="card" style={{ background: 'var(--bg-canvas)' }}>
                    <strong>2. Надёжность соединений</strong>
                    <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', marginTop: 6 }}>
                      Оптимально — <strong>сварка</strong> с антикоррозийной защитой швов (битум/мастика, НЕ краска на электродах!).
                      Также допустимы сертифицированные омеднённые/нержавеющие модульно-штыревые комплекты на муфтах.
                      Ввод к ВРУ — стальной полосой (40×4 / 25×4) или проволокой ради механической прочности.
                    </p>
                  </div>
                  <div className="card" style={{ background: 'var(--bg-canvas)' }}>
                    <strong>3. Проверка контура</strong>
                    <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', marginTop: 6 }}>
                      Эталон — замер прибором (ИС-10, MRU). Для грубой бытовой оценки сравнивают напряжение на мощной
                      нагрузке (чайник/обогреватель 2 кВт) между <code>L–N</code> и <code>L–PE</code>. Если на <code>L–PE</code>{' '}
                      просадка минимальна — контур рабочий; если упало до 60–150 В — добивайте штыри.
                    </p>
                  </div>
                </div>

                <div className="callout danger">
                  <AlertTriangle size={20} className="callout-icon" />
                  <div>
                    <strong>Техника безопасности при «проверке чайником»!</strong> Проводя такой опыт, вы подаёте фазный потенциал
                    на контур заземления. Перед проверкой <strong>отключите контур от домашней шины PE</strong> (чтобы не вынести
                    опасное напряжение на корпуса стиралки/бойлера!), держите людей и животных подальше от штырей и используйте
                    изолированные щупы. Посчитать ориентировочное сопротивление в Омах можно во вкладке <strong>«Калькуляторы»</strong>.
                  </div>
                </div>
              </div>

              <div className="card">
                <h3 className="card-title" style={{ marginBottom: 10 }}>
                  <Zap size={18} color="var(--warn)" />
                  УЗИП / ОПН (ограничители импульсных перенапряжений): важные правила
                </h3>
                <div className="callout warn" style={{ marginBottom: 12 }}>
                  <AlertTriangle size={18} className="callout-icon" />
                  <div>
                    <strong>Важно о пожаробезопасности УЗИП на столбе!</strong> УЗИП (например, варисторные ОПН класса C / II)
                    при мощном грозовом импульсе или длительном перенапряжении (обрыв нуля) может пробиться накоротко и загореться.
                    Просто поставить одиночный ОПН в пластиковый или домашний щит без защиты и заземления — <strong>опасно</strong>!
                  </div>
                </div>
                <ul style={{ paddingLeft: 20, display: 'grid', gap: 7, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                  <li>
                    <strong>Каскадирование классов:</strong> при воздушном вводе (СИП/ВЛ) на вводе ставят <strong>Класс I+II</strong> (разрядник + варистор),
                    а не только класс II (C). Между ступенями нужна дистанция кабеля ≥10 м (или дроссель).
                  </li>
                  <li>
                    <strong>Обязательная защита от КЗ:</strong> перед УЗИП ставят плавкие предохранители gG (по паспорту УЗИП, обычно 63–125 А) —
                    модульный автомат при импульсе тока молнии может свариться.
                  </li>
                  <li>
                    <strong>Схема подключения по системе заземления (ГОСТ Р 50571.5.53-2013 разд. 534):</strong> для{' '}
                    <strong>TN-C-S / TN-S</strong> применяют схему <strong>4+0</strong> (3Ф) / <strong>2+0</strong> (1Ф) (либо 3+1 / 1+1), а для{' '}
                    <strong>TT</strong> — строго схему <strong>3+1</strong> (3Ф) / <strong>1+1</strong> (через разрядник между N и PE),
                    чтобы ток утечки при старении варистора не попал на ваш локальный контур PE.
                  </li>
                  <li>
                    <strong>Короткие проводники и контур:</strong> длина подключений УЗИП к фазам и шине PE должна быть минимальной (суммарно ≤0,5 м),
                    сечение к PE — не менее 16 мм² Cu (для класса I+II) или ≥ 6 мм² Cu (только класс II), и обязателен качественный контур заземления.
                  </li>
                  <li>
                    <strong>Контроль состояния:</strong> периодически проверяйте индикаторные окошки картриджей (зелёный — исправен, красный — заменить).
                  </li>
                </ul>
              </div>
            </>
          )}

          {effectiveChapter === 'cables' && (
            <>
              <div className="card">
                <h2 className="section-heading">
                  <Wrench size={20} color="var(--copper)" />
                  Сводная таблица: сечение, диаметр ГОСТ, автомат, НШВИ и затяжка
                </h2>
                <div className="table-wrap" style={{ marginBottom: 14 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Сечение (Cu)</th>
                        <th>Ø жилы (ГОСТ)</th>
                        <th>Макс. АВ</th>
                        <th>Мощность 1Ф / 3Ф</th>
                        <th>НШВИ / НШВИ(2)</th>
                        <th>Затяжка</th>
                        <th>Типовое применение</th>
                      </tr>
                    </thead>
                    <tbody>
                      {CABLE_TABLE.map((row) => (
                        <tr key={row.section}>
                          <td className="mono"><strong>{row.section} мм²</strong></td>
                          <td className="mono">
                            {row.diameterGost}
                            <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>{row.minDiameterGost}</div>
                          </td>
                          <td className="mono">
                            <strong>≤ {row.maxBreakerA} А</strong>
                            <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>{row.recommendedCurve}</div>
                          </td>
                          <td className="mono">{row.maxPower1F} / {row.maxPower3F}</td>
                          <td className="mono">
                            {row.nshvi}
                            <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>{row.nshvi2}</div>
                          </td>
                          <td className="mono">{row.torqueNm}</td>
                          <td>{row.typicalUse}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="callout info" style={{ marginBottom: 12 }}>
                  <Info size={18} className="callout-icon" />
                  <div>
                    <strong>Почему в таблице указано сопротивление R₂₀ и АВ ≤ 16 А на 2,5 мм²?</strong> По{' '}
                    <strong>ГОСТ 22483-2021 (IEC 60228)</strong> нормируется электрическое сопротивление жилы при 20 °C (Ом/км),
                    а не строгий диаметр. Автомат подбирается по <strong>ГОСТ Р 50571.4.43-2012 (п. 433.1)</strong> и{' '}
                    <strong>ГОСТ IEC 60898-1-2020</strong> с учётом тока гарантированного срабатывания за 1 час{' '}
                    <strong>I₂ ≤ 1,45 × Iz</strong> (у автоматов IEC 60898-1: <strong>I₂ = 1,45 × In</strong>, для АВ 16 А это 23,2 А — соответствует скрытой прокладке 2,5 мм² Cu) и лимита розеток 16 А (<strong>ГОСТ IEC 60884-1</strong>).
                  </div>
                </div>

                <div className="callout info">
                  <Info size={18} className="callout-icon" />
                  <div>
                    <strong>Сборка щита проводом ПуГВ (бывший ПВ-3) и обжим НШВИ:</strong> гибкую многопроволочную жилу
                    зачищают точно по длине металлической трубки гильзы, <strong>не скручивают</strong> (иначе жилы ложатся неравномерно
                    и гильза хуже обжимается) и прессуют клещами с квадратным/трапециевидным профилем (ПКВк-6/10/16). Для подключения
                    двух проводов в одну клемму используйте двойные гильзы <strong>НШВИ(2)</strong> — запрещено зажимать два провода
                    разного сечения под один винт без двойного наконечника!
                  </div>
                </div>
              </div>

              <div className="card">
                <h3 className="card-title" style={{ marginBottom: 12 }}>Цветовая маркировка жил по ГОСТ 33542-2015</h3>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Проводник</th>
                        <th>Цвет изоляции</th>
                        <th>Назначение</th>
                        <th>Норматив</th>
                      </tr>
                    </thead>
                    <tbody>
                      {WIRE_COLORS.map((row) => (
                        <tr key={row.conductor}>
                          <td className="mono"><strong>{row.conductor}</strong></td>
                          <td>
                            <span className="wire-swatch">
                              <span className="wire-bar" style={{ background: row.cssColor }} />
                              <span>{row.colorName}</span>
                            </span>
                          </td>
                          <td>{row.meaning}</td>
                          <td className="mono" style={{ fontSize: '0.78rem' }}>{row.standard}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card">
                <h3 className="card-title" style={{ marginBottom: 12 }}>Выбор марки кабеля для дома, земли и щита</h3>
                <div style={{ display: 'grid', gap: 10 }}>
                  {CABLE_TYPES_GUIDE.map((item) => (
                    <div
                      key={item.mark}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '12px 14px',
                        background: 'var(--bg-canvas)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                        <strong className="mono">{item.mark}</strong>
                        <span className="badge badge-neutral">{item.where}</span>
                      </div>
                      <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', marginBottom: 4 }}>{item.pros}</p>
                      <p style={{ fontSize: '0.82rem', color: 'var(--warn)' }}>
                        <strong>Нюанс:</strong> {item.warning}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <AluminumVsCopperTable />
            </>
          )}

          {effectiveChapter === 'methodology' && (
            <>
              <div className="card">
                <h2 className="section-heading">
                  <Zap size={20} color="var(--copper)" />
                  Практическая методика: 1 фаза vs 3 фазы и селективность
                </h2>
                <div className="grid-2" style={{ marginBottom: 14 }}>
                  <div className="card" style={{ background: 'var(--bg-canvas)' }}>
                    <span className="badge badge-steel" style={{ marginBottom: 8 }}>Однофазный щит (квартира / дача)</span>
                    <h3 style={{ fontSize: '1rem', marginBottom: 6 }}>Групповые УЗО (тип A) + Автоматы кривой B</h3>
                    <ul style={{ paddingLeft: 18, fontSize: '0.86rem', color: 'var(--ink-secondary)', display: 'grid', gap: 6 }}>
                      <li>На старом/слабом стояке (малый ток КЗ) автомат кривой <strong>B</strong> гарантированно отработает быстрее, чем C.</li>
                      <li>Оптимально 2–3 групповых УЗО 40–63 А 30 мА (тип A) + отдельное УЗО/диф 10 мА на санузел и мокрые приборы.</li>
                      <li>Не дублируйте вводной автомат из этажного щита — в квартирном щите ставьте <strong>рубильник 2P 63 А</strong>.</li>
                    </ul>
                  </div>

                  <div className="card" style={{ background: 'var(--bg-canvas)' }}>
                    <span className="badge badge-copper" style={{ marginBottom: 8 }}>Трёхфазный щит (частный дом 15 кВт / 3×25 А)</span>
                    <h3 style={{ fontSize: '1rem', marginBottom: 6 }}>Дифавтоматы / 3 групповых УЗО + 3× однофазных РН</h3>
                    <ul style={{ paddingLeft: 18, fontSize: '0.86rem', color: 'var(--ink-secondary)', display: 'grid', gap: 6 }}>
                      <li>На 3 фазах обычно новая линия и хороший ТКЗ — спокойно подходят дифавтоматы/автоматы кривой <strong>C</strong> (или B на свет/розетки).</li>
                      <li>Ставьте <strong>три однофазных РН</strong> (по одному на фазу), а не одно 3-фазное: если «ушла» L1, свет и холодильник на L2/L3 продолжат работать.</li>
                      <li>Ставьте <strong>кросс-модуль 4×7 / 4×11</strong> — перекинуть перегруженную линию на свободную фазу можно за 2 минуты.</li>
                    </ul>
                  </div>
                </div>

                <div className="callout warn" style={{ marginBottom: 14 }}>
                  <AlertTriangle size={18} className="callout-icon" />
                  <div>
                    <strong>Честно про селективность на 3 фазах 15 кВт (ввод C25 на столбе):</strong> при жёстком коротком замыкании
                    (ток 300–600 А) одновременно попадут в зону мгновенной отсечки и квартирный B16/C16, и уличный C25!
                    Обычной модулькой полную селективность по КЗ на 25 А получить <strong>невозможно</strong>. Решений два:
                    либо смириться с редким выходом к столбу при жёстком КЗ, либо ставить на ввод дорогой селективный автомат
                    категории применения <strong>B</strong> (например, ABB S750DR), учитывая его стоимость и сохранность в уличном щите.
                    А вот <strong>по перегрузке</strong> и <strong>по току утечки</strong> (селективное УЗО S 100/300 мА на столбе → 30 мА дома)
                    селективность работает идеально!
                  </div>
                </div>
              </div>

              <div className="card">
                <h3 className="card-title" style={{ marginBottom: 10 }}>
                  Актуальные уставки реле напряжения (ГОСТ 29322-2014 vs старые 220 В)
                </h3>
                <div className="callout info" style={{ marginBottom: 14 }}>
                  <Info size={18} className="callout-icon" />
                  <div>
                    <strong>Важное обновление к старым заметкам:</strong> раньше стандартом было 220 В, и многие ставили
                    верхний порог РН на <code>235–240 В</code>. По действующему <strong>ГОСТ 29322-2014</strong> стандартное
                    напряжение сети — <strong>230 В ±10% (207–253 В)</strong>. Современная бытовая техника рассчитана на этот диапазон.
                    Если оставить верхний предел 235 В, в современной сети реле будет постоянно ложно отключать дом!
                  </div>
                </div>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Режим сети</th>
                        <th>Нижний порог (Umin)</th>
                        <th>Верхний порог (Umax)</th>
                        <th>Задержка включения</th>
                        <th>Комментарий</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td><strong>Стандартная / новая сеть</strong></td>
                        <td className="mono">190–195 В</td>
                        <td className="mono">250–255 В</td>
                        <td className="mono">180–300 с (холодильник)</td>
                        <td>Золотая середина по ГОСТ 230 В ±10% без ложных срабатываний.</td>
                      </tr>
                      <tr>
                        <td><strong>Слабый сельский стояк / СНТ</strong></td>
                        <td className="mono">175–185 В</td>
                        <td className="mono">255–260 В</td>
                        <td className="mono">180–300 с</td>
                        <td>Позволяет не гасить свет при кратковременной просадке (напр. 190–195 В), защищая от реального обрыва нуля (&gt;260 В).</td>
                      </tr>
                      <tr>
                        <td><strong>Линия света / без компрессоров</strong></td>
                        <td className="mono">185–190 В</td>
                        <td className="mono">250–255 В</td>
                        <td className="mono">10–15 с</td>
                        <td>Если холодильник/кондиционер на отдельной фазе/РН, на остальные фазы можно ставить короткую задержку.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {effectiveChapter === 'brands' && (
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="section-heading" style={{ marginBottom: 4 }}>
                    <ShieldCheck size={20} color="var(--copper)" />
                    Гид по производителям и сериям оборудования
                  </h2>
                  <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                    Обезличенная практическая шпаргалка по проверенным линейкам для каждого узла щита — от премиума до разумного стандарта.
                  </p>
                </div>
              </div>

              <div style={{ display: 'grid', gap: 14 }}>
                {MANUFACTURER_RECS.map((rec) => (
                  <div
                    key={rec.kind}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-md)',
                      padding: '15px 16px',
                      background: 'var(--bg-canvas)',
                    }}
                  >
                    <h3 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: 8 }}>{rec.categoryTitle}</h3>
                    <ul style={{ paddingLeft: 18, fontSize: '0.84rem', color: 'var(--ink-secondary)', marginBottom: 10, display: 'grid', gap: 3 }}>
                      {rec.keySelectionTips.map((tip) => (
                        <li key={tip}>{tip}</li>
                      ))}
                    </ul>
                    <div className="grid-3">
                      {rec.tiers.map((tier) => (
                        <div
                          key={tier.tier}
                          style={{
                            background: 'var(--bg-surface)',
                            border: '1px solid var(--border)',
                            borderRadius: 'var(--radius-sm)',
                            padding: '10px 12px',
                          }}
                        >
                          <span
                            className={`badge ${
                              tier.tier === 'Премиум'
                                ? 'badge-copper'
                                : tier.tier === 'Надёжный стандарт'
                                  ? 'badge-ok'
                                  : 'badge-neutral'
                            }`}
                            style={{ marginBottom: 6 }}
                          >
                            {tier.tier}
                          </span>
                          <div style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: 4 }}>{tier.brands}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>{tier.note}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {effectiveChapter === 'crimping' && <CrimpingChapter />}

          {effectiveChapter === 'glossary' && <GlossaryChapter />}

          {effectiveChapter === 'quiz' && <QuizChapter />}

          {effectiveChapter === 'sources' && <SourcesChapter />}
        </div>
      </div>
    </div>
  );
}
