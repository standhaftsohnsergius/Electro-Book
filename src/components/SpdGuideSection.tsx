import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Cable,
  CheckCircle2,
  Eye,
  Home,
  ShieldAlert,
  ShieldCheck,
  Trees,
  Zap,
} from 'lucide-react';
import {
  SPD_CLASSES_TABLE,
  SPD_PARAMS_DECODER,
  SPD_SCENARIOS,
  SPD_STATUS_CARDS,
  SPD_UW_CATEGORIES,
  SPD_VS_RN_ROWS,
  type SpdScenarioId,
} from '../data/spdGuide';
import { SpdVisualAtlas } from './diagrams/SpdVisualDiagrams';

interface SpdGuideSectionProps {
  onOpenEarthing?: () => void;
}

function ScenarioIcon({ id }: { id: SpdScenarioId }) {
  switch (id) {
    case 'house-sip-tncs':
      return <Home size={14} />;
    case 'house-old-tt':
      return <Trees size={14} />;
    case 'house-cable':
      return <Cable size={14} />;
    case 'apartment':
      return <Building2 size={14} />;
  }
}

export function SpdGuideSection({ onOpenEarthing }: SpdGuideSectionProps) {
  const [scenarioId, setScenarioId] = useState<SpdScenarioId>('house-sip-tncs');
  const activeScenario = SPD_SCENARIOS.find((s) => s.id === scenarioId) ?? SPD_SCENARIOS[0];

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
      {/* 1. Interactive Object / Scenario Picker */}
      <div className="card">
        <div className="card-header" style={{ alignItems: 'flex-start', marginBottom: 8 }}>
          <div>
            <h2 className="section-heading" style={{ marginBottom: 4 }}>
              <Zap size={20} color="var(--copper)" />
              УЗИП / ОПН: нужен ли он именно вам и какую схему выбрать?
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
              <strong>УЗИП</strong> (<em>устройство защиты от импульсных перенапряжений</em>, синонимы: ОПН, SPD) гасит
              микросекундные киловольтные скачки от ударов молнии и коммутаций на ЛЭП, отводя импульс в землю (PE).
              Выберите ваш объект — покажем правильный класс, схему и критичные запреты.
            </p>
          </div>
          <span className="badge badge-steel mono" style={{ fontSize: '0.72rem' }}>
            {activeScenario.normRef}
          </span>
        </div>

        <div className="pill-bar" role="tablist" aria-label="Выбор объекта для расчёта УЗИП" style={{ marginBottom: 14 }}>
          {SPD_SCENARIOS.map((sc) => {
            const isActive = scenarioId === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`pill-btn ${isActive ? 'active' : ''}`}
                onClick={() => setScenarioId(sc.id)}
              >
                <ScenarioIcon id={sc.id} />
                {sc.tabLabel}
              </button>
            );
          })}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            marginBottom: 8,
          }}
        >
          <h3 style={{ fontSize: '1.02rem', fontWeight: 800 }}>{activeScenario.title}</h3>
          <span className={`badge ${badgeClass}`}>{activeScenario.badge}</span>
        </div>

        <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', marginBottom: 6 }}>
          <strong>Вердикт:</strong> {activeScenario.verdict}
        </p>
        <p style={{ fontSize: '0.84rem', color: 'var(--ink-primary)', marginBottom: 10 }}>
          <strong>Рекомендуемая схема:</strong>{' '}
          <span className="mono" style={{ fontWeight: 700 }}>{activeScenario.recommendedScheme}</span>
        </p>
        <p style={{ fontSize: '0.83rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
          <strong>Когда это ваш случай:</strong> {activeScenario.when}
        </p>

        <div className="grid-2">
          <div className="callout ok" style={{ flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800 }}>
              <CheckCircle2 size={17} />
              Что делать по шагам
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
              Чего делать нельзя
            </div>
            <ul style={{ paddingLeft: 18, display: 'grid', gap: 5, fontSize: '0.84rem' }}>
              {activeScenario.avoid.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* 2. Interactive 4-Diagram Visual Atlas */}
      <SpdVisualAtlas />

      {/* 3. SPD != Voltage Relay Comparison */}
      <div className="card">
        <h2 className="section-heading">
          <ShieldAlert size={20} color="var(--copper)" />
          УЗИП ≠ Реле напряжения! Что от чего защищает
        </h2>
        <div className="callout warn" style={{ marginBottom: 12 }}>
          <AlertTriangle size={18} className="callout-icon" />
          <div>
            <strong>Главная путаница новичков:</strong> при длительном обрыве нуля (300–380 В на секунды или минуты)
            варисторный УЗИП перегревается и уходит в короткое замыкание / пожар, если не отработали терморасцепитель и вставка{' '}
            <code>gG</code>. От обрыва нуля защищает <strong>реле напряжения (РН)</strong>, а от грозового импульса —{' '}
            <strong>УЗИП</strong>. В грамотном частном щите они стоят в паре.
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Аппарат</th>
                <th>От какой аварии защищает</th>
                <th>Скорость</th>
                <th>Как работает</th>
                <th>Заменяет УЗИП?</th>
              </tr>
            </thead>
            <tbody>
              {SPD_VS_RN_ROWS.map((row) => (
                <tr key={row.device}>
                  <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{row.device}</td>
                  <td style={{ fontSize: '0.82rem' }}>{row.threat}</td>
                  <td className="mono" style={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>{row.reaction}</td>
                  <td style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>{row.action}</td>
                  <td style={{ fontSize: '0.81rem', fontWeight: 700 }}>{row.replacesSpd}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Classes I / II / III, Uw categories & Parameter Decoder */}
      <div className="card">
        <h2 className="section-heading">
          <ShieldCheck size={20} color="var(--copper)" />
          Классы I / II / III (ГОСТ IEC 61643-11-2013) и расшифровка маркировки
        </h2>

        <div className="table-wrap" style={{ marginBottom: 16 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Класс</th>
                <th>Синонимы</th>
                <th>Волна</th>
                <th>Элемент внутри</th>
                <th>Ток / параметр</th>
                <th>Up</th>
                <th>Где ставить</th>
              </tr>
            </thead>
            <tbody>
              {SPD_CLASSES_TABLE.map((row) => (
                <tr key={row.cls}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className={`badge badge-${row.badgeTone}`}>{row.cls}</span>
                  </td>
                  <td className="mono" style={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>{row.altNames}</td>
                  <td style={{ fontSize: '0.8rem' }}>{row.waveform}</td>
                  <td style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>{row.element}</td>
                  <td className="mono" style={{ fontSize: '0.78rem' }}>{row.typicalCurrent}</td>
                  <td className="mono" style={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>{row.typicalUp}</td>
                  <td style={{ fontSize: '0.8rem' }}>{row.whereInstall}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 className="card-title" style={{ marginBottom: 8 }}>
          Категории импульсной стойкости оборудования Uw (ГОСТ Р 50571.4.44-2019 табл. 443.2)
        </h3>
        <div className="earthing-target-grid" style={{ marginBottom: 16 }}>
          {SPD_UW_CATEGORIES.map((cat) => (
            <div key={cat.category} className={`earthing-target-card is-${cat.tone}`}>
              <div className="earthing-target-head">
                <span className={`badge badge-${cat.tone} mono`}>Uw = {cat.uw}</span>
              </div>
              <div className="earthing-target-label">
                {cat.category} · цель {cat.targetUp}
              </div>
              <div className="earthing-target-norm">{cat.examples}</div>
            </div>
          ))}
        </div>

        <h3 className="card-title" style={{ marginBottom: 8 }}>
          Расшифровка букв и цифр на корпусе УЗИП
        </h3>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: 8,
          }}
        >
          {SPD_PARAMS_DECODER.map((item) => (
            <div
              key={item.code}
              className="legend-row"
              style={{
                background: 'var(--bg-canvas)',
                padding: '8px 10px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                alignItems: 'flex-start',
              }}
            >
              <span className="legend-code">{item.code}</span>
              <span style={{ fontSize: '0.79rem', lineHeight: 1.35 }}>
                <strong>{item.name}:</strong> {item.meaning}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 5. Maintenance, Window Check & Fire Safety */}
      <div className="card">
        <h3 className="card-title" style={{ marginBottom: 10 }}>
          <Eye size={18} color="var(--copper)" />
          Обслуживание, проверка окошка и пожаробезопасность
        </h3>

        <div className="earthing-target-grid" style={{ marginBottom: 14 }}>
          {SPD_STATUS_CARDS.map((card) => (
            <div key={card.status} className={`earthing-target-card is-${card.tone}`}>
              <div className="earthing-target-head">
                <span className={`badge badge-${card.tone} mono`}>{card.status}</span>
              </div>
              <div className="earthing-target-label">{card.label}</div>
              <div className="earthing-target-norm">{card.action}</div>
            </div>
          ))}
        </div>

        <div className="callout info" style={{ marginBottom: onOpenEarthing ? 14 : 0 }}>
          <AlertTriangle size={18} className="callout-icon" />
          <div style={{ fontSize: '0.84rem' }}>
            <strong>Почему обычный мультиметр не заменяет проверку окошка:</strong> прозвонка/мегаомы выявят только
            варистор, пробитый накоротко. Если же терморасцепитель отстрелил деградировавшую таблетку варистора, мультиметр
            покажет бесконечность (как у исправного!). Главный ориентир состояния — <strong>цветовое окошко</strong> или{' '}
            <strong>сухой контакт сигнализации FM</strong>.
          </div>
        </div>

        {onOpenEarthing && (
          <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <button type="button" className="btn" onClick={onOpenEarthing}>
              <ArrowLeft size={15} />
              Вернуться к разделу «Заземление: TN-C-S, TT и контур»
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
