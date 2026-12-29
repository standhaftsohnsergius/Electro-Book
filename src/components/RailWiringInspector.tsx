import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Cable,
  CheckCircle2,
  Link2,
  Trash2,
} from 'lucide-react';
import {
  endpointKey,
  getConductorColor,
  getModuleTerminals,
  getNodeDisplayLabel,
  getSystemBuses,
  type WiringAnalysis,
  type WiringFinding,
} from '../lib/wiringEngine';
import type { ShieldConfig, ShieldWire, WireEndpoint } from '../types/electrical';

interface RailWiringInspectorProps {
  shield: ShieldConfig;
  wires: ShieldWire[];
  visibleWires: ShieldWire[];
  wiringAnalysis: WiringAnalysis;
  faultWireIds: Set<string>;
  selectedWireId: string | null;
  highlightFinding: WiringFinding | null;
  onSelectWire: (id: string | null) => void;
  onHighlightFinding: (finding: WiringFinding | null) => void;
  onCreateWire: (from: WireEndpoint, to: WireEndpoint) => void;
  onDeleteWire: (id: string) => void;
}

export function RailWiringInspector({
  shield,
  wires,
  visibleWires,
  wiringAnalysis,
  faultWireIds,
  selectedWireId,
  highlightFinding,
  onSelectWire,
  onHighlightFinding,
  onCreateWire,
  onDeleteWire,
}: RailWiringInspectorProps) {
  const [quickFromKey, setQuickFromKey] = useState('');
  const [quickToKey, setQuickToKey] = useState('');

  const terminalOptions = useMemo(() => {
    const opts: { key: string; label: string }[] = [];
    for (const bus of getSystemBuses(shield)) {
      for (const t of bus.terminals) {
        opts.push({
          key: `${bus.id}::${t.id}`,
          label: `${bus.label} → ${t.label}`,
        });
      }
    }
    for (const mod of shield.modules) {
      for (const t of getModuleTerminals(mod)) {
        opts.push({
          key: `${mod.id}::${t.id}`,
          label: `${mod.label} → ${t.label}${t.side === 'top' ? ' (верх)' : ' (низ)'}`,
        });
      }
    }
    return opts;
  }, [shield]);

  const handleQuickConnect = () => {
    if (!quickFromKey || !quickToKey || quickFromKey === quickToKey) return;
    const [fNode, fTerm] = quickFromKey.split('::');
    const [tNode, tTerm] = quickToKey.split('::');
    if (!fNode || !fTerm || !tNode || !tTerm) return;
    onCreateWire({ nodeId: fNode, terminalId: fTerm }, { nodeId: tNode, terminalId: tTerm });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* 1. Connection validation findings */}
      <div className="card">
        <h3 className="card-title" style={{ fontSize: '0.92rem', marginBottom: 10 }}>
          <Cable size={16} color="var(--copper)" />
          Проверка соединений
        </h3>
        <div className="audit-list" style={{ maxHeight: 320, overflowY: 'auto', paddingRight: 2 }}>
          {wiringAnalysis.findings.map((f) => (
            <div
              key={f.id}
              className={`audit-item ${f.severity} ${highlightFinding?.id === f.id ? 'is-highlighted' : ''}`}
              style={{ cursor: f.wireIds?.length || f.nodeIds?.length ? 'pointer' : 'default' }}
              onClick={() => {
                if (f.wireIds?.length || f.nodeIds?.length) {
                  onHighlightFinding(highlightFinding?.id === f.id ? null : f);
                }
              }}
            >
              {f.severity === 'error' && <AlertCircle size={15} className="callout-icon" color="var(--danger)" />}
              {f.severity === 'warning' && <AlertTriangle size={15} className="callout-icon" color="var(--warn)" />}
              {f.severity === 'pass' && <CheckCircle2 size={15} className="callout-icon" color="var(--ok)" />}
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.8rem' }}>{f.title}</div>
                <div style={{ fontSize: '0.75rem', opacity: 0.9, marginTop: 2 }}>{f.detail}</div>
                {f.ruleRef && <span className="badge badge-neutral mono" style={{ marginTop: 4 }}>{f.ruleRef}</span>}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Quick-connect form */}
      <div className="card">
        <h3 className="card-title" style={{ fontSize: '0.9rem', marginBottom: 8 }}>
          <Link2 size={15} color="var(--copper)" />
          Быстрое соединение
        </h3>
        <div style={{ display: 'grid', gap: 8 }}>
          <div className="field">
            <label htmlFor="quick-from">Откуда</label>
            <select
              id="quick-from"
              className="select"
              value={quickFromKey}
              onChange={(e) => setQuickFromKey(e.target.value)}
            >
              <option value="">Выберите клемму…</option>
              {terminalOptions.map((o) => (
                <option key={o.key} value={o.key}>{o.label}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="quick-to">Куда</label>
            <select
              id="quick-to"
              className="select"
              value={quickToKey}
              onChange={(e) => setQuickToKey(e.target.value)}
            >
              <option value="">Выберите клемму…</option>
              {terminalOptions.map((o) => (
                <option key={o.key} value={o.key}>{o.label}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!quickFromKey || !quickToKey || quickFromKey === quickToKey}
            onClick={handleQuickConnect}
          >
            + Соединить
          </button>
        </div>
      </div>

      {/* 3. Wire list */}
      <div className="card">
        <h3 className="card-title" style={{ fontSize: '0.9rem', marginBottom: 8 }}>
          Список проводов ({visibleWires.length}{visibleWires.length !== wires.length ? ` / ${wires.length}` : ''})
        </h3>
        <div className="wiring-list">
          {wires.length === 0 && (
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
              Пока пусто. Нажмите «Авторазводка по схеме» или кликните две клеммы на щите.
            </div>
          )}
          {wires.length > 0 && visibleWires.length === 0 && (
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
              По текущему фильтру проводов нет.
            </div>
          )}
          {visibleWires.map((w) => {
            const isErr = wiringAnalysis.errorWireIds.has(w.id) || faultWireIds.has(w.id);
            const isSelected = w.id === selectedWireId;
            return (
              <div
                key={w.id}
                className={`wiring-list-row ${isSelected ? 'is-selected' : ''} ${isErr ? 'is-error' : ''}`}
              >
                <button
                  type="button"
                  className="wiring-list-pick"
                  onClick={() => onSelectWire(w.id)}
                >
                  <span
                    className="wiring-color-dot"
                    style={{ background: isErr ? '#dc2626' : getConductorColor(w.conductor) }}
                  />
                  <span className="wiring-list-text">
                    <strong>{w.conductor}</strong> · {w.sectionMm2} мм²{w.style === 'comb' ? ' (греб.)' : ''}
                    <br />
                    <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--ink-muted)' }}>
                      {getNodeDisplayLabel(shield, w.from.nodeId).slice(0, 12)}:{w.from.terminalId} →{' '}
                      {getNodeDisplayLabel(shield, w.to.nodeId).slice(0, 12)}:{w.to.terminalId}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  className="btn-icon"
                  aria-label={`Удалить провод ${endpointKey(w.from)}`}
                  onClick={() => onDeleteWire(w.id)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
