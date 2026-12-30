import { SHIELD_PRESETS } from '../data/shieldPresets';
import { getNodeTerminals } from './wiringEngine';
import type {
  DinModule,
  EarthingSystem,
  LoadPriority,
  ModuleKind,
  PhaseKind,
  RcdMechanism,
  RcdType,
  ShieldConfig,
  ShieldPurpose,
  ShieldWire,
  TripCurve,
  WireConductor,
  WireStyle,
} from '../types/electrical';

export const CURRENT_SCHEMA_VERSION = 2;
export const PRESET_REV = '2.1';

export const SAVED_SHIELDS_KEY = 'electro-book:saved-shields:v2';
export const ACTIVE_SHIELD_KEY = 'electro-book:active-shield:v2';
const LEGACY_SAVED_KEY = 'electro-book:saved-shields:v1';
const LEGACY_ACTIVE_KEY = 'electro-book:active-shield:v1';

const VALID_KINDS: ReadonlySet<ModuleKind> = new Set([
  'load_switch',
  'mcb',
  'rcd',
  'rcbo',
  'voltage_relay',
  'meter',
  'spd',
  'contactor',
  'smart_relay',
  'cross_module',
  'terminals',
  'priority_relay',
  'dc_psu',
  'ats',
]);

const VALID_PHASES: ReadonlySet<PhaseKind> = new Set(['L1', 'L2', 'L3', '3P', 'N']);
const VALID_EARTHINGS: ReadonlySet<EarthingSystem> = new Set(['TN-C-S', 'TN-S', 'TT']);
const VALID_CURVES: ReadonlySet<TripCurve> = new Set(['B', 'C', 'D']);
const VALID_RCD_TYPES: ReadonlySet<RcdType> = new Set(['A', 'AC', 'A-S', 'AC-S', 'F', 'B']);
const VALID_RCD_MECH: ReadonlySet<RcdMechanism> = new Set(['electromechanical', 'electronic']);
const VALID_LEAKAGES: ReadonlySet<number> = new Set([10, 30, 100, 300]);
const VALID_CONDUCTORS: ReadonlySet<WireConductor> = new Set(['L1', 'L2', 'L3', 'N', 'PE', 'PEN', 'DC+', 'DC-']);
const VALID_WIRE_STYLES: ReadonlySet<WireStyle> = new Set(['wire', 'comb']);
const VALID_PRIORITIES: ReadonlySet<LoadPriority> = new Set(['critical', 'normal', 'non_priority']);
const VALID_SUPPLIES: ReadonlySet<number> = new Set([230, 400, 24, 12]);
const VALID_MODS_PER_RAIL: ReadonlySet<number> = new Set([12, 18, 24]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function cloneShield(shield: ShieldConfig): ShieldConfig {
  return JSON.parse(JSON.stringify(shield)) as ShieldConfig;
}

export function validateAndNormalizeShield(
  raw: unknown,
): { ok: true; shield: ShieldConfig } | { ok: false; error: string } {
  if (!isRecord(raw)) {
    return { ok: false, error: 'Файл должен содержать JSON-объект проекта щита.' };
  }

  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 120) : '';
  if (!name) {
    return { ok: false, error: 'Отсутствует или пустое название щита (поле "name").' };
  }

  if (raw.phases !== 1 && raw.phases !== 3) {
    return { ok: false, error: 'Некорректное число фаз (поле "phases" должно быть 1 или 3).' };
  }
  const phases: 1 | 3 = raw.phases;

  if (typeof raw.earthing !== 'string' || !VALID_EARTHINGS.has(raw.earthing as EarthingSystem)) {
    return { ok: false, error: 'Некорректная система заземления (допустимо TN-C-S, TN-S или TT).' };
  }
  const earthing = raw.earthing as EarthingSystem;

  if (!isFiniteNum(raw.incomerRating) || raw.incomerRating < 2 || raw.incomerRating > 250) {
    return { ok: false, error: 'Некорректный номинал вводного автомата (от 2 до 250 А).' };
  }
  const incomerRating = Math.round(raw.incomerRating);

  const incomerCurve: TripCurve =
    typeof raw.incomerCurve === 'string' && VALID_CURVES.has(raw.incomerCurve as TripCurve)
      ? (raw.incomerCurve as TripCurve)
      : 'C';

  if (!isFiniteNum(raw.railCount) || raw.railCount < 1 || raw.railCount > 8) {
    return { ok: false, error: 'Некорректное количество DIN-реек (от 1 до 8).' };
  }
  const railCount = Math.round(raw.railCount);

  const modulesPerRail: 12 | 18 | 24 =
    typeof raw.modulesPerRail === 'number' && VALID_MODS_PER_RAIL.has(raw.modulesPerRail)
      ? (raw.modulesPerRail as 12 | 18 | 24)
      : 18;

  if (!Array.isArray(raw.modules)) {
    return { ok: false, error: 'Отсутствует список модулей (массив "modules").' };
  }
  if (raw.modules.length > 200) {
    return { ok: false, error: 'Слишком много модулей в файле (максимум 200).' };
  }

  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : `imported-${Date.now()}`;
  const description = typeof raw.description === 'string' ? raw.description.slice(0, 600) : '';

  const modules: DinModule[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < raw.modules.length; i++) {
    const m = raw.modules[i];
    if (!isRecord(m)) {
      return { ok: false, error: `Модуль #${i + 1}: ожидался объект.` };
    }
    if (typeof m.id !== 'string' || !m.id.trim()) {
      return { ok: false, error: `Модуль #${i + 1}: отсутствует идентификатор (id).` };
    }
    if (typeof m.kind !== 'string' || !VALID_KINDS.has(m.kind as ModuleKind)) {
      return { ok: false, error: `Модуль #${i + 1}: неизвестный тип "${String(m.kind)}".` };
    }
    if (typeof m.label !== 'string' || !m.label.trim()) {
      return { ok: false, error: `Модуль #${i + 1}: отсутствует подпись (label).` };
    }
    if (!isFiniteNum(m.modules) || m.modules < 1 || m.modules > 12) {
      return { ok: false, error: `Модуль «${m.label}»: некорректная ширина (${String(m.modules)} M).` };
    }
    if (!isFiniteNum(m.ratedCurrent) || m.ratedCurrent < 0 || m.ratedCurrent > 400) {
      return { ok: false, error: `Модуль «${m.label}»: некорректный номинальный ток (${String(m.ratedCurrent)} А).` };
    }

    const cleanId = m.id.trim().slice(0, 60);
    const modId = seenIds.has(cleanId) ? `${cleanId.slice(0, 52)}-${i}` : cleanId;
    seenIds.add(modId);

    const railIndex = isFiniteNum(m.railIndex)
      ? Math.max(0, Math.min(railCount - 1, Math.round(m.railIndex)))
      : 0;

    const phase: PhaseKind =
      typeof m.phase === 'string' && VALID_PHASES.has(m.phase as PhaseKind)
        ? (m.phase as PhaseKind)
        : phases === 3 && (m.poles === 3 || m.poles === 4)
          ? '3P'
          : 'L1';

    const rawPoles = isFiniteNum(m.poles) ? Math.round(m.poles) : 1;
    const poles: 1 | 2 | 3 | 4 =
      rawPoles === 1 || rawPoles === 2 || rawPoles === 3 || rawPoles === 4
        ? rawPoles
        : phase === '3P'
          ? 3
          : 1;

    const normalized: DinModule = {
      id: modId,
      kind: m.kind as ModuleKind,
      railIndex,
      label: m.label.trim().slice(0, 80),
      phase,
      poles,
      modules: Math.round(m.modules),
      ratedCurrent: Math.round(m.ratedCurrent),
      enabled: typeof m.enabled === 'boolean' ? m.enabled : true,
    };

    if (typeof m.curve === 'string' && VALID_CURVES.has(m.curve as TripCurve)) {
      normalized.curve = m.curve as TripCurve;
    }
    if (typeof m.rcdType === 'string' && VALID_RCD_TYPES.has(m.rcdType as RcdType)) {
      normalized.rcdType = m.rcdType as RcdType;
    }
    if (typeof m.rcdLeakageMa === 'number' && VALID_LEAKAGES.has(m.rcdLeakageMa)) {
      normalized.rcdLeakageMa = m.rcdLeakageMa as 10 | 30 | 100 | 300;
    }
    if (typeof m.rcdMechanism === 'string' && VALID_RCD_MECH.has(m.rcdMechanism as RcdMechanism)) {
      normalized.rcdMechanism = m.rcdMechanism as RcdMechanism;
    }
    if (isFiniteNum(m.cableSection) && m.cableSection >= 0 && m.cableSection <= 50) {
      normalized.cableSection = m.cableSection;
    }
    if (isFiniteNum(m.powerKw) && m.powerKw >= 0 && m.powerKw <= 100) {
      normalized.powerKw = m.powerKw;
    }
    if (isFiniteNum(m.demandFactor) && m.demandFactor > 0 && m.demandFactor <= 1) {
      normalized.demandFactor = m.demandFactor;
    }
    if (typeof m.parentRcdId === 'string' && m.parentRcdId.trim()) {
      normalized.parentRcdId = m.parentRcdId.trim().slice(0, 60);
    }
    if (typeof m.isWetZone === 'boolean') normalized.isWetZone = m.isWetZone;
    if (typeof m.isNonDisconnectable === 'boolean') normalized.isNonDisconnectable = m.isNonDisconnectable;
    if (typeof m.isLowVoltageOrSecurity === 'boolean') normalized.isLowVoltageOrSecurity = m.isLowVoltageOrSecurity;
    if (typeof m.isAutomationSupply === 'boolean') normalized.isAutomationSupply = m.isAutomationSupply;
    if (typeof m.loadPriority === 'string' && VALID_PRIORITIES.has(m.loadPriority as LoadPriority)) {
      normalized.loadPriority = m.loadPriority as LoadPriority;
    }
    if (typeof m.supplyVoltage === 'number' && VALID_SUPPLIES.has(m.supplyVoltage)) {
      normalized.supplyVoltage = m.supplyVoltage as 230 | 400 | 24 | 12;
    }
    if (m.dcOutputVolts === 12 || m.dcOutputVolts === 24) {
      normalized.dcOutputVolts = m.dcOutputVolts;
    }
    if (isFiniteNum(m.dcOutputWatts) && m.dcOutputWatts >= 5 && m.dcOutputWatts <= 2000) {
      normalized.dcOutputWatts = Math.round(m.dcOutputWatts);
    }
    if (m.crossMode === 'phases' || m.crossMode === 'neutrals') {
      normalized.crossMode = m.crossMode;
    }
    if (m.crossHoles === 7 || m.crossHoles === 11 || m.crossHoles === 15) {
      normalized.crossHoles = m.crossHoles;
    }
    if (typeof m.room === 'string' && m.room.trim()) {
      normalized.room = m.room.trim().slice(0, 48);
    }
    if (typeof m.note === 'string' && m.note.trim()) {
      normalized.note = m.note.trim().slice(0, 300);
    }

    modules.push(normalized);
  }

  // Drop dangling parentRcdId references
  const rcdIds = new Set(modules.filter((m) => m.kind === 'rcd').map((m) => m.id));
  for (const mod of modules) {
    if (mod.parentRcdId && !rcdIds.has(mod.parentRcdId)) {
      delete mod.parentRcdId;
    }
  }

  // Determine explicit shield purpose (with clean legacy fallback)
  let purpose: ShieldPurpose = 'distribution';
  if (raw.purpose === 'metering' || raw.purpose === 'distribution') {
    purpose = raw.purpose;
  } else if (
    id === 'preset-pole-3f-15kw' ||
    (modules.length <= 6 && modules.some((m) => m.kind === 'meter' && m.label.toLowerCase().includes('счётчик')))
  ) {
    purpose = 'metering';
  }

  const baseShield: ShieldConfig = {
    id,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    purpose,
    name,
    description,
    phases,
    earthing,
    incomerRating,
    incomerCurve,
    railCount,
    modulesPerRail,
    modules,
  };

  // Validate optional wires array (capped at 500, verifying nodeId & terminalId)
  const validNodeIds = new Set<string>(['sys:incomer', 'sys:pe', 'sys:n-main']);
  for (const idItem of seenIds) validNodeIds.add(idItem);
  for (const mod of modules) {
    if (mod.kind === 'rcd' && (mod.rcdLeakageMa ?? 30) < 100) {
      validNodeIds.add(`sys:n-rcd:${mod.id}`);
    }
  }
  const termCache = new Map<string, Set<string>>();
  const hasTerminal = (nodeId: string, terminalId: string): boolean => {
    let set = termCache.get(nodeId);
    if (!set) {
      set = new Set(getNodeTerminals(baseShield, nodeId).map((t) => t.id));
      termCache.set(nodeId, set);
    }
    return set.has(terminalId);
  };

  const wires: ShieldWire[] = [];
  const seenWireIds = new Set<string>();
  if (Array.isArray(raw.wires)) {
    const limit = Math.min(raw.wires.length, 500);
    for (let i = 0; i < limit; i++) {
      const rw = raw.wires[i];
      if (!isRecord(rw)) continue;
      const from = rw.from;
      const to = rw.to;
      if (!isRecord(from) || !isRecord(to)) continue;
      if (typeof from.nodeId !== 'string' || typeof from.terminalId !== 'string') continue;
      if (typeof to.nodeId !== 'string' || typeof to.terminalId !== 'string') continue;
      const fNode = from.nodeId.trim().slice(0, 80);
      const fTerm = from.terminalId.trim().slice(0, 32);
      const tNode = to.nodeId.trim().slice(0, 80);
      const tTerm = to.terminalId.trim().slice(0, 32);
      if (!validNodeIds.has(fNode) || !validNodeIds.has(tNode)) continue;
      if (!hasTerminal(fNode, fTerm) || !hasTerminal(tNode, tTerm)) continue;
      if (fNode === tNode && fTerm === tTerm) continue;
      if (typeof rw.conductor !== 'string' || !VALID_CONDUCTORS.has(rw.conductor as WireConductor)) continue;
      if (!isFiniteNum(rw.sectionMm2) || rw.sectionMm2 < 0.5 || rw.sectionMm2 > 50) continue;

      const rawId = typeof rw.id === 'string' && rw.id.trim() ? rw.id.trim().slice(0, 60) : `w-${i + 1}`;
      const wireId = seenWireIds.has(rawId) ? `${rawId.slice(0, 52)}-${i}` : rawId;
      seenWireIds.add(wireId);

      const style: WireStyle =
        typeof rw.style === 'string' && VALID_WIRE_STYLES.has(rw.style as WireStyle)
          ? (rw.style as WireStyle)
          : 'wire';

      wires.push({
        id: wireId,
        from: { nodeId: fNode, terminalId: fTerm },
        to: { nodeId: tNode, terminalId: tTerm },
        conductor: rw.conductor as WireConductor,
        sectionMm2: Number(rw.sectionMm2),
        style,
      });
    }
  }

  return {
    ok: true,
    shield: {
      ...baseShield,
      ...(wires.length > 0 ? { wires } : {}),
    },
  };
}

interface StorageEnvelope<T> {
  version: number;
  presetRev: string;
  data: T;
}

export function loadActiveShield(storage: Storage = localStorage): ShieldConfig {
  try {
    const rawV2 = storage.getItem(ACTIVE_SHIELD_KEY);
    if (rawV2) {
      const env = JSON.parse(rawV2) as StorageEnvelope<unknown>;
      if (env && env.version === CURRENT_SCHEMA_VERSION) {
        const res = validateAndNormalizeShield(env.data);
        if (res.ok) {
          // If user left a built-in preset active across a preset revision, refresh to latest preset
          const matchingPreset = SHIELD_PRESETS.find((p) => p.id === res.shield.id);
          if (matchingPreset && env.presetRev !== PRESET_REV) {
            return cloneShield(matchingPreset);
          }
          return res.shield;
        }
      }
    }

    // Migrate gracefully from v1
    const rawV1 = storage.getItem(LEGACY_ACTIVE_KEY);
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1) as unknown;
      if (isRecord(parsedV1) && typeof parsedV1.id === 'string') {
        const presetMatch = SHIELD_PRESETS.find((p) => p.id === parsedV1.id);
        if (presetMatch) {
          return cloneShield(presetMatch);
        }
      }
      const res = validateAndNormalizeShield(parsedV1);
      if (res.ok) {
        saveActiveShield(res.shield, storage);
        return res.shield;
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return cloneShield(SHIELD_PRESETS[0]);
}

export function saveActiveShield(shield: ShieldConfig, storage: Storage = localStorage): void {
  try {
    const env: StorageEnvelope<ShieldConfig> = {
      version: CURRENT_SCHEMA_VERSION,
      presetRev: PRESET_REV,
      data: { ...shield, schemaVersion: CURRENT_SCHEMA_VERSION },
    };
    storage.setItem(ACTIVE_SHIELD_KEY, JSON.stringify(env));
  } catch {
    // ignore quota errors
  }
}

export function loadSavedShields(storage: Storage = localStorage): ShieldConfig[] {
  try {
    const rawV2 = storage.getItem(SAVED_SHIELDS_KEY);
    if (rawV2) {
      const env = JSON.parse(rawV2) as StorageEnvelope<unknown>;
      if (env && env.version === CURRENT_SCHEMA_VERSION && Array.isArray(env.data)) {
        return env.data
          .map((item) => validateAndNormalizeShield(item))
          .filter((r): r is { ok: true; shield: ShieldConfig } => r.ok)
          .map((r) => r.shield);
      }
    }

    // Migrate from v1
    const rawV1 = storage.getItem(LEGACY_SAVED_KEY);
    if (rawV1) {
      const list = JSON.parse(rawV1) as unknown;
      if (Array.isArray(list)) {
        const migrated = list
          .map((item) => validateAndNormalizeShield(item))
          .filter((r): r is { ok: true; shield: ShieldConfig } => r.ok)
          .map((r) => r.shield);
        saveSavedShields(migrated, storage);
        return migrated;
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return [];
}

export function saveSavedShields(shields: ShieldConfig[], storage: Storage = localStorage): void {
  try {
    const env: StorageEnvelope<ShieldConfig[]> = {
      version: CURRENT_SCHEMA_VERSION,
      presetRev: PRESET_REV,
      data: shields.map((s) => ({ ...s, schemaVersion: CURRENT_SCHEMA_VERSION })),
    };
    storage.setItem(SAVED_SHIELDS_KEY, JSON.stringify(env));
  } catch {
    // ignore quota errors
  }
}

// ==================== COMPACT URL / QR SHARE CODEC ====================

const KIND_TO_SHORT: Record<ModuleKind, string> = {
  load_switch: 'ls',
  mcb: 'mb',
  rcd: 'rd',
  rcbo: 'rb',
  voltage_relay: 'vr',
  meter: 'mt',
  spd: 'sp',
  contactor: 'ct',
  smart_relay: 'sr',
  cross_module: 'cm',
  terminals: 'tm',
  priority_relay: 'pr',
  dc_psu: 'dp',
  ats: 'at',
};

const SHORT_TO_KIND: Record<string, ModuleKind> = Object.fromEntries(
  Object.entries(KIND_TO_SHORT).map(([k, v]) => [v, k as ModuleKind]),
) as Record<string, ModuleKind>;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeShieldToShareParam(shield: ShieldConfig, compactForQr = false): string {
  const payload = {
    v: 2,
    i: shield.id,
    n: shield.name,
    ...(compactForQr ? {} : { d: shield.description }),
    ph: shield.phases,
    e: shield.earthing === 'TT' ? 1 : shield.earthing === 'TN-S' ? 2 : 0,
    ir: shield.incomerRating,
    ic: shield.incomerCurve,
    rc: shield.railCount,
    mr: shield.modulesPerRail,
    pu: shield.purpose === 'metering' ? 1 : 0,
    m: shield.modules.map((mod) => {
      const compact: Record<string, unknown> = {
        i: mod.id,
        k: KIND_TO_SHORT[mod.kind],
        r: mod.railIndex,
        l: mod.label,
        p: mod.phase,
        po: mod.poles,
        w: mod.modules,
        a: mod.ratedCurrent,
      };
      if (mod.curve) compact.c = mod.curve;
      if (mod.rcdType) compact.rt = mod.rcdType;
      if (mod.rcdLeakageMa) compact.rl = mod.rcdLeakageMa;
      if (mod.rcdMechanism === 'electronic') compact.rm = 1;
      if (mod.cableSection !== undefined) compact.cs = mod.cableSection;
      if (mod.powerKw) compact.kw = mod.powerKw;
      if (mod.demandFactor !== undefined) compact.df = mod.demandFactor;
      if (mod.parentRcdId) compact.pr = mod.parentRcdId;
      if (mod.isWetZone) compact.wz = 1;
      if (mod.isNonDisconnectable) compact.nd = 1;
      if (mod.isLowVoltageOrSecurity) compact.lv = 1;
      if (mod.isAutomationSupply) compact.au = 1;
      if (mod.loadPriority && mod.loadPriority !== 'normal') compact.lp = mod.loadPriority === 'critical' ? 'c' : 'n';
      if (mod.supplyVoltage && mod.supplyVoltage !== 230) compact.sv = mod.supplyVoltage;
      if (mod.dcOutputVolts) compact.dv = mod.dcOutputVolts;
      if (mod.dcOutputWatts) compact.dw = mod.dcOutputWatts;
      if (mod.crossMode === 'neutrals') compact.cm = 'n';
      if (mod.crossHoles && mod.crossHoles !== 7) compact.ch = mod.crossHoles;
      if (mod.room) compact.ro = mod.room;
      if (mod.enabled === false) compact.en = 0;
      if (!compactForQr && mod.note) compact.nt = mod.note;
      return compact;
    }),
    ...(!compactForQr && shield.wires && shield.wires.length > 0
      ? {
          w: shield.wires.map((w) => [
            w.id,
            w.from.nodeId,
            w.from.terminalId,
            w.to.nodeId,
            w.to.terminalId,
            w.conductor,
            w.sectionMm2,
            w.style === 'comb' ? 1 : 0,
          ]),
        }
      : {}),
  };

  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
}

export function decodeShieldFromShareParam(
  param: string,
): { ok: true; shield: ShieldConfig } | { ok: false; error: string } {
  try {
    const clean = param.trim();
    if (!clean) return { ok: false, error: 'Пустая ссылка на щит.' };
    const bytes = base64UrlToBytes(clean);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as unknown;
    if (!isRecord(parsed) || !Array.isArray(parsed.m)) {
      return { ok: false, error: 'Некорректный формат ссылки щита.' };
    }

    const expandedWires = Array.isArray(parsed.w)
      ? parsed.w
          .filter((item): item is unknown[] => Array.isArray(item) && item.length >= 7)
          .map((item) => ({
            id: item[0],
            from: { nodeId: item[1], terminalId: item[2] },
            to: { nodeId: item[3], terminalId: item[4] },
            conductor: item[5],
            sectionMm2: item[6],
            style: item[7] === 1 ? 'comb' : 'wire',
          }))
      : undefined;

    const expanded = {
      id: typeof parsed.i === 'string' ? parsed.i : `shared-${Date.now()}`,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      purpose: parsed.pu === 1 ? 'metering' : 'distribution',
      name: parsed.n,
      description: typeof parsed.d === 'string' ? parsed.d : '',
      phases: parsed.ph,
      earthing: parsed.e === 1 ? 'TT' : parsed.e === 2 ? 'TN-S' : 'TN-C-S',
      incomerRating: parsed.ir,
      incomerCurve: parsed.ic,
      railCount: parsed.rc,
      modulesPerRail: parsed.mr,
      modules: parsed.m.map((item) => {
        if (!isRecord(item)) return item;
        const mod: Record<string, unknown> = {
          id: item.i,
          kind: typeof item.k === 'string' ? SHORT_TO_KIND[item.k] ?? item.k : item.k,
          railIndex: item.r,
          label: item.l,
          phase: item.p,
          poles: item.po,
          modules: item.w,
          ratedCurrent: item.a,
          enabled: item.en !== 0,
        };
        if (item.c) mod.curve = item.c;
        if (item.rt) mod.rcdType = item.rt;
        if (item.rl) mod.rcdLeakageMa = item.rl;
        if (item.rm === 1) mod.rcdMechanism = 'electronic';
        else if (mod.kind === 'rcd' || mod.kind === 'rcbo') mod.rcdMechanism = 'electromechanical';
        if (typeof item.cs === 'number') mod.cableSection = item.cs;
        if (typeof item.kw === 'number') mod.powerKw = item.kw;
        if (typeof item.df === 'number') mod.demandFactor = item.df;
        if (typeof item.pr === 'string') mod.parentRcdId = item.pr;
        if (item.wz === 1) mod.isWetZone = true;
        if (item.nd === 1) mod.isNonDisconnectable = true;
        if (item.lv === 1) mod.isLowVoltageOrSecurity = true;
        if (item.au === 1) mod.isAutomationSupply = true;
        if (item.lp === 'c') mod.loadPriority = 'critical';
        if (item.lp === 'n') mod.loadPriority = 'non_priority';
        if (typeof item.sv === 'number') mod.supplyVoltage = item.sv;
        if (typeof item.dv === 'number') mod.dcOutputVolts = item.dv;
        if (typeof item.dw === 'number') mod.dcOutputWatts = item.dw;
        if (item.cm === 'n') mod.crossMode = 'neutrals';
        if (item.ch === 7 || item.ch === 11 || item.ch === 15) mod.crossHoles = item.ch;
        if (typeof item.ro === 'string') mod.room = item.ro;
        if (typeof item.nt === 'string') mod.note = item.nt;
        return mod;
      }),
      ...(expandedWires ? { wires: expandedWires } : {}),
    };

    return validateAndNormalizeShield(expanded);
  } catch {
    return { ok: false, error: 'Не удалось прочитать проект щита из ссылки (данные повреждены).' };
  }
}

async function compressBytesDeflateRaw(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const readPromise = new Response(cs.readable).arrayBuffer();
    const writer = cs.writable.getWriter();
    const writePromise = writer.write(new Uint8Array(bytes)).then(() => writer.close());
    const [out] = await Promise.all([readPromise, writePromise]);
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

async function decompressBytesDeflateRaw(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('deflate-raw');
    const readPromise = new Response(ds.readable).arrayBuffer();
    const writer = ds.writable.getWriter();
    const writePromise = writer.write(new Uint8Array(bytes)).then(() => writer.close());
    const [out] = await Promise.all([readPromise, writePromise]);
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

export async function encodeShieldCompressed(
  shield: ShieldConfig,
  compactForQr = false,
): Promise<string> {
  const plain = encodeShieldToShareParam(shield, compactForQr);
  try {
    const jsonBytes = base64UrlToBytes(plain);
    const compressed = await compressBytesDeflateRaw(jsonBytes);
    if (compressed && compressed.length + 2 < jsonBytes.length) {
      return `z.${bytesToBase64Url(compressed)}`;
    }
  } catch {
    // fallback to uncompressed
  }
  return plain;
}

export async function decodeShieldParamAsync(
  param: string,
): Promise<{ ok: true; shield: ShieldConfig } | { ok: false; error: string }> {
  const clean = param.trim();
  if (!clean) return { ok: false, error: 'Пустая ссылка на щит.' };
  if (clean.startsWith('z.')) {
    try {
      const compBytes = base64UrlToBytes(clean.slice(2));
      const rawBytes = await decompressBytesDeflateRaw(compBytes);
      if (!rawBytes) {
        return { ok: false, error: 'Не удалось распаковать сжатую ссылку (обновите браузер).' };
      }
      return decodeShieldFromShareParam(bytesToBase64Url(rawBytes));
    } catch {
      return { ok: false, error: 'Не удалось прочитать сжатую ссылку на щит (данные повреждены).' };
    }
  }
  return decodeShieldFromShareParam(clean);
}
