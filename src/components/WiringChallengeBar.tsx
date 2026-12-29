import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  HelpCircle,
  Target,
} from 'lucide-react';
import {
  isChallengeSolved,
  WIRING_CHALLENGES,
  type WiringChallenge,
} from '../data/wiringChallenges';
import type { LiveSimulationResult, WiringAnalysis } from '../lib/wiringEngine';
import type { ShieldConfig } from '../types/electrical';

interface WiringChallengeBarProps {
  activeChallenge: WiringChallenge;
  solvedIds: string[];
  shield: ShieldConfig;
  wiringAnalysis: WiringAnalysis;
  liveSim: LiveSimulationResult;
  onSelectChallenge: (challenge: WiringChallenge) => void;
  onFocusNode: (nodeId: string) => void;
  onExit: () => void;
}

export function WiringChallengeBar({
  activeChallenge,
  solvedIds,
  shield,
  wiringAnalysis,
  liveSim,
  onSelectChallenge,
  onFocusNode,
  onExit,
}: WiringChallengeBarProps) {
  const [showHint, setShowHint] = useState(false);
  const solved = isChallengeSolved(shield, wiringAnalysis, liveSim);
  const currentIdx = WIRING_CHALLENGES.findIndex((c) => c.id === activeChallenge.id);
  const nextChallenge = WIRING_CHALLENGES[(currentIdx + 1) % WIRING_CHALLENGES.length];

  return (
    <div className={`card challenge-bar no-print ${solved ? 'is-solved' : ''}`}>
      <div className="challenge-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-copper" style={{ gap: 4 }}>
            <Target size={13} />
            Тренажёр
          </span>
          <strong style={{ fontSize: '0.94rem' }}>
            #{activeChallenge.num} · {activeChallenge.title}
          </strong>
          <span className="badge badge-neutral">{activeChallenge.difficulty}</span>
          <span className="badge badge-ok mono">
            Решено: {solvedIds.length}/{WIRING_CHALLENGES.length}
          </span>
        </div>
        <button type="button" className="btn btn-sm" onClick={onExit}>
          <ArrowLeft size={14} />
          Вернуться к моему щиту
        </button>
      </div>

      <div className="challenge-pills">
        {WIRING_CHALLENGES.map((c) => {
          const isDone = solvedIds.includes(c.id);
          const isCurrent = c.id === activeChallenge.id;
          return (
            <button
              key={c.id}
              type="button"
              className={`pill-btn ${isCurrent ? 'active' : ''}`}
              onClick={() => {
                setShowHint(false);
                onSelectChallenge(c);
              }}
              style={{ padding: '4px 10px', fontSize: '0.76rem' }}
            >
              {isDone ? <CheckCircle2 size={12} /> : null}
              #{c.num} {c.title.split(' ').slice(0, 2).join(' ')}
            </button>
          );
        })}
      </div>

      <div className="challenge-body">
        <p style={{ fontSize: '0.84rem', color: 'var(--ink-primary)' }}>
          <strong>Симптом:</strong> {activeChallenge.symptom}
        </p>

        <div className="challenge-actions">
          <button
            type="button"
            className={`btn btn-sm ${showHint ? 'btn-primary' : ''}`}
            onClick={() => setShowHint((v) => !v)}
          >
            <HelpCircle size={14} />
            {showHint ? 'Скрыть подсказку' : 'Подсказка'}
          </button>
          {activeChallenge.focusNodeIds[0] && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onFocusNode(activeChallenge.focusNodeIds[0])}
            >
              <Crosshair size={14} />
              Подсветить узел
            </button>
          )}
          {!solved && (
            <span className="badge badge-danger mono" style={{ gap: 5 }}>
              <AlertCircle size={12} />
              Ошибок: {wiringAnalysis.errorCount} · Замеч.: {wiringAnalysis.warningCount} · Сработок: {liveSim.trippedCount}
            </span>
          )}
        </div>

        {showHint && (
          <div className="callout info" style={{ padding: '8px 12px', fontSize: '0.81rem' }}>
            <strong>Подсказка:</strong> {activeChallenge.hint}
          </div>
        )}

        {solved && (
          <div className="callout ok challenge-solved-box">
            <CheckCircle2 size={18} className="callout-icon" />
            <div style={{ flex: 1 }}>
              <strong>Отлично! Ошибка устранена, щит работает без сработок.</strong>
              <p style={{ fontSize: '0.81rem', marginTop: 3 }}>
                <strong>Разбор мастера:</strong> {activeChallenge.explanation}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setShowHint(false);
                onSelectChallenge(nextChallenge);
              }}
            >
              Следующая задача
              <ArrowRight size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
