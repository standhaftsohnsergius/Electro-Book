import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  RotateCcw,
  Search,
  ShieldAlert,
  Stethoscope,
  Wrench,
} from 'lucide-react';

interface SymptomCase {
  id: string;
  symptom: string;
  tag: string;
  severity: 'danger' | 'warn' | 'info';
  causes: string[];
  steps: string[];
  neverDo: string;
}

const SYMPTOMS: SymptomCase[] = [
  {
    id: 'rcd-instant',
    symptom: 'Выбивает УЗО сразу при включении (не взводится)',
    tag: 'Дифзащита',
    severity: 'danger',
    causes: [
      'Смешаны нули (N) после разных УЗО или ноль взят с общей шины до УЗО.',
      'Случайное замыкание N и PE за УЗО (часто в розетке, клеммнике или при сверлении стены).',
      'Прямой пробой фазы/ТЭНа на заземлённый корпус прибора.',
    ],
    steps: [
      'Отключите ВСЕ автоматы, стоящие после этого УЗО, и попробуйте взвести УЗО.',
      'Если УЗО не взводится даже при выключенных автоматах — замкнуты N и PE после УЗО (или само УЗО неисправно). Проверьте шину N этого УЗО.',
      'Если взвелось — включайте автоматы по одному. На каком выбьет, на той линии утечка или перепутанный ноль.',
      'Отключите все вилки из розеток найденной линии (особенно стиралку, бойлер, духовку, ПММ) и проверьте снова.',
    ],
    neverDo: 'Никогда не «закорачивайте» УЗО и не снимайте землю PE с прибора, чтобы «перестало выбивать» — это смертельно опасно!',
  },
  {
    id: 'rcd-random',
    symptom: 'УЗО выбивает периодически / случайно (раз в день или неделю)',
    tag: 'Дифзащита',
    severity: 'warn',
    causes: [
      'Накопление естественных токов утечки: слишком много линий или длинных кабелей под одним УЗО (особенно на 10 мА).',
      'Постепенно пробивает ТЭН стиральной машины, посудомойки или водонагревателя (проявляется только при нагреве!).',
      'Влага в уличной розетке, фонаре, распаечной коробке на террасе или в санузле.',
      'УЗО типа AC «слепнет» на пульсирующем DC (нужен тип A) либо ложно срабатывает на помехи (помогает помехоустойчивое тип A-SI / AP-R или тип F).',
    ],
    steps: [
      'Зафиксируйте момент сработки: совпадает ли с нагревом бойлера, циклом стирки, дождём на улице?',
      'Временно отключите уличные линии и влажные потребители, понаблюдайте.',
      'Проверьте сопротивление изоляции линии мегаомметром (норма ≥ 1,0 МОм при 500 В DC по ГОСТ Р 50571.16-2019 табл. 6.1; устар. минимум ПУЭ — 0,5 МОм) или перекиньте часть линий на второе УЗО.',
    ],
    neverDo: 'Не меняйте УЗО 30 мА на 100/300 мА на розеточных группах — 100 мА человека не защищает!',
  },
  {
    id: 'tingle-appliance',
    symptom: 'Щиплет током от корпуса стиральной машины / бойлера / ПК',
    tag: 'Заземление',
    severity: 'danger',
    causes: [
      'Нет реального заземления (PE в розетке отсутствует или оборван в щите/коробке).',
      'Если PE есть: отсутствует СУП/ДСУП (разность потенциалов между корпусом и трубами/ванной) либо отгорел PEN-проводник на стояке/ВЛ в TN-C-S.',
      'Сетевой фильтр (Y-конденсаторы) внутри техники штатно даёт ~110–115 В малого тока на незаземлённый корпус.',
      'Опасный пробой изоляции на корпус (при наличии PE и УЗО защита отключилась бы мгновенно).',
    ],
    steps: [
      'Отключите прибор от сети и проверьте наличие и непрерывность жилы PE от розетки до шины PE в щите.',
      'Убедитесь, что линия защищена исправным УЗО 30 мА (или 10 мА для ванной) — нажмите кнопку TEST.',
      'В старых домах без PE (двухпроводка) запрещено «занулять» розетку перемычкой N–PE! Вместо этого обязательно поставьте УЗО 30/10 мА.',
    ],
    neverDo: 'КАТЕГОРИЧЕСКИ запрещено ставить перемычку между N и PE в розетке — при обрыве нуля в подъезде на корпусе стиралки окажется полные 230 В!',
  },
  {
    id: 'pole-breaker-trips',
    symptom: 'При КЗ дома выбивает вводной автомат на столбе (3×25 А)',
    tag: 'Селективность',
    severity: 'warn',
    causes: [
      'Ток короткого замыкания (300–600 А) превышает мгновенную электромагнитную отсечку и домашнего B16/C16, и вводного C25 (125–250 А).',
      'Обычные модульные автоматы не дают полной селективности по КЗ на таком близком номинале (16 А vs 25 А).',
    ],
    steps: [
      'Сначала найдите и устраните причину КЗ дома (часто перегорающая лампа накаливания, неисправный удлинитель или блок питания).',
      'Убедитесь, что в домашнем щите не стоит лишний дублирующий вводной автомат — вместо него должен быть рубильник.',
      'Для бытовых линий (особенно 1Ф) ставьте кривую B (B10/B16) — при малом ТКЗ шанс селективности выше, но при жёстком КЗ на 3×25 А полную селективность даёт только селективный вводной автомат категории применения B (напр. S750DR).',
    ],
    neverDo: 'Не ставьте на столбе автомат завышенного номинала (например C50 на кабель 4–6 мм²) ради «селективности».',
  },
  {
    id: 'voltage-relay-trips',
    symptom: 'Прыгает свет / часто срабатывает реле напряжения (РН)',
    tag: 'Напряжение',
    severity: 'warn',
    causes: [
      'Стоят устаревшие пороги под 220 В (например верхний 235–240 В), тогда как современная сеть по ГОСТ 230 В ±10% легко держит 242–248 В.',
      'Плохой контакт нуля в щите, на столбе или в этажном стояке (при включении чайника напряжение проседает на одной фазе и растёт на другой!).',
      'Слабый тонкий стояк / длинная сельская линия с сильными просадками.',
    ],
    steps: [
      'Посмотрите на дисплее РН причину последнего отключения (высокое Umax или низкое Umin).',
      'Если РН отрубает на 238–248 В — поднимите верхний порог до 250–255 В (это норма ГОСТ 29322-2014).',
      'Если при включении мощной нагрузки на L1 напряжение на L2/L3 резко подскакивает выше 255 В — СРОЧНО ищите подгорающий ноль в щитке или вызывайте сетевую компанию!',
    ],
    neverDo: 'Никогда не отключайте и не обходите реле напряжения при частых сработках по >260 В — оно прямо сейчас спасает всю технику от обрыва нуля!',
  },
  {
    id: 'hot-terminal',
    symptom: 'Греется автомат, клемма или пахнет пластиком в щите',
    tag: 'Пожароопасность',
    severity: 'danger',
    causes: [
      'Ослабленный винт клеммы (медь со временем «течёт», алюминий окисляется и ослабевает ещё быстрее).',
      'Мягкий провод ПуГВ зажат без наконечника НШВИ или зажаты 2 провода разного сечения под один винт.',
      'Прямой контакт меди и алюминия без переходной клеммы / биметаллической шайбы.',
      'Сильно заниженный ТУ-кабель или подгоревшие внутренние контакты дешёвого автомата.',
    ],
    steps: [
      'Немедленно обесточьте щит вводным рубильником (или автоматом на столбе).',
      'Осмотрите потемневшую изоляцию и оплавленный пластик. Потемневший провод нужно обрезать до чистой меди, оплавленный автомат — заменить.',
      'Переобожмите ПуГВ свежим НШВИ и протяните клеммы строго по паспорту (силовые АВ: 2–3 Н·м; клеммы РН, контакторов и латунных шин N/PE: 0,5–1,2 Н·м — не сорвите резьбу!).',
    ],
    neverDo: 'Не оставляйте почерневший/подгоревший автомат «ещё поработать» — переходное сопротивление будет только расти до возгорания.',
  },
  {
    id: 'buzzing-contactor',
    symptom: 'Гудит контактор в щите (особенно слышно ночью)',
    tag: 'Автоматика',
    severity: 'info',
    causes: [
      'Установлен обычный контактор с катушкой переменного тока (AC) 50 Гц без встроенного выпрямителя.',
      'Загрязнение сердечника магнитопровода или пониженное напряжение сети (<195 В).',
    ],
    steps: [
      'Проверьте маркировку контактора: бесшумные серии имеют встроенный диодный мост (питание AC/DC, напр. ABB ESB…N, Hager ESC…S, тихие версии IEK ARMAT).',
      'Для мастер-выключателя в квартире замените гудящий AC-контактор на бесшумную модель AC/DC или перенесите в техпомещение.',
    ],
    neverDo: 'Не пытайтесь разбирать контактор и подпиливать/склеивать магнитопровод — это нарушает тепловой режим катушки.',
  },
  {
    id: 'missing-phase',
    symptom: 'В 3-фазном доме пропала одна фаза (часть розеток не работает)',
    tag: '3 фазы',
    severity: 'warn',
    causes: [
      'Сработало одно из трёх однофазных реле напряжения (по скачку или просадке именно на этой фазе).',
      'Отключилось одно групповое УЗО или дифавтомат на этой фазе.',
      'Обрыв фазного провода на ВЛ / сгорел предохранитель на подстанции / ослаб контакт на столбе.',
    ],
    steps: [
      'Посмотрите на экраны трёх однофазных РН: если на одном горит ошибка/таймер, подождите задержку повторного включения (3–5 мин).',
      'Если экран одного РН полностью погас — проверьте напряжение на клеммах до РН и состояние автомата в ЩУ на столбе.',
      'При затянувшейся аварии на ВЛ можно временно перекинуть 1-фазную критичную линию (котёл/холодильник) на живую фазу на кросс-модуле (обязательно обесточив щит!).',
    ],
    neverDo: 'Не перекидывайте провода под напряжением и НИКОГДА не объединяйте 2–3 фазы одного 3Ф-кабеля (котёл/плита) на одну живую фазу — ток общего нуля вырастет в 2–3 раза и расплавит кабель!',
  },
  {
    id: 'spd-red-flag',
    symptom: 'После грозы красное окошко УЗИП или сгорела вставка gG',
    tag: 'УЗИП / Гроза',
    severity: 'danger',
    causes: [
      'УЗИП принял мощный грозовой или коммутационный импульс и отработал свой ресурс (терморасцепитель отстрелил варистор).',
      'Длительное перенапряжение (обрыв нуля 350–400 В) перегрело варисторный модуль до пробоя.',
      'Неисправность или высокий Uc не выдержал старый варистор.',
    ],
    steps: [
      'Обесточьте щит вышестоящим аппаратом (в ЩУ на опоре / рубильником до УЗИП) и проверьте отсутствие напряжения индикатором/мультиметром.',
      'Проверьте целостность плавких вставок gG (если они есть) и осмотрите корпус держателя на предмет копоти и запаха.',
      'Замените отработавший сменный картридж на идентичный по классу (T1/T2), схеме (4+0 / 3+1) и Uc/Up. Обязательно проверьте затяжку проводника к шине PE.',
    ],
    neverDo: 'Не оставляйте красное окошко «до следующей весны» (в параллельной схеме дом остался без грозозащиты!) и не меняйте вставки gG на «жучки» или более высокий номинал.',
  },
];

interface ChecklistGroup {
  id: string;
  title: string;
  items: string[];
}

const CHECKLIST_GROUPS: ChecklistGroup[] = [
  {
    id: 'design',
    title: '1. Перед проектированием и закупкой щита',
    items: [
      'Определена система заземления (TN-C-S, TN-S или TT) и схема ввода (1Ф/3Ф, номинал вводного автомата).',
      'Каждая кабельная линия проверена по связке сечение → автомат (1,5 мм² ≤ 10 А, 2,5 мм² ≤ 16 А, 4 мм² ≤ 25 А, 6 мм² ≤ 32 А).',
      'Все УЗО выбраны электромеханическими, на жилые группы — тип A, на влажные зоны — 10–30 мА, на ввод — селективное S.',
      'Проверено правило защиты УЗО: вводной АВ ≤ номиналу УЗО ИЛИ сумма нижестоящих АВ ≤ номиналу УЗО.',
      'Заложен вводной рубильник (63 А; для TT — с разрывом нуля 4P/2P) и реле напряжения (на 3Ф — три однофазных РН).',
      'Выделена неотключаемая группа под своим УЗО/АВДТ 30 мА тип A (холодильник, котёл, роутер/HA) и отдельный B2–B6 на автоматику/катушки (без УЗО — только стационарная ОПС в TN).',
      'Корпус щита выбран с резервом свободного места не менее 20–30% под жгуты, клеммы и будущее расширение.',
      'Закуплены ПуГВ нужных цветов (L1/L2/L3/N/PE), НШВИ и НШВИ(2), гребёнки PIN/FORK и изолированные шины N по числу УЗО.',
    ],
  },
  {
    id: 'commissioning',
    title: '2. Сборка, протяжка и первый пуск щита',
    items: [
      'Силовая внутренняя разводка уложена за DIN-рейками свободно (без тугих стяжек), жилы ПуГВ обжаты в НШВИ без скручивания.',
      'Каждое УЗО имеет свою строго изолированную нулевую шину N; перемычек между N разных УЗО и между N и PE после УЗО нет.',
      'При схеме TN-C-S разделение PEN выполнено ДО вводного рубильника и учёта; при TT шина N полностью изолирована от PE.',
      'ВСЕ винтовые клеммы протянуты строго по паспорту (силовые АВ: 2–3 Н·м; РН, контакторы, шины N/PE: 0,5–1,2 Н·м) и проверены лёгким подёргиванием жилы.',
      'ДО подачи напряжения мультиметром (прозвонка/сопротивление) проверено отсутствие КЗ между L1/L2/L3, N и PE!',
      'Наклеена читаемая маркировка 18 мм на пластрон и продублирована расшифровка линий внутри дверцы щита.',
      'Подано напряжение на вводной рубильник при выключенных групповых автоматах; выставлены уставки РН (190–255 В, задержка 180–300 с).',
      'Проверена работа каждого УЗО и дифавтомата кнопкой TEST (мгновенно для 10/30 мА; задержка 0,13–0,5 с для селективного типа S).',
      'Поочерёдно включены линии, проверена фазировка розеток и отсутствие перегрева клемм под нагрузкой.',
      'Запланирована контрольная повторная протяжка всех винтовых клемм через 2–4 недели эксплуатации (после усадки меди).',
    ],
  },
];

const CHECKLIST_STORAGE_KEY = 'electro-book:checklists:v1';
const RCD_TEST_STORAGE_KEY = 'electro-book:rcd-last-test:v1';

export function DiagnosticsSection() {
  const [selectedSymptomId, setSelectedSymptomId] = useState<string>(SYMPTOMS[0].id);
  const [search, setSearch] = useState('');
  const detailRef = useRef<HTMLDivElement | null>(null);
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const [lastRcdTestIso, setLastRcdTestIso] = useState<string | null>(() => {
    try {
      return localStorage.getItem(RCD_TEST_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checkedMap));
    } catch {
      // ignore storage errors
    }
  }, [checkedMap]);

  const normalizedSearch = search.trim().toLowerCase();
  const filteredSymptoms = SYMPTOMS.filter(
    (s) =>
      !normalizedSearch ||
      s.symptom.toLowerCase().includes(normalizedSearch) ||
      s.tag.toLowerCase().includes(normalizedSearch) ||
      s.causes.some((c) => c.toLowerCase().includes(normalizedSearch)),
  );

  const currentSymptom =
    filteredSymptoms.find((s) => s.id === selectedSymptomId) ?? filteredSymptoms[0] ?? SYMPTOMS[0];

  const toggleItem = (key: string) => {
    setCheckedMap((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const resetChecklist = (groupId: string) => {
    setCheckedMap((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((k) => {
        if (k.startsWith(`${groupId}:`)) delete next[k];
      });
      return next;
    });
  };

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const markRcdTestedToday = () => {
    const now = Date.now();
    const iso = new Date(now).toISOString();
    setNowMs(now);
    setLastRcdTestIso(iso);
    try {
      localStorage.setItem(RCD_TEST_STORAGE_KEY, iso);
    } catch {
      // ignore storage errors
    }
  };

  const parsedLastTestMs = lastRcdTestIso ? new Date(lastRcdTestIso).getTime() : NaN;
  const daysSinceRcdTest = Number.isFinite(parsedLastTestMs)
    ? Math.max(0, Math.floor((nowMs - parsedLastTestMs) / (1000 * 60 * 60 * 24)))
    : null;

  return (
    <div>
      <section className="page-hero">
        <div>
          <h1>Диагност неисправностей и чеклисты приёмки</h1>
          <p>
            Пошаговый поиск причин аварий в электрощите («выбивает УЗО», «щиплет стиралка», «греется клемма»,
            «пропала фаза»), а также сохраняемые чеклисты сборки, протяжки и регламента проверки кнопки TEST УЗО.
          </p>
        </div>
        <div className="hero-metrics">
          <div className="metric-chip">
            <div className="metric-chip-val">{SYMPTOMS.length} сценариев</div>
            <div className="metric-chip-label">быстрый поиск</div>
          </div>
          <div className="metric-chip">
            <div className="metric-chip-val">
              {daysSinceRcdTest === null ? 'Не задано' : `${daysSinceRcdTest} дн.`}
            </div>
            <div className="metric-chip-label">с теста УЗО</div>
          </div>
        </div>
      </section>

      {/* Symptom Troubleshooter */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <h2 className="section-heading" style={{ marginBottom: 0 }}>
            <Stethoscope size={20} color="var(--copper)" />
            Интерактивный диагност по симптомам
          </h2>
          <div className="kb-search-box" style={{ marginBottom: 0, width: '100%', maxWidth: 320 }}>
            <Search size={15} className="kb-search-icon" />
            <input
              type="search"
              className="input"
              placeholder="Поиск: УЗО, стиралка, ноль..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="kb-layout" style={{ gridTemplateColumns: 'minmax(260px, 340px) minmax(0, 1fr)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredSymptoms.length === 0 ? (
              <div className="callout info">
                <div>По запросу «{search}» симптомы не найдены.</div>
              </div>
            ) : (
              filteredSymptoms.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`symptom-card ${currentSymptom.id === s.id ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedSymptomId(s.id);
                    if (window.innerWidth <= 1040 && typeof detailRef.current?.scrollIntoView === 'function') {
                      window.requestAnimationFrame(() => {
                        detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      });
                    }
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span
                      className={`badge ${
                        s.severity === 'danger' ? 'badge-danger' : s.severity === 'warn' ? 'badge-warn' : 'badge-steel'
                      }`}
                    >
                      {s.tag}
                    </span>
                  </div>
                  <strong style={{ fontSize: '0.89rem', lineHeight: 1.3 }}>{s.symptom}</strong>
                </button>
              ))
            )}
          </div>

          <div
            ref={detailRef}
            className="diag-detail-sticky"
            style={{
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              padding: '18px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              scrollMarginTop: 108,
            }}
          >
            <div>
              <span
                className={`badge ${
                  currentSymptom.severity === 'danger'
                    ? 'badge-danger'
                    : currentSymptom.severity === 'warn'
                      ? 'badge-warn'
                      : 'badge-steel'
                }`}
                style={{ marginBottom: 8 }}
              >
                {currentSymptom.tag}
              </span>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800 }}>{currentSymptom.symptom}</h3>
            </div>

            <div>
              <h4 style={{ fontSize: '0.9rem', fontWeight: 800, marginBottom: 6, color: 'var(--steel)' }}>
                Вероятные причины
              </h4>
              <ul style={{ paddingLeft: 18, fontSize: '0.88rem', color: 'var(--ink-secondary)', display: 'grid', gap: 5 }}>
                {currentSymptom.causes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>

            <div>
              <h4 style={{ fontSize: '0.9rem', fontWeight: 800, marginBottom: 6, color: 'var(--ok)' }}>
                Пошаговая диагностика
              </h4>
              <ol style={{ paddingLeft: 20, fontSize: '0.88rem', color: 'var(--ink-primary)', display: 'grid', gap: 6 }}>
                {currentSymptom.steps.map((st) => (
                  <li key={st}>{st}</li>
                ))}
              </ol>
            </div>

            <div className="callout danger">
              <ShieldAlert size={18} className="callout-icon" />
              <div>
                <strong>Чего НЕ делать:</strong> {currentSymptom.neverDo}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* RCD Test Tracker */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Wrench size={18} color="var(--copper)" />
              Регламент обслуживания: трекер кнопки «TEST» на УЗО
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
              Нажимайте кнопку <strong className="mono">TEST</strong> на каждом УЗО и дифавтомате не реже раза в 3–6 месяцев
              (предварительно отключив автоматы потребителей, чтобы не рвать контакты под нагрузкой!).
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={markRcdTestedToday}>
            <CheckCircle2 size={15} />
            Отметить: проверил УЗО сегодня
          </button>
        </div>

        <div
          className={`callout ${
            daysSinceRcdTest === null ? 'info' : daysSinceRcdTest > 180 ? 'danger' : daysSinceRcdTest > 90 ? 'warn' : 'ok'
          }`}
        >
          {daysSinceRcdTest !== null && daysSinceRcdTest > 180 ? (
            <AlertTriangle size={18} className="callout-icon" />
          ) : (
            <CheckCircle2 size={18} className="callout-icon" />
          )}
          <div>
            {daysSinceRcdTest === null ? (
              <span>
                Дата последней проверки ещё не сохранена. Пройдитесь по щиту, отключите автоматы нагрузок, проверьте
                сработку каждого УЗО кнопкой <strong>TEST</strong> и нажмите кнопку выше — дата сохранится в браузере.
              </span>
            ) : (
              <span>
                Последняя проверка:{' '}
                <strong className="mono">{new Date(lastRcdTestIso!).toLocaleDateString('ru-RU')}</strong> (прошло{' '}
                <strong className="mono">{daysSinceRcdTest} дн.</strong>).{' '}
                {daysSinceRcdTest > 180
                  ? 'Прошло более 6 месяцев — пора провести регламентную проверку УЗО!'
                  : `До следующего 6-месячного срока осталось примерно ${Math.max(0, 180 - daysSinceRcdTest)} дн.`}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Persistent Checklists */}
      <div className="grid-2">
        {CHECKLIST_GROUPS.map((group) => {
          const doneCount = group.items.filter((_, i) => checkedMap[`${group.id}:${i}`]).length;
          const pct = Math.round((doneCount / group.items.length) * 100);
          return (
            <div key={group.id} className="card">
              <div className="card-header">
                <div>
                  <h3 className="card-title">
                    <ClipboardCheck size={18} color="var(--copper)" />
                    {group.title}
                  </h3>
                  <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginTop: 2 }} className="mono">
                    Выполнено {doneCount} из {group.items.length} ({pct}%)
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => resetChecklist(group.id)}
                  title="Сбросить галочки"
                >
                  <RotateCcw size={13} />
                  Сброс
                </button>
              </div>

              <div className="progress-track" style={{ marginBottom: 12 }}>
                <div className="progress-fill" style={{ width: `${pct}%`, background: 'var(--ok)' }} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {group.items.map((text, idx) => {
                  const key = `${group.id}:${idx}`;
                  const checked = Boolean(checkedMap[key]);
                  return (
                    <label key={key} className={`checklist-item ${checked ? 'checked' : ''}`}>
                      <input type="checkbox" checked={checked} onChange={() => toggleItem(key)} />
                      <span
                        style={{
                          fontSize: '0.85rem',
                          textDecoration: checked ? 'line-through' : 'none',
                          color: checked ? 'var(--ink-muted)' : 'var(--ink-primary)',
                        }}
                      >
                        {text}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
