import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookmarkCheck,
  CheckCircle2,
  ClipboardCopy,
  Copy,
  Download,
  FileText,
  Layers,
  Plus,
  Printer,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { getRecForModuleKind } from '../data/manufacturers';
import { PALETTE_TEMPLATES, SHIELD_PRESETS } from '../data/shieldPresets';
import {
  analyzeShield,
  bomToMarkdown,
  formatModuleCode,
  generateBom,
  MODULE_KIND_LABELS,
} from '../lib/shieldEngine';
import type {
  DinModule,
  EarthingSystem,
  PhaseKind,
  RcdMechanism,
  RcdType,
  ShieldConfig,
  TripCurve,
} from '../types/electrical';

const SAVED_SHIELDS_KEY = 'electro-book:saved-shields:v1';
const ACTIVE_SHIELD_KEY = 'electro-book:active-shield:v1';

type BuilderView = 'rails' | 'audit' | 'bom' | 'stickers';

function cloneShield(shield: ShieldConfig): ShieldConfig {
  return JSON.parse(JSON.stringify(shield)) as ShieldConfig;
}

function getPhaseCssColor(phase: PhaseKind): string {
  switch (phase) {
    case 'L1':
      return 'var(--phase-l1)';
    case 'L2':
      return 'var(--phase-l2)';
    case 'L3':
      return 'var(--phase-l3)';
    case '3P':
      return 'linear-gradient(90deg, var(--phase-l1) 0 33%, var(--phase-l2) 33% 66%, var(--phase-l3) 66% 100%)';
    case 'N':
      return 'var(--wire-n)';
  }
}

export function ShieldBuilder() {
  const [savedShields, setSavedShields] = useState<ShieldConfig[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_SHIELDS_KEY);
      return raw ? (JSON.parse(raw) as ShieldConfig[]) : [];
    } catch {
      return [];
    }
  });

  const [shield, setShield] = useState<ShieldConfig>(() => {
    try {
      const raw = localStorage.getItem(ACTIVE_SHIELD_KEY);
      if (raw) return JSON.parse(raw) as ShieldConfig;
    } catch {
      // ignore storage errors
    }
    return cloneShield(SHIELD_PRESETS[0]);
  });

  const [selectedId, setSelectedId] = useState<string | null>(() => shield.modules[0]?.id ?? null);
  const [activeView, setActiveView] = useState<BuilderView>('rails');
  const [targetRail, setTargetRail] = useState<number>(0);
  const [toast, setToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_SHIELD_KEY, JSON.stringify(shield));
    } catch {
      // ignore storage errors
    }
  }, [shield]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_SHIELDS_KEY, JSON.stringify(savedShields));
    } catch {
      // ignore storage errors
    }
  }, [savedShields]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const analysis = useMemo(() => analyzeShield(shield), [shield]);
  const bom = useMemo(() => generateBom(shield, analysis), [shield, analysis]);

  const errorModuleIds = useMemo(
    () => new Set(analysis.findings.filter((f) => f.severity === 'error' && f.moduleId).map((f) => f.moduleId!)),
    [analysis.findings],
  );

  const selectedModule = useMemo(
    () => shield.modules.find((m) => m.id === selectedId) ?? null,
    [shield.modules, selectedId],
  );

  const rcdList = useMemo(
    () => shield.modules.filter((m) => m.kind === 'rcd'),
    [shield.modules],
  );

  const selectedRec = useMemo(
    () => (selectedModule ? getRecForModuleKind(selectedModule.kind) : undefined),
    [selectedModule],
  );

  const loadPreset = (preset: ShieldConfig) => {
    const copy = cloneShield(preset);
    setShield(copy);
    setSelectedId(copy.modules[0]?.id ?? null);
    setTargetRail(0);
    showToast(`Загружен шаблон: ${preset.name}`);
  };

  const updateShieldField = <K extends keyof ShieldConfig>(key: K, value: ShieldConfig[K]) => {
    setShield((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'railCount') {
        const maxRail = (value as number) - 1;
        next.modules = prev.modules.map((m) => (m.railIndex > maxRail ? { ...m, railIndex: maxRail } : m));
      }
      if (key === 'phases' && value === 1) {
        next.modules = prev.modules.map((m) =>
          m.phase === 'L2' || m.phase === 'L3' || m.phase === '3P' ? { ...m, phase: 'L1' } : m,
        );
      }
      return next;
    });
  };

  const updateModule = (id: string, patch: Partial<DinModule>) => {
    setShield((prev) => ({
      ...prev,
      modules: prev.modules.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  };

  const addModuleFromTemplate = (templateIdx: number) => {
    const tpl = PALETTE_TEMPLATES[templateIdx];
    const safeRail = Math.min(targetRail, shield.railCount - 1);
    const id = `m-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newMod = tpl.create(id, safeRail, shield.phases);
    if (newMod.kind === 'mcb') {
      const matchingRcd = shield.modules.find((m) => m.kind === 'rcd' && (m.rcdLeakageMa ?? 30) <= 30);
      if (matchingRcd) {
        newMod.parentRcdId = matchingRcd.id;
        if (matchingRcd.phase !== '3P') newMod.phase = matchingRcd.phase;
      }
    }
    setShield((prev) => ({ ...prev, modules: [...prev.modules, newMod] }));
    setSelectedId(id);
    showToast(`Добавлен: ${newMod.label}`);
  };

  const duplicateModule = (mod: DinModule) => {
    const id = `m-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const copy: DinModule = { ...mod, id, label: `${mod.label} (копия)` };
    setShield((prev) => {
      const idx = prev.modules.findIndex((m) => m.id === mod.id);
      const next = [...prev.modules];
      next.splice(idx + 1, 0, copy);
      return { ...prev, modules: next };
    });
    setSelectedId(id);
  };

  const deleteModule = (id: string) => {
    setShield((prev) => ({
      ...prev,
      modules: prev.modules
        .filter((m) => m.id !== id)
        .map((m) => (m.parentRcdId === id ? { ...m, parentRcdId: undefined } : m)),
    }));
    if (selectedId === id) setSelectedId(null);
  };

  const moveModuleHorizontally = (id: string, dir: -1 | 1) => {
    setShield((prev) => {
      const target = prev.modules.find((m) => m.id === id);
      if (!target) return prev;
      const sameRailIndices = prev.modules
        .map((m, i) => ({ m, i }))
        .filter(({ m }) => m.railIndex === target.railIndex);
      const pos = sameRailIndices.findIndex(({ m }) => m.id === id);
      const swapPos = pos + dir;
      if (swapPos < 0 || swapPos >= sameRailIndices.length) return prev;

      const idxA = sameRailIndices[pos].i;
      const idxB = sameRailIndices[swapPos].i;
      const next = [...prev.modules];
      [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
      return { ...prev, modules: next };
    });
  };

  const moveModuleRail = (id: string, delta: -1 | 1) => {
    setShield((prev) => ({
      ...prev,
      modules: prev.modules.map((m) => {
        if (m.id !== id) return m;
        const nextRail = Math.max(0, Math.min(prev.railCount - 1, m.railIndex + delta));
        return { ...m, railIndex: nextRail };
      }),
    }));
  };

  const saveToMyShields = () => {
    const customId = shield.id.startsWith('my-') ? shield.id : `my-${Date.now()}`;
    const toSave: ShieldConfig = { ...cloneShield(shield), id: customId };
    setSavedShields((prev) => {
      const exists = prev.some((s) => s.id === customId);
      return exists ? prev.map((s) => (s.id === customId ? toSave : s)) : [toSave, ...prev];
    });
    setShield(toSave);
    showToast(`Сохранено в «Мои щиты»: ${toSave.name}`);
  };

  const removeSavedShield = (id: string) => {
    setSavedShields((prev) => prev.filter((s) => s.id !== id));
    showToast('Сохранённый щит удалён');
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(shield, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${shield.name.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40) || 'shield'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Проект щита экспортирован в JSON');
  };

  const importJson = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as ShieldConfig;
        if (!parsed || !Array.isArray(parsed.modules) || typeof parsed.railCount !== 'number') {
          throw new Error('Invalid format');
        }
        setShield(parsed);
        setSelectedId(parsed.modules[0]?.id ?? null);
        showToast(`Импортирован щит: ${parsed.name}`);
      } catch {
        showToast('Ошибка: файл не похож на проект щита Electro-Book');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const copyBom = async () => {
    try {
      await navigator.clipboard.writeText(bomToMarkdown(shield, analysis, bom));
      showToast('Спецификация скопирована в буфер (Markdown)');
    } catch {
      showToast('Не удалось скопировать — выделите таблицу вручную');
    }
  };

  const handlePrintStickers = () => {
    setActiveView('stickers');
    window.setTimeout(() => window.print(), 120);
  };

  return (
    <div>
      <section className="page-hero no-print">
        <div>
          <h1>Конструктор DIN-щитов с аудитом по ПУЭ</h1>
          <p>
            Собирайте однофазные и трёхфазные щиты на DIN-рейках, проверяйте защиту УЗО и кабелей в реальном времени,
            балансируйте фазы L1/L2/L3, выгружайте спецификацию (BOM) и печатайте наклейки в точном масштабе 18 мм/модуль.
          </p>
        </div>
        <div className="hero-metrics">
          <div className="metric-chip">
            <div className="metric-chip-val">
              {analysis.usedModules}/{analysis.totalSlots} M
            </div>
            <div className="metric-chip-label">резерв {analysis.reservePct}%</div>
          </div>
          <div className="metric-chip">
            <div className="metric-chip-val" style={{ color: analysis.errorCount > 0 ? 'var(--danger)' : 'var(--ok)' }}>
              {analysis.errorCount === 0 ? '0 ошибок' : `${analysis.errorCount} ошиб.`}
            </div>
            <div className="metric-chip-label">{analysis.warningCount} замеч.</div>
          </div>
          <div className="metric-chip">
            <div className="metric-chip-val">{analysis.totalDemandKw} кВт</div>
            <div className="metric-chip-label">расчётная нагрузка</div>
          </div>
        </div>
      </section>

      {toast && (
        <div
          className="callout ok no-print"
          style={{ marginBottom: 14, padding: '9px 14px', fontSize: '0.86rem' }}
          role="status"
        >
          <CheckCircle2 size={16} className="callout-icon" />
          <strong>{toast}</strong>
        </div>
      )}

      {/* Toolbar: Presets, Saved Shields, Actions */}
      <div className="builder-toolbar no-print">
        <div className="toolbar-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
              Шаблоны:
            </span>
            {SHIELD_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`pill-btn ${shield.id === preset.id ? 'active' : ''}`}
                onClick={() => loadPreset(preset)}
              >
                {preset.name.split('(')[0].trim()}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={saveToMyShields}>
              <BookmarkCheck size={14} />
              В «Мои щиты»
            </button>
            <button type="button" className="btn btn-sm" onClick={exportJson}>
              <Download size={14} />
              JSON
            </button>
            <button type="button" className="btn btn-sm" onClick={() => fileInputRef.current?.click()}>
              <Upload size={14} />
              Импорт
            </button>
            <input ref={fileInputRef} type="file" accept="application/json" style={{ display: 'none' }} onChange={importJson} />
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => loadPreset(SHIELD_PRESETS[0])}
              title="Сбросить к стартовому шаблону"
            >
              <RotateCcw size={14} />
            </button>
          </div>
        </div>

        {savedShields.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingTop: 6, borderTop: '1px solid var(--border)' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--copper)', textTransform: 'uppercase' }}>
              Мои щиты:
            </span>
            {savedShields.map((s) => (
              <span key={s.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <button
                  type="button"
                  className={`pill-btn ${shield.id === s.id ? 'active' : ''}`}
                  onClick={() => loadPreset(s)}
                >
                  {s.name}
                </button>
                <button
                  type="button"
                  className="btn btn-icon btn-sm"
                  aria-label={`Удалить ${s.name}`}
                  onClick={() => removeSavedShield(s.id)}
                >
                  <Trash2 size={12} />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Shield global parameters */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 10,
            paddingTop: 10,
            borderTop: '1px solid var(--border)',
          }}
        >
          <div className="field" style={{ gridColumn: 'span 2' }}>
            <label htmlFor="shield-name">Название щита</label>
            <input
              id="shield-name"
              className="input"
              value={shield.name}
              onChange={(e) => updateShieldField('name', e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="shield-phases">Сеть</label>
            <select
              id="shield-phases"
              className="select"
              value={shield.phases}
              onChange={(e) => updateShieldField('phases', Number(e.target.value) as 1 | 3)}
            >
              <option value={3}>3 фазы (400/230 В)</option>
              <option value={1}>1 фаза (230 В)</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="shield-earthing">Заземление</label>
            <select
              id="shield-earthing"
              className="select"
              value={shield.earthing}
              onChange={(e) => updateShieldField('earthing', e.target.value as EarthingSystem)}
            >
              <option value="TN-C-S">TN-C-S (деление PEN)</option>
              <option value="TT">TT (контур у дома)</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="shield-incomer">Вводной АВ (А)</label>
            <select
              id="shield-incomer"
              className="select mono"
              value={shield.incomerRating}
              onChange={(e) => updateShieldField('incomerRating', Number(e.target.value))}
            >
              {[16, 20, 25, 32, 40, 50, 63].map((amp) => (
                <option key={amp} value={amp}>
                  {shield.incomerCurve}{amp} ({shield.phases === 3 ? `${Math.round((amp * 230 * 3) / 1000)} кВт` : `${((amp * 230) / 1000).toFixed(1)} кВт`})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="shield-rails">Реек × Модулей</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <select
                id="shield-rails"
                className="select mono"
                value={shield.railCount}
                onChange={(e) => updateShieldField('railCount', Number(e.target.value))}
              >
                {[1, 2, 3, 4, 5].map((r) => (
                  <option key={r} value={r}>
                    {r} р.
                  </option>
                ))}
              </select>
              <select
                aria-label="Модулей в ряду"
                className="select mono"
                value={shield.modulesPerRail}
                onChange={(e) => updateShieldField('modulesPerRail', Number(e.target.value) as 12 | 18 | 24)}
              >
                <option value={12}>12 M</option>
                <option value={18}>18 M</option>
                <option value={24}>24 M</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Builder sub-views */}
      <div className="pill-bar no-print">
        <button
          type="button"
          className={`pill-btn ${activeView === 'rails' ? 'active' : ''}`}
          onClick={() => setActiveView('rails')}
        >
          <Layers size={15} />
          DIN-рейки и сборка
        </button>
        <button
          type="button"
          className={`pill-btn ${activeView === 'audit' ? 'active' : ''}`}
          onClick={() => setActiveView('audit')}
        >
          <ShieldAlert size={15} />
          Аудит ПУЭ и фазы
          {analysis.errorCount > 0 && (
            <span className="badge badge-danger mono" style={{ padding: '1px 6px' }}>
              {analysis.errorCount}
            </span>
          )}
          {analysis.errorCount === 0 && analysis.warningCount > 0 && (
            <span className="badge badge-warn mono" style={{ padding: '1px 6px' }}>
              {analysis.warningCount}
            </span>
          )}
        </button>
        <button
          type="button"
          className={`pill-btn ${activeView === 'bom' ? 'active' : ''}`}
          onClick={() => setActiveView('bom')}
        >
          <FileText size={15} />
          Спецификация (BOM)
        </button>
        <button
          type="button"
          className={`pill-btn ${activeView === 'stickers' ? 'active' : ''}`}
          onClick={() => setActiveView('stickers')}
        >
          <Printer size={15} />
          Наклейки 18 мм (печать)
        </button>
      </div>

      {/* VIEW 1: DIN RAILS + INSPECTOR */}
      {activeView === 'rails' && (
        <div className="builder-grid builder-non-print">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Compact Live Phase + Audit Bar */}
            <div className="card" style={{ padding: '12px 16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                  {analysis.phaseStats.map((ps) => (
                    <div key={ps.phase} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.83rem' }}>
                      <span className={`phase-dot phase-${ps.phase}`} />
                      <strong className="mono">{ps.phase}:</strong>
                      <span className="mono" style={{ color: ps.loadPct > 90 ? 'var(--danger)' : 'var(--ink-primary)', fontWeight: 700 }}>
                        {ps.currentA} А
                      </span>
                      <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                        ({ps.loadPct}%)
                      </span>
                    </div>
                  ))}
                  {shield.phases === 3 && (
                    <span className={`badge ${analysis.maxPhaseImbalancePct > 30 ? 'badge-warn' : 'badge-ok'} mono`}>
                      Перекос: {analysis.maxPhaseImbalancePct}%
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className="badge badge-steel mono">ПуГВ {analysis.recommendedInternalWireMm2} мм²</span>
                  <span className="badge badge-neutral mono">Бокс ≥ {analysis.recommendedBoxModules}M</span>
                  <button type="button" className="btn btn-sm" onClick={() => setActiveView('audit')}>
                    {analysis.errorCount > 0 ? (
                      <>
                        <AlertCircle size={14} color="var(--danger)" />
                        Ошибок: {analysis.errorCount}
                      </>
                    ) : (
                      <>
                        <ShieldCheck size={14} color="var(--ok)" />
                        Аудит ({analysis.warningCount} замеч.)
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Visual Electrical Panel Enclosure */}
            <div className="enclosure-frame">
              <div className="enclosure-top">
                <div className="enclosure-title-box">
                  <strong style={{ fontSize: '0.96rem' }}>{shield.name}</strong>
                  <span className="badge badge-steel mono">
                    {shield.phases === 3 ? '3Ф 400/230В' : '1Ф 230В'} · Ввод {shield.incomerCurve}{shield.incomerRating}
                  </span>
                  <span className="badge badge-copper mono">{shield.earthing}</span>
                </div>
                <span className="mono" style={{ fontSize: '0.77rem', color: 'var(--ink-secondary)' }}>
                  Клик по модулю — настройка · Клик по тумблеру — тест ВКЛ/ВЫКЛ
                </span>
              </div>

              <div className="enclosure-busbars">
                <div className="busbar-strip busbar-pe">
                  <span>Шина PE ({shield.earthing === 'TN-C-S' ? 'деление PEN до ВН' : 'изолированный контур TT'})</span>
                  <span>⏚</span>
                </div>
                <div className="busbar-strip busbar-n">
                  <span>Шины N: 1 вводная + {rcdList.length} изолир. под УЗО</span>
                  <span>N</span>
                </div>
              </div>

              {Array.from({ length: shield.railCount }, (_, railIdx) => {
                const railMods = shield.modules.filter((m) => m.railIndex === railIdx);
                const used = analysis.railUsage[railIdx] ?? 0;
                const free = shield.modulesPerRail - used;
                const isOverflow = free < 0;

                return (
                  <div
                    key={railIdx}
                    className={`din-rail-block ${isOverflow ? 'din-rail-overflow' : ''}`}
                    onClick={() => setTargetRail(railIdx)}
                  >
                    <div className="din-rail-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong className="mono">DIN-рейка #{railIdx + 1}</strong>
                        <span className={`badge ${isOverflow ? 'badge-danger' : 'badge-neutral'} mono`}>
                          {used} / {shield.modulesPerRail} M
                        </span>
                        {targetRail === railIdx && (
                          <span className="badge badge-copper">Активна для добавления</span>
                        )}
                      </div>
                      <span className="mono" style={{ fontSize: '0.74rem' }}>
                        {isOverflow ? `Перебор на ${Math.abs(free)} M!` : `Свободно ${free} M`}
                      </span>
                    </div>

                    <div className="din-rail-track">
                      <div className="din-rail-metal">
                        {railMods.map((mod) => {
                          const unitPx = shield.modulesPerRail >= 18 ? 46 : 54;
                          const pxWidth = Math.max(unitPx, mod.modules * unitPx);
                          const isSelected = mod.id === selectedId;
                          const hasErr = errorModuleIds.has(mod.id);
                          const isOff = mod.enabled === false;
                          const parentRcd = mod.parentRcdId ? rcdList.find((r) => r.id === mod.parentRcdId) : undefined;

                          return (
                            <div
                              key={mod.id}
                              role="button"
                              tabIndex={0}
                              style={{ width: pxWidth }}
                              className={`din-module ${isSelected ? 'selected' : ''} ${hasErr ? 'has-error' : ''} ${isOff ? 'is-off' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedId(mod.id);
                                setTargetRail(railIdx);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedId(mod.id);
                                }
                              }}
                              title={`${mod.label} — ${formatModuleCode(mod)}`}
                            >
                              <div>
                                <div
                                  className="din-module-phase-strip"
                                  style={{ background: getPhaseCssColor(mod.phase) }}
                                />
                                <div className="din-screw-row">
                                  {Array.from({ length: Math.min(4, Math.max(1, mod.poles)) }).map((_, sIdx) => (
                                    <span key={sIdx} className="din-screw" />
                                  ))}
                                </div>
                              </div>

                              <div>
                                <div className="din-rating">
                                  {mod.kind === 'mcb' && `${mod.curve ?? 'B'}${mod.ratedCurrent}`}
                                  {mod.kind === 'load_switch' && `ВН ${mod.ratedCurrent}А`}
                                  {mod.kind === 'rcd' && `УЗО ${mod.ratedCurrent}А`}
                                  {mod.kind === 'rcbo' && `ДИФ ${mod.curve ?? 'C'}${mod.ratedCurrent}`}
                                  {mod.kind === 'voltage_relay' && `РН ${mod.ratedCurrent}А`}
                                  {mod.kind === 'meter' && (mod.poles >= 3 ? '3Ф ЭМ' : 'ВАР')}
                                  {mod.kind === 'spd' && `УЗИП ${mod.poles}P`}
                                  {mod.kind === 'contactor' && `КМ ${mod.ratedCurrent}А`}
                                  {mod.kind === 'smart_relay' && 'SMART'}
                                  {mod.kind === 'cross_module' && 'КРОСС'}
                                  {mod.kind === 'terminals' && 'КЛЕММЫ'}
                                </div>
                                {(mod.kind === 'rcd' || mod.kind === 'rcbo') && (
                                  <div className="din-subtag">
                                    {mod.rcdLeakageMa ?? 30}мА · {mod.rcdType ?? 'A'}
                                  </div>
                                )}
                              </div>

                              {mod.kind === 'voltage_relay' ? (
                                <div className="din-led-screen">{isOff ? 'OFF' : '231V'}</div>
                              ) : mod.kind === 'meter' ? (
                                <div className="din-led-screen green" title={`${analysis.totalDemandKw} кВт`}>
                                  {shield.phases === 3
                                    ? mod.modules === 1
                                      ? `${analysis.totalDemandKw.toFixed(1)}`
                                      : `${analysis.totalDemandKw.toFixed(1)}kW`
                                    : '230V'}
                                </div>
                              ) : mod.kind === 'cross_module' ? (
                                <div className="din-subtag" style={{ padding: '4px 0' }}>
                                  L1 · L2 · L3 · N
                                </div>
                              ) : mod.kind === 'terminals' ? (
                                <div className="din-subtag" style={{ padding: '4px 0' }}>
                                  L / N / PE
                                </div>
                              ) : (
                                <div className="din-toggle-area">
                                  {(mod.kind === 'rcd' || mod.kind === 'rcbo') && (
                                    <span className="din-test-btn" title="Кнопка проверки TEST">
                                      T
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    className={`din-lever ${mod.kind === 'load_switch' ? 'red' : mod.kind === 'rcd' ? 'blue' : ''} ${isOff ? 'off' : ''}`}
                                    aria-label={`Переключить ${mod.label}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      updateModule(mod.id, { enabled: isOff });
                                    }}
                                  >
                                    <span className="din-lever-knob" />
                                  </button>
                                </div>
                              )}

                              <div className="din-label-text">{mod.label}</div>

                              <div className="din-footer-tags">
                                {mod.cableSection ? (
                                  <span className="din-micro-tag">{mod.cableSection}мм²</span>
                                ) : (
                                  <span className="din-micro-tag">{mod.modules}M</span>
                                )}
                                {parentRcd && <span className="din-micro-tag">УЗО</span>}
                                {mod.isNonDisconnectable && <span className="din-micro-tag">24/7</span>}
                                {mod.isWetZone && <span className="din-micro-tag">💧</span>}
                              </div>
                            </div>
                          );
                        })}

                        {free > 0 && (
                          <div className="din-empty-slots">
                            +{free} M резерв
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Component Palette */}
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">
                  <Plus size={18} color="var(--copper)" />
                  Добавить модуль на DIN-рейку #{Math.min(targetRail, shield.railCount - 1) + 1}
                </h3>
                <div style={{ display: 'flex', gap: 6 }}>
                  {Array.from({ length: shield.railCount }, (_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`btn btn-sm ${targetRail === idx ? 'btn-primary' : ''}`}
                      onClick={() => setTargetRail(idx)}
                    >
                      Рейка {idx + 1}
                    </button>
                  ))}
                </div>
              </div>
              <div className="palette-grid">
                {PALETTE_TEMPLATES.map((tpl, idx) => (
                  <button
                    key={tpl.kind}
                    type="button"
                    className="palette-item"
                    onClick={() => addModuleFromTemplate(idx)}
                  >
                    <span className="palette-item-title">+ {tpl.title}</span>
                    <span className="palette-item-meta">{tpl.meta}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Inspector Panel */}
          <aside className="inspector-panel">
            {selectedModule ? (
              <div className="card">
                <div className="card-header" style={{ marginBottom: 10 }}>
                  <div>
                    <span className="badge badge-steel" style={{ marginBottom: 4 }}>
                      {MODULE_KIND_LABELS[selectedModule.kind]}
                    </span>
                    <h3 className="card-title" style={{ fontSize: '0.98rem' }}>
                      {selectedModule.label}
                    </h3>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      title="Сдвинуть влево"
                      onClick={() => moveModuleHorizontally(selectedModule.id, -1)}
                    >
                      <ArrowLeft size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      title="Сдвинуть вправо"
                      onClick={() => moveModuleHorizontally(selectedModule.id, 1)}
                    >
                      <ArrowRight size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      title="На рейку выше"
                      disabled={selectedModule.railIndex <= 0}
                      onClick={() => moveModuleRail(selectedModule.id, -1)}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      title="На рейку ниже"
                      disabled={selectedModule.railIndex >= shield.railCount - 1}
                      onClick={() => moveModuleRail(selectedModule.id, 1)}
                    >
                      <ArrowDown size={14} />
                    </button>
                  </div>
                </div>

                <div className="inspector-fields">
                  <div className="field full">
                    <label>Подпись линии / аппарата</label>
                    <input
                      className="input"
                      value={selectedModule.label}
                      onChange={(e) => updateModule(selectedModule.id, { label: e.target.value })}
                    />
                  </div>

                  <div className="field">
                    <label>Фаза</label>
                    <select
                      className="select mono"
                      value={selectedModule.phase}
                      onChange={(e) => updateModule(selectedModule.id, { phase: e.target.value as PhaseKind })}
                    >
                      <option value="L1">L1 (коричн.)</option>
                      {shield.phases === 3 && (
                        <>
                          <option value="L2">L2 (чёрный)</option>
                          <option value="L3">L3 (серый)</option>
                          <option value="3P">3P (L1+L2+L3)</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div className="field">
                    <label>Ширина (мод.)</label>
                    <select
                      className="select mono"
                      value={selectedModule.modules}
                      onChange={(e) => {
                        const modules = Number(e.target.value);
                        const poles = Math.min(4, Math.max(1, modules)) as 1 | 2 | 3 | 4;
                        updateModule(selectedModule.id, { modules, poles });
                      }}
                    >
                      {[1, 2, 3, 4, 5, 6].map((m) => (
                        <option key={m} value={m}>
                          {m} M ({m * 18} мм)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label>Номинальный ток (А)</label>
                    <select
                      className="select mono"
                      value={selectedModule.ratedCurrent}
                      onChange={(e) => updateModule(selectedModule.id, { ratedCurrent: Number(e.target.value) })}
                    >
                      {[2, 4, 6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100].map((a) => (
                        <option key={a} value={a}>
                          {a} А
                        </option>
                      ))}
                    </select>
                  </div>

                  {(selectedModule.kind === 'mcb' || selectedModule.kind === 'rcbo') && (
                    <div className="field">
                      <label>Кривая (ВТХ)</label>
                      <select
                        className="select mono"
                        value={selectedModule.curve ?? 'B'}
                        onChange={(e) => updateModule(selectedModule.id, { curve: e.target.value as TripCurve })}
                      >
                        <option value="B">B (3–5×In)</option>
                        <option value="C">C (5–10×In)</option>
                        <option value="D">D (10–20×In)</option>
                      </select>
                    </div>
                  )}

                  {(selectedModule.kind === 'rcd' || selectedModule.kind === 'rcbo') && (
                    <>
                      <div className="field">
                        <label>Ток утечки</label>
                        <select
                          className="select mono"
                          value={selectedModule.rcdLeakageMa ?? 30}
                          onChange={(e) =>
                            updateModule(selectedModule.id, {
                              rcdLeakageMa: Number(e.target.value) as 10 | 30 | 100 | 300,
                            })
                          }
                        >
                          <option value={10}>10 мА (влажные)</option>
                          <option value={30}>30 мА (люди/жильё)</option>
                          <option value={100}>100 мА (ввод S)</option>
                          <option value={300}>300 мА (пожар S)</option>
                        </select>
                      </div>
                      <div className="field">
                        <label>Тип дифзащиты</label>
                        <select
                          className="select mono"
                          value={selectedModule.rcdType ?? 'A'}
                          onChange={(e) => updateModule(selectedModule.id, { rcdType: e.target.value as RcdType })}
                        >
                          <option value="A">A (рекомендуется)</option>
                          <option value="AC">AC (только синус)</option>
                          <option value="A-S">A-S (селективное)</option>
                          <option value="AC-S">AC-S (селективное)</option>
                          <option value="F">F (инверторы)</option>
                        </select>
                      </div>
                      <div className="field full">
                        <label>Схема УЗО</label>
                        <select
                          className="select"
                          value={selectedModule.rcdMechanism ?? 'electromechanical'}
                          onChange={(e) =>
                            updateModule(selectedModule.id, { rcdMechanism: e.target.value as RcdMechanism })
                          }
                        >
                          <option value="electromechanical">Электромеханическое (надёжно при обрыве N)</option>
                          <option value="electronic">Электронное (зависит от питания сети)</option>
                        </select>
                      </div>
                    </>
                  )}

                  {(selectedModule.kind === 'mcb' || selectedModule.kind === 'rcbo') && (
                    <>
                      <div className="field">
                        <label>Кабель (Cu, мм²)</label>
                        <select
                          className="select mono"
                          value={selectedModule.cableSection ?? 2.5}
                          onChange={(e) => updateModule(selectedModule.id, { cableSection: Number(e.target.value) })}
                        >
                          <option value={0}>Нет / вводной</option>
                          <option value={1.5}>1,5 мм² (≤10А)</option>
                          <option value={2.5}>2,5 мм² (≤16А)</option>
                          <option value={4}>4,0 мм² (≤25А)</option>
                          <option value={6}>6,0 мм² (≤32А)</option>
                          <option value={10}>10,0 мм² (≤50А)</option>
                          <option value={16}>16,0 мм² (≤63А)</option>
                        </select>
                      </div>
                      <div className="field">
                        <label>Мощность (кВт)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="25"
                          className="input mono"
                          value={selectedModule.powerKw ?? 0}
                          onChange={(e) => updateModule(selectedModule.id, { powerKw: Number(e.target.value) })}
                        />
                      </div>
                    </>
                  )}

                  {selectedModule.kind === 'mcb' && (
                    <div className="field full">
                      <label>Подключено под УЗО</label>
                      <select
                        className="select"
                        value={selectedModule.parentRcdId ?? ''}
                        onChange={(e) =>
                          updateModule(selectedModule.id, { parentRcdId: e.target.value || undefined })
                        }
                      >
                        <option value="">Без УЗО (напрямую)</option>
                        {rcdList.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.label} ({r.phase}, {r.ratedCurrent}А / {r.rcdLeakageMa ?? 30}мА)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {(selectedModule.kind === 'mcb' || selectedModule.kind === 'rcbo') && (
                    <div className="full" style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 2 }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(selectedModule.isWetZone)}
                          onChange={(e) => updateModule(selectedModule.id, { isWetZone: e.target.checked })}
                        />
                        Влажная зона (ванная, бойлер, улица)
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(selectedModule.isNonDisconnectable)}
                          onChange={(e) => updateModule(selectedModule.id, { isNonDisconnectable: e.target.checked })}
                        />
                        Неотключаемая линия (мимо мастер-выключателя)
                      </label>
                      {selectedModule.kind === 'mcb' && (
                        <>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={Boolean(selectedModule.isLowVoltageOrSecurity)}
                              onChange={(e) =>
                                updateModule(selectedModule.id, { isLowVoltageOrSecurity: e.target.checked })
                              }
                            />
                            Слаботочка / ОПС (допускается без общего УЗО)
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={Boolean(selectedModule.isAutomationSupply)}
                              onChange={(e) =>
                                updateModule(selectedModule.id, { isAutomationSupply: e.target.checked })
                              }
                            />
                            Питание автоматики и катушек контакторов
                          </label>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8, marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => duplicateModule(selectedModule)}
                  >
                    <Copy size={14} />
                    Дублировать
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => deleteModule(selectedModule.id)}
                  >
                    <Trash2 size={14} />
                    Удалить
                  </button>
                </div>

                {/* Context-aware Manufacturer Recommendation */}
                {selectedRec && (
                  <div
                    style={{
                      marginTop: 14,
                      paddingTop: 12,
                      borderTop: '1px dashed var(--border-strong)',
                    }}
                  >
                    <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--copper)', textTransform: 'uppercase', marginBottom: 6 }}>
                      Рекомендации по моделям
                    </div>
                    <div style={{ display: 'grid', gap: 6, fontSize: '0.8rem' }}>
                      {selectedRec.tiers.map((t) => (
                        <div key={t.tier} style={{ background: 'var(--bg-canvas)', padding: '7px 9px', borderRadius: 6 }}>
                          <strong>{t.tier}:</strong> {t.brands}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="card">
                <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                  Нажмите на любой модуль на DIN-рейке, чтобы изменить его параметры, привязать к УЗО или посмотреть
                  рекомендуемых производителей.
                </p>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* VIEW 2: AUDIT & PHASE BALANCING */}
      {activeView === 'audit' && (
        <div className="grid-2 builder-non-print">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">
                <ShieldAlert size={18} color="var(--copper)" />
                Инженерный аудит схемы (ПУЭ-7 + практика)
              </h2>
              <div style={{ display: 'flex', gap: 6 }}>
                <span className="badge badge-danger mono">{analysis.errorCount} ошиб.</span>
                <span className="badge badge-warn mono">{analysis.warningCount} замеч.</span>
                <span className="badge badge-ok mono">{analysis.passCount} ок</span>
              </div>
            </div>

            <div className="audit-list">
              {analysis.findings.map((f) => (
                <div key={f.id} className={`audit-item ${f.severity}`}>
                  {f.severity === 'error' ? (
                    <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                  ) : f.severity === 'warning' ? (
                    <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                  ) : (
                    <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                  )}
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <strong>{f.title}</strong>
                      {f.ruleRef && <span className="mono" style={{ fontSize: '0.72rem', opacity: 0.8 }}>{f.ruleRef}</span>}
                    </div>
                    <p style={{ marginTop: 3, fontSize: '0.82rem', opacity: 0.92 }}>{f.detail}</p>
                    {f.moduleId && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ marginTop: 6 }}
                        onClick={() => {
                          setSelectedId(f.moduleId!);
                          setActiveView('rails');
                        }}
                      >
                        Перейти к модулю на рейке
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <Zap size={18} color="var(--copper)" />
                  Балансировка нагрузки ({shield.phases === 3 ? 'L1 / L2 / L3' : '1 фаза'})
                </h2>
                {shield.phases === 3 && (
                  <span className={`badge ${analysis.maxPhaseImbalancePct > 30 ? 'badge-warn' : 'badge-ok'} mono`}>
                    Перекос: {analysis.maxPhaseImbalancePct}%
                  </span>
                )}
              </div>

              <div className="phase-bars">
                {analysis.phaseStats.map((ps) => {
                  const barColor =
                    ps.loadPct > 100
                      ? 'var(--danger)'
                      : ps.loadPct > 85
                        ? 'var(--warn)'
                        : ps.phase === 'L1'
                          ? 'var(--phase-l1)'
                          : ps.phase === 'L2'
                            ? 'var(--phase-l2)'
                            : 'var(--phase-l3)';
                  return (
                    <div key={ps.phase} className="phase-row">
                      <div className="phase-row-head">
                        <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                          <span className={`phase-dot phase-${ps.phase}`} />
                          <span className="mono">Фаза {ps.phase}</span>
                          <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', fontWeight: 500 }}>
                            ({ps.lineCount} лин.)
                          </span>
                        </span>
                        <span className="mono">
                          {ps.demandKw} кВт · <strong>{ps.currentA} А</strong> / {shield.incomerRating} А ({ps.loadPct}%)
                        </span>
                      </div>
                      <div className="progress-track">
                        <div
                          className="progress-fill"
                          style={{ width: `${Math.min(100, ps.loadPct)}%`, background: barColor }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div
                style={{
                  marginTop: 14,
                  paddingTop: 12,
                  borderTop: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.84rem',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <span>
                  Установленная мощность: <strong className="mono">{analysis.totalInstalledKw} кВт</strong>
                </span>
                <span>
                  Расчётная (с Кс): <strong className="mono">{analysis.totalDemandKw} кВт</strong>
                </span>
              </div>
            </div>

            <div className="card">
              <h3 className="card-title" style={{ marginBottom: 8 }}>Итоги по габаритам и монтажу</h3>
              <ul style={{ paddingLeft: 18, fontSize: '0.86rem', color: 'var(--ink-secondary)', display: 'grid', gap: 6 }}>
                <li>
                  Занято <strong className="mono">{analysis.usedModules} M</strong> из <strong className="mono">{analysis.totalSlots} M</strong>{' '}
                  (свободный резерв <strong className="mono">{analysis.reservePct}%</strong>).
                </li>
                <li>
                  Рекомендуемый корпус щита (с запасом ≥25%): <strong className="mono">{analysis.recommendedBoxModules} модулей</strong>.
                </li>
                <li>
                  Рекомендуемый провод внутрищитовой разводки: <strong className="mono">ПуГВ {analysis.recommendedInternalWireMm2} мм²</strong>{' '}
                  с наконечниками <strong className="mono">НШВИ / НШВИ(2)</strong>.
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: BOM / SPECIFICATION */}
      {activeView === 'bom' && (
        <div className="card builder-non-print">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <FileText size={18} color="var(--copper)" />
                Спецификация (BOM) для закупки: {shield.name}
              </h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
                Автоматический подсчёт модульки, корпуса с резервом, провода ПуГВ, шин и наконечников НШВИ.
              </p>
            </div>
            <button type="button" className="btn btn-primary" onClick={copyBom}>
              <ClipboardCopy size={15} />
              Копировать Markdown
            </button>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Категория</th>
                  <th>Позиция и параметры</th>
                  <th>Ширина</th>
                  <th>Кол-во</th>
                  <th>Примечание</th>
                </tr>
              </thead>
              <tbody>
                {bom.map((item) => (
                  <tr key={item.key}>
                    <td><strong>{item.category}</strong></td>
                    <td className="mono">{item.spec}</td>
                    <td className="mono">{item.modulesEach > 0 ? `${item.modulesEach * item.qty} M` : '—'}</td>
                    <td className="mono"><strong>{item.qty}</strong></td>
                    <td style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>{item.note ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 4: PRINTABLE 18mm DIN STICKERS */}
      {activeView === 'stickers' && (
        <div className="card">
          <div className="card-header no-print">
            <div>
              <h2 className="card-title">
                <Printer size={18} color="var(--copper)" />
                Наклейки маркировки на DIN-рейку (масштаб 1:1 — 18 мм/модуль)
              </h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
                При печати выберите масштаб <strong>100% («Реальный размер»)</strong> и проверьте контрольную линейку 50 мм.
              </p>
            </div>
            <button type="button" className="btn btn-copper" onClick={handlePrintStickers}>
              <Printer size={15} />
              Распечатать / Сохранить PDF
            </button>
          </div>

          <div className="sticker-preview-wrap">
            <div className="calibration-ruler">
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.85rem' }}>{shield.name}</div>
                <div className="mono" style={{ fontSize: '0.73rem' }}>
                  Контрольная линейка 50 мм (проверьте линейкой после печати!)
                </div>
              </div>
              <div className="ruler-bar" />
              <span className="mono" style={{ fontWeight: 700 }}>50 мм</span>
            </div>

            {Array.from({ length: shield.railCount }, (_, railIdx) => {
              const railMods = shield.modules.filter((m) => m.railIndex === railIdx);
              if (railMods.length === 0) return null;
              return (
                <div key={railIdx} className="sticker-rail-group">
                  <div className="sticker-rail-caption">
                    Рейка #{railIdx + 1} ({railMods.reduce((a, m) => a + m.modules, 0)} мод. ={' '}
                    {railMods.reduce((a, m) => a + m.modules, 0) * 18} мм)
                  </div>
                  <div className="sticker-strip">
                    {railMods.map((mod) => (
                      <div
                        key={mod.id}
                        className="sticker-cell"
                        style={{ width: `${mod.modules * 18}mm` }}
                      >
                        <div
                          className="sticker-phase-bar"
                          style={{ background: getPhaseCssColor(mod.phase) }}
                        />
                        <div className="sticker-code">{formatModuleCode(mod)}</div>
                        <div className="sticker-name">{mod.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
