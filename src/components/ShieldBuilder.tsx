import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookmarkCheck,
  BookOpen,
  Cable,
  CheckCircle2,
  ClipboardCopy,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  GitBranch,
  HelpCircle,
  Layers,
  Plus,
  Power,
  Printer,
  QrCode,
  Redo2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Undo2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  BUILDER_QUICK_STEPS,
  COMPACT_LEGEND_GROUPS,
  MODULE_ROLE_HELP,
} from '../data/builderHelp';
import {
  estimateBomCost,
  getMatchingEnclosures,
  type PriceTier,
} from '../data/enclosures';
import { getRecForModuleKind } from '../data/manufacturers';
import { PALETTE_TEMPLATES, SHIELD_PRESETS } from '../data/shieldPresets';
import {
  isChallengeSolved,
  WIRING_CHALLENGES,
  type WiringChallenge,
} from '../data/wiringChallenges';
import {
  analyzeShield,
  bomToMarkdown,
  formatModuleCode,
  generateBom,
  getNeutralCrossSlots,
  MODULE_KIND_LABELS,
} from '../lib/shieldEngine';
import {
  decodeShieldFromShareParam,
  decodeShieldParamAsync,
  loadActiveShield,
  loadSavedShields,
  saveActiveShield,
  saveSavedShields,
  validateAndNormalizeShield,
} from '../lib/shieldStorage';
import {
  generateAutoWiring,
  getConductorColor,
  getModuleTerminals,
  getNodeDisplayLabel,
  getNodeTerminals,
  getSystemBuses,
  guessWireConductor,
  guessWireSection,
  rcdNBusId,
  simulateLiveWiring,
  SYS_INCOMER,
  SYS_N_MAIN,
  SYS_PE,
  validateWiring,
  type WiringFinding,
} from '../lib/wiringEngine';
import type {
  CrossModuleHoles,
  CrossModuleMode,
  DinModule,
  EarthingSystem,
  LoadPriority,
  PhaseKind,
  RcdMechanism,
  RcdType,
  ShieldConfig,
  ShieldPurpose,
  ShieldWire,
  TripCurve,
  WireConductor,
  WireEndpoint,
  WireStyle,
} from '../types/electrical';
import { DinRailWiringOverlay, type GhostMode } from './DinRailWiringOverlay';
import { DoorSchedule } from './DoorSchedule';
import { RailWiringInspector } from './RailWiringInspector';
import { ShareShieldModal } from './ShareShieldModal';
import { SingleLineDiagram } from './SingleLineDiagram';
import { WiringChallengeBar } from './WiringChallengeBar';

type BuilderView = 'rails' | 'singleline' | 'schedule' | 'audit' | 'bom' | 'stickers';
type RailLayerFilter = 'all' | 'L1' | 'L2' | 'L3' | 'N' | 'PE' | 'errors';

const CONDUCTOR_OPTIONS: WireConductor[] = ['L1', 'L2', 'L3', 'N', 'PE', 'PEN', 'DC+', 'DC-'];
const SECTION_OPTIONS = [1.5, 2.5, 4, 6, 10, 16];

const MAX_HISTORY = 40;
const SOLVED_CHALLENGES_KEY = 'electro-book:solved-challenges:v1';
const EMPTY_FAULT_WIRE_IDS: Set<string> = new Set();

interface ShieldHistoryState {
  present: ShieldConfig;
  past: ShieldConfig[];
  future: ShieldConfig[];
}

function loadSolvedChallenges(): string[] {
  try {
    const raw = localStorage.getItem(SOLVED_CHALLENGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function cloneShield(shield: ShieldConfig): ShieldConfig {
  return JSON.parse(JSON.stringify(shield)) as ShieldConfig;
}

let wireIdCounter = 0;
function makeWireId(): string {
  wireIdCounter += 1;
  return `w-${Date.now()}-${wireIdCounter}`;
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

function extractShareParamFromHash(): string | null {
  const hash = window.location.hash;
  const qIdx = hash.indexOf('?');
  if (qIdx === -1) return null;
  const params = new URLSearchParams(hash.slice(qIdx + 1));
  return params.get('s');
}

function clearShareParamFromHash(): void {
  if (window.location.hash.includes('?')) {
    const baseHash = window.location.hash.split('?')[0] || '#builder';
    window.history.replaceState(null, '', baseHash);
  }
}

function getInitialShield(): { shield: ShieldConfig; notice: string | null; pendingAsyncShare: string | null } {
  const shareParam = extractShareParamFromHash();
  if (shareParam) {
    if (shareParam.trim().startsWith('z.')) {
      return { shield: loadActiveShield(), notice: 'Загрузка сжатого проекта по ссылке…', pendingAsyncShare: shareParam };
    }
    const decoded = decodeShieldFromShareParam(shareParam);
    if (decoded.ok) {
      return { shield: decoded.shield, notice: `Загружен щит по ссылке: ${decoded.shield.name}`, pendingAsyncShare: null };
    }
    return { shield: loadActiveShield(), notice: decoded.error, pendingAsyncShare: null };
  }
  return { shield: loadActiveShield(), notice: null, pendingAsyncShare: null };
}

export function ShieldBuilder() {
  const [savedShields, setSavedShields] = useState<ShieldConfig[]>(() => loadSavedShields());
  const [initialData] = useState(getInitialShield);
  const [history, setHistory] = useState<ShieldHistoryState>(() => ({
    present: initialData.shield,
    past: [],
    future: [],
  }));
  const shield = history.present;
  const past = history.past;
  const future = history.future;

  const [selectedId, setSelectedId] = useState<string | null>(() => initialData.shield.modules[0]?.id ?? null);
  const [activeView, setActiveView] = useState<BuilderView>('rails');
  const [targetRail, setTargetRail] = useState<number>(0);
  const [toast, setToast] = useState<string | null>(initialData.notice);
  const [showShareModal, setShowShareModal] = useState(false);

  // Drag & drop state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverRail, setDragOverRail] = useState<number | null>(null);
  const [dragOverModId, setDragOverModId] = useState<string | null>(null);

  // Direct DIN-rail wiring & clipped ghost-path state (opt-in — false by default for realistic shield)
  const [railWiringOpen, setRailWiringOpen] = useState<boolean>(false);
  const [ghostMode, setGhostMode] = useState<GhostMode>('focus');
  const [railLayer, setRailLayer] = useState<RailLayerFilter>('all');
  const [onlySelectedMod, setOnlySelectedMod] = useState<boolean>(false);
  const [highlightFinding, setHighlightFinding] = useState<WiringFinding | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'module' | 'wiring'>('module');
  const [railPendingFrom, setRailPendingFrom] = useState<WireEndpoint | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [hoveredModuleId, setHoveredModuleId] = useState<string | null>(null);
  const [newWireConductor, setNewWireConductor] = useState<WireConductor | 'auto'>('auto');
  const [newWireSection, setNewWireSection] = useState<number | 'auto'>('auto');
  const [newWireStyle, setNewWireStyle] = useState<WireStyle>('wire');

  // Stage 2: Live circuit simulator & fault trainer state
  const [simActive, setSimActive] = useState(false);
  const [simIncomerOn, setSimIncomerOn] = useState(true);
  const [simOvervoltageL1, setSimOvervoltageL1] = useState(false);
  const [simLeakModuleId, setSimLeakModuleId] = useState<string | null>(null);
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null);
  const [stashedUserHistory, setStashedUserHistory] = useState<ShieldHistoryState | null>(null);
  const [solvedChallengeIds, setSolvedChallengeIds] = useState<string[]>(() => loadSolvedChallenges());

  // BOM pricing state
  const [priceTier, setPriceTier] = useState<PriceTier>('standard');
  const [priceOverrides, setPriceOverrides] = useState<Record<string, number>>({});

  // Help guide & compact legend visibility (persisted)
  const [showHelp, setShowHelp] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem('electro-book:builder-help-open:v1');
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });
  const [showLegend, setShowLegend] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem('electro-book:builder-legend-open:v1');
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('electro-book:builder-help-open:v1', showHelp ? '1' : '0');
    } catch {
      // ignore
    }
  }, [showHelp]);

  useEffect(() => {
    try {
      localStorage.setItem('electro-book:builder-legend-open:v1', showLegend ? '1' : '0');
    } catch {
      // ignore
    }
  }, [showLegend]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inspectorRef = useRef<HTMLElement | null>(null);
  const railStageRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const commitShield = useCallback((updater: (prev: ShieldConfig) => ShieldConfig) => {
    setHistory((h) => {
      const next = updater(h.present);
      if (next === h.present) return h;
      return {
        present: next,
        past: [...h.past.slice(-(MAX_HISTORY - 1)), h.present],
        future: [],
      };
    });
  }, []);

  const setShieldPresent = useCallback((next: ShieldConfig) => {
    setHistory((h) => ({ ...h, present: next }));
  }, []);

  const undo = useCallback(() => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      return {
        present: previous,
        past: h.past.slice(0, -1),
        future: [h.present, ...h.future.slice(0, MAX_HISTORY - 1)],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[0];
      return {
        present: next,
        past: [...h.past.slice(-(MAX_HISTORY - 1)), h.present],
        future: h.future.slice(1),
      };
    });
  }, []);

  // Keyboard shortcuts for Undo / Redo / Escape pending wire
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRailPendingFrom(null);
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  // Decode initial async compressed ?s= share link & strip ?s= so reload never overwrites user edits
  useEffect(() => {
    const asyncParam = initialData.pendingAsyncShare;
    if (asyncParam) {
      let cancelled = false;
      decodeShieldParamAsync(asyncParam).then((res) => {
        if (cancelled) return;
        if (res.ok) {
          setHistory({ present: res.shield, past: [], future: [] });
          setSelectedId(res.shield.modules[0]?.id ?? null);
          showToast(`Загружен щит по ссылке: ${res.shield.name}`);
        } else {
          showToast(res.error);
        }
        clearShareParamFromHash();
      });
      return () => {
        cancelled = true;
      };
    }
    if (extractShareParamFromHash()) {
      clearShareParamFromHash();
    }
  }, [initialData.pendingAsyncShare, showToast]);

  // Listen for hash changes carrying ?s= shared shield
  useEffect(() => {
    const onHash = () => {
      const s = extractShareParamFromHash();
      if (!s) return;
      decodeShieldParamAsync(s).then((res) => {
        if (res.ok) {
          setActiveChallengeId(null);
          setStashedUserHistory(null);
          commitShield(() => res.shield);
          setSelectedId(res.shield.modules[0]?.id ?? null);
          showToast(`Загружен щит по ссылке: ${res.shield.name}`);
        } else {
          showToast(res.error);
        }
        clearShareParamFromHash();
      });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [commitShield, showToast]);

  // Persist versioned storage (NEVER overwrite user's saved shield while inside Trainer mode)
  useEffect(() => {
    if (activeChallengeId) return;
    saveActiveShield(shield);
  }, [shield, activeChallengeId]);

  useEffect(() => {
    saveSavedShields(savedShields);
  }, [savedShields]);

  const analysis = useMemo(() => analyzeShield(shield), [shield]);
  const wiringAnalysis = useMemo(() => validateWiring(shield), [shield]);
  const liveSim = useMemo(
    () =>
      simulateLiveWiring(shield, {
        incomerOn: simIncomerOn,
        phaseVoltages: { L1: simOvervoltageL1 ? 275 : 231, L2: 230, L3: 232 },
        leakTestModuleId: simLeakModuleId,
      }),
    [shield, simIncomerOn, simOvervoltageL1, simLeakModuleId],
  );
  const systemBuses = useMemo(() => getSystemBuses(shield), [shield]);
  const wiresList = useMemo(() => shield.wires ?? [], [shield.wires]);
  const showRailWires = railWiringOpen;

  const activeErrorWireCount = useMemo(
    () => new Set([...wiringAnalysis.errorWireIds, ...(simActive ? liveSim.faultWireIds : [])]).size,
    [wiringAnalysis.errorWireIds, simActive, liveSim.faultWireIds],
  );

  const visibleRailWires = useMemo(() => {
    return wiresList.filter((w) => {
      if (railLayer === 'errors') {
        const isFault = simActive && liveSim.faultWireIds.has(w.id);
        if (!wiringAnalysis.errorWireIds.has(w.id) && !isFault) return false;
      } else if (railLayer === 'PE') {
        if (w.conductor !== 'PE' && w.conductor !== 'PEN') return false;
      } else if (railLayer !== 'all') {
        if (w.conductor !== railLayer) return false;
      }
      if (onlySelectedMod && selectedId) {
        if (w.from.nodeId !== selectedId && w.to.nodeId !== selectedId) return false;
      }
      return true;
    });
  }, [wiresList, railLayer, wiringAnalysis.errorWireIds, simActive, liveSim.faultWireIds, onlySelectedMod, selectedId]);

  const highlightWireIds = useMemo(
    () => new Set(highlightFinding?.wireIds ?? []),
    [highlightFinding],
  );
  const highlightNodeIds = useMemo(
    () => new Set(highlightFinding?.nodeIds ?? []),
    [highlightFinding],
  );

  const selectedWire = useMemo(
    () => wiresList.find((w) => w.id === selectedWireId) ?? null,
    [wiresList, selectedWireId],
  );

  const activeChallenge = useMemo(
    () => (activeChallengeId ? WIRING_CHALLENGES.find((c) => c.id === activeChallengeId) ?? null : null),
    [activeChallengeId],
  );

  const isCurrentChallengeSolved = useMemo(
    () => Boolean(activeChallenge && isChallengeSolved(shield, wiringAnalysis, liveSim)),
    [activeChallenge, shield, wiringAnalysis, liveSim],
  );

  const effectiveSolvedIds = useMemo(() => {
    if (activeChallenge && isCurrentChallengeSolved && !solvedChallengeIds.includes(activeChallenge.id)) {
      return [...solvedChallengeIds, activeChallenge.id];
    }
    return solvedChallengeIds;
  }, [activeChallenge, isCurrentChallengeSolved, solvedChallengeIds]);

  useEffect(() => {
    try {
      localStorage.setItem(SOLVED_CHALLENGES_KEY, JSON.stringify(effectiveSolvedIds));
    } catch {
      // ignore
    }
  }, [effectiveSolvedIds]);

  const bom = useMemo(() => generateBom(shield, analysis), [shield, analysis]);
  const matchingEnclosures = useMemo(() => getMatchingEnclosures(shield, analysis), [shield, analysis]);
  const bomCost = useMemo(
    () => estimateBomCost(bom, priceTier, priceOverrides),
    [bom, priceTier, priceOverrides],
  );

  const errorModuleIds = useMemo(
    () => new Set(analysis.findings.filter((f) => f.severity === 'error' && f.moduleId).map((f) => f.moduleId!)),
    [analysis.findings],
  );

  const selectedModule = useMemo(
    () => shield.modules.find((m) => m.id === selectedId) ?? null,
    [shield.modules, selectedId],
  );

  const neutralBuses = useMemo(
    () => systemBuses.filter((b) => b.kind === 'n_main' || b.kind === 'n_rcd'),
    [systemBuses],
  );

  const selectedBus = useMemo(
    () => systemBuses.find((b) => b.id === selectedId) ?? null,
    [systemBuses, selectedId],
  );

  const selectBus = (busId: string) => {
    setSelectedId(busId);
    setInspectorTab('module');
  };

  const rcdList = useMemo(
    () => shield.modules.filter((m) => m.kind === 'rcd'),
    [shield.modules],
  );

  const groupRcds = useMemo(
    () => rcdList.filter((m) => (m.rcdLeakageMa ?? 30) < 100),
    [rcdList],
  );

  const neutralCrossSlots = useMemo(
    () => getNeutralCrossSlots(shield),
    [shield],
  );

  const neutralCrossModules = useMemo(
    () => shield.modules.filter((m) => m.kind === 'cross_module' && m.crossMode === 'neutrals'),
    [shield.modules],
  );

  const getCrossTermRcdLabel = (modId: string, termId: string): string | undefined => {
    const match = termId.match(/^N([1-4])_(in|out)$/);
    if (!match) return undefined;
    const slotNum = Number(match[1]);
    for (const [rcdId, slot] of neutralCrossSlots.entries()) {
      if (slot.crossModId === modId && slot.slotIndex === slotNum) {
        return rcdList.find((r) => r.id === rcdId)?.label;
      }
    }
    return undefined;
  };

  const handleMoveNeutralsToCross = () => {
    const maxChildren = groupRcds.reduce(
      (max, rcd) =>
        Math.max(
          max,
          shield.modules.filter((m) => m.kind === 'mcb' && m.parentRcdId === rcd.id).length,
        ),
      0,
    );
    const needed = 1 + maxChildren;
    const holes: CrossModuleHoles = needed > 11 ? 15 : needed > 7 ? 11 : 7;
    const widthM = holes === 15 ? 7 : holes === 11 ? 6 : 4;

    let bestRail = shield.railCount - 1;
    let bestFree = -Infinity;
    for (let r = 0; r < shield.railCount; r++) {
      const used = analysis.railUsage[r] ?? 0;
      const free = shield.modulesPerRail - used;
      if (free >= bestFree) {
        bestFree = free;
        bestRail = r;
      }
    }

    const newId = `cm-n-${Date.now().toString(36)}`;
    const newMod: DinModule = {
      id: newId,
      kind: 'cross_module',
      railIndex: bestRail,
      label: `Кросс нулей 4×${holes}`,
      phase: 'N',
      poles: 4,
      modules: widthM,
      ratedCurrent: 100,
      crossMode: 'neutrals',
      crossHoles: holes,
      enabled: true,
    };

    commitShield((prev) => {
      const next: ShieldConfig = { ...prev, modules: [...prev.modules, newMod] };
      if (prev.wires && prev.wires.length > 0) {
        next.wires = generateAutoWiring(next);
      }
      return next;
    });
    setSelectedId(newId);
    setTargetRail(bestRail);
    setInspectorTab('module');
    showToast(`Добавлен ${newMod.label} на рейку #${bestRail + 1} — нули УЗО перенесены!`);
  };

  const handleRestoreEnclosureNeutralBuses = () => {
    commitShield((prev) => {
      const next: ShieldConfig = {
        ...prev,
        modules: prev.modules.filter(
          (m) => !(m.kind === 'cross_module' && m.crossMode === 'neutrals'),
        ),
      };
      if (prev.wires && prev.wires.length > 0) {
        next.wires = generateAutoWiring(next);
      }
      return next;
    });
    setSelectedId(SYS_N_MAIN);
    setInspectorTab('module');
    showToast('Нули УЗО возвращены на отдельные изолированные шины корпуса (N1–N4)');
  };

  const selectedRec = useMemo(
    () => (selectedModule ? getRecForModuleKind(selectedModule.kind) : undefined),
    [selectedModule],
  );

  const loadPreset = (preset: ShieldConfig) => {
    const copy = cloneShield(preset);
    commitShield(() => copy);
    setSelectedId(copy.modules[0]?.id ?? null);
    setSelectedWireId(null);
    setRailPendingFrom(null);
    setSimLeakModuleId(null);
    setActiveChallengeId(null);
    setTargetRail(0);
    setPriceOverrides({});
    showToast(`Загружен шаблон: ${preset.name}`);
  };

  const pruneInvalidWires = (cfg: ShieldConfig): ShieldConfig => {
    if (!cfg.wires || cfg.wires.length === 0) return cfg;
    const valid = cfg.wires.filter((w) => {
      const fromTerms = getNodeTerminals(cfg, w.from.nodeId);
      const toTerms = getNodeTerminals(cfg, w.to.nodeId);
      return (
        fromTerms.some((t) => t.id === w.from.terminalId) &&
        toTerms.some((t) => t.id === w.to.terminalId)
      );
    });
    return { ...cfg, wires: valid.length > 0 ? valid : undefined };
  };

  const handleChangeWires = (nextWires: ShieldWire[]) => {
    commitShield((prev) => ({
      ...prev,
      wires: nextWires.length > 0 ? nextWires : undefined,
    }));
  };

  const handleAutoWire = () => {
    if (activeChallengeId) return;
    commitShield((prev) => ({
      ...prev,
      wires: generateAutoWiring(prev),
    }));
    setRailWiringOpen(true);
    setRailPendingFrom(null);
    setSelectedWireId(null);
    showToast('Авторазводка проводов выполнена!');
  };

  const handleClearWires = () => {
    commitShield((prev) => ({ ...prev, wires: undefined }));
    setSelectedWireId(null);
    setRailPendingFrom(null);
    setSimLeakModuleId(null);
    showToast('Все провода удалены');
  };

  const createRailWire = (from: WireEndpoint, to: WireEndpoint) => {
    if (from.nodeId === to.nodeId && from.terminalId === to.terminalId) return;
    const exists = wiresList.some(
      (w) =>
        (w.from.nodeId === from.nodeId &&
          w.from.terminalId === from.terminalId &&
          w.to.nodeId === to.nodeId &&
          w.to.terminalId === to.terminalId) ||
        (w.from.nodeId === to.nodeId &&
          w.from.terminalId === to.terminalId &&
          w.to.nodeId === from.nodeId &&
          w.to.terminalId === from.terminalId),
    );
    if (exists) {
      setRailPendingFrom(null);
      showToast('Такое соединение уже существует');
      return;
    }
    const conductor =
      newWireConductor === 'auto' ? guessWireConductor(shield, from, to) : newWireConductor;
    const sectionMm2 =
      newWireSection === 'auto' ? guessWireSection(shield, from, to, conductor) : newWireSection;
    const newWire: ShieldWire = {
      id: makeWireId(),
      from,
      to,
      conductor,
      sectionMm2,
      style: newWireStyle,
    };
    handleChangeWires([...wiresList, newWire]);
    setSelectedWireId(newWire.id);
    setRailPendingFrom(null);
    showToast(`Соединено: ${conductor} ${sectionMm2} мм²`);
  };

  const handleRailTerminalTap = (nodeId: string, terminalId: string) => {
    const ep: WireEndpoint = { nodeId, terminalId };
    if (!railPendingFrom) {
      setRailPendingFrom(ep);
      setSelectedWireId(null);
      if (!nodeId.startsWith('sys:')) setSelectedId(nodeId);
      return;
    }
    if (railPendingFrom.nodeId === nodeId && railPendingFrom.terminalId === terminalId) {
      setRailPendingFrom(null);
      return;
    }
    createRailWire(railPendingFrom, ep);
  };

  const updateWireById = (id: string, patch: Partial<ShieldWire>) => {
    handleChangeWires(wiresList.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  };

  const deleteWireById = (id: string) => {
    handleChangeWires(wiresList.filter((w) => w.id !== id));
    if (selectedWireId === id) setSelectedWireId(null);
  };

  const handleToggleSim = () => {
    if (!simActive) {
      if (!shield.wires || shield.wires.length === 0) {
        commitShield((prev) => ({
          ...prev,
          wires: generateAutoWiring(prev),
        }));
        setRailWiringOpen(true);
        showToast('Выполнена авторазводка для живой симуляции — переключайте тумблеры!');
      } else {
        setRailWiringOpen(true);
      }
      setSimIncomerOn(true);
      setSimActive(true);
    } else {
      setSimActive(false);
      setSimLeakModuleId(null);
      setSimOvervoltageL1(false);
    }
  };

  const handleResetAllLevers = () => {
    commitShield((prev) => ({
      ...prev,
      modules: prev.modules.map((m) => ({ ...m, enabled: true })),
    }));
    setSimIncomerOn(true);
    setSimOvervoltageL1(false);
    setSimLeakModuleId(null);
    showToast('Все тумблеры переведены в положение ВКЛ');
  };

  const handleOpenChallenge = (challenge?: WiringChallenge) => {
    const target = challenge ?? WIRING_CHALLENGES[0];
    if (activeChallenge && isCurrentChallengeSolved) {
      setSolvedChallengeIds(effectiveSolvedIds);
    }
    if (!activeChallengeId) {
      setStashedUserHistory({
        present: cloneShield(history.present),
        past: history.past.map(cloneShield),
        future: history.future.map(cloneShield),
      });
    }
    const built = target.buildShield();
    setHistory({ present: built, past: [], future: [] });
    setActiveChallengeId(target.id);
    setSelectedId(target.focusNodeIds.find((id) => !id.startsWith('sys:')) ?? built.modules[0]?.id ?? null);
    setSelectedWireId(null);
    setRailPendingFrom(null);
    setRailWiringOpen(true);
    setSimActive(true);
    setSimIncomerOn(true);
    setSimOvervoltageL1(false);
    setSimLeakModuleId(null);
    showToast(`Задача #${target.num}: ${target.title}`);
  };

  const handleExitTrainer = () => {
    if (activeChallenge && isCurrentChallengeSolved) {
      setSolvedChallengeIds(effectiveSolvedIds);
    }
    if (stashedUserHistory) {
      setHistory(stashedUserHistory);
      setSelectedId(stashedUserHistory.present.modules[0]?.id ?? null);
    }
    setStashedUserHistory(null);
    setActiveChallengeId(null);
    setSelectedWireId(null);
    setRailPendingFrom(null);
    setSimLeakModuleId(null);
    setSimOvervoltageL1(false);
    showToast('Возврат к вашему щиту');
  };

  const updateShieldField = <K extends keyof ShieldConfig>(key: K, value: ShieldConfig[K]) => {
    commitShield((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'railCount') {
        const maxRail = (value as number) - 1;
        next.modules = prev.modules.map((m) => (m.railIndex > maxRail ? { ...m, railIndex: maxRail } : m));
      }
      if (key === 'phases' && value === 1) {
        next.modules = prev.modules.map((m) => {
          if (m.kind === 'cross_module' && m.crossMode === 'neutrals') return m;
          if (m.phase === 'L2' || m.phase === 'L3' || m.phase === '3P' || m.poles >= 3) {
            const newPoles = Math.min(2, m.poles) as 1 | 2;
            const clampWidth = ['load_switch', 'ats', 'rcd', 'rcbo', 'mcb', 'spd', 'contactor'].includes(m.kind)
              ? Math.min(2, m.modules)
              : m.modules;
            return {
              ...m,
              phase: 'L1',
              poles: newPoles,
              modules: clampWidth,
              supplyVoltage: m.supplyVoltage === 400 ? 230 : m.supplyVoltage,
            };
          }
          return m;
        });
        return pruneInvalidWires(next);
      }
      if (key === 'earthing') {
        return pruneInvalidWires(next);
      }
      return next;
    });
  };

  const updateModule = (id: string, patch: Partial<DinModule>) => {
    commitShield((prev) =>
      pruneInvalidWires({
        ...prev,
        modules: prev.modules.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      }),
    );
  };

  const addModuleFromTemplate = (templateIdx: number) => {
    const tpl = PALETTE_TEMPLATES[templateIdx];
    if (shield.phases === 1 && (tpl.id === 'mcb-3p' || tpl.id === 'mcb-4p')) {
      showToast('3P/4P автоматы доступны только в 3-фазном щите (переключите сеть на 3Ф)');
      return;
    }
    const safeRail = Math.min(targetRail, shield.railCount - 1);
    const id = `m-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newMod = tpl.create(id, safeRail, shield.phases);
    if (newMod.kind === 'mcb') {
      if (newMod.poles >= 3) {
        const matching3pRcd = shield.modules.find((m) => m.kind === 'rcd' && m.poles >= 3 && (m.rcdLeakageMa ?? 30) <= 30);
        if (matching3pRcd) {
          newMod.parentRcdId = matching3pRcd.id;
        }
      } else {
        const matchingRcd =
          shield.modules.find((m) => m.kind === 'rcd' && !m.isNonDisconnectable && (m.rcdLeakageMa ?? 30) <= 30) ??
          shield.modules.find((m) => m.kind === 'rcd' && (m.rcdLeakageMa ?? 30) <= 30);
        if (matchingRcd) {
          newMod.parentRcdId = matchingRcd.id;
          if (matchingRcd.phase !== '3P') newMod.phase = matchingRcd.phase;
        }
      }
    }
    commitShield((prev) => {
      const next: ShieldConfig = { ...prev, modules: [...prev.modules, newMod] };
      if (newMod.kind === 'cross_module' && newMod.crossMode === 'neutrals' && prev.wires && prev.wires.length > 0) {
        next.wires = generateAutoWiring(next);
        return next;
      }
      return pruneInvalidWires(next);
    });
    setSelectedId(id);
    showToast(`Добавлен: ${newMod.label}`);
  };

  const duplicateModule = (mod: DinModule) => {
    const id = `m-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const copy: DinModule = { ...mod, id, label: `${mod.label} (копия)` };
    commitShield((prev) => {
      const idx = prev.modules.findIndex((m) => m.id === mod.id);
      const nextMods = [...prev.modules];
      nextMods.splice(idx + 1, 0, copy);
      return pruneInvalidWires({ ...prev, modules: nextMods });
    });
    setSelectedId(id);
  };

  const deleteModule = (id: string) => {
    const deadBus = rcdNBusId(id);
    commitShield((prev) => {
      const remainingWires = prev.wires?.filter(
        (w) =>
          w.from.nodeId !== id &&
          w.to.nodeId !== id &&
          w.from.nodeId !== deadBus &&
          w.to.nodeId !== deadBus,
      );
      return {
        ...prev,
        modules: prev.modules
          .filter((m) => m.id !== id)
          .map((m) => (m.parentRcdId === id ? { ...m, parentRcdId: undefined } : m)),
        wires: remainingWires && remainingWires.length > 0 ? remainingWires : undefined,
      };
    });
    if (selectedId === id) setSelectedId(null);
  };

  const moveModuleHorizontally = (id: string, dir: -1 | 1) => {
    commitShield((prev) => {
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
    commitShield((prev) => ({
      ...prev,
      modules: prev.modules.map((m) => {
        if (m.id !== id) return m;
        const nextRail = Math.max(0, Math.min(prev.railCount - 1, m.railIndex + delta));
        return { ...m, railIndex: nextRail };
      }),
    }));
  };

  const moveModuleDrop = (sourceId: string, targetRailIdx: number, beforeId: string | null) => {
    if (sourceId === beforeId) return;
    commitShield((prev) => {
      const sourceMod = prev.modules.find((m) => m.id === sourceId);
      if (!sourceMod) return prev;
      const updatedSource: DinModule = { ...sourceMod, railIndex: targetRailIdx };
      const withoutSource = prev.modules.filter((m) => m.id !== sourceId);
      if (beforeId) {
        const insertIdx = withoutSource.findIndex((m) => m.id === beforeId);
        if (insertIdx !== -1) {
          withoutSource.splice(insertIdx, 0, updatedSource);
          return { ...prev, modules: withoutSource };
        }
      }
      withoutSource.push(updatedSource);
      return { ...prev, modules: withoutSource };
    });
    setSelectedId(sourceId);
  };

  const saveToMyShields = () => {
    const customId = shield.id.startsWith('my-') ? shield.id : `my-${Date.now()}`;
    const toSave: ShieldConfig = { ...cloneShield(shield), id: customId, schemaVersion: 2 };
    setSavedShields((prev) => {
      const exists = prev.some((s) => s.id === customId);
      return exists ? prev.map((s) => (s.id === customId ? toSave : s)) : [toSave, ...prev];
    });
    setShieldPresent(toSave);
    showToast(`Сохранено в «Мои щиты»: ${toSave.name}`);
  };

  const removeSavedShield = (id: string) => {
    setSavedShields((prev) => prev.filter((s) => s.id !== id));
    showToast('Сохранённый щит удалён');
  };

  const exportJson = () => {
    const payload: ShieldConfig = { ...shield, schemaVersion: 2 };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${shield.name.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40) || 'shield'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Проект щита экспортирован в JSON (v2)');
  };

  const importJson = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as unknown;
        const result = validateAndNormalizeShield(parsed);
        if (!result.ok) {
          showToast(`Ошибка импорта: ${result.error}`);
          return;
        }
        setActiveChallengeId(null);
        setStashedUserHistory(null);
        commitShield(() => result.shield);
        setSelectedId(result.shield.modules[0]?.id ?? null);
        setPriceOverrides({});
        showToast(`Импортирован щит: ${result.shield.name}`);
      } catch {
        showToast('Ошибка: файл не является корректным JSON');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const copyBom = async () => {
    try {
      const md = bomToMarkdown(shield, analysis, bom);
      const totalLine = `\n\n**Ориентировочный бюджет (${priceTier === 'budget' ? 'Бюджет' : priceTier === 'standard' ? 'Стандарт' : 'Премиум'}):** ~${bomCost.totalRub.toLocaleString('ru-RU')} ₽`;
      await navigator.clipboard.writeText(md + totalLine);
      showToast('Спецификация с бюджетом скопирована (Markdown)');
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
            Собирайте 1Ф и 3Ф щиты с перетаскиванием модулей, отменой действий (Ctrl+Z), проверкой УЗО по каждой фазе,
            однолинейной схемой SVG, табличкой на дверцу, каталогом корпусов, QR-ссылкой и наклейками 18 мм.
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

      {/* Toolbar: Presets, Undo/Redo, Share, Saved Shields, Actions */}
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
            <button
              type="button"
              className="btn btn-icon btn-sm"
              disabled={past.length === 0}
              onClick={undo}
              title="Отменить (Ctrl+Z)"
              aria-label="Отменить действие"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              className="btn btn-icon btn-sm"
              disabled={future.length === 0}
              onClick={redo}
              title="Повторить (Ctrl+Shift+Z)"
              aria-label="Повторить действие"
            >
              <Redo2 size={14} />
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setShowShareModal(true)} title="Поделиться ссылкой и QR-кодом">
              <QrCode size={14} />
              QR / Ссылка
            </button>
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
              className="btn btn-icon btn-sm"
              onClick={() => loadPreset(SHIELD_PRESETS[0])}
              title="Сбросить к стартовому шаблону"
              aria-label="Сбросить к стартовому шаблону"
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
        <div className="shield-settings-grid">
          <div className="field shield-name-field">
            <label htmlFor="shield-name">Название щита</label>
            <input
              id="shield-name"
              className="input"
              value={shield.name}
              onChange={(e) => updateShieldField('name', e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="shield-purpose">Тип щита</label>
            <select
              id="shield-purpose"
              className="select"
              value={shield.purpose ?? 'distribution'}
              onChange={(e) => updateShieldField('purpose', e.target.value as ShieldPurpose)}
            >
              <option value="distribution">Распределительный (ЩР)</option>
              <option value="metering">Щит учёта (ЩУ)</option>
            </select>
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
              <option value="TN-S">TN-S (отдельный PE с этажа/ВРУ)</option>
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
                {[1, 2, 3, 4, 5, 6, 7, 8].map((r) => (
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
        <button type="button" className={`pill-btn ${activeView === 'rails' ? 'active' : ''}`} onClick={() => setActiveView('rails')}>
          <Layers size={15} />
          DIN-рейки
        </button>
        <button type="button" className={`pill-btn ${activeView === 'singleline' ? 'active' : ''}`} onClick={() => setActiveView('singleline')}>
          <GitBranch size={15} />
          Однолинейная схема
        </button>
        <button type="button" className={`pill-btn ${activeView === 'schedule' ? 'active' : ''}`} onClick={() => setActiveView('schedule')}>
          <FileSpreadsheet size={15} />
          Табличка на дверцу
        </button>
        <button type="button" className={`pill-btn ${activeView === 'audit' ? 'active' : ''}`} onClick={() => setActiveView('audit')}>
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
        <button type="button" className={`pill-btn ${activeView === 'bom' ? 'active' : ''}`} onClick={() => setActiveView('bom')}>
          <FileText size={15} />
          Спецификация и корпуса
        </button>
        <button type="button" className={`pill-btn ${activeView === 'stickers' ? 'active' : ''}`} onClick={() => setActiveView('stickers')}>
          <Printer size={15} />
          Наклейки 18 мм
        </button>
        <span className="pill-spacer" style={{ flex: 1 }} />
        <button
          type="button"
          className={`btn btn-sm ${showHelp ? 'btn-primary' : ''}`}
          onClick={() => setShowHelp((v) => !v)}
          aria-expanded={showHelp}
        >
          <HelpCircle size={14} />
          Как пользоваться
        </button>
        <button
          type="button"
          className={`btn btn-sm ${showLegend ? 'btn-primary' : ''}`}
          onClick={() => setShowLegend((v) => !v)}
          aria-expanded={showLegend}
        >
          <BookOpen size={14} />
          Легенда
        </button>
      </div>

      {showHelp && (
        <div className="card help-guide-card no-print">
          <div className="card-header" style={{ marginBottom: 10 }}>
            <h3 className="card-title" style={{ fontSize: '0.94rem' }}>
              <HelpCircle size={16} color="var(--copper)" />
              Как пользоваться конструктором DIN-щитов
            </h3>
            <button type="button" className="btn btn-sm" onClick={() => setShowHelp(false)}>
              Скрыть
            </button>
          </div>
          <div className="help-guide-grid">
            {BUILDER_QUICK_STEPS.map((step) => (
              <div key={step.num} className="help-step-item">
                <div className="help-step-head">
                  <span className="help-step-num">{step.num}</span>
                  <span>{step.title}</span>
                </div>
                <p style={{ color: 'var(--ink-secondary)' }}>{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeChallenge && activeView === 'rails' && (
        <WiringChallengeBar
          activeChallenge={activeChallenge}
          solvedIds={effectiveSolvedIds}
          shield={shield}
          wiringAnalysis={wiringAnalysis}
          liveSim={liveSim}
          onSelectChallenge={(ch) => handleOpenChallenge(ch)}
          onFocusNode={(nodeId) => {
            setSelectedId(nodeId);
            setRailWiringOpen(true);
            setHoveredModuleId(nodeId);
            window.setTimeout(() => setHoveredModuleId((prev) => (prev === nodeId ? null : prev)), 2500);
          }}
          onExit={handleExitTrainer}
        />
      )}

      {/* VIEW 1: DIN RAILS + INSPECTOR */}
      {activeView === 'rails' && (
        <div className="builder-grid builder-non-print">
          <div className="builder-main-top">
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
                  <button
                    type="button"
                    data-testid="toggle-rail-wiring"
                    aria-pressed={showRailWires}
                    className={`btn btn-sm ${showRailWires ? 'btn-copper' : ''}`}
                    onClick={() => {
                      setRailWiringOpen((v) => !v);
                      setRailPendingFrom(null);
                    }}
                  >
                    <Cable size={14} />
                    Проводка
                    {wiringAnalysis.errorCount > 0 ? (
                      <span className="badge badge-danger mono" style={{ padding: '1px 6px' }}>
                        {wiringAnalysis.errorCount}
                      </span>
                    ) : wiringAnalysis.wireCount > 0 ? (
                      <span className="badge badge-ok mono" style={{ padding: '1px 6px' }}>
                        {wiringAnalysis.wireCount}
                      </span>
                    ) : null}
                  </button>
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

            {/* Opt-in Wiring & Stage 2 Simulator Controls Card (OUTSIDE enclosure-frame for realistic cabinet look) */}
            {showRailWires && (
              <div className="card wiring-drawer-card">
                <div className="rail-tools-row">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={Boolean(activeChallengeId)}
                    title={activeChallengeId ? 'В режиме тренажёра исправьте ошибку вручную' : undefined}
                    onClick={handleAutoWire}
                  >
                    <Sparkles size={14} />
                    Авторазводка по схеме
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={wiresList.length === 0}
                    onClick={handleClearWires}
                  >
                    <Trash2 size={14} />
                    Очистить
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${simActive ? 'btn-copper' : ''}`}
                    onClick={handleToggleSim}
                  >
                    <Zap size={14} />
                    Живой ток{simActive ? ' · ВКЛ' : ''}
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${activeChallengeId ? 'btn-primary' : ''}`}
                    onClick={() => (activeChallengeId ? handleExitTrainer() : handleOpenChallenge())}
                  >
                    <Target size={14} />
                    {activeChallengeId ? 'Выйти из тренажёра' : 'Тренажёр'}
                  </button>
                  <span className="badge badge-neutral mono">Соединений: {wiresList.length}</span>
                  {wiresList.length > 0 && (
                    wiringAnalysis.errorCount > 0 ? (
                      <span className="badge badge-danger mono">Ошибок: {wiringAnalysis.errorCount}</span>
                    ) : (
                      <span className="badge badge-ok mono">КЗ и ошибок нет ✓</span>
                    )
                  )}
                </div>

                <div className="rail-tools-row rail-tools-sub">
                  {([
                    ['all', 'Все'],
                    ['L1', 'L1'],
                    ['L2', 'L2'],
                    ['L3', 'L3'],
                    ['N', 'N'],
                    ['PE', 'PE / PEN'],
                    ['errors', `Ошибки (${activeErrorWireCount})`],
                  ] as [RailLayerFilter, string][]).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      className={`pill-btn rail-mini-pill ${railLayer === k ? 'active' : ''}`}
                      onClick={() => setRailLayer(k)}
                    >
                      {lbl}
                    </button>
                  ))}
                  <label className="wiring-check-pill">
                    <input
                      type="checkbox"
                      checked={onlySelectedMod}
                      onChange={(e) => setOnlySelectedMod(e.target.checked)}
                    />
                    Только выбранный модуль
                  </label>
                </div>

                <div className="rail-tools-row rail-tools-sub">
                  <span className="rail-tools-label">Призрачный путь (за устройствами):</span>
                  {([
                    ['focus', 'При выборе'],
                    ['all', 'Все'],
                    ['off', 'Скрыть'],
                  ] as [GhostMode, string][]).map(([mode, lbl]) => (
                    <button
                      key={mode}
                      type="button"
                      className={`pill-btn rail-mini-pill ${ghostMode === mode ? 'active' : ''}`}
                      onClick={() => setGhostMode(mode)}
                    >
                      {lbl}
                    </button>
                  ))}
                  <span className="rail-tools-sep" aria-hidden="true" />
                  <select
                    className="select mono rail-mini-select"
                    aria-label="Цвет нового провода"
                    value={newWireConductor}
                    onChange={(e) => setNewWireConductor(e.target.value as WireConductor | 'auto')}
                  >
                    <option value="auto">Цвет: Авто</option>
                    {CONDUCTOR_OPTIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <select
                    className="select mono rail-mini-select"
                    aria-label="Сечение нового провода"
                    value={newWireSection}
                    onChange={(e) => setNewWireSection(e.target.value === 'auto' ? 'auto' : Number(e.target.value))}
                  >
                    <option value="auto">ПуГВ: Авто</option>
                    {SECTION_OPTIONS.map((s) => (
                      <option key={s} value={s}>{s} мм²</option>
                    ))}
                  </select>
                  <select
                    className="select rail-mini-select"
                    aria-label="Тип перемычки"
                    value={newWireStyle}
                    onChange={(e) => setNewWireStyle(e.target.value as WireStyle)}
                  >
                    <option value="wire">Провод ПуГВ</option>
                    <option value="comb">Гребёнка</option>
                  </select>
                </div>

                {simActive && (
                  <div className="sim-control-strip">
                    <button
                      type="button"
                      className={`btn btn-sm ${simIncomerOn ? 'btn-primary' : 'btn-danger'}`}
                      onClick={() => setSimIncomerOn((v) => !v)}
                    >
                      <Power size={13} />
                      Ввод сети: {simIncomerOn ? 'ВКЛ' : 'ВЫКЛ'}
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${simOvervoltageL1 ? 'btn-danger' : ''}`}
                      onClick={() => setSimOvervoltageL1((v) => !v)}
                    >
                      Скачок L1: {simOvervoltageL1 ? '275 В!' : 'норма'}
                    </button>
                    {simLeakModuleId && (
                      <button type="button" className="btn btn-sm btn-danger" onClick={() => setSimLeakModuleId(null)}>
                        Сбросить утечку 30 мА
                      </button>
                    )}
                    <button type="button" className="btn btn-sm" onClick={handleResetAllLevers}>
                      <RotateCcw size={13} />
                      Все ВКЛ
                    </button>
                    <span className="badge badge-steel mono">Запитано: {liveSim.poweredCount}</span>
                    <span className="badge badge-copper mono">{liveSim.activeDemandKw.toFixed(1)} кВт</span>
                    {liveSim.trippedCount > 0 && (
                      <span className="badge badge-danger mono">Сработок: {liveSim.trippedCount}</span>
                    )}
                  </div>
                )}

                {simActive && liveSim.events.length > 0 && (
                  <div className="sim-events-strip">
                    {liveSim.events.slice(0, 4).map((ev) => (
                      <div key={ev.id} className={`sim-event-pill is-${ev.severity}`} title={ev.detail}>
                        <strong>{ev.title}</strong>
                      </div>
                    ))}
                  </div>
                )}

                {railPendingFrom && (
                  <div className="callout info" style={{ padding: '7px 10px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ flex: 1 }}>
                      <strong>Выберите вторую клемму</strong> (источник:{' '}
                      <span className="mono">
                        {getNodeDisplayLabel(shield, railPendingFrom.nodeId)} · {railPendingFrom.terminalId}
                      </span>
                      )
                    </span>
                    <button type="button" className="btn btn-sm" onClick={() => setRailPendingFrom(null)}>
                      <X size={13} /> Отмена
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Visual Electrical Panel Enclosure */}
            <div className="enclosure-frame">
              <div className="enclosure-top">
                <div className="enclosure-title-box">
                  <strong style={{ fontSize: '0.96rem' }}>{shield.name}</strong>
                  <span className="badge badge-steel mono">
                    {shield.phases === 3 ? '3Ф 400/230В' : '1Ф 230В'} · Ввод {shield.incomerCurve}{shield.incomerRating}
                  </span>
                  <span className="badge badge-copper mono">{shield.earthing}</span>
                  {shield.purpose === 'metering' && <span className="badge badge-warn mono">ЩУ</span>}
                </div>
                <span className="mono desktop-only-hint" style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                  {showRailWires
                    ? 'Наведите на модуль — подсветка его цепей · клик по винтам — провод · клик по НШВИ — правка'
                    : 'Перетаскивайте модули мышью · Ctrl+Z — отмена'}
                </span>
                <span className="mono mobile-only-hint" style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)' }}>
                  {showRailWires ? 'Тап по модулю — его цепи · тап по винтам — провод · Свайп ←→' : 'Тап по модулю — настройка · Свайп ←→'}
                </span>
              </div>

              <div className="enclosure-stage-scroll">
                <div ref={railStageRef} className={`enclosure-stage ${showRailWires ? 'has-wires' : ''}`}>
                  {/* Classic Realistic PE & Physically Separated Isolated N Busbars */}
                  <div className="enclosure-busbars" data-bus-band="1">
                    {showRailWires && (() => {
                      const incomerBus = systemBuses.find((b) => b.id === SYS_INCOMER);
                      if (!incomerBus) return null;
                      const isIncSel = selectedId === SYS_INCOMER;
                      const isIncErr =
                        wiringAnalysis.errorNodeIds.has(SYS_INCOMER) || highlightNodeIds.has(SYS_INCOMER);
                      return (
                        <div
                          className={`busbar-strip busbar-incomer ${isIncSel ? 'selected' : ''} ${isIncErr ? 'has-error' : ''}`}
                          data-occluder-box="1"
                          onMouseEnter={() => setHoveredModuleId(SYS_INCOMER)}
                          onMouseLeave={() => setHoveredModuleId((prev) => (prev === SYS_INCOMER ? null : prev))}
                        >
                          <button
                            type="button"
                            className="busbar-select-btn busbar-caption"
                            aria-label={`Выбрать ${incomerBus.label}`}
                            aria-pressed={isIncSel}
                            onClick={(e) => {
                              e.stopPropagation();
                              selectBus(SYS_INCOMER);
                            }}
                          >
                            Ввод
                          </button>
                          <div className="busbar-screw-group">
                            {incomerBus.terminals.map((t) => {
                              const tKey = `${SYS_INCOMER}::${t.id}`;
                              const isPending =
                                railPendingFrom?.nodeId === SYS_INCOMER && railPendingFrom.terminalId === t.id;
                              const isConn = (wiringAnalysis.terminalWireCounts.get(tKey) ?? 0) > 0;
                              const isLive = simActive && liveSim.energizedTerminals.has(tKey);
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  className={`busbar-screw-pin is-role-${t.role} ${isConn ? 'is-connected' : ''} ${isPending ? 'is-pending' : ''} ${isLive ? 'is-live' : ''}`}
                                  data-term-key={tKey}
                                  data-term-side="bottom"
                                  data-rail-idx="-1"
                                  aria-label={`Клемма ${t.label} на ${incomerBus.label}`}
                                  title={`${incomerBus.label} · ${t.label}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedId(SYS_INCOMER);
                                    handleRailTerminalTap(SYS_INCOMER, t.id);
                                  }}
                                >
                                  {t.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    <div
                      className={`busbar-strip busbar-pe ${selectedId === SYS_PE ? 'selected' : ''} ${wiringAnalysis.errorNodeIds.has(SYS_PE) || highlightNodeIds.has(SYS_PE) ? 'has-error' : ''}`}
                      data-occluder-box="1"
                      title={`Шина PE (${shield.earthing === 'TN-C-S' ? 'деление PEN до ВН' : shield.earthing === 'TN-S' ? 'отдельный PE с этажа/ВРУ' : 'изолированный контур TT'})`}
                      onMouseEnter={() => setHoveredModuleId(SYS_PE)}
                      onMouseLeave={() => setHoveredModuleId((prev) => (prev === SYS_PE ? null : prev))}
                    >
                      <button
                        type="button"
                        className="busbar-select-btn busbar-caption"
                        aria-label="Выбрать шину PE (ГЗШ)"
                        aria-pressed={selectedId === SYS_PE}
                        onClick={(e) => {
                          e.stopPropagation();
                          selectBus(SYS_PE);
                        }}
                      >
                        {showRailWires
                          ? `Шина PE · ${shield.earthing}`
                          : `Шина PE (${shield.earthing === 'TN-C-S' ? 'деление PEN до ВН' : shield.earthing === 'TN-S' ? 'отдельный PE с этажа/ВРУ' : 'изолированный контур TT'})`}
                      </button>
                      {showRailWires ? (
                        <button
                          type="button"
                          className={`busbar-screw-pin is-role-pe ${(wiringAnalysis.terminalWireCounts.get(`${SYS_PE}::PE`) ?? 0) > 0 ? 'is-connected' : ''} ${railPendingFrom?.nodeId === SYS_PE && railPendingFrom.terminalId === 'PE' ? 'is-pending' : ''}`}
                          data-term-key={`${SYS_PE}::PE`}
                          data-term-side="bottom"
                          data-rail-idx="-1"
                          aria-label="Клемма PE на Шина PE (ГЗШ)"
                          title="Шина PE (ГЗШ) · PE"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedId(SYS_PE);
                            handleRailTerminalTap(SYS_PE, 'PE');
                          }}
                        >
                          PE ⏚
                        </button>
                      ) : (
                        <span className="busbar-caption">⏚</span>
                      )}
                    </div>

                    <div className="busbar-strip busbar-n">
                      <button
                        type="button"
                        className="busbar-n-header-btn"
                        title="Каждая шина N установлена на отдельном изоляторе — нажмите для пояснения"
                        onClick={(e) => {
                          e.stopPropagation();
                          selectBus(SYS_N_MAIN);
                        }}
                      >
                        Шины N (изол.):
                      </button>
                      <div className="busbar-n-cells">
                        {neutralBuses.map((bus, bIdx) => {
                          const tKey = `${bus.id}::N`;
                          const shortLabel = bus.id === SYS_N_MAIN ? 'N0' : `N${bIdx + neutralCrossSlots.size}`;
                          const parentRcd = bus.rcdId ? rcdList.find((r) => r.id === bus.rcdId) : undefined;
                          const isPending =
                            railPendingFrom?.nodeId === bus.id && railPendingFrom.terminalId === 'N';
                          const isConn = (wiringAnalysis.terminalWireCounts.get(tKey) ?? 0) > 0;
                          const isBusSel = selectedId === bus.id;
                          const isBusErr =
                            wiringAnalysis.errorNodeIds.has(bus.id) || highlightNodeIds.has(bus.id);

                          return (
                            <div
                              key={bus.id}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}
                            >
                              {bIdx === 1 && (
                                <span
                                  className="busbar-n-divider"
                                  aria-hidden="true"
                                  title="Изолирующий барьер между вводным нулём N0 и нулями после УЗО"
                                />
                              )}
                              <div
                                className={`busbar-n-cell ${bus.kind === 'n_main' ? 'is-main' : 'is-rcd'} ${isBusSel ? 'selected' : ''} ${isBusErr ? 'has-error' : ''}`}
                                data-occluder-box="1"
                                title={
                                  bus.kind === 'n_main'
                                    ? 'N0 — Главная шина N (до УЗО), на отдельном изоляторе'
                                    : `${shortLabel} — Изолированная шина N после «${parentRcd?.label ?? bus.label}»`
                                }
                                onMouseEnter={() => setHoveredModuleId(bus.id)}
                                onMouseLeave={() =>
                                  setHoveredModuleId((prev) => (prev === bus.id ? null : prev))
                                }
                              >
                                <button
                                  type="button"
                                  className="busbar-select-btn busbar-n-code"
                                  aria-label={
                                    bus.kind === 'n_main'
                                      ? 'Выбрать главную шину N0 (до УЗО)'
                                      : `Выбрать изолированную шину ${shortLabel} (${parentRcd?.label ?? bus.label})`
                                  }
                                  aria-pressed={isBusSel}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    selectBus(bus.id);
                                  }}
                                >
                                  {shortLabel}
                                </button>
                                {showRailWires && (
                                  <button
                                    type="button"
                                    className={`busbar-screw-pin busbar-n-screw is-role-neutral ${isConn ? 'is-connected' : ''} ${isPending ? 'is-pending' : ''}`}
                                    data-term-key={tKey}
                                    data-term-side="bottom"
                                    data-rail-idx="-1"
                                    aria-label={`Клемма N на ${bus.label} (${shortLabel})`}
                                    title={`Подключить провод к ${shortLabel} (${bus.label})`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedId(bus.id);
                                      handleRailTerminalTap(bus.id, 'N');
                                    }}
                                  />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {showRailWires && (
                    <DinRailWiringOverlay
                      stageRef={railStageRef}
                      shield={shield}
                      visibleWires={visibleRailWires}
                      ghostMode={ghostMode}
                      selectedModuleId={selectedId}
                      hoveredModuleId={hoveredModuleId}
                      selectedWireId={selectedWireId}
                      highlightWireIds={highlightWireIds}
                      pendingFrom={railPendingFrom}
                      wiringAnalysis={wiringAnalysis}
                      liveSim={liveSim}
                      simActive={simActive}
                      onSelectWire={(wid) => setSelectedWireId((prev) => (prev === wid ? null : wid))}
                      layoutDeps={`${shield.modules.length}:${shield.railCount}:${shield.modulesPerRail}:${wiresList.length}:${showRailWires}:${railLayer}:${ghostMode}:${simActive}:${onlySelectedMod}:${selectedId ?? ''}:${highlightFinding?.id ?? ''}`}
                    />
                  )}

                  {Array.from({ length: shield.railCount }, (_, railIdx) => {
                    const railMods = shield.modules.filter((m) => m.railIndex === railIdx);
                    const used = analysis.railUsage[railIdx] ?? 0;
                    const free = shield.modulesPerRail - used;
                    const isOverflow = free < 0;

                    return (
                      <div
                        key={railIdx}
                        className={`din-rail-block ${isOverflow ? 'din-rail-overflow' : ''} ${dragOverRail === railIdx ? 'is-drag-over' : ''} ${showRailWires ? 'has-wires' : ''}`}
                        onClick={() => setTargetRail(railIdx)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOverRail(railIdx);
                        }}
                        onDragLeave={() => {
                          if (dragOverRail === railIdx) setDragOverRail(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const src = e.dataTransfer.getData('text/plain') || draggingId;
                          if (src) moveModuleDrop(src, railIdx, null);
                          setDraggingId(null);
                          setDragOverRail(null);
                          setDragOverModId(null);
                        }}
                      >
                        <div className="din-rail-header">
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 8px' }}>
                            <strong className="mono" style={{ whiteSpace: 'nowrap' }}>DIN-рейка #{railIdx + 1}</strong>
                            <span className={`badge ${isOverflow ? 'badge-danger' : 'badge-neutral'} mono`} style={{ whiteSpace: 'nowrap' }}>
                              {used} / {shield.modulesPerRail} M
                            </span>
                            {targetRail === railIdx && (
                              <span className="badge badge-copper" style={{ whiteSpace: 'nowrap' }}>Активна для добавления</span>
                            )}
                          </div>
                          <span className="mono" style={{ fontSize: '0.74rem' }}>
                            {isOverflow ? `Перебор на ${Math.abs(free)} M!` : `Свободно ${free} M`}
                          </span>
                        </div>

                        <div className={`din-rail-track ${showRailWires ? 'has-wires' : ''}`}>
                          <div className="din-rail-metal" data-rail-band={railIdx}>
                            {railMods.map((mod) => {
                              const unitPx = shield.modulesPerRail >= 18 ? 48 : 56;
                              const pxWidth = Math.max(unitPx, mod.modules * unitPx);
                              const isSelected = mod.id === selectedId;
                              const hasErr = errorModuleIds.has(mod.id) || wiringAnalysis.errorNodeIds.has(mod.id);
                              const isOff = mod.enabled === false;
                              const modLive = simActive ? liveSim.moduleStates.get(mod.id) : undefined;
                              const isTripped =
                                modLive?.status === 'tripped_rcd' ||
                                modLive?.status === 'tripped_short' ||
                                modLive?.status === 'overvoltage_trip';
                              const isSimUnpowered =
                                simActive &&
                                modLive &&
                                (modLive.status === 'unpowered_upstream' ||
                                  modLive.status === 'off_manual' ||
                                  modLive.status === 'coil_off');
                              const isSimPowered = simActive && modLive?.status === 'powered';
                              const modTerms = showRailWires ? getModuleTerminals(mod) : [];
                              const topTerms = modTerms.filter((t) => t.side === 'top');
                              const bottomTerms = modTerms.filter((t) => t.side === 'bottom');
                              const parentRcd = mod.parentRcdId ? rcdList.find((r) => r.id === mod.parentRcdId) : undefined;
                              const fullTooltip = [
                                `${mod.label} — ${formatModuleCode(mod)}`,
                                `Фаза: ${mod.phase}`,
                                mod.cableSection ? `Кабель: ${mod.cableSection} мм²` : '',
                                mod.powerKw ? `Мощность: ${mod.powerKw} кВт` : '',
                                parentRcd ? `УЗО: ${parentRcd.label}` : '',
                                mod.room ? `Помещение: ${mod.room}` : '',
                                modLive?.reason ? `Статус: ${modLive.reason}` : '',
                              ]
                                .filter(Boolean)
                                .join(' | ');

                              return (
                                <div
                                  key={mod.id}
                                  draggable
                                  data-occluder-box="1"
                                  style={{ width: pxWidth }}
                                  className={`din-module ${showRailWires ? 'has-pins' : ''} ${isSelected ? 'selected' : ''} ${hasErr || highlightNodeIds.has(mod.id) ? 'has-error' : ''} ${isOff ? 'is-off' : ''} ${isSimPowered ? 'is-sim-powered' : ''} ${isSimUnpowered ? 'is-sim-unpowered' : ''} ${isTripped ? 'is-sim-tripped' : ''} ${dragOverModId === mod.id ? 'drag-target' : ''}`}
                                  title={fullTooltip}
                                  onMouseEnter={() => setHoveredModuleId(mod.id)}
                                  onMouseLeave={() => setHoveredModuleId((prev) => (prev === mod.id ? null : prev))}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedId(mod.id);
                                    setTargetRail(railIdx);
                                  }}
                                  onDragStart={(e) => {
                                    setDraggingId(mod.id);
                                    e.dataTransfer.setData('text/plain', mod.id);
                                    e.dataTransfer.effectAllowed = 'move';
                                  }}
                                  onDragEnd={() => {
                                    setDraggingId(null);
                                    setDragOverRail(null);
                                    setDragOverModId(null);
                                  }}
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setDragOverModId(mod.id);
                                    setDragOverRail(railIdx);
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const src = e.dataTransfer.getData('text/plain') || draggingId;
                                    if (src) moveModuleDrop(src, railIdx, mod.id);
                                    setDraggingId(null);
                                    setDragOverRail(null);
                                    setDragOverModId(null);
                                  }}
                                >
                                  {/* Top terminal pins (siblings of .din-select-btn — 0 nested buttons) */}
                                  {showRailWires && topTerms.length > 0 && (
                                    <div className={`din-term-strip is-top ${pxWidth / topTerms.length < 20 ? 'is-dense' : ''}`}>
                                      {topTerms.map((t) => {
                                        const tKey = `${mod.id}::${t.id}`;
                                        const isPending =
                                          railPendingFrom?.nodeId === mod.id && railPendingFrom.terminalId === t.id;
                                        const isConn = (wiringAnalysis.terminalWireCounts.get(tKey) ?? 0) > 0;
                                        const isLive = simActive && liveSim.energizedTerminals.has(tKey);
                                        const rcdHint =
                                          mod.kind === 'cross_module' && mod.crossMode === 'neutrals'
                                            ? getCrossTermRcdLabel(mod.id, t.id)
                                            : undefined;
                                        return (
                                          <button
                                            key={t.id}
                                            type="button"
                                            className={`din-term-pin is-role-${t.role} ${isConn ? 'is-connected' : ''} ${isPending ? 'is-pending' : ''} ${isLive ? 'is-live' : ''}`}
                                            data-term-key={tKey}
                                            data-term-side="top"
                                            data-rail-idx={railIdx}
                                            aria-label={`Клемма ${t.label} (верх) на ${mod.label}${rcdHint ? ` (${rcdHint})` : ''}`}
                                            title={`${mod.label} · ${t.label}${rcdHint ? ` (${rcdHint})` : ''} (верх)`}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleRailTerminalTap(mod.id, t.id);
                                            }}
                                          />
                                        );
                                      })}
                                    </div>
                                  )}

                                  {/* Full-card accessible overlay button (sibling of lever/pin buttons — 0 nested buttons) */}
                                  <button
                                    type="button"
                                    className="din-select-btn"
                                    draggable={false}
                                    aria-label={`Выбрать ${mod.label} (${formatModuleCode(mod)})`}
                                    aria-pressed={isSelected}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedId(mod.id);
                                      setTargetRail(railIdx);
                                    }}
                                  />

                                  <div className="din-module-content">
                                    <div
                                      className="din-module-phase-strip"
                                      style={{ background: getPhaseCssColor(mod.phase) }}
                                    />
                                    <div className="din-screw-row">
                                      {Array.from({ length: Math.min(4, Math.max(1, mod.poles)) }).map((_, sIdx) => (
                                        <span key={sIdx} className="din-screw" />
                                      ))}
                                    </div>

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
                                      {mod.kind === 'cross_module' &&
                                        (mod.crossMode === 'neutrals' ? `КРОСС 4×${mod.crossHoles ?? 7}` : 'КРОСС')}
                                      {mod.kind === 'terminals' && 'КЛЕММЫ'}
                                      {mod.kind === 'priority_relay' && `ОМ ${mod.ratedCurrent}А`}
                                      {mod.kind === 'dc_psu' && `${mod.dcOutputVolts ?? 24}V DC`}
                                      {mod.kind === 'ats' && `I-0-II`}
                                    </div>
                                    {mod.kind === 'mcb' && mod.poles >= 2 && (
                                      <div className="din-subtag">
                                        {mod.poles === 2 ? '2P · L+N' : mod.poles === 4 ? '4P · 3L+N' : '3P · 3L'}
                                      </div>
                                    )}
                                    {(mod.kind === 'rcd' || mod.kind === 'rcbo') && (
                                      <div className="din-subtag">
                                        {mod.rcdLeakageMa ?? 30}мА · {mod.rcdType ?? 'A'}
                                      </div>
                                    )}
                                    {mod.kind === 'voltage_relay' && (
                                      <div className={`din-led-screen ${modLive?.status === 'overvoltage_trip' ? 'is-alert' : ''}`}>
                                        {simActive && modLive ? modLive.voltageDisplay : isOff ? 'OFF' : '231V'}
                                      </div>
                                    )}
                                    {mod.kind === 'meter' && (
                                      <div className={`din-led-screen green ${simActive && modLive?.status !== 'powered' ? 'is-dim' : ''}`}>
                                        {simActive
                                          ? modLive?.status !== 'powered'
                                            ? modLive?.voltageDisplay ?? '0V'
                                            : shield.phases === 3
                                              ? mod.modules === 1
                                                ? `${liveSim.activeDemandKw.toFixed(1)}`
                                                : `${liveSim.activeDemandKw.toFixed(1)}kW`
                                              : modLive?.voltageDisplay ?? '0V'
                                          : shield.phases === 3
                                            ? mod.modules === 1
                                              ? `${analysis.totalDemandKw.toFixed(1)}`
                                              : `${analysis.totalDemandKw.toFixed(1)}kW`
                                            : '230V'}
                                      </div>
                                    )}
                                    {mod.kind === 'dc_psu' && (
                                      <div className="din-led-screen green">
                                        {simActive && modLive?.status !== 'powered' ? '0V' : `${mod.dcOutputWatts ?? 100}W`}
                                      </div>
                                    )}
                                    {mod.kind === 'spd' && (
                                      <div
                                        className={`din-spd-indicator ${simActive && modLive?.status !== 'powered' ? 'is-unpowered' : ''}`}
                                        title="Окно состояния картриджа УЗИП (зелёное — исправен, красное — подлежит замене)"
                                      >
                                        <span className="din-spd-window" />
                                        <span>OK</span>
                                      </div>
                                    )}
                                    {mod.kind === 'cross_module' && (
                                      <div className="din-subtag">
                                        {mod.crossMode === 'neutrals' ? 'N1·N2·N3·N4' : 'L1·L2·L3·N'}
                                      </div>
                                    )}
                                    {mod.kind === 'terminals' && (
                                      <div className="din-subtag">L / N / PE</div>
                                    )}
                                    {simActive && isTripped && (
                                      <span className="din-sim-badge is-trip">
                                        {modLive?.status === 'overvoltage_trip' ? (modLive.voltageDisplay ?? '>255V!') : '⚡ TRIP!'}
                                      </span>
                                    )}
                                    {simActive && modLive?.status === 'coil_off' && (
                                      <span className="din-sim-badge is-coil">КАТ. 0В</span>
                                    )}
                                  </div>

                                  {/* Sibling toggle control — NEVER nested inside another button */}
                                  {!['voltage_relay', 'meter', 'cross_module', 'terminals', 'dc_psu', 'spd'].includes(mod.kind) && (
                                    <div className="din-toggle-area">
                                      {(mod.kind === 'rcd' || mod.kind === 'rcbo') && (
                                        <button
                                          type="button"
                                          className="din-test-btn"
                                          title="Кнопка проверки TEST"
                                          aria-label={`Кнопка TEST на ${mod.label}`}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setSelectedId(mod.id);
                                            const rcdPowered =
                                              !simActive || (Boolean(modLive?.hasPhase) && Boolean(modLive?.hasNeutral) && mod.enabled !== false);
                                            if (rcdPowered) {
                                              updateModule(mod.id, { enabled: false });
                                              showToast(`Кнопка TEST: УЗО «${mod.label}» сработало — защита исправна!`);
                                            } else {
                                              showToast(`Кнопка TEST не сработала: проверьте фазу, ноль и положение рычага на УЗО «${mod.label}»!`);
                                            }
                                          }}
                                        >
                                          T
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        className={`din-lever ${mod.kind === 'load_switch' || mod.kind === 'ats' ? 'red' : mod.kind === 'rcd' ? 'blue' : ''} ${['mcb', 'load_switch', 'ats', 'contactor'].includes(mod.kind) ? (mod.poles === 2 ? 'wide-2p' : mod.poles >= 3 ? 'wide-3p' : '') : ''} ${isOff || isTripped ? 'off' : ''}`}
                                        aria-label={`Переключить ${mod.label}`}
                                        aria-pressed={!isOff && !isTripped}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSelectedId(mod.id);
                                          setTargetRail(railIdx);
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
                                    {mod.kind === 'cross_module' && mod.crossMode === 'neutrals' && (
                                      <span className="din-micro-tag">4×N</span>
                                    )}
                                    {parentRcd && <span className="din-micro-tag">УЗО</span>}
                                    {mod.isNonDisconnectable && <span className="din-micro-tag">24/7</span>}
                                    {mod.loadPriority === 'non_priority' && <span className="din-micro-tag">ОМ</span>}
                                    {(mod.supplyVoltage === 12 || mod.supplyVoltage === 24) && (
                                      <span className="din-micro-tag">{mod.supplyVoltage}V</span>
                                    )}
                                    {mod.isWetZone && <span className="din-micro-tag">💧</span>}
                                  </div>

                                  {/* Bottom terminal pins */}
                                  {showRailWires && bottomTerms.length > 0 && (
                                    <div className={`din-term-strip is-bottom ${pxWidth / bottomTerms.length < 20 ? 'is-dense' : ''}`}>
                                      {bottomTerms.map((t) => {
                                        const tKey = `${mod.id}::${t.id}`;
                                        const isPending =
                                          railPendingFrom?.nodeId === mod.id && railPendingFrom.terminalId === t.id;
                                        const isConn = (wiringAnalysis.terminalWireCounts.get(tKey) ?? 0) > 0;
                                        const isLive = simActive && liveSim.energizedTerminals.has(tKey);
                                        const rcdHint =
                                          mod.kind === 'cross_module' && mod.crossMode === 'neutrals'
                                            ? getCrossTermRcdLabel(mod.id, t.id)
                                            : undefined;
                                        return (
                                          <button
                                            key={t.id}
                                            type="button"
                                            className={`din-term-pin is-role-${t.role} ${isConn ? 'is-connected' : ''} ${isPending ? 'is-pending' : ''} ${isLive ? 'is-live' : ''}`}
                                            data-term-key={tKey}
                                            data-term-side="bottom"
                                            data-rail-idx={railIdx}
                                            aria-label={`Клемма ${t.label} (низ) на ${mod.label}${rcdHint ? ` (${rcdHint})` : ''}`}
                                            title={`${mod.label} · ${t.label}${rcdHint ? ` (${rcdHint})` : ''} (низ)`}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleRailTerminalTap(mod.id, t.id);
                                            }}
                                          />
                                        );
                                      })}
                                    </div>
                                  )}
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
              </div>
              {selectedModule && (
                <div className="mobile-selected-bar">
                  <div className="mobile-selected-info">
                    <span className="mobile-selected-kicker">Выбран модуль</span>
                    <strong>{selectedModule.label}</strong>
                    <span className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
                      {formatModuleCode(selectedModule)} · Рейка #{selectedModule.railIndex + 1}
                    </span>
                  </div>
                  <div className="mobile-selected-actions">
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      aria-label="Сдвинуть влево"
                      onClick={() => moveModuleHorizontally(selectedModule.id, -1)}
                    >
                      <ArrowLeft size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      aria-label="Сдвинуть вправо"
                      onClick={() => moveModuleHorizontally(selectedModule.id, 1)}
                    >
                      <ArrowRight size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      aria-label="На рейку выше"
                      disabled={selectedModule.railIndex <= 0}
                      onClick={() => moveModuleRail(selectedModule.id, -1)}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      aria-label="На рейку ниже"
                      disabled={selectedModule.railIndex >= shield.railCount - 1}
                      onClick={() => moveModuleRail(selectedModule.id, 1)}
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        if (typeof inspectorRef.current?.scrollIntoView === 'function') {
                          inspectorRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }
                      }}
                    >
                      Настроить ↓
                    </button>
                  </div>
                </div>
              )}
              {!selectedModule && selectedBus && (
                <div className="mobile-selected-bar">
                  <div className="mobile-selected-info">
                    <span className="mobile-selected-kicker">Выбрана шина</span>
                    <strong>{selectedBus.label}</strong>
                    <span className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
                      {selectedBus.kind === 'n_rcd'
                        ? 'Изолированная шина N после УЗО'
                        : selectedBus.kind === 'n_main'
                          ? 'Главная шина N (до УЗО)'
                          : selectedBus.kind === 'pe'
                            ? `Шина PE · ${shield.earthing}`
                            : `Ввод · ${shield.phases === 3 ? '3Ф' : '1Ф'}`}
                    </span>
                  </div>
                  <div className="mobile-selected-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        if (typeof inspectorRef.current?.scrollIntoView === 'function') {
                          inspectorRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }
                      }}
                    >
                      Подробнее ↓
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Inspector Panel (renders immediately under enclosure on mobile <= 1040px) */}
          <aside ref={inspectorRef} className="inspector-panel" style={{ scrollMarginTop: 108 }}>
            {showRailWires && selectedWire && (
              <div className="card wire-inspector-card">
                <div className="card-header" style={{ marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span
                      className="wiring-color-dot"
                      style={{
                        background:
                          wiringAnalysis.errorWireIds.has(selectedWire.id) || (simActive && liveSim.faultWireIds.has(selectedWire.id))
                            ? '#dc2626'
                            : getConductorColor(selectedWire.conductor),
                      }}
                    />
                    <h3 className="card-title" style={{ fontSize: '0.94rem' }}>Выбранный провод</h3>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      aria-label="Снять выделение провода"
                      onClick={() => setSelectedWireId(null)}
                    >
                      <X size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => deleteWireById(selectedWire.id)}
                    >
                      <Trash2 size={13} />
                      Удалить
                    </button>
                  </div>
                </div>
                <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-secondary)', marginBottom: 8 }}>
                  {getNodeDisplayLabel(shield, selectedWire.from.nodeId)}:{selectedWire.from.terminalId} ↔{' '}
                  {getNodeDisplayLabel(shield, selectedWire.to.nodeId)}:{selectedWire.to.terminalId}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                  {(wiringAnalysis.errorWireIds.has(selectedWire.id) || (simActive && liveSim.faultWireIds.has(selectedWire.id))) && (
                    <span className="badge badge-danger">Ошибка / КЗ</span>
                  )}
                  {simActive && liveSim.energizedWireIds.has(selectedWire.id) && (
                    <span className="badge badge-ok">Под напряжением</span>
                  )}
                  {simActive && !liveSim.energizedWireIds.has(selectedWire.id) && !liveSim.faultWireIds.has(selectedWire.id) && (
                    <span className="badge badge-neutral">Обесточен / N</span>
                  )}
                </div>
                <div className="inspector-fields">
                  <div className="field">
                    <label htmlFor="rail-wire-conductor">Проводник</label>
                    <select
                      id="rail-wire-conductor"
                      className="select mono"
                      value={selectedWire.conductor}
                      onChange={(e) => updateWireById(selectedWire.id, { conductor: e.target.value as WireConductor })}
                    >
                      {CONDUCTOR_OPTIONS.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="rail-wire-section">Сечение (мм²)</label>
                    <select
                      id="rail-wire-section"
                      className="select mono"
                      value={selectedWire.sectionMm2}
                      onChange={(e) => updateWireById(selectedWire.id, { sectionMm2: Number(e.target.value) })}
                    >
                      {SECTION_OPTIONS.map((s) => (
                        <option key={s} value={s}>{s} мм²</option>
                      ))}
                    </select>
                  </div>
                  <div className="field full">
                    <label htmlFor="rail-wire-style">Тип перемычки</label>
                    <select
                      id="rail-wire-style"
                      className="select"
                      value={selectedWire.style ?? 'wire'}
                      onChange={(e) => updateWireById(selectedWire.id, { style: e.target.value as WireStyle })}
                    >
                      <option value="wire">Провод ПуГВ</option>
                      <option value="comb">Гребёнка PIN/FORK</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {showRailWires && (
              <div className="inspector-tab-switch">
                <button
                  type="button"
                  className={`pill-btn ${inspectorTab === 'module' ? 'active' : ''}`}
                  onClick={() => setInspectorTab('module')}
                >
                  {selectedBus ? 'Шина' : 'Аппарат'}
                </button>
                <button
                  type="button"
                  className={`pill-btn ${inspectorTab === 'wiring' ? 'active' : ''}`}
                  onClick={() => setInspectorTab('wiring')}
                >
                  Соединения ({wiresList.length})
                  {wiringAnalysis.errorCount > 0 && (
                    <span className="badge badge-danger mono" style={{ padding: '0 5px', fontSize: '0.68rem' }}>
                      {wiringAnalysis.errorCount}
                    </span>
                  )}
                </button>
              </div>
            )}

            {showRailWires && inspectorTab === 'wiring' && (
              <RailWiringInspector
                shield={shield}
                wires={wiresList}
                visibleWires={visibleRailWires}
                wiringAnalysis={wiringAnalysis}
                faultWireIds={simActive ? liveSim.faultWireIds : EMPTY_FAULT_WIRE_IDS}
                selectedWireId={selectedWireId}
                highlightFinding={highlightFinding}
                onSelectWire={(id) => setSelectedWireId(id)}
                onHighlightFinding={setHighlightFinding}
                onCreateWire={createRailWire}
                onDeleteWire={deleteWireById}
              />
            )}

            {(!showRailWires || inspectorTab === 'module') && (selectedModule ? (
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
                      aria-label="Сдвинуть влево"
                      onClick={() => moveModuleHorizontally(selectedModule.id, -1)}
                    >
                      <ArrowLeft size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      title="Сдвинуть вправо"
                      aria-label="Сдвинуть вправо"
                      onClick={() => moveModuleHorizontally(selectedModule.id, 1)}
                    >
                      <ArrowRight size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      title="На рейку выше"
                      aria-label="На рейку выше"
                      disabled={selectedModule.railIndex <= 0}
                      onClick={() => moveModuleRail(selectedModule.id, -1)}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      title="На рейку ниже"
                      aria-label="На рейку ниже"
                      disabled={selectedModule.railIndex >= shield.railCount - 1}
                      onClick={() => moveModuleRail(selectedModule.id, 1)}
                    >
                      <ArrowDown size={14} />
                    </button>
                  </div>
                </div>

                {/* Role explanation + live context for selected module */}
                <div className="inspector-role-box">
                  <p>
                    <strong>Что это:</strong> {MODULE_ROLE_HELP[selectedModule.kind].summary}
                  </p>
                  <p style={{ marginTop: 4 }}>
                    <strong>Как подключать:</strong> {MODULE_ROLE_HELP[selectedModule.kind].wiringTip}
                  </p>
                  {selectedModule.kind === 'rcd' && (() => {
                    const kids = shield.modules.filter((m) => m.kind === 'mcb' && m.parentRcdId === selectedModule.id);
                    const totalA = kids.reduce((acc, k) => acc + k.ratedCurrent, 0);
                    const is4p = selectedModule.poles >= 3 || selectedModule.phase === '3P';
                    const phaseSums = is4p
                      ? (['L1', 'L2', 'L3'] as const).map((ph) => ({
                          ph,
                          sum: kids.reduce(
                            (acc, k) => acc + (k.phase === ph || k.phase === '3P' ? k.ratedCurrent : 0),
                            0,
                          ),
                        }))
                      : [];
                    const maxPhaseSum = phaseSums.length > 0 ? Math.max(...phaseSums.map((p) => p.sum)) : 0;
                    return (
                      <div className="inspector-live-strip mono">
                        <span>
                          Подключено автоматов: <strong>{kids.length} шт.</strong>
                          {kids.length > 0
                            ? is4p
                              ? ` (${phaseSums.map((p) => `${p.ph}: ${p.sum}А`).join(' · ')}, макс. ${maxPhaseSum} А на фазу)`
                              : ` (сумма ${totalA} А)`
                            : ' — привяжите линии в их инспекторе'}
                        </span>
                      </div>
                    );
                  })()}
                  {selectedModule.kind === 'meter' && (
                    <div className="inspector-live-strip mono">
                      <span>Показание по щиту: <strong>{analysis.totalDemandKw} кВт</strong> (уст. {analysis.totalInstalledKw} кВт)</span>
                      <span>
                        {analysis.phaseStats.map((ps) => `${ps.phase}: ${ps.currentA} А`).join(' · ')}
                      </span>
                    </div>
                  )}
                  {selectedModule.kind === 'cross_module' && selectedModule.crossMode === 'neutrals' ? (() => {
                    const holes = selectedModule.crossHoles ?? 7;
                    const slotEntries = ([1, 2, 3, 4] as const).map((slotNum) => {
                      let rcd: DinModule | undefined;
                      for (const [rcdId, slot] of neutralCrossSlots.entries()) {
                        if (slot.crossModId === selectedModule.id && slot.slotIndex === slotNum) {
                          rcd = rcdList.find((r) => r.id === rcdId);
                          break;
                        }
                      }
                      const kids = rcd
                        ? shield.modules.filter((m) => m.kind === 'mcb' && m.parentRcdId === rcd.id).length
                        : 0;
                      const usedHoles = rcd ? 1 + kids : 0;
                      return { slotNum, rcd, kids, usedHoles };
                    });
                    return (
                      <div className="inspector-live-strip" style={{ gap: 5 }}>
                        <span className="mono" style={{ fontSize: '0.73rem' }}>
                          Типоразмер: <strong>4×{holes}</strong> (1 ввод от УЗО + до <strong>{holes - 1}</strong> линий на шину)
                        </span>
                        <div className="bus-map-list">
                          {slotEntries.map(({ slotNum, rcd, kids, usedHoles }) => {
                            const over = usedHoles > holes;
                            return rcd ? (
                              <button
                                key={slotNum}
                                type="button"
                                className="bus-map-btn"
                                style={over ? { borderColor: 'var(--danger)' } : undefined}
                                onClick={() => setSelectedId(rcd.id)}
                              >
                                <span>
                                  <strong className="mono">N{slotNum}</strong> · {rcd.label}
                                </span>
                                <span
                                  className="mono"
                                  style={{
                                    fontSize: '0.68rem',
                                    color: over ? 'var(--danger)' : 'var(--ink-muted)',
                                    fontWeight: over ? 800 : 600,
                                  }}
                                >
                                  {usedHoles}/{holes} отв. ({kids} авт.)
                                </span>
                              </button>
                            ) : (
                              <div
                                key={slotNum}
                                className="bus-map-btn"
                                style={{ opacity: 0.65, cursor: 'default' }}
                              >
                                <span>
                                  <strong className="mono">N{slotNum}</strong> · свободно
                                </span>
                                <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--ink-muted)' }}>
                                  0/{holes} отв.
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })() : selectedModule.kind === 'cross_module' ? (
                    <div className="inspector-live-strip mono">
                      <span>
                        Линий: {analysis.phaseStats.map((ps) => `${ps.phase}=${ps.lineCount}`).join(' · ')}
                      </span>
                      <span>Текущий перекос фаз: <strong>{analysis.maxPhaseImbalancePct}%</strong></span>
                    </div>
                  ) : null}
                  {selectedModule.kind === 'voltage_relay' && (
                    <div className="inspector-live-strip mono">
                      <span>Рекомендация ГОСТ 230 В: <strong>190–255 В</strong></span>
                      <span>Задержка повторного вкл.: <strong>180–300 с</strong> (компрессоры)</span>
                    </div>
                  )}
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

                  {selectedModule.kind === 'cross_module' && (
                    <>
                      <div className="field full">
                        <label htmlFor="cross-mode">Назначение кросс-модуля</label>
                        <select
                          id="cross-mode"
                          className="select"
                          value={selectedModule.crossMode ?? 'phases'}
                          onChange={(e) => {
                            const mode = e.target.value as CrossModuleMode;
                            const holes = selectedModule.crossHoles ?? 7;
                            const isDefaultLabel = /^Кросс-(модуль|нулей)|^Кросс нулей/.test(selectedModule.label);
                            commitShield((prev) => {
                              const nextModules = prev.modules.map((m) =>
                                m.id === selectedModule.id
                                  ? {
                                      ...m,
                                      crossMode: mode,
                                      phase: (mode === 'neutrals' ? 'N' : prev.phases === 3 ? '3P' : 'L1') as PhaseKind,
                                      poles: (mode === 'neutrals' ? 4 : prev.phases === 3 ? 4 : 2) as 1 | 2 | 3 | 4,
                                      label: isDefaultLabel
                                        ? mode === 'neutrals'
                                          ? `Кросс нулей 4×${holes}`
                                          : prev.phases === 3
                                            ? `Кросс-модуль 4×${holes}`
                                            : `Кросс-модуль 2×${holes}`
                                        : m.label,
                                    }
                                  : m,
                              );
                              const next: ShieldConfig = { ...prev, modules: nextModules };
                              if (prev.wires && prev.wires.length > 0) {
                                next.wires = generateAutoWiring(next);
                              }
                              return next;
                            });
                          }}
                        >
                          <option value="phases">Фазный (L1 · L2 · L3 · N0)</option>
                          <option value="neutrals">Нули УЗО (4×N: N1–N4)</option>
                        </select>
                      </div>
                      <div className="field full">
                        <label htmlFor="cross-holes">Типоразмер (отверстий на шину)</label>
                        <select
                          id="cross-holes"
                          className="select mono"
                          value={selectedModule.crossHoles ?? 7}
                          onChange={(e) => {
                            const holes = Number(e.target.value) as CrossModuleHoles;
                            const widthM = holes === 15 ? 7 : holes === 11 ? 6 : 4;
                            const mode = selectedModule.crossMode ?? 'phases';
                            const isDefaultLabel = /^Кросс-(модуль|нулей)|^Кросс нулей/.test(selectedModule.label);
                            updateModule(selectedModule.id, {
                              crossHoles: holes,
                              modules: widthM,
                              label: isDefaultLabel
                                ? mode === 'neutrals'
                                  ? `Кросс нулей 4×${holes}`
                                  : `Кросс-модуль ${shield.phases === 3 ? 4 : 2}×${holes}`
                                : selectedModule.label,
                            });
                          }}
                        >
                          <option value={7}>4×7 (до 6 линий/УЗО · 4M)</option>
                          <option value={11}>4×11 (до 10 линий/УЗО · 6M)</option>
                          <option value={15}>4×15 (до 14 линий/УЗО · 7M)</option>
                        </select>
                      </div>
                    </>
                  )}

                  <div className="field full">
                    <label>Помещение / зона (для таблички на дверцу)</label>
                    <input
                      className="input"
                      placeholder="Напр.: Кухня, Санузел, Котельная"
                      value={selectedModule.room ?? ''}
                      onChange={(e) => updateModule(selectedModule.id, { room: e.target.value })}
                    />
                  </div>

                  <div className="field">
                    <label>Фаза</label>
                    <select
                      className="select mono"
                      value={selectedModule.phase}
                      onChange={(e) => {
                        const phase = e.target.value as PhaseKind;
                        if (selectedModule.kind === 'mcb') {
                          if (phase === '3P' && selectedModule.poles < 3) {
                            updateModule(selectedModule.id, { phase: '3P', poles: 3, modules: 3, supplyVoltage: 400 });
                            return;
                          }
                          if (phase !== '3P' && selectedModule.poles >= 3) {
                            updateModule(selectedModule.id, { phase, poles: 1, modules: 1, supplyVoltage: 230 });
                            return;
                          }
                        }
                        updateModule(selectedModule.id, { phase });
                      }}
                    >
                      <option value="L1">L1 · коричн.</option>
                      {shield.phases === 3 && (
                        <>
                          <option value="L2">L2 · чёрный</option>
                          <option value="L3">L3 · серый</option>
                          <option value="3P">3P · L1+L2+L3</option>
                        </>
                      )}
                      {selectedModule.kind === 'cross_module' && <option value="N">N · синий (4×N)</option>}
                    </select>
                  </div>

                  {selectedModule.kind === 'mcb' ? (
                    <div className="field">
                      <label htmlFor="mcb-poles">Полюсов (ширина)</label>
                      <select
                        id="mcb-poles"
                        className="select mono"
                        value={selectedModule.poles}
                        onChange={(e) => {
                          const p = Number(e.target.value) as 1 | 2 | 3 | 4;
                          const isDc = selectedModule.supplyVoltage === 12 || selectedModule.supplyVoltage === 24;
                          if (p >= 3) {
                            updateModule(selectedModule.id, {
                              poles: p,
                              modules: p,
                              phase: '3P',
                              supplyVoltage: isDc ? selectedModule.supplyVoltage : 400,
                            });
                          } else {
                            updateModule(selectedModule.id, {
                              poles: p,
                              modules: p,
                              phase: selectedModule.phase === '3P' ? 'L1' : selectedModule.phase,
                              supplyVoltage: selectedModule.supplyVoltage === 400 ? 230 : selectedModule.supplyVoltage,
                            });
                          }
                        }}
                      >
                        <option value={1}>1P (1M · фаза L)</option>
                        <option value={2}>2P (2M · фаза L + ноль N)</option>
                        {(shield.phases === 3 || selectedModule.poles >= 3) && (
                          <>
                            <option value={3}>3P (3M · 3 фазы L1+L2+L3)</option>
                            <option value={4}>4P (4M · 3 фазы + ноль N)</option>
                          </>
                        )}
                      </select>
                    </div>
                  ) : (
                    <>
                      {['load_switch', 'ats', 'rcd', 'rcbo', 'contactor', 'spd', 'voltage_relay', 'priority_relay', 'meter'].includes(selectedModule.kind) && (
                        <div className="field">
                          <label htmlFor="mod-poles">Полюсов</label>
                          <select
                            id="mod-poles"
                            className="select mono"
                            value={selectedModule.poles}
                            onChange={(e) => {
                              const p = Number(e.target.value) as 1 | 2 | 3 | 4;
                              const nextWidth =
                                p === 4
                                  ? selectedModule.kind === 'contactor'
                                    ? 3
                                    : 4
                                  : p === 3
                                    ? 3
                                    : p === 2
                                      ? 2
                                      : Math.min(2, selectedModule.modules);
                              updateModule(selectedModule.id, {
                                poles: p,
                                modules: nextWidth,
                                phase: p >= 3 ? '3P' : selectedModule.phase === '3P' ? 'L1' : selectedModule.phase,
                              });
                            }}
                          >
                            {['voltage_relay', 'priority_relay', 'meter'].includes(selectedModule.kind) && (
                              <option value={1}>1P</option>
                            )}
                            <option value={2}>2P (1Ф+N)</option>
                            {(shield.phases === 3 || selectedModule.poles >= 3) && (
                              <>
                                {['load_switch', 'ats', 'contactor', 'voltage_relay', 'priority_relay', 'meter', 'spd'].includes(selectedModule.kind) && (
                                  <option value={3}>3P (3Ф)</option>
                                )}
                                <option value={4}>4P (3Ф+N)</option>
                              </>
                            )}
                          </select>
                        </div>
                      )}
                      <div className="field">
                        <label>Ширина (мод.)</label>
                        <select
                          className="select mono"
                          value={selectedModule.modules}
                          onChange={(e) => {
                            const modules = Number(e.target.value);
                            updateModule(selectedModule.id, { modules });
                          }}
                        >
                          {(selectedModule.kind === 'cross_module' ? [1, 2, 3, 4, 5, 6, 7, 8] : [1, 2, 3, 4, 5, 6]).map((m) => (
                            <option key={m} value={m}>
                              {m} M ({m * 18} мм)
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}

                  <div className="field">
                    <label>Номинальный ток (А)</label>
                    <select
                      className="select mono"
                      value={selectedModule.ratedCurrent}
                      onChange={(e) => updateModule(selectedModule.id, { ratedCurrent: Number(e.target.value) })}
                    >
                      {Array.from(
                        new Set([2, 4, 6, 10, 16, 20, 24, 25, 32, 40, 50, 60, 63, 80, 100, selectedModule.ratedCurrent]),
                      )
                        .sort((a, b) => a - b)
                        .map((a) => (
                          <option key={a} value={a}>
                            {a} А
                          </option>
                        ))}
                    </select>
                  </div>

                  {selectedModule.kind === 'dc_psu' && (
                    <>
                      <div className="field">
                        <label>Выход (В DC)</label>
                        <select
                          className="select mono"
                          value={selectedModule.dcOutputVolts ?? 24}
                          onChange={(e) => updateModule(selectedModule.id, { dcOutputVolts: Number(e.target.value) as 12 | 24 })}
                        >
                          <option value={24}>24 В DC</option>
                          <option value={12}>12 В DC</option>
                        </select>
                      </div>
                      <div className="field full">
                        <label>Мощность БП (Вт)</label>
                        <input
                          type="number"
                          min="10"
                          max="1000"
                          step="10"
                          className="input mono"
                          value={selectedModule.dcOutputWatts ?? 100}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            updateModule(selectedModule.id, {
                              dcOutputWatts: Number.isFinite(v) && v >= 5 ? Math.min(2000, Math.round(v)) : 10,
                            });
                          }}
                        />
                      </div>
                    </>
                  )}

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
                          <option value="B">B (EV / DC 6 мА)</option>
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
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            updateModule(selectedModule.id, {
                              powerKw: Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0,
                            });
                          }}
                        />
                      </div>
                      <div className="field">
                        <label>Приоритет (ОМ)</label>
                        <select
                          className="select"
                          value={selectedModule.loadPriority ?? 'normal'}
                          onChange={(e) => updateModule(selectedModule.id, { loadPriority: e.target.value as LoadPriority })}
                        >
                          <option value="normal">Обычная</option>
                          <option value="critical">Критичная</option>
                          <option value="non_priority">Неприоритетная</option>
                        </select>
                      </div>
                      <div className="field">
                        <label>Напряжение линии</label>
                        <select
                          className="select mono"
                          value={selectedModule.supplyVoltage ?? (selectedModule.phase === '3P' ? 400 : 230)}
                          onChange={(e) => updateModule(selectedModule.id, { supplyVoltage: Number(e.target.value) as 230 | 400 | 24 | 12 })}
                        >
                          <option value={230}>230 В AC</option>
                          <option value={400}>400 В AC</option>
                          {selectedModule.kind === 'mcb' && (
                            <>
                              <option value={24}>24 В DC</option>
                              <option value={12}>12 В DC</option>
                            </>
                          )}
                        </select>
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

                  {(selectedModule.kind === 'mcb' || selectedModule.kind === 'rcbo' || selectedModule.kind === 'rcd') && (
                    <div className="full" style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 2 }}>
                      {(selectedModule.kind === 'mcb' || selectedModule.kind === 'rcbo') && (
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={Boolean(selectedModule.isWetZone)}
                            onChange={(e) => updateModule(selectedModule.id, { isWetZone: e.target.checked })}
                          />
                          Влажная зона (ванная, бойлер, улица)
                        </label>
                      )}
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(selectedModule.isNonDisconnectable)}
                          onChange={(e) => updateModule(selectedModule.id, { isNonDisconnectable: e.target.checked })}
                        />
                        {selectedModule.kind === 'rcd'
                          ? 'Неотключаемая группа УЗО (мимо мастер-выключателя)'
                          : 'Неотключаемая линия (мимо мастер-выключателя)'}
                      </label>
                      {selectedModule.kind === 'mcb' && (
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={Boolean(selectedModule.isLowVoltageOrSecurity)}
                            onChange={(e) =>
                              updateModule(selectedModule.id, { isLowVoltageOrSecurity: e.target.checked })
                            }
                          />
                          Стационарная ОПС без розеток (только TN — допускается без общего УЗО)
                        </label>
                      )}
                      {(selectedModule.kind === 'mcb' || selectedModule.kind === 'rcbo') && (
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
                      )}
                    </div>
                  )}

                  <div className="field full" style={{ marginTop: 4 }}>
                    <label htmlFor="mod-note">Заметка / комментарий к модулю</label>
                    <textarea
                      id="mod-note"
                      className="textarea"
                      rows={2}
                      placeholder="Напр.: модель, уставки, особенности подключения"
                      value={selectedModule.note ?? ''}
                      onChange={(e) => updateModule(selectedModule.id, { note: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                  <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={() => duplicateModule(selectedModule)}>
                    <Copy size={14} />
                    Дублировать
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => deleteModule(selectedModule.id)}>
                    <Trash2 size={14} />
                    Удалить
                  </button>
                </div>

                {/* Per-module terminals, connected wires & Stage 2 30 mA leakage test */}
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px dashed var(--border-strong)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--copper)', textTransform: 'uppercase' }}>
                      Клеммы и провода модуля
                    </span>
                    {(selectedModule.kind === 'mcb' || selectedModule.kind === 'rcbo') && (
                      <button
                        type="button"
                        className={`btn btn-sm ${simLeakModuleId === selectedModule.id ? 'btn-danger' : ''}`}
                        style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                        onClick={() => {
                          if (!simActive) {
                            if (!shield.wires || shield.wires.length === 0) {
                              commitShield((prev) => ({ ...prev, wires: generateAutoWiring(prev) }));
                            }
                            setRailWiringOpen(true);
                            setSimIncomerOn(true);
                            setSimActive(true);
                          }
                          setSimLeakModuleId((prev) => (prev === selectedModule.id ? null : selectedModule.id));
                        }}
                      >
                        <Zap size={12} />
                        {simLeakModuleId === selectedModule.id ? 'Сбросить утечку' : 'Тест утечки 30 мА'}
                      </button>
                    )}
                  </div>

                  <div className="inspector-term-grid">
                    {getModuleTerminals(selectedModule).map((t) => {
                      const tKey = `${selectedModule.id}::${t.id}`;
                      const isPending =
                        railPendingFrom?.nodeId === selectedModule.id && railPendingFrom.terminalId === t.id;
                      const cnt = wiringAnalysis.terminalWireCounts.get(tKey) ?? 0;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          className={`btn btn-sm inspector-term-btn ${isPending ? 'btn-primary' : ''}`}
                          onClick={() => {
                            setRailWiringOpen(true);
                            handleRailTerminalTap(selectedModule.id, t.id);
                          }}
                        >
                          <span className="mono">{t.label}</span>
                          <span style={{ fontSize: '0.66rem', opacity: 0.75 }}>
                            {t.side === 'top' ? '↑' : '↓'}{cnt > 0 ? ` · ${cnt}` : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {(() => {
                    const modWires = wiresList.filter(
                      (w) => w.from.nodeId === selectedModule.id || w.to.nodeId === selectedModule.id,
                    );
                    if (modWires.length === 0) {
                      return (
                        <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', marginTop: 6 }}>
                          К модулю пока нет проводов. Нажмите клемму выше или «Авторазводка».
                        </div>
                      );
                    }
                    return (
                      <div className="wiring-list" style={{ marginTop: 8, maxHeight: 170 }}>
                        {modWires.map((w) => {
                          const isErr = wiringAnalysis.errorWireIds.has(w.id) || (simActive && liveSim.faultWireIds.has(w.id));
                          const isSel = w.id === selectedWireId;
                          const otherEp = w.from.nodeId === selectedModule.id ? w.to : w.from;
                          const ownEp = w.from.nodeId === selectedModule.id ? w.from : w.to;
                          return (
                            <div
                              key={w.id}
                              className={`wiring-list-row ${isSel ? 'is-selected' : ''} ${isErr ? 'is-error' : ''}`}
                            >
                              <button
                                type="button"
                                className="wiring-list-pick"
                                onClick={() => {
                                  setRailWiringOpen(true);
                                  setSelectedWireId(w.id);
                                }}
                              >
                                <span
                                  className="wiring-color-dot"
                                  style={{ background: isErr ? '#dc2626' : getConductorColor(w.conductor) }}
                                />
                                <span className="wiring-list-text">
                                  <strong>{w.conductor}</strong> · {w.sectionMm2} мм²{w.style === 'comb' ? ' (греб.)' : ''}
                                  <br />
                                  <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--ink-muted)' }}>
                                    {ownEp.terminalId} ↔ {getNodeDisplayLabel(shield, otherEp.nodeId).slice(0, 14)}:{otherEp.terminalId}
                                  </span>
                                </span>
                              </button>
                              <button
                                type="button"
                                className="btn-icon"
                                aria-label="Удалить провод"
                                onClick={() => deleteWireById(w.id)}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                {selectedRec && (
                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px dashed var(--border-strong)' }}>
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
            ) : selectedBus ? (() => {
              const isNeutral = selectedBus.kind === 'n_main' || selectedBus.kind === 'n_rcd';
              const nBusIdx = neutralBuses.findIndex((b) => b.id === selectedBus.id);
              const nShort =
                selectedBus.kind === 'n_main'
                  ? 'N0'
                  : `N${Math.max(1, nBusIdx) + neutralCrossSlots.size}`;
              const parentRcd = selectedBus.rcdId
                ? rcdList.find((r) => r.id === selectedBus.rcdId)
                : undefined;
              const childLines = parentRcd
                ? shield.modules.filter((m) => m.kind === 'mcb' && m.parentRcdId === parentRcd.id)
                : [];
              const busWires = wiresList.filter(
                (w) => w.from.nodeId === selectedBus.id || w.to.nodeId === selectedBus.id,
              );

              const badgeText =
                selectedBus.kind === 'incomer'
                  ? 'Ввод сети'
                  : selectedBus.kind === 'pe'
                    ? 'Заземление · PE'
                    : selectedBus.kind === 'n_main'
                      ? 'Изолированная шина N0'
                      : `Изолированная шина ${nShort}`;

              const titleText =
                selectedBus.kind === 'incomer'
                  ? `Вводная линия (${shield.phases === 3 ? '3Ф 400/230В' : '1Ф 230В'} · ${shield.earthing})`
                  : selectedBus.kind === 'pe'
                    ? 'Шина PE (главная заземляющая шина)'
                    : selectedBus.kind === 'n_main'
                      ? 'Шина N0 — Главная (до УЗО)'
                      : `Шина ${nShort} — УЗО «${parentRcd?.label ?? selectedBus.label}»`;

              const summaryText =
                selectedBus.kind === 'incomer'
                  ? `Точка входа питающего кабеля со щита учёта/ВРУ (${shield.phases === 3 ? 'фазы L1, L2, L3' : 'фаза L1'}${shield.earthing === 'TN-C-S' ? ' и совмещённый PEN-проводник' : shield.earthing === 'TN-S' ? ', рабочий ноль N и отдельный защитный PE' : ' и рабочий ноль N'}).`
                  : selectedBus.kind === 'pe'
                    ? shield.earthing === 'TN-C-S'
                      ? 'В системе TN-C-S здесь (до вводного рубильника ВН/АВ) выполняется разделение PEN на защитный PE и рабочий N (ПУЭ п. 1.7.135). Все жёлто-зелёные жилы PE отходят только отсюда.'
                      : shield.earthing === 'TN-S'
                        ? 'В системе TN-S защитный проводник PE приходит отдельно от этажного щита/ВРУ уже после разделения PEN. Все жёлто-зелёные жилы PE линий подключаются сюда.'
                        : 'В системе TT эта шина подключена только к собственному контуру заземления у дома и гальванически не связана с рабочим нулём сети (ПУЭ п. 1.7.59).'
                    : selectedBus.kind === 'n_main'
                      ? 'Главная (вводная) нулевая шина на отдельном пластиковом изоляторе. Используется только ДО групповых УЗО — для питания входов самих УЗО, дифавтоматов, реле напряжения и цепей без группового УЗО.'
                      : `Отдельная изолированная нулевая шина конкретно для УЗО «${parentRcd?.label ?? selectedBus.label}». Через неё возвращается рабочий ток ТОЛЬКО тех линий, которые подключены к этому УЗО.`;

              const wiringTipText =
                selectedBus.kind === 'incomer'
                  ? shield.earthing === 'TN-C-S'
                    ? 'В TN-C-S проводник PEN заводится СНАЧАЛА на шину PE (ГЗШ), и уже от неё перемычкой идёт на главную шину N0 (ПУЭ п. 1.7.131, 1.7.145).'
                    : shield.earthing === 'TN-S'
                      ? 'В TN-S защитный проводник PE сразу заводится на шину PE, а рабочий ноль N — через вводной аппарат на шину N0. Повторно соединять N и PE в квартирном/внутреннем щите ЗАПРЕЩЕНО (ПУЭ п. 1.7.135)!'
                      : 'В TT рабочий ноль N с ввода идёт на вводной рубильник/АВ (с разрывом нуля: 4P для 3Ф, 2P для 1Ф), а затем на шину N0. Соединять N и PE в щите TT запрещено!'
                  : selectedBus.kind === 'pe'
                    ? 'Защитный проводник PE нельзя рвать никакими автоматами, рубильниками или УЗО (ПУЭ п. 1.7.145). Все жилы PE розеток, света и корпусов собираются на эту шину.'
                    : selectedBus.kind === 'n_main'
                      ? 'Никогда не сажайте на N0 нули розеток и света, которые питаются через групповые УЗО — при первом же включении нагрузки УЗО выбьет (ПУЭ п. 7.1.73)!'
                      : `Подведите сюда синий провод N с НИЖНЕЙ клеммы УЗО «${parentRcd?.label ?? selectedBus.label}» и нули всех однополюсных автоматов (1P) под этим УЗО. С N0 и шинами других УЗО не соединять (ПУЭ п. 7.1.73)!`;

              return (
                <div className="card bus-inspector-card">
                  <div className="card-header" style={{ marginBottom: 10 }}>
                    <div>
                      <span className="badge badge-steel" style={{ marginBottom: 4 }}>
                        {badgeText}
                      </span>
                      <h3 className="card-title" style={{ fontSize: '0.98rem' }}>
                        {titleText}
                      </h3>
                    </div>
                  </div>

                  <div className="inspector-role-box">
                    <p>
                      <strong>Что это:</strong> {summaryText}
                    </p>
                    <p style={{ marginTop: 4 }}>
                      <strong>Как подключать:</strong> {wiringTipText}
                    </p>
                    <div className="inspector-live-strip mono">
                      {selectedBus.kind === 'incomer' && (
                        <>
                          <span>Вводной АВ: <strong>{shield.incomerCurve}{shield.incomerRating}</strong></span>
                          <span>Нагрузка: <strong>{analysis.totalDemandKw} кВт</strong> · ПуГВ <strong>{analysis.recommendedInternalWireMm2} мм²</strong></span>
                        </>
                      )}
                      {selectedBus.kind === 'pe' && (
                        <>
                          <span>
                            Схема: <strong>{shield.earthing}</strong> ·{' '}
                            {shield.earthing === 'TN-C-S'
                              ? 'деление PEN до ВН'
                              : shield.earthing === 'TN-S'
                                ? 'отдельный PE, повторная связь с N запрещена'
                                : 'свой контур, связь с N запрещена'}
                          </span>
                          <span>Сечение перемычки: <strong>ПуГВ {analysis.recommendedInternalWireMm2} мм²</strong></span>
                        </>
                      )}
                      {selectedBus.kind === 'n_main' && (
                        <span>
                          Изолированных шин N в щите:{' '}
                          <strong>{neutralBuses.length + neutralCrossSlots.size} шт.</strong>{' '}
                          {neutralCrossSlots.size > 0
                            ? `(N0 + ${Math.max(0, neutralBuses.length - 1)} на корпусе + ${neutralCrossSlots.size} в 4×N)`
                            : `(N0 + ${Math.max(0, neutralBuses.length - 1)} под УЗО)`}
                        </span>
                      )}
                      {selectedBus.kind === 'n_rcd' && parentRcd && (
                        <span>
                          УЗО: <strong>{parentRcd.ratedCurrent} А · {parentRcd.rcdLeakageMa ?? 30} мА · тип {parentRcd.rcdType ?? 'A'}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  {isNeutral && (
                    <div className="callout warn" style={{ marginBottom: 12, padding: '9px 11px', fontSize: '0.78rem', lineHeight: 1.45 }}>
                      <AlertTriangle size={15} className="callout-icon" />
                      <div>
                        <strong>Почему шины нарисованы раздельно:</strong> синие блоки{' '}
                        <span className="mono">
                          N0
                          {neutralBuses.length === 2
                            ? ` | N${1 + neutralCrossSlots.size}`
                            : neutralBuses.length > 2
                              ? ` | N${1 + neutralCrossSlots.size}–N${neutralBuses.length - 1 + neutralCrossSlots.size}`
                              : ''}
                        </span>{' '}
                        — это <strong>разные изолированные шинки</strong>, закреплённые на общем пластиковом
                        держателе. Между собой они электрически <strong>НЕ соединены</strong>!
                        <br />
                        Если объединить нули до и после УЗО (или от двух разных УЗО), дифзащита будет ложно
                        срабатывать при любой нагрузке (<strong>ПУЭ п. 7.1.73</strong>).
                      </div>
                    </div>
                  )}

                  {isNeutral && (
                    <div className="callout info" style={{ marginBottom: 12, padding: '9px 11px', fontSize: '0.78rem', lineHeight: 1.45 }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                        <div>
                          <strong>Альтернатива: кросс-модуль 4×N на DIN-рейке.</strong> Все 4 латунные шинки в
                          кросс-модуле (4×7 / 4×11 / 4×15) электрически независимы — его можно законно
                          использовать под изолированные нули УЗО (<span className="mono">N1–N4</span>).
                          Главное: проверить запас отверстий (1 ввод от УЗО + по 1 на линию, <strong>ГОСТ IEC 60947-7-1</strong>),
                          подписать крышку (<strong>ГОСТ 33542</strong>) и держать <strong>PE отдельно</strong>.
                        </div>
                        {neutralCrossModules.length === 0 && groupRcds.length > 0 ? (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ width: '100%', justifyContent: 'center' }}
                            onClick={handleMoveNeutralsToCross}
                          >
                            Перенести нули УЗО в кросс-модуль 4×N
                          </button>
                        ) : neutralCrossModules.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              style={{ width: '100%', justifyContent: 'center' }}
                              onClick={() => setSelectedId(neutralCrossModules[0].id)}
                            >
                              Открыть «{neutralCrossModules[0].label}» на рейке
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ width: '100%', justifyContent: 'center' }}
                              onClick={handleRestoreEnclosureNeutralBuses}
                            >
                              Вернуть нули на шины корпуса
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  )}

                  {selectedBus.kind === 'n_rcd' && parentRcd && (
                    <div style={{ marginBottom: 12 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ width: '100%', justifyContent: 'center', marginBottom: 8 }}
                        onClick={() => setSelectedId(parentRcd.id)}
                      >
                        Перейти к УЗО «{parentRcd.label}»
                      </button>
                      <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--copper)', textTransform: 'uppercase', marginBottom: 5 }}>
                        Линии под этой шиной ({childLines.length} шт.)
                      </div>
                      {childLines.length > 0 ? (
                        <div className="bus-line-chips">
                          {childLines.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              className="bus-line-chip"
                              onClick={() => setSelectedId(m.id)}
                            >
                              <span className="mono" style={{ fontWeight: 700 }}>{formatModuleCode(m)}</span> · {m.label}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                          К этому УЗО пока не привязаны автоматы.
                        </div>
                      )}
                    </div>
                  )}

                  {isNeutral && (
                    <div style={{ marginBottom: 12 }}>
                      <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--copper)', textTransform: 'uppercase', marginBottom: 5 }}>
                        Все изолированные шины нуля ({neutralBuses.length + neutralCrossSlots.size})
                      </div>
                      <div className="bus-map-list">
                        {neutralBuses.map((bus, idx) => {
                          const code = bus.id === SYS_N_MAIN ? 'N0' : `N${idx + neutralCrossSlots.size}`;
                          const rcd = bus.rcdId ? rcdList.find((r) => r.id === bus.rcdId) : undefined;
                          const desc =
                            bus.kind === 'n_main'
                              ? 'Главная (до УЗО)'
                              : rcd?.label ?? bus.label;
                          const active = bus.id === selectedBus.id;
                          return (
                            <button
                              key={bus.id}
                              type="button"
                              className={`bus-map-btn ${active ? 'active' : ''}`}
                              onClick={() => selectBus(bus.id)}
                            >
                              <span>
                                <strong className="mono">{code}</strong> · {desc}
                              </span>
                              <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--ink-muted)' }}>
                                {bus.kind === 'n_main' ? 'ввод' : `${shield.modules.filter((m) => m.kind === 'mcb' && m.parentRcdId === bus.rcdId).length} авт.`}
                              </span>
                            </button>
                          );
                        })}
                        {Array.from(neutralCrossSlots.values()).map((slot) => {
                          const rcd = rcdList.find((r) => r.id === slot.rcdId);
                          const crossMod = shield.modules.find((m) => m.id === slot.crossModId);
                          return (
                            <button
                              key={`cross-${slot.rcdId}`}
                              type="button"
                              className="bus-map-btn"
                              onClick={() => setSelectedId(slot.crossModId)}
                            >
                              <span>
                                <strong className="mono">N{slot.slotIndex}</strong> · {rcd?.label ?? 'УЗО'}
                              </span>
                              <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--info)' }}>
                                в 4×{crossMod?.crossHoles ?? 7}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Per-busbar terminals & connected wires */}
                  <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px dashed var(--border-strong)' }}>
                    <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--copper)', textTransform: 'uppercase', marginBottom: 6 }}>
                      Клеммы и провода шины
                    </div>
                    <div className="inspector-term-grid">
                      {selectedBus.terminals.map((t) => {
                        const tKey = `${selectedBus.id}::${t.id}`;
                        const isPending =
                          railPendingFrom?.nodeId === selectedBus.id && railPendingFrom.terminalId === t.id;
                        const cnt = wiringAnalysis.terminalWireCounts.get(tKey) ?? 0;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            className={`btn btn-sm inspector-term-btn ${isPending ? 'btn-primary' : ''}`}
                            onClick={() => {
                              setRailWiringOpen(true);
                              handleRailTerminalTap(selectedBus.id, t.id);
                            }}
                          >
                            <span className="mono">{t.label}</span>
                            <span style={{ fontSize: '0.66rem', opacity: 0.75 }}>
                              ↓{cnt > 0 ? ` · ${cnt}` : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {busWires.length === 0 ? (
                      <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', marginTop: 6 }}>
                        К этой шине пока нет проводов. Нажмите клемму выше или «Авторазводка по схеме».
                      </div>
                    ) : (
                      <div className="wiring-list" style={{ marginTop: 8, maxHeight: 170 }}>
                        {busWires.map((w) => {
                          const isErr = wiringAnalysis.errorWireIds.has(w.id) || (simActive && liveSim.faultWireIds.has(w.id));
                          const isSel = w.id === selectedWireId;
                          const otherEp = w.from.nodeId === selectedBus.id ? w.to : w.from;
                          const ownEp = w.from.nodeId === selectedBus.id ? w.from : w.to;
                          return (
                            <div
                              key={w.id}
                              className={`wiring-list-row ${isSel ? 'is-selected' : ''} ${isErr ? 'is-error' : ''}`}
                            >
                              <button
                                type="button"
                                className="wiring-list-pick"
                                onClick={() => {
                                  setRailWiringOpen(true);
                                  setSelectedWireId(w.id);
                                }}
                              >
                                <span
                                  className="wiring-color-dot"
                                  style={{ background: isErr ? '#dc2626' : getConductorColor(w.conductor) }}
                                />
                                <span className="wiring-list-text">
                                  <strong>{w.conductor}</strong> · {w.sectionMm2} мм²
                                  <br />
                                  <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--ink-muted)' }}>
                                    {ownEp.terminalId} ↔ {getNodeDisplayLabel(shield, otherEp.nodeId).slice(0, 14)}:{otherEp.terminalId}
                                  </span>
                                </span>
                              </button>
                              <button
                                type="button"
                                className="btn-icon"
                                aria-label="Удалить провод"
                                onClick={() => deleteWireById(w.id)}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })() : (
              <div className="card">
                <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                  Нажмите на любой модуль на DIN-рейке или шину сверху, чтобы посмотреть описание, изменить параметры
                  или привязать линии к УЗО.
                </p>
              </div>
            ))}
          </aside>

          <div className="builder-main-bottom">
            {/* Component Palette */}
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">
                  <Plus size={18} color="var(--copper)" />
                  Добавить модуль на DIN-рейку #{Math.min(targetRail, shield.railCount - 1) + 1}
                </h3>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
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
                {PALETTE_TEMPLATES.map((tpl, idx) => {
                  const disabledFor1P = shield.phases === 1 && (tpl.id === 'mcb-3p' || tpl.id === 'mcb-4p');
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      className="palette-item"
                      disabled={disabledFor1P}
                      title={disabledFor1P ? 'Доступно для 3-фазного щита (400/230 В)' : undefined}
                      onClick={() => addModuleFromTemplate(idx)}
                    >
                      <span className="palette-item-title">+ {tpl.title}</span>
                      <span className="palette-item-meta">{tpl.meta}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {showLegend && (
              <div className="card legend-card no-print">
                <div className="card-header" style={{ marginBottom: 10 }}>
                  <h3 className="card-title" style={{ fontSize: '0.94rem' }}>
                    <BookOpen size={16} color="var(--copper)" />
                    Легенда терминов и сокращений
                  </h3>
                  <button type="button" className="btn btn-sm" onClick={() => setShowLegend(false)}>
                    Скрыть
                  </button>
                </div>
                <div className="legend-grid">
                  {COMPACT_LEGEND_GROUPS.map((group) => (
                    <div key={group.title}>
                      <div className="legend-group-title">{group.title}</div>
                      <div className="legend-list">
                        {group.items.map((item) => (
                          <div key={item.code} className="legend-row">
                            <span className="legend-code">{item.code}</span>
                            <span>{item.meaning}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: SINGLE-LINE DIAGRAM */}
      {activeView === 'singleline' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <SingleLineDiagram shield={shield} analysis={analysis} />
          {showLegend && (
            <div className="card legend-card no-print">
              <div className="legend-group-title" style={{ marginBottom: 8 }}>Условные обозначения на схеме</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
                {COMPACT_LEGEND_GROUPS[2].items.map((item) => (
                  <div key={item.code} className="legend-row">
                    <span className="legend-code">{item.code}</span>
                    <span>{item.meaning}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: DOOR SCHEDULE */}
      {activeView === 'schedule' && (
        <DoorSchedule shield={shield} analysis={analysis} />
      )}

      {/* VIEW 4: AUDIT & PHASE BALANCING */}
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

            {shield.wires && shield.wires.length > 0 && (
              <div
                className={`callout ${wiringAnalysis.errorCount > 0 ? 'danger' : 'ok'}`}
                style={{ marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}
              >
                <div style={{ fontSize: '0.82rem' }}>
                  <strong>Проверка проводки (соединений):</strong> {wiringAnalysis.wireCount} соед. ·{' '}
                  {wiringAnalysis.errorCount} ошиб. · {wiringAnalysis.warningCount} замеч.
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setActiveView('rails');
                    setRailWiringOpen(true);
                    setInspectorTab('wiring');
                  }}
                >
                  <Cable size={13} /> Перейти к проводке
                </button>
              </div>
            )}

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
                        <div className="progress-fill" style={{ width: `${Math.min(100, ps.loadPct)}%`, background: barColor }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', flexWrap: 'wrap', gap: 8 }}>
                <span>Установленная мощность: <strong className="mono">{analysis.totalInstalledKw} кВт</strong></span>
                <span>Расчётная (с Кс): <strong className="mono">{analysis.totalDemandKw} кВт</strong></span>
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
                  Провод внутрищитовой разводки: <strong className="mono">ПуГВ {analysis.recommendedInternalWireMm2} мм²</strong>{' '}
                  с наконечниками <strong className="mono">НШВИ / НШВИ(2)</strong>.
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 5: BOM, PRICE ESTIMATOR & ENCLOSURE CATALOG */}
      {activeView === 'bom' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card print-target">
            <div className="card-header no-print">
              <div>
                <h2 className="card-title">
                  <FileText size={18} color="var(--copper)" />
                  Спецификация (BOM) и оценка бюджета: {shield.name}
                </h2>
                <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
                  Ориентировочные цены в рублях — можно выбрать уровень бренда или скорректировать цену любой позиции вручную.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-sm" onClick={() => window.print()}>
                  <Printer size={14} />
                  Печать / PDF
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={copyBom}>
                  <ClipboardCopy size={14} />
                  Копировать Markdown
                </button>
              </div>
            </div>

            <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {([
                  ['budget', 'Бюджет (IEK/EKF/DEKraft)'],
                  ['standard', 'Стандарт (Systeme/ARMAT/Chint)'],
                  ['premium', 'Премиум (ABB/Hager/Legrand)'],
                ] as const).map(([tier, label]) => (
                  <button
                    key={tier}
                    type="button"
                    className={`pill-btn ${priceTier === tier ? 'active' : ''}`}
                    onClick={() => {
                      setPriceTier(tier);
                      setPriceOverrides({});
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="badge badge-copper mono" style={{ fontSize: '0.92rem', padding: '6px 12px' }}>
                Итого: ~{bomCost.totalRub.toLocaleString('ru-RU')} ₽
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Категория</th>
                    <th>Позиция и параметры</th>
                    <th>Ширина</th>
                    <th>Кол-во</th>
                    <th>Цена / ед. (₽)</th>
                    <th>Сумма (₽)</th>
                  </tr>
                </thead>
                <tbody>
                  {bom.map((item, idx) => {
                    const cost = bomCost.items[idx];
                    return (
                      <tr key={item.key}>
                        <td><strong>{item.category}</strong></td>
                        <td className="mono">
                          <div>{item.spec}</div>
                          {item.note && (
                            <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)', marginTop: 2, fontFamily: 'var(--font-sans)' }}>
                              {item.note}
                            </div>
                          )}
                        </td>
                        <td className="mono">{item.modulesEach > 0 ? `${item.modulesEach * item.qty} M` : '—'}</td>
                        <td className="mono">
                          <strong>{item.qty}</strong>{' '}
                          <span style={{ color: 'var(--ink-muted)', fontSize: '0.76rem' }}>
                            {item.category === 'Монтажный провод' ? 'м' : 'шт.'}
                          </span>
                        </td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            step="10"
                            aria-label={`Цена за единицу ${item.spec}`}
                            className="input mono"
                            style={{ width: 92, padding: '4px 6px', fontSize: '0.82rem' }}
                            value={cost.unitPrice}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setPriceOverrides((prev) => ({ ...prev, [item.key]: Number.isFinite(v) && v >= 0 ? v : 0 }));
                            }}
                          />
                        </td>
                        <td className="mono"><strong>{cost.totalPrice.toLocaleString('ru-RU')} ₽</strong></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: 10 }}>
              * Оценка ориентировочная и не является публичной офертой — перед закупкой сверяйте актуальные цены у поставщиков.
            </p>
          </div>

          <div className="card no-print">
            <h3 className="card-title" style={{ marginBottom: 6 }}>Подходящие корпуса щитов (от {Math.max(analysis.usedModules, analysis.recommendedBoxModules)} мод.)</h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
              Подобраны корпуса с габаритами В×Ш×Г, типом монтажа и степенью защиты IP под ваш щит.
            </p>
            <div className="grid-3">
              {matchingEnclosures.map((enc) => (
                <div key={enc.id} className="anatomy-card" style={{ gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: '0.94rem' }}>{enc.brand} {enc.series}</strong>
                    <span className="badge badge-steel mono">{enc.ip}</span>
                  </div>
                  <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                    {enc.modules} M ({enc.rows}×{enc.modulesPerRow}) · {enc.mounting} · {enc.material}
                  </div>
                  <div className="mono" style={{ fontSize: '0.78rem' }}>
                    Габариты: <strong>{enc.dimensionsMm} мм</strong>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>{enc.busbarNote}</div>
                  <div className="mono" style={{ fontWeight: 800, color: 'var(--copper)', fontSize: '0.88rem', marginTop: 2 }}>
                    ~{enc.approxPriceRub.toLocaleString('ru-RU')} ₽
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 6: PRINTABLE 18mm DIN STICKERS */}
      {activeView === 'stickers' && (
        <div className="card print-target">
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
                      <div key={mod.id} className="sticker-cell" style={{ width: `${mod.modules * 18}mm` }}>
                        <div className="sticker-phase-bar" style={{ background: getPhaseCssColor(mod.phase) }} />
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

      {showShareModal && (
        <ShareShieldModal shield={shield} onClose={() => setShowShareModal(false)} />
      )}
    </div>
  );
}
