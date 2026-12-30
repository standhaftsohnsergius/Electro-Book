import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  RotateCcw,
  Search,
  Trophy,
  Wrench,
} from 'lucide-react';
import {
  AL_VS_CU_TABLE,
  CS_CS_SOURCES,
  FLASHCARDS,
  GLOSSARY_ITEMS,
  NORMATIVE_DOCS,
  QUIZ_QUESTIONS,
} from '../data/kbExtras';
import { CrimpingGuideDiagram } from './diagrams/CrimpingDiagrams';

const QUIZ_BEST_KEY = 'electro-book:quiz-best:v1';

export function AluminumVsCopperTable() {
  return (
    <div className="card">
      <h3 className="card-title" style={{ marginBottom: 8 }}>Справка: алюминиевые жилы (Al) vs медь (Cu)</h3>
      <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginBottom: 12 }}>
        Внутри новых домов используется строго медь (ВВГнг(А)-LS). Алюминий применяют для ввода (СИП-4 16 мм² / АВБШв) либо он встречается в старом жилфонде.
        Соединять медь и алюминий напрямую (скруткой) ЗАПРЕЩЕНО — используйте гильзы ГАМ, болтовые зажимы или WAGO 2273 с пастой Alu-Plus.
      </p>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Сечение Al</th>
              <th>Длит. ток (скрыто)</th>
              <th>Макс. автомат</th>
              <th>Эквивалент Cu</th>
              <th>Примечание</th>
            </tr>
          </thead>
          <tbody>
            {AL_VS_CU_TABLE.map((row) => (
              <tr key={row.sectionAl}>
                <td className="mono"><strong>{row.sectionAl}</strong></td>
                <td className="mono">{row.maxAmpConcealed}</td>
                <td className="mono">{row.maxBreaker}</td>
                <td className="mono">{row.equivalentCu}</td>
                <td style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CrimpingChapter() {
  return (
    <div className="card">
      <h2 className="section-heading">
        <Wrench size={20} color="var(--copper)" />
        Обжим НШВИ, гильзы ГМЛ и надёжные соединения
      </h2>
      <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
        80% возгораний и расплавленных щитов происходят из-за плохого контакта в клеммах и распредкоробках. Ниже — наглядная памятка по правильному оконцеванию гибкого провода ПуГВ и соединению линий.
      </p>

      <CrimpingGuideDiagram />

      <div className="grid-3" style={{ marginTop: 16 }}>
        <div className="anatomy-card">
          <h3 style={{ fontSize: '0.95rem', fontWeight: 800 }}>НШВИ / НШВИ(2)</h3>
          <p style={{ fontSize: '0.83rem', color: 'var(--ink-secondary)' }}>
            Квадратный (пресс-клещи ПКВк-16 / ПКВк-10) или гексагональный профиль (ПКВг). Не скручивайте жилы до обжима! Длина втулки подбирается по глубине клеммы (обычно 8–12 мм).
          </p>
        </div>
        <div className="anatomy-card">
          <h3 style={{ fontSize: '0.95rem', fontWeight: 800 }}>Гильзы ГМЛ + термоусадка</h3>
          <p style={{ fontSize: '0.83rem', color: 'var(--ink-secondary)' }}>
            Лучшее неразъёмное соединение для скрытых распредкоробок. Заполняйте гильзу плотно (добивкой), жмите в 2–3 точках и изолируйте клеевой термоусадкой 3:1.
          </p>
        </div>
        <div className="anatomy-card">
          <h3 style={{ fontSize: '0.95rem', fontWeight: 800 }}>WAGO 221 / 2273</h3>
          <p style={{ fontSize: '0.83rem', color: 'var(--ink-secondary)' }}>
            Отличны для света, розеточных шлейфов и обслуживаемых коробок (строго оригинал!). На мощные линии (плита, бойлер 3+ кВт) и скрытые необслуживаемые коробки лучше ГМЛ или сварка.
          </p>
        </div>
      </div>

      <div className="callout danger" style={{ marginTop: 14 }}>
        <div>
          <strong>Запрещено:</strong> лудить концы провода ПуГВ припоем под винтовой зажим! Олово со временем «течёт», контакт ослабевает и начинает искрить.
        </div>
      </div>
    </div>
  );
}

export function GlossaryChapter() {
  const [termQuery, setTermQuery] = useState('');
  const filtered = useMemo(() => {
    const q = termQuery.trim().toLowerCase();
    if (!q) return GLOSSARY_ITEMS;
    return GLOSSARY_ITEMS.filter(
      (i) =>
        i.term.toLowerCase().includes(q) ||
        i.def.toLowerCase().includes(q) ||
        i.tag.toLowerCase().includes(q),
    );
  }, [termQuery]);

  return (
    <div className="card">
      <div className="card-header">
        <h2 className="section-heading" style={{ marginBottom: 0 }}>
          <BookOpen size={20} color="var(--copper)" />
          Глоссарий электрика ({filtered.length})
        </h2>
        <div className="kb-search-box" style={{ marginBottom: 0, width: 260, maxWidth: '100%' }}>
          <Search size={15} className="kb-search-icon" />
          <input
            type="search"
            className="input"
            placeholder="Найти термин..."
            value={termQuery}
            onChange={(e) => setTermQuery(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="callout info">
          <div>По запросу «{termQuery}» ничего не найдено. Попробуйте другой термин или очистите поле поиска.</div>
        </div>
      ) : (
        <div className="grid-2">
          {filtered.map((item) => (
            <div key={item.term} className="anatomy-card" style={{ gap: 5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong className="mono" style={{ fontSize: '0.92rem' }}>{item.term}</strong>
                <span className="badge badge-neutral">{item.tag}</span>
              </div>
              <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>{item.def}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function QuizChapter() {
  const [mode, setMode] = useState<'flashcards' | 'quiz'>('flashcards');
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [qIdx, setQIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem(QUIZ_BEST_KEY) ?? '0');
      return Number.isFinite(v) ? v : 0;
    } catch {
      return 0;
    }
  });

  const currentCard = FLASHCARDS[cardIdx];
  const currentQ = QUIZ_QUESTIONS[qIdx];

  const answerQuestion = (optIdx: number) => {
    if (selectedOpt !== null) return;
    setSelectedOpt(optIdx);
    if (optIdx === currentQ.correctIndex) {
      setScore((s) => s + 1);
    }
  };

  const nextQuestion = () => {
    if (qIdx + 1 >= QUIZ_QUESTIONS.length) {
      const finalScore = score;
      if (finalScore > bestScore) {
        setBestScore(finalScore);
        try {
          localStorage.setItem(QUIZ_BEST_KEY, String(finalScore));
        } catch {
          // ignore
        }
      }
      setFinished(true);
    } else {
      setQIdx((i) => i + 1);
      setSelectedOpt(null);
    }
  };

  const restartQuiz = () => {
    setQIdx(0);
    setSelectedOpt(null);
    setScore(0);
    setFinished(false);
  };

  return (
    <div className="card">
      <div className="card-header">
        <h2 className="section-heading" style={{ marginBottom: 0 }}>
          <Trophy size={20} color="var(--copper)" />
          Тренажёр: карточки и тест
        </h2>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="badge badge-copper mono">Рекорд: {bestScore}/{QUIZ_QUESTIONS.length}</span>
          <button type="button" className={`pill-btn ${mode === 'flashcards' ? 'active' : ''}`} onClick={() => setMode('flashcards')}>
            Карточки ({FLASHCARDS.length})
          </button>
          <button type="button" className={`pill-btn ${mode === 'quiz' ? 'active' : ''}`} onClick={() => setMode('quiz')}>
            Тест ({QUIZ_QUESTIONS.length})
          </button>
        </div>
      </div>

      {mode === 'flashcards' ? (
        <div style={{ display: 'grid', gap: 14 }}>
          <button
            type="button"
            className="flashcard-box"
            onClick={() => setFlipped((f) => !f)}
            aria-label={flipped ? 'Показать вопрос' : 'Показать ответ'}
          >
            <div className="badge badge-steel mono" style={{ marginBottom: 10 }}>
              {flipped ? 'ОТВЕТ' : `ВОПРОС ${cardIdx + 1} / ${FLASHCARDS.length}`}
            </div>
            <div style={{ fontSize: '1.08rem', fontWeight: 700, maxWidth: '58ch' }}>
              {flipped ? currentCard.a : currentCard.q}
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: 12 }}>
              Нажмите на карточку, чтобы перевернуть
            </div>
          </button>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setCardIdx((i) => (i - 1 + FLASHCARDS.length) % FLASHCARDS.length);
                setFlipped(false);
              }}
            >
              ← Предыдущая
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setCardIdx((i) => (i + 1) % FLASHCARDS.length);
                setFlipped(false);
              }}
            >
              Следующая →
            </button>
          </div>
        </div>
      ) : finished ? (
        <div className="result-highlight" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '0.88rem', opacity: 0.85 }}>Тест завершён</div>
          <div className="result-big">{score} из {QUIZ_QUESTIONS.length}</div>
          <p style={{ opacity: 0.9, marginBottom: 16 }}>
            {score >= 16
              ? 'Отличный инженерный уровень — щит можно собирать уверенно!'
              : score >= 12
                ? 'Хорошая база! Загляните в разборы тем, где были ошибки.'
                : 'Рекомендуем пробежаться по карточкам и главам справочника.'}
          </p>
          <button type="button" className="btn btn-copper" onClick={restartQuiz}>
            <RotateCcw size={15} />
            Пройти ещё раз
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }} className="mono">
            <span>Вопрос {qIdx + 1} / {QUIZ_QUESTIONS.length}</span>
            <span>Верно: {score}</span>
          </div>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>{currentQ.question}</h3>
          <div style={{ display: 'grid', gap: 8 }}>
            {currentQ.options.map((opt, idx) => {
              let cls = 'quiz-option';
              if (selectedOpt !== null) {
                if (idx === currentQ.correctIndex) cls += ' is-correct';
                else if (idx === selectedOpt) cls += ' is-wrong';
              }
              return (
                <button
                  key={opt}
                  type="button"
                  className={cls}
                  disabled={selectedOpt !== null}
                  onClick={() => answerQuestion(idx)}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          {selectedOpt !== null && (
            <div className={`callout ${selectedOpt === currentQ.correctIndex ? 'ok' : 'warn'}`}>
              {selectedOpt === currentQ.correctIndex ? (
                <CheckCircle2 size={18} className="callout-icon" />
              ) : (
                <AlertCircle size={18} className="callout-icon" />
              )}
              <div style={{ flex: 1 }}>
                <strong>{selectedOpt === currentQ.correctIndex ? 'Верно!' : 'Неточно.'}</strong> {currentQ.explanation}
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={nextQuestion}>
                {qIdx + 1 >= QUIZ_QUESTIONS.length ? 'Результат' : 'Дальше →'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function SourcesChapter() {
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="card">
        <h2 className="section-heading">
          <ExternalLink size={20} color="var(--copper)" />
          Источники из личных заметок (блог cs-cs.net)
        </h2>
        <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
          Полезные практические статьи, на которые ссылались исходные заметки. Внешние ссылки открываются в новой вкладке.
        </p>
        <div className="grid-2">
          {CS_CS_SOURCES.map((src) => (
            <a
              key={src.url}
              href={src.url}
              target="_blank"
              rel="noreferrer"
              className="anatomy-card"
              style={{ textDecoration: 'none', color: 'inherit' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong style={{ color: 'var(--copper)', fontSize: '0.92rem' }}>{src.title}</strong>
                <ExternalLink size={14} color="var(--ink-muted)" />
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>{src.note}</p>
            </a>
          ))}
        </div>
      </div>

      <div className="card">
        <h3 className="card-title" style={{ marginBottom: 10 }}>Ключевые нормативы и стандарты</h3>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Документ</th><th>Что регламентирует</th></tr>
            </thead>
            <tbody>
              {NORMATIVE_DOCS.map((n) => (
                <tr key={n.doc}>
                  <td className="mono" style={{ whiteSpace: 'nowrap' }}><strong>{n.doc}</strong></td>
                  <td style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>{n.topic}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
