import type {
  AuditSeverity,
  DinModule,
  ShieldConfig,
  ShieldWire,
  WireConductor,
  WireEndpoint,
  WireStyle,
} from '../types/electrical';
import {
  getNeutralCrossSlots,
  getRecommendedInternalWireMm2,
  isClass1Spd,
  MAX_BREAKER_FOR_CABLE_CU,
} from './shieldEngine';

export type TerminalRole = 'phase' | 'neutral' | 'pe' | 'coil_l' | 'coil_n' | 'dc_pos' | 'dc_neg';

export interface TerminalDef {
  id: string;
  label: string;
  side: 'top' | 'bottom';
  role: TerminalRole;
  maxWires: number;
}

export interface SystemBusDef {
  id: string;
  label: string;
  kind: 'incomer' | 'pe' | 'n_main' | 'n_rcd';
  rcdId?: string;
  terminals: TerminalDef[];
}

export interface WiringFinding {
  id: string;
  severity: AuditSeverity;
  title: string;
  detail: string;
  ruleRef?: string;
  wireIds?: string[];
  nodeIds?: string[];
}

export interface WiringAnalysis {
  wireCount: number;
  errorCount: number;
  warningCount: number;
  passCount: number;
  findings: WiringFinding[];
  errorWireIds: Set<string>;
  errorNodeIds: Set<string>;
  terminalWireCounts: Map<string, number>;
}

export const SYS_INCOMER = 'sys:incomer';
export const SYS_PE = 'sys:pe';
export const SYS_N_MAIN = 'sys:n-main';

export function rcdNBusId(rcdId: string): string {
  return `sys:n-rcd:${rcdId}`;
}

export function endpointKey(ep: WireEndpoint): string {
  return `${ep.nodeId}::${ep.terminalId}`;
}

export function getConductorColor(conductor: WireConductor): string {
  switch (conductor) {
    case 'L1':
      return '#8d4b18';
    case 'L2':
      return '#1f262e';
    case 'L3':
      return '#64748b';
    case 'N':
      return '#1d65c1';
    case 'PE':
      return '#16a34a';
    case 'PEN':
      return '#0f766e';
    case 'DC+':
      return '#dc2626';
    case 'DC-':
      return '#334155';
  }
}

export function getSystemBuses(shield: ShieldConfig): SystemBusDef[] {
  const incomerTerminals: TerminalDef[] =
    shield.phases === 3
      ? [
          { id: 'L1', label: 'L1', side: 'bottom', role: 'phase', maxWires: 4 },
          { id: 'L2', label: 'L2', side: 'bottom', role: 'phase', maxWires: 4 },
          { id: 'L3', label: 'L3', side: 'bottom', role: 'phase', maxWires: 4 },
          ...(shield.earthing === 'TN-C-S'
            ? [{ id: 'PEN', label: 'PEN', side: 'bottom' as const, role: 'pe' as const, maxWires: 4 }]
            : shield.earthing === 'TN-S'
              ? [
                  { id: 'N', label: 'N', side: 'bottom' as const, role: 'neutral' as const, maxWires: 4 },
                  { id: 'PE', label: 'PE', side: 'bottom' as const, role: 'pe' as const, maxWires: 4 },
                ]
              : [{ id: 'N', label: 'N', side: 'bottom' as const, role: 'neutral' as const, maxWires: 4 }]),
        ]
      : [
          { id: 'L1', label: 'L1', side: 'bottom', role: 'phase', maxWires: 4 },
          ...(shield.earthing === 'TN-C-S'
            ? [{ id: 'PEN', label: 'PEN', side: 'bottom' as const, role: 'pe' as const, maxWires: 4 }]
            : shield.earthing === 'TN-S'
              ? [
                  { id: 'N', label: 'N', side: 'bottom' as const, role: 'neutral' as const, maxWires: 4 },
                  { id: 'PE', label: 'PE', side: 'bottom' as const, role: 'pe' as const, maxWires: 4 },
                ]
              : [{ id: 'N', label: 'N', side: 'bottom' as const, role: 'neutral' as const, maxWires: 4 }]),
        ];

  const buses: SystemBusDef[] = [
    {
      id: SYS_INCOMER,
      label: `Ввод (${shield.phases === 3 ? '3Ф' : '1Ф'} ${shield.earthing})`,
      kind: 'incomer',
      terminals: incomerTerminals,
    },
    {
      id: SYS_PE,
      label: shield.earthing === 'TN-S' ? 'Шина PE (из этажного щита)' : 'Шина PE (ГЗШ)',
      kind: 'pe',
      terminals: [{ id: 'PE', label: 'PE', side: 'bottom', role: 'pe', maxWires: 16 }],
    },
    {
      id: SYS_N_MAIN,
      label: 'Главная шина N',
      kind: 'n_main',
      terminals: [{ id: 'N', label: 'N', side: 'bottom', role: 'neutral', maxWires: 16 }],
    },
  ];

  const groupRcds = shield.modules.filter((m) => m.kind === 'rcd' && (m.rcdLeakageMa ?? 30) < 100);
  const neutralCrossSlots = getNeutralCrossSlots(shield);
  for (const rcd of groupRcds) {
    if (neutralCrossSlots.has(rcd.id)) continue;
    buses.push({
      id: rcdNBusId(rcd.id),
      label: `N · ${rcd.label.slice(0, 16)}`,
      kind: 'n_rcd',
      rcdId: rcd.id,
      terminals: [{ id: 'N', label: 'N', side: 'bottom', role: 'neutral', maxWires: 16 }],
    });
  }

  return buses;
}

export function getModuleTerminals(mod: DinModule): TerminalDef[] {
  const mk = (
    id: string,
    label: string,
    side: 'top' | 'bottom',
    role: TerminalRole,
    maxWires = 2,
  ): TerminalDef => ({ id, label, side, role, maxWires });

  switch (mod.kind) {
    case 'load_switch':
    case 'ats': {
      if (mod.poles === 2) {
        return [
          mk('L1_in', 'L', 'top', 'phase'),
          mk('N_in', 'N', 'top', 'neutral'),
          mk('L1_out', 'L', 'bottom', 'phase'),
          mk('N_out', 'N', 'bottom', 'neutral'),
        ];
      }
      if (mod.poles === 3) {
        return [
          mk('L1_in', 'L1', 'top', 'phase'),
          mk('L2_in', 'L2', 'top', 'phase'),
          mk('L3_in', 'L3', 'top', 'phase'),
          mk('L1_out', 'L1', 'bottom', 'phase'),
          mk('L2_out', 'L2', 'bottom', 'phase'),
          mk('L3_out', 'L3', 'bottom', 'phase'),
        ];
      }
      return [
        mk('L1_in', 'L1', 'top', 'phase'),
        mk('L2_in', 'L2', 'top', 'phase'),
        mk('L3_in', 'L3', 'top', 'phase'),
        mk('N_in', 'N', 'top', 'neutral'),
        mk('L1_out', 'L1', 'bottom', 'phase'),
        mk('L2_out', 'L2', 'bottom', 'phase'),
        mk('L3_out', 'L3', 'bottom', 'phase'),
        mk('N_out', 'N', 'bottom', 'neutral'),
      ];
    }
    case 'mcb': {
      if (mod.poles === 1) {
        return [mk('L_in', 'L', 'top', 'phase'), mk('L_out', 'L', 'bottom', 'phase')];
      }
      if (mod.poles === 2) {
        return [
          mk('L_in', 'L', 'top', 'phase'),
          mk('N_in', 'N', 'top', 'neutral'),
          mk('L_out', 'L', 'bottom', 'phase'),
          mk('N_out', 'N', 'bottom', 'neutral'),
        ];
      }
      if (mod.poles === 3) {
        return [
          mk('L1_in', 'L1', 'top', 'phase'),
          mk('L2_in', 'L2', 'top', 'phase'),
          mk('L3_in', 'L3', 'top', 'phase'),
          mk('L1_out', 'L1', 'bottom', 'phase'),
          mk('L2_out', 'L2', 'bottom', 'phase'),
          mk('L3_out', 'L3', 'bottom', 'phase'),
        ];
      }
      return [
        mk('L1_in', 'L1', 'top', 'phase'),
        mk('L2_in', 'L2', 'top', 'phase'),
        mk('L3_in', 'L3', 'top', 'phase'),
        mk('N_in', 'N', 'top', 'neutral'),
        mk('L1_out', 'L1', 'bottom', 'phase'),
        mk('L2_out', 'L2', 'bottom', 'phase'),
        mk('L3_out', 'L3', 'bottom', 'phase'),
        mk('N_out', 'N', 'bottom', 'neutral'),
      ];
    }
    case 'rcd':
    case 'rcbo': {
      if (mod.poles <= 2) {
        return [
          mk('L_in', 'L', 'top', 'phase'),
          mk('N_in', 'N', 'top', 'neutral'),
          mk('L_out', 'L', 'bottom', 'phase'),
          mk('N_out', 'N', 'bottom', 'neutral'),
        ];
      }
      return [
        mk('L1_in', 'L1', 'top', 'phase'),
        mk('L2_in', 'L2', 'top', 'phase'),
        mk('L3_in', 'L3', 'top', 'phase'),
        mk('N_in', 'N', 'top', 'neutral'),
        mk('L1_out', 'L1', 'bottom', 'phase'),
        mk('L2_out', 'L2', 'bottom', 'phase'),
        mk('L3_out', 'L3', 'bottom', 'phase'),
        mk('N_out', 'N', 'bottom', 'neutral'),
      ];
    }
    case 'voltage_relay':
    case 'priority_relay': {
      if (mod.poles <= 2) {
        return [
          mk('L_in', 'L', 'top', 'phase'),
          mk('N', 'N', 'top', 'neutral'),
          mk('L_out', 'L', 'bottom', 'phase'),
        ];
      }
      return [
        mk('L1_in', 'L1', 'top', 'phase'),
        mk('L2_in', 'L2', 'top', 'phase'),
        mk('L3_in', 'L3', 'top', 'phase'),
        mk('N', 'N', 'top', 'neutral'),
        mk('L1_out', 'L1', 'bottom', 'phase'),
        mk('L2_out', 'L2', 'bottom', 'phase'),
        mk('L3_out', 'L3', 'bottom', 'phase'),
      ];
    }
    case 'cross_module': {
      const holes = mod.crossHoles ?? 7;
      if (mod.crossMode === 'neutrals') {
        return [
          mk('N1_in', 'N1', 'top', 'neutral', holes),
          mk('N2_in', 'N2', 'top', 'neutral', holes),
          mk('N3_in', 'N3', 'top', 'neutral', holes),
          mk('N4_in', 'N4', 'top', 'neutral', holes),
          mk('N1_out', 'N1', 'bottom', 'neutral', holes),
          mk('N2_out', 'N2', 'bottom', 'neutral', holes),
          mk('N3_out', 'N3', 'bottom', 'neutral', holes),
          mk('N4_out', 'N4', 'bottom', 'neutral', holes),
        ];
      }
      return [
        mk('L1_in', 'L1', 'top', 'phase', holes),
        mk('L2_in', 'L2', 'top', 'phase', holes),
        mk('L3_in', 'L3', 'top', 'phase', holes),
        mk('N_in', 'N', 'top', 'neutral', holes),
        mk('L1_out', 'L1', 'bottom', 'phase', holes),
        mk('L2_out', 'L2', 'bottom', 'phase', holes),
        mk('L3_out', 'L3', 'bottom', 'phase', holes),
        mk('N_out', 'N', 'bottom', 'neutral', holes),
      ];
    }
    case 'contactor': {
      if (mod.poles <= 2) {
        return [
          mk('L1_in', 'L', 'top', 'phase'),
          mk('N_in', 'N', 'top', 'neutral'),
          mk('A1', 'A1', 'top', 'coil_l'),
          mk('L1_out', 'L', 'bottom', 'phase'),
          mk('N_out', 'N', 'bottom', 'neutral'),
          mk('A2', 'A2', 'bottom', 'coil_n'),
        ];
      }
      return [
        mk('L1_in', 'L1', 'top', 'phase'),
        mk('L2_in', 'L2', 'top', 'phase'),
        mk('L3_in', 'L3', 'top', 'phase'),
        mk('A1', 'A1', 'top', 'coil_l'),
        mk('L1_out', 'L1', 'bottom', 'phase'),
        mk('L2_out', 'L2', 'bottom', 'phase'),
        mk('L3_out', 'L3', 'bottom', 'phase'),
        mk('A2', 'A2', 'bottom', 'coil_n'),
      ];
    }
    case 'meter': {
      if (mod.poles >= 3 && mod.modules <= 2) {
        return [
          mk('L1_in', 'L1', 'top', 'phase'),
          mk('L2_in', 'L2', 'top', 'phase'),
          mk('L3_in', 'L3', 'top', 'phase'),
          mk('N', 'N', 'top', 'neutral'),
        ];
      }
      if (mod.poles >= 3 && mod.modules > 2) {
        return [
          mk('L1_in', 'L1', 'top', 'phase'),
          mk('L2_in', 'L2', 'top', 'phase'),
          mk('L3_in', 'L3', 'top', 'phase'),
          mk('N_in', 'N', 'top', 'neutral'),
          mk('L1_out', 'L1', 'bottom', 'phase'),
          mk('L2_out', 'L2', 'bottom', 'phase'),
          mk('L3_out', 'L3', 'bottom', 'phase'),
          mk('N_out', 'N', 'bottom', 'neutral'),
        ];
      }
      return [
        mk('L_in', 'L', 'top', 'phase'),
        mk('N', 'N', 'top', 'neutral'),
        mk('L_out', 'L', 'bottom', 'phase'),
      ];
    }
    case 'spd': {
      if (mod.poles >= 3) {
        return [
          mk('L1', 'L1', 'top', 'phase'),
          mk('L2', 'L2', 'top', 'phase'),
          mk('L3', 'L3', 'top', 'phase'),
          mk('N', 'N', 'top', 'neutral'),
          mk('PE', 'PE', 'bottom', 'pe'),
        ];
      }
      return [
        mk('L', 'L', 'top', 'phase'),
        mk('N', 'N', 'top', 'neutral'),
        mk('PE', 'PE', 'bottom', 'pe'),
      ];
    }
    case 'smart_relay':
      return [
        mk('L_in', 'L', 'top', 'phase'),
        mk('N', 'N', 'top', 'neutral'),
        mk('L_out', 'L', 'bottom', 'phase'),
      ];
    case 'dc_psu':
      return [
        mk('L_in', 'L', 'top', 'phase'),
        mk('N_in', 'N', 'top', 'neutral'),
        mk('DC_plus', '+', 'bottom', 'dc_pos'),
        mk('DC_minus', '−', 'bottom', 'dc_neg'),
      ];
    case 'terminals':
      return [
        mk('L_in', 'L', 'top', 'phase', 4),
        mk('N_in', 'N', 'top', 'neutral', 4),
        mk('PE_in', 'PE', 'top', 'pe', 4),
        mk('L_out', 'L', 'bottom', 'phase', 4),
        mk('N_out', 'N', 'bottom', 'neutral', 4),
        mk('PE_out', 'PE', 'bottom', 'pe', 4),
      ];
  }
}

export function getNodeTerminals(shield: ShieldConfig, nodeId: string): TerminalDef[] {
  const bus = getSystemBuses(shield).find((b) => b.id === nodeId);
  if (bus) return bus.terminals;
  const mod = shield.modules.find((m) => m.id === nodeId);
  if (mod) return getModuleTerminals(mod);
  return [];
}

export function getNodeDisplayLabel(shield: ShieldConfig, nodeId: string): string {
  const bus = getSystemBuses(shield).find((b) => b.id === nodeId);
  if (bus) return bus.label;
  const mod = shield.modules.find((m) => m.id === nodeId);
  if (mod) return mod.label;
  return nodeId;
}

export function guessWireConductor(shield: ShieldConfig, from: WireEndpoint, to: WireEndpoint): WireConductor {
  const fTerm = getNodeTerminals(shield, from.nodeId).find((t) => t.id === from.terminalId);
  const tTerm = getNodeTerminals(shield, to.nodeId).find((t) => t.id === to.terminalId);
  const check = (ep: WireEndpoint, td?: TerminalDef): WireConductor | null => {
    if (ep.terminalId === 'PEN') return 'PEN';
    if (td?.role === 'pe' || ep.terminalId.startsWith('PE')) return 'PE';
    if (td?.role === 'dc_pos' || ep.terminalId === 'DC_plus') return 'DC+';
    if (td?.role === 'dc_neg' || ep.terminalId === 'DC_minus') return 'DC-';
    if (td?.role === 'neutral' || td?.role === 'coil_n' || ep.terminalId.startsWith('N')) return 'N';
    if (ep.terminalId.startsWith('L2')) return 'L2';
    if (ep.terminalId.startsWith('L3')) return 'L3';
    if (ep.terminalId.startsWith('L1')) return 'L1';
    const mod = shield.modules.find((m) => m.id === ep.nodeId);
    if (mod && (mod.phase === 'L1' || mod.phase === 'L2' || mod.phase === 'L3')) return mod.phase;
    return null;
  };
  return check(from, fTerm) ?? check(to, tTerm) ?? 'L1';
}

export function guessWireSection(shield: ShieldConfig, from: WireEndpoint, to: WireEndpoint, conductor: WireConductor): number {
  if (conductor === 'DC+' || conductor === 'DC-') return 1.5;
  const mainWire = getRecommendedInternalWireMm2(shield.incomerRating);
  const fromMod = shield.modules.find((m) => m.id === from.nodeId);
  const toMod = shield.modules.find((m) => m.id === to.nodeId);
  const isTnSplitJump =
    shield.earthing === 'TN-C-S' &&
    ((from.nodeId === SYS_PE && to.nodeId === SYS_N_MAIN) ||
      (from.nodeId === SYS_N_MAIN && to.nodeId === SYS_PE));
  if (conductor === 'PEN' || isTnSplitJump) return Math.max(10, mainWire);
  if (fromMod?.kind === 'spd' && from.terminalId === 'PE') {
    return isClass1Spd(fromMod.label) ? Math.max(16, mainWire) : Math.max(6, mainWire);
  }
  if (toMod?.kind === 'spd' && to.terminalId === 'PE') {
    return isClass1Spd(toMod.label) ? Math.max(16, mainWire) : Math.max(6, mainWire);
  }
  const isControl =
    from.terminalId === 'A1' ||
    from.terminalId === 'A2' ||
    to.terminalId === 'A1' ||
    to.terminalId === 'A2' ||
    toMod?.kind === 'smart_relay' ||
    toMod?.kind === 'dc_psu' ||
    fromMod?.kind === 'smart_relay' ||
    fromMod?.kind === 'dc_psu' ||
    (toMod?.kind === 'voltage_relay' && to.terminalId === 'N') ||
    (toMod?.kind === 'priority_relay' && to.terminalId === 'N') ||
    (toMod?.kind === 'meter' && toMod.modules <= 2);
  if (isControl) return 1.5;
  return mainWire;
}

// ==================== AUTO-WIRING GENERATOR ====================

type PhaseKey = 'L1' | 'L2' | 'L3';

export function generateAutoWiring(shield: ShieldConfig): ShieldWire[] {
  const wires: ShieldWire[] = [];
  let seq = 1;
  const mainWire = getRecommendedInternalWireMm2(shield.incomerRating);
  const isMetering =
    (shield.purpose ?? (shield.id === 'preset-pole-3f-15kw' ? 'metering' : 'distribution')) === 'metering';

  const add = (
    from: WireEndpoint,
    to: WireEndpoint,
    conductor: WireConductor,
    sectionMm2: number,
    style: WireStyle = 'wire',
  ) => {
    if (from.nodeId === to.nodeId && from.terminalId === to.terminalId) return;
    wires.push({
      id: `w-${seq++}`,
      from: { ...from },
      to: { ...to },
      conductor,
      sectionMm2,
      style,
    });
  };

  const peBus: WireEndpoint = { nodeId: SYS_PE, terminalId: 'PE' };
  const nMainBus: WireEndpoint = { nodeId: SYS_N_MAIN, terminalId: 'N' };

  const activePhases: PhaseKey[] = shield.phases === 3 ? ['L1', 'L2', 'L3'] : ['L1'];
  const srcPhase: Record<PhaseKey, WireEndpoint> = {
    L1: { nodeId: SYS_INCOMER, terminalId: 'L1' },
    L2: { nodeId: SYS_INCOMER, terminalId: 'L2' },
    L3: { nodeId: SYS_INCOMER, terminalId: 'L3' },
  };
  let srcN: WireEndpoint = nMainBus;

  const hasNeutralBreak = (mod: DinModule): boolean => {
    const terms = getModuleTerminals(mod);
    return terms.some((t) => t.id === 'N_in') && terms.some((t) => t.id === 'N_out');
  };

  const wireThrough = (mod: DinModule, mode: 'power' | 'neutral_too' | 'phase_only' = 'neutral_too') => {
    const terms = getModuleTerminals(mod);
    const hasTerm = (id: string) => terms.some((t) => t.id === id);

    if (hasTerm('L1_in') && hasTerm('L1_out')) {
      for (const p of activePhases) {
        if (hasTerm(`${p}_in`) && hasTerm(`${p}_out`)) {
          add(srcPhase[p], { nodeId: mod.id, terminalId: `${p}_in` }, p, mainWire);
          srcPhase[p] = { nodeId: mod.id, terminalId: `${p}_out` };
        }
      }
    } else if (hasTerm('L_in') && hasTerm('L_out')) {
      const p: PhaseKey = shield.phases === 3 && (mod.phase === 'L2' || mod.phase === 'L3') ? mod.phase : 'L1';
      add(srcPhase[p], { nodeId: mod.id, terminalId: 'L_in' }, p, mainWire);
      srcPhase[p] = { nodeId: mod.id, terminalId: 'L_out' };
    }

    if (mode === 'neutral_too' && hasNeutralBreak(mod)) {
      add(srcN, { nodeId: mod.id, terminalId: 'N_in' }, 'N', mainWire);
      srcN = { nodeId: mod.id, terminalId: 'N_out' };
    } else if (mode === 'power' && hasTerm('N')) {
      add(srcN, { nodeId: mod.id, terminalId: 'N' }, 'N', 1.5);
    }
  };

  // 1. Earthing & Neutral Entry
  if (shield.earthing === 'TN-C-S') {
    const penSec = Math.max(10, mainWire);
    add({ nodeId: SYS_INCOMER, terminalId: 'PEN' }, peBus, 'PEN', penSec);
    add(peBus, nMainBus, 'N', penSec);
    srcN = nMainBus;
  } else if (shield.earthing === 'TN-S') {
    add({ nodeId: SYS_INCOMER, terminalId: 'PE' }, peBus, 'PE', mainWire);
    srcN = { nodeId: SYS_INCOMER, terminalId: 'N' };
  } else {
    srcN = { nodeId: SYS_INCOMER, terminalId: 'N' };
  }

  // 2. Upstream Chain
  const mainSwitch = shield.modules.find((m) => m.kind === 'load_switch');
  const incomerMcb =
    !mainSwitch && isMetering
      ? shield.modules.find(
          (m) => m.kind === 'mcb' && (m.poles >= 3 || (shield.phases === 1 && m.poles === 2 && m.ratedCurrent >= shield.incomerRating)),
        )
      : undefined;
  const upstreamBreakerId = incomerMcb?.id;

  if (mainSwitch) {
    wireThrough(mainSwitch);
  } else if (incomerMcb) {
    wireThrough(incomerMcb);
  }

  // Inline 3P commercial meter
  const inlineMeters = shield.modules.filter((m) => m.kind === 'meter' && m.poles >= 3 && m.modules > 2);
  for (const meter of inlineMeters) {
    wireThrough(meter);
  }

  // SPD (parallel tap + PE) — MUST be installed BEFORE selective RCDs so surge current never trips or damages RCD!
  const spds = shield.modules.filter((m) => m.kind === 'spd');
  for (const spd of spds) {
    const terms = getModuleTerminals(spd);
    const spdPeSec = isClass1Spd(spd.label) ? Math.max(16, mainWire) : Math.max(6, mainWire);
    if (terms.some((t) => t.id === 'L1')) {
      for (const p of activePhases) {
        add(srcPhase[p], { nodeId: spd.id, terminalId: p }, p, mainWire);
      }
    } else {
      const p: PhaseKey = shield.phases === 3 && (spd.phase === 'L2' || spd.phase === 'L3') ? spd.phase : 'L1';
      add(srcPhase[p], { nodeId: spd.id, terminalId: 'L' }, p, mainWire);
    }
    add(srcN, { nodeId: spd.id, terminalId: 'N' }, 'N', mainWire);
    add({ nodeId: spd.id, terminalId: 'PE' }, peBus, 'PE', spdPeSec);
  }

  // Selective upstream RCDs (>= 100 mA)
  const selectiveRcds = shield.modules.filter((m) => m.kind === 'rcd' && (m.rcdLeakageMa ?? 30) >= 100);
  for (const sRcd of selectiveRcds) {
    wireThrough(sRcd);
  }

  // TT / TN-S: land switched/protected N onto main neutral bus so voltage relays / group RCDs share it cleanly
  if (shield.earthing !== 'TN-C-S' && srcN.nodeId !== SYS_N_MAIN) {
    add(srcN, nMainBus, 'N', mainWire);
    srcN = nMainBus;
  }

  // ATS / I-0-II
  const atsList = shield.modules.filter((m) => m.kind === 'ats');
  for (const ats of atsList) {
    wireThrough(ats);
  }

  // Auxiliary neutral bus for voltage relays, priority relays, and CT meters (avoids overcrowding incomer switch N_out)
  const crossMod = shield.modules.find(
    (m) => m.kind === 'cross_module' && m.crossMode !== 'neutrals',
  );
  let auxN: WireEndpoint = srcN;
  if (crossMod) {
    add(srcN, { nodeId: crossMod.id, terminalId: 'N_in' }, 'N', mainWire);
    auxN = { nodeId: crossMod.id, terminalId: 'N_out' };
  } else if (srcN.nodeId !== SYS_N_MAIN && shield.earthing === 'TN-C-S' && !mainSwitch && selectiveRcds.length === 0) {
    auxN = nMainBus;
  }

  // Voltage relays
  const voltageRelays = shield.modules.filter((m) => m.kind === 'voltage_relay');
  for (const vr of voltageRelays) {
    wireThrough(vr, 'phase_only');
    add(auxN, { nodeId: vr.id, terminalId: 'N' }, 'N', 1.5);
  }

  // Priority relays
  const priorityRelays = shield.modules.filter((m) => m.kind === 'priority_relay');
  for (const pr of priorityRelays) {
    wireThrough(pr, 'phase_only');
    add(auxN, { nodeId: pr.id, terminalId: 'N' }, 'N', 1.5);
  }

  // CT-clamp / 1P parallel meters
  const ctMeters = shield.modules.filter((m) => m.kind === 'meter' && !(m.poles >= 3 && m.modules > 2));
  for (const meter of ctMeters) {
    const terms = getModuleTerminals(meter);
    if (terms.some((t) => t.id === 'L1_in')) {
      for (const p of activePhases) {
        add(srcPhase[p], { nodeId: meter.id, terminalId: `${p}_in` }, p, 1.5);
      }
    } else {
      const p: PhaseKey = shield.phases === 3 && (meter.phase === 'L2' || meter.phase === 'L3') ? meter.phase : 'L1';
      add(srcPhase[p], { nodeId: meter.id, terminalId: 'L_in' }, p, 1.5);
    }
    add(auxN, { nodeId: meter.id, terminalId: 'N' }, 'N', 1.5);
  }

  // Cross-module phase feed (neutral already wired to auxN above)
  if (crossMod) {
    for (const p of activePhases) {
      add(srcPhase[p], { nodeId: crossMod.id, terminalId: `${p}_in` }, p, mainWire);
      srcPhase[p] = { nodeId: crossMod.id, terminalId: `${p}_out` };
    }
    srcN = auxN;
  }

  // 3. Master Contactor split (2P contactor switches N as well; 3P/4P has L1/L2/L3 + A1/A2 only)
  const preContactorPhase: Record<PhaseKey, WireEndpoint> = { ...srcPhase };
  const preContactorN: WireEndpoint = { ...srcN };
  const masterContactor = shield.modules.find((m) => m.kind === 'contactor');
  const postContactorPhase: Record<PhaseKey, WireEndpoint> = { ...srcPhase };
  let postContactorN: WireEndpoint = { ...srcN };

  if (masterContactor) {
    const terms = getModuleTerminals(masterContactor);
    if (terms.some((t) => t.id === 'L1_in') && terms.some((t) => t.id === 'L2_in')) {
      for (const p of activePhases) {
        add(preContactorPhase[p], { nodeId: masterContactor.id, terminalId: `${p}_in` }, p, mainWire);
        postContactorPhase[p] = { nodeId: masterContactor.id, terminalId: `${p}_out` };
      }
    } else {
      const p: PhaseKey =
        shield.phases === 3 && (masterContactor.phase === 'L2' || masterContactor.phase === 'L3')
          ? masterContactor.phase
          : 'L1';
      add(preContactorPhase[p], { nodeId: masterContactor.id, terminalId: 'L1_in' }, p, mainWire);
      postContactorPhase[p] = { nodeId: masterContactor.id, terminalId: 'L1_out' };
      if (terms.some((t) => t.id === 'N_in') && terms.some((t) => t.id === 'N_out')) {
        add(preContactorN, { nodeId: masterContactor.id, terminalId: 'N_in' }, 'N', mainWire);
        postContactorN = { nodeId: masterContactor.id, terminalId: 'N_out' };
      }
    }
  }

  const modRailById = new Map(shield.modules.map((m) => [m.id, m.railIndex]));
  const canCombBetween = (a: WireEndpoint, b: WireEndpoint): boolean => {
    const rA = modRailById.get(a.nodeId);
    const rB = modRailById.get(b.nodeId);
    return rA !== undefined && rB !== undefined && rA === rB;
  };

  // Helper to chain phase & neutral inputs from a single source (comb on same rail, wire jumper across rails)
  const combUsed = new Map<string, WireEndpoint>();
  const feedPhase = (
    target: WireEndpoint,
    phase: PhaseKey,
    isPre: boolean,
    section: number,
    allowChain = false,
  ) => {
    const src = isPre ? preContactorPhase[phase] : postContactorPhase[phase];
    const srcKey = `${isPre ? 'pre' : 'post'}:${phase}`;
    if (allowChain && !crossMod) {
      const last = combUsed.get(srcKey);
      if (last) {
        add(last, target, phase, section, canCombBetween(last, target) ? 'comb' : 'wire');
        combUsed.set(srcKey, target);
        return;
      }
      add(src, target, phase, section);
      combUsed.set(srcKey, target);
      return;
    }
    add(src, target, phase, section);
  };

  const neutralChainUsed = new Map<string, WireEndpoint>();
  const feedNeutral = (target: WireEndpoint, section: number, isPre = true, allowChain = true) => {
    const src = isPre ? preContactorN : postContactorN;
    const srcKey = isPre ? 'pre' : 'post';
    if (allowChain && !crossMod && src.nodeId !== SYS_N_MAIN) {
      const last = neutralChainUsed.get(srcKey);
      if (last) {
        add(last, target, 'N', section, canCombBetween(last, target) ? 'comb' : 'wire');
      } else {
        add(src, target, 'N', section);
      }
      neutralChainUsed.set(srcKey, target);
      return;
    }
    add(src, target, 'N', section);
  };

  // 4. Group RCDs (< 100 mA) and their children
  const groupRcds = shield.modules.filter((m) => m.kind === 'rcd' && (m.rcdLeakageMa ?? 30) < 100);
  const groupRcdIds = new Set(groupRcds.map((r) => r.id));
  const neutralCrossSlots = getNeutralCrossSlots(shield);

  for (const rcd of groupRcds) {
    const isPre = Boolean(masterContactor && rcd.isNonDisconnectable);
    const slot = neutralCrossSlots.get(rcd.id);
    const nBusIn: WireEndpoint = slot
      ? { nodeId: slot.crossModId, terminalId: slot.inTermId }
      : { nodeId: rcdNBusId(rcd.id), terminalId: 'N' };
    const nBusOut: WireEndpoint = slot
      ? { nodeId: slot.crossModId, terminalId: slot.outTermId }
      : { nodeId: rcdNBusId(rcd.id), terminalId: 'N' };
    if (rcd.poles >= 3) {
      for (const p of activePhases) {
        feedPhase({ nodeId: rcd.id, terminalId: `${p}_in` }, p, isPre, mainWire, false);
      }
    } else {
      const p: PhaseKey = shield.phases === 3 && (rcd.phase === 'L2' || rcd.phase === 'L3') ? rcd.phase : 'L1';
      feedPhase({ nodeId: rcd.id, terminalId: 'L_in' }, p, isPre, mainWire, !isPre);
    }
    feedNeutral({ nodeId: rcd.id, terminalId: 'N_in' }, mainWire, isPre);
    add({ nodeId: rcd.id, terminalId: 'N_out' }, nBusIn, 'N', mainWire);

    const children = shield.modules.filter((m) => m.kind === 'mcb' && m.parentRcdId === rcd.id);
    if (rcd.poles <= 2) {
      const p: PhaseKey = shield.phases === 3 && (rcd.phase === 'L2' || rcd.phase === 'L3') ? rcd.phase : 'L1';
      let prevTerm: WireEndpoint = { nodeId: rcd.id, terminalId: 'L_out' };
      children.forEach((child, idx) => {
        const childPhaseTerm: WireEndpoint = {
          nodeId: child.id,
          terminalId: child.poles >= 3 ? 'L1_in' : 'L_in',
        };
        const style: WireStyle = idx > 0 && canCombBetween(prevTerm, childPhaseTerm) ? 'comb' : 'wire';
        add(prevTerm, childPhaseTerm, p, mainWire, style);
        prevTerm = childPhaseTerm;
        if (child.poles === 2) {
          add(nBusOut, { nodeId: child.id, terminalId: 'N_in' }, 'N', mainWire);
        }
      });
    } else {
      // 4P RCD: chain per phase L1 / L2 / L3
      const prevByPhase: Record<PhaseKey, { ep: WireEndpoint; started: boolean }> = {
        L1: { ep: { nodeId: rcd.id, terminalId: 'L1_out' }, started: false },
        L2: { ep: { nodeId: rcd.id, terminalId: 'L2_out' }, started: false },
        L3: { ep: { nodeId: rcd.id, terminalId: 'L3_out' }, started: false },
      };
      for (const child of children) {
        if (child.poles >= 3) {
          for (const p of activePhases) {
            const target: WireEndpoint = { nodeId: child.id, terminalId: `${p}_in` };
            const style: WireStyle = prevByPhase[p].started && canCombBetween(prevByPhase[p].ep, target) ? 'comb' : 'wire';
            add(prevByPhase[p].ep, target, p, mainWire, style);
            prevByPhase[p] = { ep: target, started: true };
          }
          if (child.poles === 4) {
            add(nBusOut, { nodeId: child.id, terminalId: 'N_in' }, 'N', mainWire);
          }
        } else {
          const p: PhaseKey = shield.phases === 3 && (child.phase === 'L2' || child.phase === 'L3') ? child.phase : 'L1';
          const target: WireEndpoint = { nodeId: child.id, terminalId: 'L_in' };
          const style: WireStyle = prevByPhase[p].started && canCombBetween(prevByPhase[p].ep, target) ? 'comb' : 'wire';
          add(prevByPhase[p].ep, target, p, mainWire, style);
          prevByPhase[p] = { ep: target, started: true };
          if (child.poles === 2) {
            add(nBusOut, { nodeId: child.id, terminalId: 'N_in' }, 'N', mainWire);
          }
        }
      }
    }
  }

  // 5. Direct RCBOs
  const rcbos = shield.modules.filter((m) => m.kind === 'rcbo');
  for (const rcbo of rcbos) {
    const isPre = Boolean(masterContactor && rcbo.isNonDisconnectable);
    if (rcbo.poles >= 3) {
      for (const p of activePhases) {
        feedPhase({ nodeId: rcbo.id, terminalId: `${p}_in` }, p, isPre, mainWire, false);
      }
    } else {
      const p: PhaseKey = shield.phases === 3 && (rcbo.phase === 'L2' || rcbo.phase === 'L3') ? rcbo.phase : 'L1';
      feedPhase({ nodeId: rcbo.id, terminalId: 'L_in' }, p, isPre, mainWire, !isPre);
    }
    feedNeutral({ nodeId: rcbo.id, terminalId: 'N_in' }, mainWire, isPre);
  }

  // 6. Direct MCBs (not under RCD and not metering incomer)
  const dcPsu = shield.modules.find((m) => m.kind === 'dc_psu');
  const directMcbs = shield.modules.filter(
    (m) => m.kind === 'mcb' && m.id !== upstreamBreakerId && (!m.parentRcdId || !groupRcdIds.has(m.parentRcdId)),
  );
  for (const mcb of directMcbs) {
    if ((mcb.supplyVoltage === 12 || mcb.supplyVoltage === 24) && dcPsu) {
      add({ nodeId: dcPsu.id, terminalId: 'DC_plus' }, { nodeId: mcb.id, terminalId: 'L_in' }, 'DC+', 1.5);
      continue;
    }
    const isPre = Boolean(masterContactor && mcb.isNonDisconnectable);
    const sec = mcb.ratedCurrent <= 10 ? 1.5 : mainWire;
    if (mcb.poles >= 3) {
      for (const p of activePhases) {
        feedPhase({ nodeId: mcb.id, terminalId: `${p}_in` }, p, isPre, sec, false);
      }
      if (mcb.poles === 4) {
        feedNeutral({ nodeId: mcb.id, terminalId: 'N_in' }, sec, isPre);
      }
    } else {
      const p: PhaseKey = shield.phases === 3 && (mcb.phase === 'L2' || mcb.phase === 'L3') ? mcb.phase : 'L1';
      feedPhase({ nodeId: mcb.id, terminalId: 'L_in' }, p, isPre, sec, false);
      if (mcb.poles === 2) {
        feedNeutral({ nodeId: mcb.id, terminalId: 'N_in' }, sec, isPre);
      }
    }
  }

  // 7. Auxiliary devices: contactor coil, smart relays, DC PSU (exclude 12/24V DC MCBs to prevent DC PSU feedback loop!)
  const isAcAutoCandidate = (m: DinModule) =>
    (m.kind === 'mcb' || m.kind === 'rcbo') &&
    m.id !== upstreamBreakerId &&
    m.supplyVoltage !== 12 &&
    m.supplyVoltage !== 24;
  const autoBreaker =
    shield.modules.find((m) => isAcAutoCandidate(m) && m.isAutomationSupply) ??
    shield.modules.find((m) => isAcAutoCandidate(m) && m.ratedCurrent <= 6);
  const autoNeutralSource = (brk?: DinModule): WireEndpoint => {
    if (!brk) return auxN;
    if (brk.kind === 'rcbo') return { nodeId: brk.id, terminalId: 'N_out' };
    if (brk.parentRcdId && groupRcdIds.has(brk.parentRcdId)) {
      const slot = neutralCrossSlots.get(brk.parentRcdId);
      if (slot) return { nodeId: slot.crossModId, terminalId: slot.outTermId };
      return { nodeId: rcdNBusId(brk.parentRcdId), terminalId: 'N' };
    }
    return auxN;
  };
  const autoPhaseSource = (brk?: DinModule): WireEndpoint | null => {
    if (!brk) return null;
    if (brk.poles >= 3) return { nodeId: brk.id, terminalId: 'L1_out' };
    return { nodeId: brk.id, terminalId: 'L_out' };
  };
  const autoPhaseColor = (brk?: DinModule): WireConductor => {
    if (!brk) return 'L1';
    return brk.phase === 'L2' || brk.phase === 'L3' ? brk.phase : 'L1';
  };
  const auxSec = autoBreaker ? 1.5 : mainWire;

  if (masterContactor) {
    const a1Src = autoPhaseSource(autoBreaker) ?? preContactorPhase.L1;
    const a2Src = autoNeutralSource(autoBreaker);
    add(a1Src, { nodeId: masterContactor.id, terminalId: 'A1' }, autoPhaseColor(autoBreaker), 1.5);
    add(a2Src, { nodeId: masterContactor.id, terminalId: 'A2' }, 'N', 1.5);
  }

  const smartRelays = shield.modules.filter((m) => m.kind === 'smart_relay');
  for (const sr of smartRelays) {
    const p: PhaseKey = shield.phases === 3 && (sr.phase === 'L2' || sr.phase === 'L3') ? sr.phase : 'L1';
    const lSrc = autoPhaseSource(autoBreaker) ?? preContactorPhase[p];
    const nSrc = autoBreaker ? autoNeutralSource(autoBreaker) : auxN;
    add(lSrc, { nodeId: sr.id, terminalId: 'L_in' }, autoBreaker ? autoPhaseColor(autoBreaker) : p, auxSec);
    add(nSrc, { nodeId: sr.id, terminalId: 'N' }, 'N', auxSec);
  }

  const dcPsus = shield.modules.filter((m) => m.kind === 'dc_psu');
  for (const psu of dcPsus) {
    const p: PhaseKey = shield.phases === 3 && (psu.phase === 'L2' || psu.phase === 'L3') ? psu.phase : 'L1';
    const lSrc = autoPhaseSource(autoBreaker) ?? preContactorPhase[p];
    const nSrc = autoBreaker ? autoNeutralSource(autoBreaker) : auxN;
    add(lSrc, { nodeId: psu.id, terminalId: 'L_in' }, autoBreaker ? autoPhaseColor(autoBreaker) : p, auxSec);
    add(nSrc, { nodeId: psu.id, terminalId: 'N_in' }, 'N', auxSec);
  }

  return wires;
}

// ==================== GRAPH VALIDATOR ====================

interface PotentialState {
  phases: Set<'L1' | 'L2' | 'L3'>;
  neutrals: Set<string>; // 'N_main' | 'PEN' | `N_rcd:${id}` | `N_sRcd:${id}`
  pe: boolean;
  dcPos: boolean;
  dcNeg: boolean;
  rcdZones: Set<string>;
  selectiveRcdZones: Set<string>;
}

function emptyState(): PotentialState {
  return {
    phases: new Set(),
    neutrals: new Set(),
    pe: false,
    dcPos: false,
    dcNeg: false,
    rcdZones: new Set(),
    selectiveRcdZones: new Set(),
  };
}

function mergeState(
  target: PotentialState,
  src: PotentialState,
  opts?: { dropPe?: boolean; addRcdZone?: string; addSelectiveRcdZone?: string; onlyNeutral?: string },
): boolean {
  let changed = false;
  for (const p of src.phases) {
    if (!target.phases.has(p)) {
      target.phases.add(p);
      changed = true;
    }
  }
  if (opts?.onlyNeutral) {
    if (!target.neutrals.has(opts.onlyNeutral)) {
      target.neutrals.add(opts.onlyNeutral);
      changed = true;
    }
  } else {
    for (const n of src.neutrals) {
      if (!target.neutrals.has(n)) {
        target.neutrals.add(n);
        changed = true;
      }
    }
  }
  if (!opts?.dropPe && src.pe && !target.pe) {
    target.pe = true;
    changed = true;
  }
  if (src.dcPos && !target.dcPos) {
    target.dcPos = true;
    changed = true;
  }
  if (src.dcNeg && !target.dcNeg) {
    target.dcNeg = true;
    changed = true;
  }
  for (const z of src.rcdZones) {
    if (!target.rcdZones.has(z)) {
      target.rcdZones.add(z);
      changed = true;
    }
  }
  if (opts?.addRcdZone && src.phases.size > 0 && !target.rcdZones.has(opts.addRcdZone)) {
    target.rcdZones.add(opts.addRcdZone);
    changed = true;
  }
  for (const z of src.selectiveRcdZones) {
    if (!target.selectiveRcdZones.has(z)) {
      target.selectiveRcdZones.add(z);
      changed = true;
    }
  }
  if (opts?.addSelectiveRcdZone && src.phases.size > 0 && !target.selectiveRcdZones.has(opts.addSelectiveRcdZone)) {
    target.selectiveRcdZones.add(opts.addSelectiveRcdZone);
    changed = true;
  }
  return changed;
}

export function validateWiring(shield: ShieldConfig): WiringAnalysis {
  const wires = shield.wires ?? [];
  const findings: WiringFinding[] = [];
  const errorWireIds = new Set<string>();
  const errorNodeIds = new Set<string>();
  const terminalWireCounts = new Map<string, number>();

  if (wires.length === 0) {
    findings.push({
      id: 'wire-empty',
      severity: 'warning',
      title: 'Провода ещё не разведены',
      detail: 'Нажмите «Авторазводка по схеме» или соедините клеммы вручную (тап-тап), чтобы проверить КЗ, нули УЗО, PEN/TT и сечения перемычек.',
    });
    return {
      wireCount: 0,
      errorCount: 0,
      warningCount: 1,
      passCount: 0,
      findings,
      errorWireIds,
      errorNodeIds,
      terminalWireCounts,
    };
  }

  const modMap = new Map(shield.modules.map((m) => [m.id, m]));
  const states = new Map<string, PotentialState>();
  const getState = (nodeId: string, termId: string): PotentialState => {
    const key = `${nodeId}::${termId}`;
    let st = states.get(key);
    if (!st) {
      st = emptyState();
      states.set(key, st);
    }
    return st;
  };

  // Build wire adjacency & counts
  const nonCombCounts = new Map<string, number>();
  const adjWires = new Map<string, ShieldWire[]>();
  for (const w of wires) {
    const fk = endpointKey(w.from);
    const tk = endpointKey(w.to);
    terminalWireCounts.set(fk, (terminalWireCounts.get(fk) ?? 0) + 1);
    terminalWireCounts.set(tk, (terminalWireCounts.get(tk) ?? 0) + 1);
    if (w.style !== 'comb') {
      nonCombCounts.set(fk, (nonCombCounts.get(fk) ?? 0) + 1);
      nonCombCounts.set(tk, (nonCombCounts.get(tk) ?? 0) + 1);
    }
    if (!adjWires.has(fk)) adjWires.set(fk, []);
    if (!adjWires.has(tk)) adjWires.set(tk, []);
    adjWires.get(fk)!.push(w);
    adjWires.get(tk)!.push(w);
  }

  // Seed sources
  getState(SYS_INCOMER, 'L1').phases.add('L1');
  if (shield.phases === 3) {
    getState(SYS_INCOMER, 'L2').phases.add('L2');
    getState(SYS_INCOMER, 'L3').phases.add('L3');
  }
  if (shield.earthing === 'TN-C-S') {
    getState(SYS_INCOMER, 'PEN').neutrals.add('PEN');
  } else {
    getState(SYS_INCOMER, 'N').neutrals.add('N_main');
    if (shield.earthing === 'TN-S') {
      getState(SYS_INCOMER, 'PE').pe = true;
    }
  }
  getState(SYS_PE, 'PE').pe = true;

  // Track which non-selective RCDs exist
  const rcdGroupIds = new Set(
    shield.modules.filter((m) => m.kind === 'rcd' && (m.rcdLeakageMa ?? 30) < 100).map((m) => m.id),
  );
  for (const rcdId of rcdGroupIds) {
    getState(rcdNBusId(rcdId), 'N').neutrals.add(`N_rcd:${rcdId}`);
  }

  // Fixed-point propagation
  const MAX_ITERS = 24;
  for (let iter = 0; iter < MAX_ITERS; iter++) {
    let changed = false;

    // 1. Propagate across wires (bidirectional, with special TN-C-S PEN→PE→N_main split rule)
    for (const w of wires) {
      const a = getState(w.from.nodeId, w.from.terminalId);
      const b = getState(w.to.nodeId, w.to.terminalId);

      // Special TN-C-S split: direct wire between sys:pe:PE and sys:n-main:N splits PEN cleanly without carrying PE onto N_main or N_main back onto PE
      const isValidTnSplitJump =
        shield.earthing === 'TN-C-S' &&
        ((w.from.nodeId === SYS_PE && w.to.nodeId === SYS_N_MAIN) ||
          (w.from.nodeId === SYS_N_MAIN && w.to.nodeId === SYS_PE));

      if (isValidTnSplitJump) {
        const peSide = w.from.nodeId === SYS_PE ? a : b;
        const nSide = w.from.nodeId === SYS_PE ? b : a;
        if (peSide.neutrals.has('PEN') && !nSide.neutrals.has('N_main')) {
          nSide.neutrals.add('N_main');
          changed = true;
        }
        // Only propagate faults (phases / foreign RCD neutrals) across the split
        for (const p of peSide.phases) if (!nSide.phases.has(p)) { nSide.phases.add(p); changed = true; }
        for (const p of nSide.phases) if (!peSide.phases.has(p)) { peSide.phases.add(p); changed = true; }
        for (const n of nSide.neutrals) {
          if ((n.startsWith('N_rcd:') || n.startsWith('N_sRcd:')) && !peSide.neutrals.has(n)) {
            peSide.neutrals.add(n);
            changed = true;
          }
        }
        continue;
      }

      if (mergeState(b, a)) changed = true;
      if (mergeState(a, b)) changed = true;
    }

    // 2. Propagate internally through modules
    for (const mod of shield.modules) {
      const linkBi = (t1: string, t2: string) => {
        const s1 = getState(mod.id, t1);
        const s2 = getState(mod.id, t2);
        if (mergeState(s2, s1)) changed = true;
        if (mergeState(s1, s2)) changed = true;
      };
      const linkDir = (tin: string, tout: string, addRcdZone?: string, onlyNeutral?: string, addSelectiveRcdZone?: string) => {
        const sIn = getState(mod.id, tin);
        const sOut = getState(mod.id, tout);
        if (mergeState(sOut, sIn, { addRcdZone, onlyNeutral, addSelectiveRcdZone })) changed = true;
      };

      switch (mod.kind) {
        case 'load_switch':
        case 'ats':
        case 'mcb':
        case 'contactor': {
          if (mod.poles === 1) {
            linkDir('L_in', 'L_out');
          } else if (mod.poles === 2) {
            linkDir(mod.kind === 'mcb' ? 'L_in' : 'L1_in', mod.kind === 'mcb' ? 'L_out' : 'L1_out');
            linkDir('N_in', 'N_out');
          } else if (mod.poles === 3 || mod.kind === 'contactor') {
            linkDir('L1_in', 'L1_out');
            linkDir('L2_in', 'L2_out');
            linkDir('L3_in', 'L3_out');
          } else {
            linkDir('L1_in', 'L1_out');
            linkDir('L2_in', 'L2_out');
            linkDir('L3_in', 'L3_out');
            linkDir('N_in', 'N_out');
          }
          break;
        }
        case 'cross_module': {
          if (mod.crossMode === 'neutrals') {
            linkBi('N1_in', 'N1_out');
            linkBi('N2_in', 'N2_out');
            linkBi('N3_in', 'N3_out');
            linkBi('N4_in', 'N4_out');
          } else {
            linkBi('L1_in', 'L1_out');
            linkBi('L2_in', 'L2_out');
            linkBi('L3_in', 'L3_out');
            linkBi('N_in', 'N_out');
          }
          break;
        }
        case 'terminals': {
          linkBi('L_in', 'L_out');
          linkBi('N_in', 'N_out');
          linkBi('PE_in', 'PE_out');
          break;
        }
        case 'voltage_relay':
        case 'priority_relay': {
          if (mod.poles <= 2) linkDir('L_in', 'L_out');
          else {
            linkDir('L1_in', 'L1_out');
            linkDir('L2_in', 'L2_out');
            linkDir('L3_in', 'L3_out');
          }
          break;
        }
        case 'meter': {
          if (mod.poles >= 3 && mod.modules > 2) {
            linkDir('L1_in', 'L1_out');
            linkDir('L2_in', 'L2_out');
            linkDir('L3_in', 'L3_out');
            linkDir('N_in', 'N_out');
          } else if (mod.poles < 3) {
            linkDir('L_in', 'L_out');
          }
          break;
        }
        case 'smart_relay': {
          linkDir('L_in', 'L_out');
          break;
        }
        case 'rcd': {
          const isGroupRcd = (mod.rcdLeakageMa ?? 30) < 100;
          const zone = isGroupRcd ? mod.id : undefined;
          const sZone = !isGroupRcd ? mod.id : undefined;
          const nTag = isGroupRcd ? `N_rcd:${mod.id}` : `N_sRcd:${mod.id}`;
          if (mod.poles <= 2) {
            linkDir('L_in', 'L_out', zone, undefined, sZone);
          } else {
            linkDir('L1_in', 'L1_out', zone, undefined, sZone);
            linkDir('L2_in', 'L2_out', zone, undefined, sZone);
            linkDir('L3_in', 'L3_out', zone, undefined, sZone);
          }
          const nIn = getState(mod.id, 'N_in');
          if (nIn.neutrals.size > 0) {
            if (mergeState(getState(mod.id, 'N_out'), nIn, { onlyNeutral: nTag })) changed = true;
          }
          break;
        }
        case 'rcbo': {
          const zone = mod.id;
          if (mod.poles <= 2) {
            linkDir('L_in', 'L_out', zone);
          } else {
            linkDir('L1_in', 'L1_out', zone);
            linkDir('L2_in', 'L2_out', zone);
            linkDir('L3_in', 'L3_out', zone);
          }
          const nIn = getState(mod.id, 'N_in');
          if (nIn.neutrals.size > 0) {
            if (mergeState(getState(mod.id, 'N_out'), nIn, { onlyNeutral: `N_rcd:${mod.id}` })) changed = true;
          }
          break;
        }
        case 'dc_psu': {
          const hasL = getState(mod.id, 'L_in').phases.size > 0;
          const hasN = getState(mod.id, 'N_in').neutrals.size > 0;
          if (hasL && hasN) {
            const dp = getState(mod.id, 'DC_plus');
            const dm = getState(mod.id, 'DC_minus');
            if (!dp.dcPos) { dp.dcPos = true; changed = true; }
            if (!dm.dcNeg) { dm.dcNeg = true; changed = true; }
          }
          break;
        }
        case 'spd':
          break;
      }
    }

    if (!changed) break;
  }

  const pushFinding = (f: WiringFinding) => {
    findings.push(f);
    if (f.severity === 'error') {
      f.wireIds?.forEach((id) => errorWireIds.add(id));
      f.nodeIds?.forEach((id) => errorNodeIds.add(id));
    }
  };

  const wiresTouching = (key: string): string[] => (adjWires.get(key) ?? []).map((w) => w.id);

  // Track deduplicated terminal-net errors
  const seenShortPhase = new Set<string>();
  const seenShortLN = new Set<string>();
  const seenShortLPE = new Set<string>();
  const seenRcdNMix = new Set<string>();
  const seenRcdNBypass = new Set<string>();
  const seenNPe = new Set<string>();

  for (const [key, st] of states.entries()) {
    const [nodeId, termId] = key.split('::');
    const touched = wiresTouching(key);
    if (touched.length === 0) continue;
    const isSysPe = nodeId === SYS_PE && termId === 'PE';
    const nodeLabel = getNodeDisplayLabel(shield, nodeId);

    // 1. Phase-to-phase short
    if (st.phases.size >= 2 && !seenShortPhase.has(key)) {
      seenShortPhase.add(key);
      const list = Array.from(st.phases).sort().join(' ↔ ');
      pushFinding({
        id: `wire-short-phase-${key}`,
        severity: 'error',
        title: `Межфазное КЗ (${list}) на «${nodeLabel}»`,
        detail: `На клемме ${termId} объединены разные фазы (${list}). Немедленно разделите проводники!`,
        ruleRef: 'КЗ',
        wireIds: touched,
        nodeIds: [nodeId],
      });
    }

    // 2. Phase-to-neutral short
    if (st.phases.size > 0 && st.neutrals.size > 0 && !seenShortLN.has(key)) {
      seenShortLN.add(key);
      pushFinding({
        id: `wire-short-ln-${key}`,
        severity: 'error',
        title: `Короткое замыкание L ↔ N на «${nodeLabel}»`,
        detail: `На клемме ${termId} фаза соединена напрямую с нулём. Уберите ошибочную перемычку.`,
        ruleRef: 'КЗ',
        wireIds: touched,
        nodeIds: [nodeId],
      });
    }

    // 3. Phase-to-PE short
    if (st.phases.size > 0 && st.pe && !seenShortLPE.has(key)) {
      seenShortLPE.add(key);
      pushFinding({
        id: `wire-short-lpe-${key}`,
        severity: 'error',
        title: `Замыкание фазы на землю (L ↔ PE) на «${nodeLabel}»`,
        detail: `На клемме ${termId} фаза касается защитного проводника PE — смертельно опасно!`,
        ruleRef: 'КЗ / ЭБ',
        wireIds: touched,
        nodeIds: [nodeId],
      });
    }

    // 4. Mixing neutrals of two different RCDs (group or selective)
    const rcdNeutrals = Array.from(st.neutrals).filter((n) => n.startsWith('N_rcd:'));
    const sRcdNeutrals = Array.from(st.neutrals).filter((n) => n.startsWith('N_sRcd:'));
    if ((rcdNeutrals.length >= 2 || sRcdNeutrals.length >= 2) && !seenRcdNMix.has(key)) {
      seenRcdNMix.add(key);
      pushFinding({
        id: `wire-rcd-n-mix-${key}`,
        severity: 'error',
        title: `Объединены нули разных УЗО на «${nodeLabel}»`,
        detail: 'У каждого УЗО должна быть строго своя изолированная нулевая шина N — иначе УЗО будут ложно срабатывать.',
        ruleRef: 'Правило нулей УЗО',
        wireIds: touched,
        nodeIds: [nodeId],
      });
    }

    // 5. N_main shorted to RCD neutral (or group RCD neutral shorted to selective RCD neutral)
    const hasBypass =
      (st.neutrals.has('N_main') && (rcdNeutrals.length > 0 || sRcdNeutrals.length > 0)) ||
      (rcdNeutrals.length > 0 && sRcdNeutrals.length > 0);
    if (hasBypass && !seenRcdNBypass.has(key)) {
      seenRcdNBypass.add(key);
      pushFinding({
        id: `wire-rcd-n-bypass-${key}`,
        severity: 'error',
        title: `Ноль после УЗО объединён с вышестоящим нулём N на «${nodeLabel}»`,
        detail: 'Ток пойдёт мимо трансформатора УЗО — дифзащита начнёт постоянно выбивать.',
        ruleRef: 'Правило нулей УЗО',
        wireIds: touched,
        nodeIds: [nodeId],
      });
    }

    // 6. N–PE fault (TT/TN-S: anywhere; TN-C-S: any N_main/N_sRcd/N_rcd bond to PE except the clean split jump)
    const isTnNormalSplitPoint =
      isSysPe &&
      shield.earthing === 'TN-C-S' &&
      rcdNeutrals.length === 0 &&
      sRcdNeutrals.length === 0 &&
      !st.neutrals.has('N_main');
    if (!isTnNormalSplitPoint && st.pe) {
      const hasForbiddenN =
        shield.earthing === 'TT' || shield.earthing === 'TN-S'
          ? st.neutrals.has('N_main') || rcdNeutrals.length > 0 || sRcdNeutrals.length > 0 || st.neutrals.has('PEN')
          : rcdNeutrals.length > 0 || sRcdNeutrals.length > 0 || st.neutrals.has('N_main');
      if (hasForbiddenN && !seenNPe.has(key)) {
        seenNPe.add(key);
        pushFinding({
          id: `wire-n-pe-fault-${key}`,
          severity: 'error',
          title:
            shield.earthing === 'TT'
              ? `Запрещённое соединение N ↔ PE в схеме TT («${nodeLabel}»)`
              : shield.earthing === 'TN-S'
                ? `Запрещённое соединение N ↔ PE в схеме TN-S («${nodeLabel}»)`
                : `Повторное соединение N ↔ PE после деления PEN («${nodeLabel}»)`,
          detail:
            shield.earthing === 'TT'
              ? 'В системе TT рабочий ноль N должен быть полностью изолирован от локального контура PE!'
              : shield.earthing === 'TN-S'
                ? 'В системе TN-S ноль N и защитный PE уже разделены на вводе — соединять их в щите запрещено (ПУЭ 1.7.135)!'
                : 'После точки деления PEN и тем более после УЗО соединять N и PE запрещено (ГОСТ Р 50571.5.54-2024 п. 543.4.1).',
          ruleRef: shield.earthing === 'TT' ? 'ПУЭ 1.7.59' : shield.earthing === 'TN-S' ? 'ПУЭ 1.7.135' : 'ГОСТ Р 50571.5.54',
          wireIds: touched,
          nodeIds: [nodeId],
        });
      }
    }
  }

  // 7. PEN split order & no switched PEN in TN-C-S
  if (shield.earthing === 'TN-C-S') {
    const penWires = wiresTouching(`${SYS_INCOMER}::PEN`);
    if (penWires.length > 0 && !getState(SYS_PE, 'PE').neutrals.has('PEN')) {
      pushFinding({
        id: 'wire-pen-split-order',
        severity: 'error',
        title: 'Нарушен порядок деления PEN (не заведён на шину PE / ГЗШ)',
        detail: 'В системе TN-C-S проводник PEN со ввода должен сначала приходить на шину PE (ГЗШ), и только от неё перемычкой на главную шину N — строго ДО рубильника и УЗО.',
        ruleRef: 'ПУЭ 1.7.131 / 1.7.145',
        wireIds: penWires,
        nodeIds: [SYS_INCOMER, SYS_PE],
      });
    }
    for (const mod of shield.modules) {
      if (!['load_switch', 'mcb', 'rcd', 'rcbo', 'ats', 'contactor'].includes(mod.kind)) continue;
      const terms = getModuleTerminals(mod);
      if (terms.some((t) => getState(mod.id, t.id).neutrals.has('PEN'))) {
        pushFinding({
          id: `wire-pen-switched-${mod.id}`,
          severity: 'error',
          title: `Запрещена коммутация проводника PEN в «${mod.label}»`,
          detail: 'Проводник PEN запрещено заводить через автоматы, рубильники, контакторы и УЗО (ПУЭ 1.7.145). Сначала разделите его на шине PE (ГЗШ)!',
          ruleRef: 'ПУЭ 1.7.145',
          nodeIds: [mod.id],
        });
      }
    }
  }

  // 8–12. Module-level checks
  for (const mod of shield.modules) {
    const terms = getModuleTerminals(mod);

    // 8. RCD zone mismatch on paired phase/neutral terminals (bidirectional, all phases on 4P MCB)
    const pairs: [string, string][] = [];
    if (mod.kind === 'mcb' && mod.poles === 2) {
      pairs.push(['L_in', 'N_in']);
    } else if (mod.kind === 'mcb' && mod.poles === 4) {
      pairs.push(['L1_in', 'N_in'], ['L2_in', 'N_in'], ['L3_in', 'N_in']);
    }
    if (mod.kind === 'contactor') {
      pairs.push(['A1', 'A2']);
    }
    if (mod.kind === 'smart_relay') {
      pairs.push(['L_in', 'N']);
    }
    if (mod.kind === 'dc_psu') {
      pairs.push(['L_in', 'N_in']);
    }
    for (const [lt, nt] of pairs) {
      const lState = getState(mod.id, lt);
      const nState = getState(mod.id, nt);
      if (lState.phases.size === 0 || nState.neutrals.size === 0) continue;

      if (lState.rcdZones.size > 0) {
        const expected = Array.from(lState.rcdZones).map((z) => `N_rcd:${z}`);
        const matches = expected.some((en) => nState.neutrals.has(en));
        if (!matches) {
          pushFinding({
            id: `wire-rcd-zone-mismatch-${mod.id}-${lt}`,
            severity: 'error',
            title: `Рассогласование фазы и нуля УЗО у «${mod.label}»`,
            detail: 'УЗО будет выбивать: фаза и ноль взяты из разных групп УЗО (или ноль взят мимо УЗО). Подключите ноль от шины N того же УЗО!',
            ruleRef: 'Правило нулей УЗО',
            wireIds: [...wiresTouching(`${mod.id}::${lt}`), ...wiresTouching(`${mod.id}::${nt}`)],
            nodeIds: [mod.id],
          });
          continue;
        }
      }

      const reverseMismatch = Array.from(nState.neutrals).some(
        (nTag) => nTag.startsWith('N_rcd:') && !lState.rcdZones.has(nTag.slice('N_rcd:'.length)),
      );
      if (reverseMismatch) {
        pushFinding({
          id: `wire-rcd-zone-nmismatch-${mod.id}-${lt}`,
          severity: 'error',
          title: `Рассогласование фазы и нуля УЗО у «${mod.label}»`,
          detail: 'УЗО будет выбивать: ноль взят после УЗО, а фаза — мимо этого УЗО! Запитайте фазу и ноль от одного и того же УЗО.',
          ruleRef: 'Правило нулей УЗО',
          wireIds: [...wiresTouching(`${mod.id}::${lt}`), ...wiresTouching(`${mod.id}::${nt}`)],
          nodeIds: [mod.id],
        });
      }
    }

    // 9. SPD missing PE & SPD installed after RCD
    if (mod.kind === 'spd') {
      const phaseTerms = terms.filter((t) => t.role === 'phase');
      const hasPhase = phaseTerms.some((t) => getState(mod.id, t.id).phases.size > 0);
      if (hasPhase && !getState(mod.id, 'PE').pe) {
        pushFinding({
          id: `wire-spd-no-pe-${mod.id}`,
          severity: 'error',
          title: `УЗИП «${mod.label}» не подключён к шине PE`,
          detail: 'Без короткого соединения с шиной PE / контуром заземления УЗИП не работает и опасен при импульсе.',
          ruleRef: 'ГОСТ Р 50571.5.53',
          nodeIds: [mod.id],
        });
      }
      const afterRcd = phaseTerms.some((t) => {
        const st = getState(mod.id, t.id);
        return st.rcdZones.size > 0 || st.selectiveRcdZones.size > 0;
      });
      if (afterRcd) {
        pushFinding({
          id: `wire-spd-after-rcd-${mod.id}`,
          severity: 'error',
          title: `УЗИП «${mod.label}» установлен ПОСЛЕ УЗО`,
          detail: 'Импульсный ток через УЗИП вызовет ложное отключение или разрушение трансформатора УЗО. Устанавливайте УЗИП ДО селективного и групповых УЗО!',
          ruleRef: 'ГОСТ Р 50571.5.53 разд. 534',
          nodeIds: [mod.id],
        });
      }
    }

    // 10. Missing neutral on devices that require N (including 2P/4P MCBs, SPD, load_switch, ats, meter, priority_relay)
    if (
      ['rcd', 'rcbo', 'voltage_relay', 'priority_relay', 'dc_psu', 'smart_relay', 'meter', 'spd', 'load_switch', 'ats'].includes(mod.kind) ||
      (mod.kind === 'mcb' && (mod.poles === 2 || mod.poles === 4))
    ) {
      const nTerm = terms.find((t) => t.role === 'neutral' && t.side === 'top');
      const hasPhase = terms
        .filter((t) => t.role === 'phase' && t.side === 'top')
        .some((t) => getState(mod.id, t.id).phases.size > 0);
      if (nTerm && hasPhase && getState(mod.id, nTerm.id).neutrals.size === 0) {
        pushFinding({
          id: `wire-missing-neutral-${mod.id}`,
          severity: mod.kind === 'mcb' || mod.kind === 'spd' ? 'error' : 'warning',
          title: `Не подключён ноль (N) к «${mod.label}»`,
          detail: `Клемма ${nTerm.id} не получает рабочий ноль — устройство не сможет работать или защищать сеть.`,
          nodeIds: [mod.id],
        });
      }
    }

    // 11. Contactor coil unwired
    if (mod.kind === 'contactor') {
      const hasPower = terms
        .filter((t) => t.role === 'phase' && t.side === 'top')
        .some((t) => getState(mod.id, t.id).phases.size > 0);
      const hasA1 = getState(mod.id, 'A1').phases.size > 0;
      const hasA2 = getState(mod.id, 'A2').neutrals.size > 0;
      if (hasPower && (!hasA1 || !hasA2)) {
        pushFinding({
          id: `wire-coil-unwired-${mod.id}`,
          severity: 'warning',
          title: `Не запитана катушка контактора «${mod.label}» (${!hasA1 ? 'A1' : ''}${!hasA1 && !hasA2 ? ' и ' : ''}${!hasA2 ? 'A2' : ''})`,
          detail: 'Силовые контакты подведены, но на катушку A1/A2 не приходят фаза (через B2–B6) и ноль.',
          nodeIds: [mod.id],
        });
      }
    }

    // 12. Unpowered module
    if (mod.kind !== 'terminals') {
      const isNeutralCross = mod.kind === 'cross_module' && mod.crossMode === 'neutrals';
      const isDcMcb = mod.kind === 'mcb' && (mod.supplyVoltage === 12 || mod.supplyVoltage === 24);
      const hasInput = isNeutralCross
        ? terms.some((t) => getState(mod.id, t.id).neutrals.size > 0)
        : isDcMcb
          ? getState(mod.id, 'L_in').dcPos
          : terms
              .filter((t) => t.role === 'phase' && t.side === 'top')
              .some((t) => getState(mod.id, t.id).phases.size > 0);
      if (!hasInput) {
        pushFinding({
          id: `wire-unpowered-${mod.id}`,
          severity: 'warning',
          title: `Модуль «${mod.label}» не получает питание на входе`,
          detail: isNeutralCross
            ? 'Подведите синий провод N с нижней клеммы группового УЗО к одной из шин N1–N4.'
            : isDcMcb
              ? 'Подключите вход DC-линии к выходу «+» блока питания 12/24 В.'
              : 'Подведите фазу от ввода, кросс-модуля или вышестоящего УЗО.',
          nodeIds: [mod.id],
        });
      }
    }

    // 13. Overcrowded terminal (> 2 non-comb wires per DIN module clamp)
    if (mod.kind !== 'cross_module') {
      for (const term of terms) {
        const key = `${mod.id}::${term.id}`;
        const count = nonCombCounts.get(key) ?? 0;
        if (count > term.maxWires) {
          pushFinding({
            id: `wire-overcrowded-${mod.id}-${term.id}`,
            severity: 'warning',
            title: `Слишком много жил (${count}) в клемме ${term.label} у «${mod.label}»`,
            detail: 'В одну клемму допускается не более 2 проводов одного сечения (в НШВИ(2)). Для разветвления используйте кросс-модуль, шинку или гребёнку.',
            ruleRef: 'Монтаж ПуГВ',
            wireIds: wiresTouching(key),
            nodeIds: [mod.id],
          });
        }
      }
    }
  }

  // 14. Wire section checks (main feeders, PEN >= 10, SPD PE >= 6/16, & MCB/RCBO outputs — no comb/N bypass!)
  const minMain = getRecommendedInternalWireMm2(shield.incomerRating);
  const cuSectionsAsc = Object.keys(MAX_BREAKER_FOR_CABLE_CU).map(Number).sort((a, b) => a - b);
  const maxBreakerForCu = (sec: number): number => {
    if (MAX_BREAKER_FOR_CABLE_CU[sec] !== undefined) return MAX_BREAKER_FOR_CABLE_CU[sec];
    let best = 0;
    for (const s of cuSectionsAsc) {
      if (s <= sec) best = MAX_BREAKER_FOR_CABLE_CU[s];
    }
    return best;
  };
  const isControlEndpoint = (ep: WireEndpoint): boolean => {
    if (ep.terminalId === 'A1' || ep.terminalId === 'A2') return true;
    const mod = modMap.get(ep.nodeId);
    if (!mod) return false;
    if (mod.kind === 'smart_relay' || mod.kind === 'dc_psu') return true;
    if ((mod.kind === 'voltage_relay' || mod.kind === 'priority_relay') && ep.terminalId === 'N') return true;
    if (mod.kind === 'meter' && mod.modules <= 2) return true;
    if ((mod.kind === 'mcb' || mod.kind === 'rcbo') && mod.ratedCurrent <= 10) return true;
    return false;
  };
  const isMainFeederEndpoint = (ep: WireEndpoint): boolean => {
    if (ep.nodeId === SYS_INCOMER || ep.nodeId === SYS_PE || ep.nodeId === SYS_N_MAIN) return true;
    const mod = modMap.get(ep.nodeId);
    if (!mod) return false;
    if (mod.kind === 'cross_module') return true;
    if (mod.kind === 'meter') return mod.poles >= 3 && mod.modules > 2;
    return ['load_switch', 'ats', 'rcd', 'spd', 'voltage_relay', 'priority_relay', 'contactor'].includes(mod.kind);
  };

  for (const w of wires) {
    if (w.conductor === 'DC+' || w.conductor === 'DC-') continue;

    // 14a. TN-C-S PEN & split jumper must be >= 10 mm² Cu (ПУЭ 1.7.131)
    const isPenWire =
      shield.earthing === 'TN-C-S' &&
      (w.conductor === 'PEN' ||
        (w.from.nodeId === SYS_INCOMER && w.from.terminalId === 'PEN') ||
        (w.to.nodeId === SYS_INCOMER && w.to.terminalId === 'PEN') ||
        (w.from.nodeId === SYS_PE && w.to.nodeId === SYS_N_MAIN) ||
        (w.from.nodeId === SYS_N_MAIN && w.to.nodeId === SYS_PE));
    if (isPenWire && w.sectionMm2 < 10) {
      pushFinding({
        id: `wire-pen-undersized-${w.id}`,
        severity: 'error',
        title: `Тонкий PEN / перемычка деления ${w.sectionMm2} мм² (нужно ≥ 10 мм² Cu)`,
        detail: 'По ПУЭ 1.7.131 проводник PEN и перемычка деления PEN → PE → N должны иметь сечение не менее 10 мм² по меди (16 мм² по алюминию).',
        ruleRef: 'ПУЭ 1.7.131',
        wireIds: [w.id],
        nodeIds: [w.from.nodeId, w.to.nodeId],
      });
      continue;
    }

    // 14b. SPD PE wire must be >= 16 mm² (Class I / I+II) or >= 6 mm² (Class II)
    const spdPeMod = [w.from, w.to]
      .filter((ep) => ep.terminalId === 'PE')
      .map((ep) => modMap.get(ep.nodeId))
      .find((m) => m?.kind === 'spd');
    if (spdPeMod) {
      const reqSpdPe = isClass1Spd(spdPeMod.label) ? 16 : 6;
      if (w.sectionMm2 < reqSpdPe) {
        pushFinding({
          id: `wire-spd-pe-undersized-${w.id}`,
          severity: 'error',
          title: `Тонкий провод PE у УЗИП: ${w.sectionMm2} мм² (нужно ≥ ${reqSpdPe} мм² Cu)`,
          detail: `Для заземляющего проводника УЗИП «${spdPeMod.label}» требуется сечение не менее ${reqSpdPe} мм² Cu (ГОСТ Р 50571.5.53 п. 534.2.10).`,
          ruleRef: 'ГОСТ Р 50571.5.53',
          wireIds: [w.id],
          nodeIds: [spdPeMod.id],
        });
        continue;
      }
    }

    const fromControl = isControlEndpoint(w.from);
    const toControl = isControlEndpoint(w.to);
    if (
      !fromControl &&
      !toControl &&
      (isMainFeederEndpoint(w.from) || isMainFeederEndpoint(w.to)) &&
      w.sectionMm2 < minMain
    ) {
      pushFinding({
        id: `wire-undersized-${w.id}`,
        severity: 'error',
        title: `Тонкая перемычка ${w.sectionMm2} мм² на вводе / шине (нужно ≥ ${minMain} мм²)`,
        detail: `При вводном автомате ${shield.incomerRating} А силовые перемычки ПуГВ должны иметь сечение не менее ${minMain} мм² Cu.`,
        ruleRef: 'ПуГВ по вводу',
        wireIds: [w.id],
        nodeIds: [w.from.nodeId, w.to.nodeId],
      });
      continue;
    }

    // Check MCB/RCBO ratedCurrent vs wire section on non-control wires (including N & floor lookup)
    for (const ep of [w.from, w.to]) {
      const mod = modMap.get(ep.nodeId);
      if (mod && (mod.kind === 'mcb' || mod.kind === 'rcbo') && ep.terminalId.endsWith('_out')) {
        const other = ep === w.from ? w.to : w.from;
        if (isControlEndpoint(other)) continue;
        const maxA = maxBreakerForCu(w.sectionMm2);
        if (mod.ratedCurrent > maxA) {
          pushFinding({
            id: `wire-undersized-${w.id}-${mod.id}`,
            severity: 'error',
            title: `Провод ${w.sectionMm2} мм² слабее автомата ${mod.ratedCurrent} А («${mod.label}»)`,
            detail: `Для меди ${w.sectionMm2} мм² допустимый автомат — не выше ${maxA} А.`,
            ruleRef: 'ГОСТ Р 50571.4.43',
            wireIds: [w.id],
            nodeIds: [mod.id],
          });
        }
      }
    }
  }

  const errorCount = findings.filter((f) => f.severity === 'error').length;
  const warningCount = findings.filter((f) => f.severity === 'warning').length;

  if (errorCount === 0) {
    findings.unshift({
      id: 'wire-all-ok',
      severity: 'pass',
      title: `Проводка проверена: ${wires.length} соед., критических ошибок нет`,
      detail: 'Коротких замыканий, смешивания нулей УЗО и нарушений PEN/TT не обнаружено.',
    });
  }

  const passCount = findings.filter((f) => f.severity === 'pass').length;

  return {
    wireCount: wires.length,
    errorCount,
    warningCount,
    passCount,
    findings,
    errorWireIds,
    errorNodeIds,
    terminalWireCounts,
  };
}

// ==================== STAGE 2: LIVE CIRCUIT SIMULATOR ====================

export interface LiveSimOptions {
  incomerOn?: boolean;
  phaseVoltages?: { L1: number; L2: number; L3: number };
  leakTestModuleId?: string | null;
}

export type ModuleLiveStatus =
  | 'powered'
  | 'off_manual'
  | 'unpowered_upstream'
  | 'tripped_rcd'
  | 'tripped_short'
  | 'coil_off'
  | 'overvoltage_trip'
  | 'passive';

export interface ModuleLiveState {
  status: ModuleLiveStatus;
  hasPhase: boolean;
  hasNeutral: boolean;
  livePhases: ('L1' | 'L2' | 'L3')[];
  voltageDisplay: string;
  reason?: string;
}

export interface LiveSimEvent {
  id: string;
  severity: 'danger' | 'warn' | 'info' | 'ok';
  title: string;
  detail: string;
  moduleId?: string;
  wireIds?: string[];
}

export interface LiveSimulationResult {
  incomerOn: boolean;
  phaseVoltages: { L1: number; L2: number; L3: number };
  energizedWireIds: Set<string>;
  neutralLiveWireIds: Set<string>;
  faultWireIds: Set<string>;
  energizedTerminals: Set<string>;
  moduleStates: Map<string, ModuleLiveState>;
  activeDemandKw: number;
  poweredCount: number;
  trippedCount: number;
  events: LiveSimEvent[];
}

export function simulateLiveWiring(
  shield: ShieldConfig,
  options?: LiveSimOptions,
): LiveSimulationResult {
  const incomerOn = options?.incomerOn ?? true;
  const phaseVoltages = options?.phaseVoltages ?? { L1: 231, L2: 230, L3: 232 };
  const leakTestModuleId = options?.leakTestModuleId ?? null;
  const wires = shield.wires ?? [];

  const energizedWireIds = new Set<string>();
  const neutralLiveWireIds = new Set<string>();
  const faultWireIds = new Set<string>();
  const energizedTerminals = new Set<string>();
  const moduleStates = new Map<string, ModuleLiveState>();
  const events: LiveSimEvent[] = [];

  if (!incomerOn || wires.length === 0) {
    for (const mod of shield.modules) {
      const isOff = mod.enabled === false;
      const isPassive = mod.kind === 'cross_module' || mod.kind === 'terminals';
      moduleStates.set(mod.id, {
        status: isPassive ? 'passive' : isOff ? 'off_manual' : 'unpowered_upstream',
        hasPhase: false,
        hasNeutral: false,
        livePhases: [],
        voltageDisplay: '0V',
        reason: !incomerOn ? 'Вводное питание отключено' : 'Провода не разведены',
      });
    }
    events.push({
      id: !incomerOn ? 'sim-incomer-off' : 'sim-no-wires',
      severity: 'info',
      title: !incomerOn ? 'Вводное питание щита отключено' : 'Нет проводов для симуляции',
      detail: !incomerOn
        ? 'Включите ввод сети, чтобы увидеть распространение фазы и нуля по аппаратам.'
        : 'Выполните авторазводку или соедините клеммы вручную.',
    });
    return {
      incomerOn,
      phaseVoltages,
      energizedWireIds,
      neutralLiveWireIds,
      faultWireIds,
      energizedTerminals,
      moduleStates,
      activeDemandKw: 0,
      poweredCount: 0,
      trippedCount: 0,
      events,
    };
  }

  const adjWires = new Map<string, ShieldWire[]>();
  for (const w of wires) {
    const fk = endpointKey(w.from);
    const tk = endpointKey(w.to);
    if (!adjWires.has(fk)) adjWires.set(fk, []);
    if (!adjWires.has(tk)) adjWires.set(tk, []);
    adjWires.get(fk)!.push(w);
    adjWires.get(tk)!.push(w);
  }
  const wiresTouching = (key: string): string[] => (adjWires.get(key) ?? []).map((w) => w.id);

  const runPass = (openIds: Set<string>) => {
    const states = new Map<string, PotentialState>();
    const getState = (nodeId: string, termId: string): PotentialState => {
      const key = `${nodeId}::${termId}`;
      let st = states.get(key);
      if (!st) {
        st = emptyState();
        states.set(key, st);
      }
      return st;
    };
    const overvoltageModules = new Map<string, number>();
    const coilOffModules = new Set<string>();

    // Seed live incomer potentials
    if (phaseVoltages.L1 >= 50) getState(SYS_INCOMER, 'L1').phases.add('L1');
    if (shield.phases === 3) {
      if (phaseVoltages.L2 >= 50) getState(SYS_INCOMER, 'L2').phases.add('L2');
      if (phaseVoltages.L3 >= 50) getState(SYS_INCOMER, 'L3').phases.add('L3');
    }
    if (shield.earthing === 'TN-C-S') {
      getState(SYS_INCOMER, 'PEN').neutrals.add('PEN');
    } else {
      getState(SYS_INCOMER, 'N').neutrals.add('N_main');
      if (shield.earthing === 'TN-S') {
        getState(SYS_INCOMER, 'PE').pe = true;
      }
    }
    getState(SYS_PE, 'PE').pe = true;

    const MAX_ITERS = 28;
    for (let iter = 0; iter < MAX_ITERS; iter++) {
      let changed = false;

      // 1. Propagate across wires (bidirectional with TN-C-S split rule)
      for (const w of wires) {
        const a = getState(w.from.nodeId, w.from.terminalId);
        const b = getState(w.to.nodeId, w.to.terminalId);

        const isValidTnSplitJump =
          shield.earthing === 'TN-C-S' &&
          ((w.from.nodeId === SYS_PE && w.to.nodeId === SYS_N_MAIN) ||
            (w.from.nodeId === SYS_N_MAIN && w.to.nodeId === SYS_PE));

        if (isValidTnSplitJump) {
          const peSide = w.from.nodeId === SYS_PE ? a : b;
          const nSide = w.from.nodeId === SYS_PE ? b : a;
          if (peSide.neutrals.has('PEN') && !nSide.neutrals.has('N_main')) {
            nSide.neutrals.add('N_main');
            changed = true;
          }
          for (const p of peSide.phases) if (!nSide.phases.has(p)) { nSide.phases.add(p); changed = true; }
          for (const p of nSide.phases) if (!peSide.phases.has(p)) { peSide.phases.add(p); changed = true; }
          for (const n of nSide.neutrals) {
            if ((n.startsWith('N_rcd:') || n.startsWith('N_sRcd:')) && !peSide.neutrals.has(n)) {
              peSide.neutrals.add(n);
              changed = true;
            }
          }
          continue;
        }

        if (mergeState(b, a)) changed = true;
        if (mergeState(a, b)) changed = true;
      }

      // 2. Propagate internally through closed modules
      for (const mod of shield.modules) {
        const isSwitchable = mod.kind !== 'cross_module' && mod.kind !== 'terminals' && mod.kind !== 'spd';
        const isOpen = openIds.has(mod.id) || (isSwitchable && mod.enabled === false);

        const linkBi = (t1: string, t2: string) => {
          const s1 = getState(mod.id, t1);
          const s2 = getState(mod.id, t2);
          if (mergeState(s2, s1)) changed = true;
          if (mergeState(s1, s2)) changed = true;
        };
        const linkDir = (tin: string, tout: string, addRcdZone?: string, onlyNeutral?: string, addSelectiveRcdZone?: string) => {
          const sIn = getState(mod.id, tin);
          const sOut = getState(mod.id, tout);
          if (mergeState(sOut, sIn, { addRcdZone, onlyNeutral, addSelectiveRcdZone })) changed = true;
        };

        if (isOpen) continue;

        switch (mod.kind) {
          case 'load_switch':
          case 'ats':
          case 'mcb': {
            if (mod.poles === 1) {
              linkDir('L_in', 'L_out');
            } else if (mod.poles === 2) {
              linkDir(mod.kind === 'mcb' ? 'L_in' : 'L1_in', mod.kind === 'mcb' ? 'L_out' : 'L1_out');
              linkDir('N_in', 'N_out');
            } else if (mod.poles === 3) {
              linkDir('L1_in', 'L1_out');
              linkDir('L2_in', 'L2_out');
              linkDir('L3_in', 'L3_out');
            } else {
              linkDir('L1_in', 'L1_out');
              linkDir('L2_in', 'L2_out');
              linkDir('L3_in', 'L3_out');
              linkDir('N_in', 'N_out');
            }
            break;
          }
          case 'contactor': {
            const a1 = getState(mod.id, 'A1');
            const a2 = getState(mod.id, 'A2');
            const coilPowered = a1.phases.size > 0 && a2.neutrals.size > 0;
            let coilMismatch = false;
            if (a1.rcdZones.size > 0 && a2.neutrals.size > 0) {
              coilMismatch = !Array.from(a1.rcdZones).some((z) => a2.neutrals.has(`N_rcd:${z}`));
            }
            if (coilPowered && !coilMismatch) {
              coilOffModules.delete(mod.id);
              if (mod.poles <= 2) {
                linkDir('L1_in', 'L1_out');
                linkDir('N_in', 'N_out');
              } else {
                linkDir('L1_in', 'L1_out');
                linkDir('L2_in', 'L2_out');
                linkDir('L3_in', 'L3_out');
              }
            } else {
              coilOffModules.add(mod.id);
            }
            break;
          }
          case 'cross_module': {
            if (mod.crossMode === 'neutrals') {
              linkBi('N1_in', 'N1_out');
              linkBi('N2_in', 'N2_out');
              linkBi('N3_in', 'N3_out');
              linkBi('N4_in', 'N4_out');
            } else {
              linkBi('L1_in', 'L1_out');
              linkBi('L2_in', 'L2_out');
              linkBi('L3_in', 'L3_out');
              linkBi('N_in', 'N_out');
            }
            break;
          }
          case 'terminals': {
            linkBi('L_in', 'L_out');
            linkBi('N_in', 'N_out');
            linkBi('PE_in', 'PE_out');
            break;
          }
          case 'voltage_relay': {
            const hasN = getState(mod.id, 'N').neutrals.size > 0;
            if (!hasN) {
              overvoltageModules.delete(mod.id);
              break;
            }
            const inTerms = mod.poles <= 2 ? ['L_in'] : ['L1_in', 'L2_in', 'L3_in'];
            let trippedV: number | null = null;
            for (const tin of inTerms) {
              const st = getState(mod.id, tin);
              for (const p of st.phases) {
                const v = phaseVoltages[p];
                if (v < 190 || v > 255) {
                  trippedV = v;
                  break;
                }
              }
              if (trippedV !== null) break;
            }
            if (trippedV !== null) {
              overvoltageModules.set(mod.id, trippedV);
            } else {
              overvoltageModules.delete(mod.id);
              if (mod.poles <= 2) linkDir('L_in', 'L_out');
              else {
                linkDir('L1_in', 'L1_out');
                linkDir('L2_in', 'L2_out');
                linkDir('L3_in', 'L3_out');
              }
            }
            break;
          }
          case 'priority_relay':
          case 'smart_relay': {
            const hasN = getState(mod.id, 'N').neutrals.size > 0;
            if (hasN) {
              if (mod.kind === 'priority_relay' && mod.poles > 2) {
                linkDir('L1_in', 'L1_out');
                linkDir('L2_in', 'L2_out');
                linkDir('L3_in', 'L3_out');
              } else {
                linkDir('L_in', 'L_out');
              }
            }
            break;
          }
          case 'meter': {
            if (mod.poles >= 3 && mod.modules > 2) {
              linkDir('L1_in', 'L1_out');
              linkDir('L2_in', 'L2_out');
              linkDir('L3_in', 'L3_out');
              linkDir('N_in', 'N_out');
            } else if (mod.poles < 3) {
              linkDir('L_in', 'L_out');
            }
            break;
          }
          case 'rcd': {
            const isGroupRcd = (mod.rcdLeakageMa ?? 30) < 100;
            const zone = isGroupRcd ? mod.id : undefined;
            const sZone = !isGroupRcd ? mod.id : undefined;
            const nTag = isGroupRcd ? `N_rcd:${mod.id}` : `N_sRcd:${mod.id}`;
            if (mod.poles <= 2) {
              linkDir('L_in', 'L_out', zone, undefined, sZone);
            } else {
              linkDir('L1_in', 'L1_out', zone, undefined, sZone);
              linkDir('L2_in', 'L2_out', zone, undefined, sZone);
              linkDir('L3_in', 'L3_out', zone, undefined, sZone);
            }
            const nIn = getState(mod.id, 'N_in');
            if (nIn.neutrals.size > 0) {
              if (mergeState(getState(mod.id, 'N_out'), nIn, { onlyNeutral: nTag })) changed = true;
            }
            break;
          }
          case 'rcbo': {
            const zone = mod.id;
            if (mod.poles <= 2) {
              linkDir('L_in', 'L_out', zone);
            } else {
              linkDir('L1_in', 'L1_out', zone);
              linkDir('L2_in', 'L2_out', zone);
              linkDir('L3_in', 'L3_out', zone);
            }
            const nIn = getState(mod.id, 'N_in');
            if (nIn.neutrals.size > 0) {
              if (mergeState(getState(mod.id, 'N_out'), nIn, { onlyNeutral: `N_rcd:${mod.id}` })) changed = true;
            }
            break;
          }
          case 'dc_psu': {
            const hasL = getState(mod.id, 'L_in').phases.size > 0;
            const hasN = getState(mod.id, 'N_in').neutrals.size > 0;
            if (hasL && hasN) {
              const dp = getState(mod.id, 'DC_plus');
              const dm = getState(mod.id, 'DC_minus');
              if (!dp.dcPos) { dp.dcPos = true; changed = true; }
              if (!dm.dcNeg) { dm.dcNeg = true; changed = true; }
            }
            break;
          }
          case 'spd':
            break;
        }
      }

      if (!changed) break;
    }

    return { states, getState, overvoltageModules, coilOffModules };
  };

  // --- PASS 1: Fault & Trip Discovery ---
  const pass1 = runPass(new Set());
  const trippedShortIds = new Set<string>();
  const trippedRcdIds = new Set<string>();
  const trippedRcdReasons = new Map<string, string>();
  const modMap = new Map(shield.modules.map((m) => [m.id, m]));

  const isShortState = (st: PotentialState) =>
    st.phases.size >= 2 || (st.phases.size > 0 && (st.neutrals.size > 0 || st.pe));

  // 1a. Short-circuit detection
  const shortKeys: string[] = [];
  for (const [key, st] of pass1.states.entries()) {
    const [nodeId, termId] = key.split('::');
    const touched = wiresTouching(key);
    if (touched.length === 0) continue;
    const isShortPhase = st.phases.size >= 2;
    const isShortLN = st.phases.size > 0 && st.neutrals.size > 0;
    const isShortLPE = st.phases.size > 0 && st.pe;
    if (isShortPhase || isShortLN || isShortLPE) {
      shortKeys.push(key);
      for (const wid of touched) faultWireIds.add(wid);
      const label = getNodeDisplayLabel(shield, nodeId);
      const kindStr = isShortPhase
        ? `межфазное (${Array.from(st.phases).sort().join(' ↔ ')})`
        : isShortLN
          ? 'L ↔ N'
          : 'L ↔ PE';
      events.push({
        id: `sim-short-${key}`,
        severity: 'danger',
        title: `Короткое замыкание ${kindStr} на «${label}»`,
        detail: `Клемма ${termId} под КЗ — автоматы питания отключены.`,
        moduleId: nodeId.startsWith('sys:') ? undefined : nodeId,
        wireIds: touched,
      });
    }
  }
  if (shortKeys.length > 0) {
    for (const mod of shield.modules) {
      if ((mod.kind === 'mcb' || mod.kind === 'rcbo') && mod.enabled !== false) {
        const terms = getModuleTerminals(mod);
        const topShort = terms
          .filter((t) => t.role === 'phase' && t.side === 'top')
          .some((t) => isShortState(pass1.getState(mod.id, t.id)));
        const botShort = terms
          .filter((t) => t.role === 'phase' && t.side === 'bottom')
          .some((t) => isShortState(pass1.getState(mod.id, t.id)));
        if (botShort && !topShort) {
          trippedShortIds.add(mod.id);
        }
      }
    }
  }

  // 1b. RCD / RCBO differential trip detection (group + selective; electronic RCD cannot trip without N)
  const activeRcds = shield.modules.filter(
    (m) => (m.kind === 'rcd' || m.kind === 'rcbo') && m.enabled !== false,
  );
  for (const rcd of activeRcds) {
    if (rcd.rcdMechanism === 'electronic' && pass1.getState(rcd.id, 'N_in').neutrals.size === 0) {
      continue;
    }
    const isSelective = rcd.kind === 'rcd' && (rcd.rcdLeakageMa ?? 30) >= 100;
    const nTag = isSelective ? `N_sRcd:${rcd.id}` : `N_rcd:${rcd.id}`;
    const nOut = pass1.getState(rcd.id, 'N_out');
    if (!nOut.neutrals.has(nTag)) continue;

    for (const [key, st] of pass1.states.entries()) {
      if (!st.neutrals.has(nTag)) continue;
      const [nodeId] = key.split('::');
      const otherSamePrefix = Array.from(st.neutrals).filter(
        (n) => (isSelective ? n.startsWith('N_sRcd:') : n.startsWith('N_rcd:')) && n !== nTag,
      );
      const hasConflict =
        st.neutrals.has('N_main') ||
        otherSamePrefix.length > 0 ||
        (!isSelective && Array.from(st.neutrals).some((n) => n.startsWith('N_sRcd:'))) ||
        st.pe;
      if (hasConflict) {
        const touched = wiresTouching(key);
        touched.forEach((wid) => faultWireIds.add(wid));
        const reason = st.pe
          ? `утечка N ↔ PE на «${getNodeDisplayLabel(shield, nodeId)}»`
          : st.neutrals.has('N_main')
            ? `обход нуля (${isSelective ? 'N_sRcd' : 'N_rcd'} ↔ N_main) на «${getNodeDisplayLabel(shield, nodeId)}»`
            : `объединение нулей разных УЗО на «${getNodeDisplayLabel(shield, nodeId)}»`;
        if (!trippedRcdIds.has(rcd.id)) {
          trippedRcdIds.add(rcd.id);
          trippedRcdReasons.set(rcd.id, reason);
          events.push({
            id: `sim-rcd-trip-${rcd.id}`,
            severity: 'danger',
            title: `Сработало УЗО «${rcd.label}»`,
            detail: `Причина: ${reason}.`,
            moduleId: rcd.id,
            wireIds: touched,
          });
        }
      }
    }
  }

  // 1c. Paired consumer RCD zone mismatch (2P/4P MCB, contactor coil, smart relay, DC PSU)
  for (const mod of shield.modules) {
    if (mod.enabled === false) continue;
    const pairs: [string, string][] = [];
    if (mod.kind === 'mcb' && mod.poles === 2) {
      pairs.push(['L_in', 'N_in']);
    } else if (mod.kind === 'mcb' && mod.poles === 4) {
      pairs.push(['L1_in', 'N_in'], ['L2_in', 'N_in'], ['L3_in', 'N_in']);
    }
    if (mod.kind === 'contactor') pairs.push(['A1', 'A2']);
    if (mod.kind === 'smart_relay') pairs.push(['L_in', 'N']);
    if (mod.kind === 'dc_psu') pairs.push(['L_in', 'N_in']);

    for (const [lt, nt] of pairs) {
      const ls = pass1.getState(mod.id, lt);
      const ns = pass1.getState(mod.id, nt);
      if (ls.phases.size === 0 || ns.neutrals.size === 0) continue;

      const mismatchWires = [...wiresTouching(`${mod.id}::${lt}`), ...wiresTouching(`${mod.id}::${nt}`)];

      for (const zoneId of ls.rcdZones) {
        const zMod = modMap.get(zoneId);
        if (zMod?.rcdMechanism === 'electronic' && pass1.getState(zoneId, 'N_in').neutrals.size === 0) continue;
        if (!ns.neutrals.has(`N_rcd:${zoneId}`)) {
          mismatchWires.forEach((wid) => faultWireIds.add(wid));
          if (!trippedRcdIds.has(zoneId)) {
            trippedRcdIds.add(zoneId);
            const reason = `у «${mod.label}» фаза от этого УЗО, а ноль взят мимо него`;
            trippedRcdReasons.set(zoneId, reason);
            events.push({
              id: `sim-rcd-mismatch-${zoneId}-${mod.id}`,
              severity: 'danger',
              title: `Сработало УЗО «${zMod?.label ?? zoneId}»`,
              detail: `Дисбаланс тока: ${reason}.`,
              moduleId: zoneId,
              wireIds: mismatchWires,
            });
          }
        }
      }

      for (const nTag of ns.neutrals) {
        if (!nTag.startsWith('N_rcd:')) continue;
        const zoneId = nTag.slice('N_rcd:'.length);
        const zMod = modMap.get(zoneId);
        if (zMod?.rcdMechanism === 'electronic' && pass1.getState(zoneId, 'N_in').neutrals.size === 0) continue;
        if (!ls.rcdZones.has(zoneId)) {
          mismatchWires.forEach((wid) => faultWireIds.add(wid));
          if (!trippedRcdIds.has(zoneId)) {
            trippedRcdIds.add(zoneId);
            const reason = `у «${mod.label}» ноль взят от этого УЗО, а фаза мимо него`;
            trippedRcdReasons.set(zoneId, reason);
            events.push({
              id: `sim-rcd-nmismatch-${zoneId}-${mod.id}`,
              severity: 'danger',
              title: `Сработало УЗО «${zMod?.label ?? zoneId}»`,
              detail: `Дисбаланс тока: ${reason}.`,
              moduleId: zoneId,
              wireIds: mismatchWires,
            });
          }
        }
      }
    }
  }

  // 1d. Simulated 30 mA earth-leakage test (only energized bottom output terminals, only <=30 mA RCD/RCBO trip!)
  if (leakTestModuleId) {
    const targetMod = modMap.get(leakTestModuleId);
    if (targetMod) {
      const terms = getModuleTerminals(targetMod);
      const zones = new Set<string>();
      let isEnergized = false;
      for (const t of terms) {
        if (t.role !== 'phase' || t.side !== 'bottom') continue;
        const st = pass1.getState(targetMod.id, t.id);
        if (st.phases.size > 0) {
          isEnergized = true;
          st.rcdZones.forEach((z) => zones.add(z));
        }
      }
      if ((targetMod.kind === 'rcd' || targetMod.kind === 'rcbo') && targetMod.enabled !== false && isEnergized) {
        zones.add(targetMod.id);
      }

      if (!isEnergized) {
        events.push({
          id: `sim-leak-off-${targetMod.id}`,
          severity: 'info',
          title: `Тест утечки 30 мА на «${targetMod.label}»`,
          detail: 'Линия сейчас обесточена — включите питание и повторите тест.',
          moduleId: targetMod.id,
        });
      } else {
        const candidateIds = Array.from(zones).filter((id) => {
          const m = modMap.get(id);
          if (!m || m.enabled === false || trippedRcdIds.has(id)) return false;
          if ((m.rcdLeakageMa ?? 30) > 30) return false;
          if (m.rcdMechanism === 'electronic' && pass1.getState(id, 'N_in').neutrals.size === 0) return false;
          return true;
        });
        const bestRcdId = candidateIds[0];
        if (bestRcdId) {
          const rcdMod = modMap.get(bestRcdId)!;
          trippedRcdIds.add(bestRcdId);
          trippedRcdReasons.set(bestRcdId, `тестовая утечка 30 мА на «${targetMod.label}»`);
          events.push({
            id: `sim-leak-ok-${bestRcdId}`,
            severity: 'ok',
            title: `Тест утечки 30 мА: УЗО «${rcdMod.label}» сработало!`,
            detail: `УЗО мгновенно отключило линию «${targetMod.label}» — дифзащита работает штатно.`,
            moduleId: bestRcdId,
          });
        } else if (Array.from(zones).some((id) => trippedRcdIds.has(id))) {
          // Already tripped by upstream fault
        } else {
          events.push({
            id: `sim-leak-danger-${targetMod.id}`,
            severity: 'danger',
            title: `ОПАСНО: утечка 30 мА на «${targetMod.label}» без УЗО ≤30 мА!`,
            detail: 'Линия под напряжением, но не защищена исправным УЗО/дифавтоматом ≤30 мА (противопожарные 100/300 мА и автоматы не сработают)!',
            moduleId: targetMod.id,
          });
        }
      }
    }
  }

  // --- PASS 2: Post-Trip Steady State ---
  const openInPass2 = new Set([...trippedShortIds, ...trippedRcdIds]);
  const finalPass = openInPass2.size > 0 ? runPass(openInPass2) : pass1;

  // Record overvoltage events from pass1/finalPass
  const reportedOver = new Set<string>();
  for (const [modId, v] of finalPass.overvoltageModules.entries()) {
    if (reportedOver.has(modId)) continue;
    reportedOver.add(modId);
    const mod = modMap.get(modId);
    if (mod) {
      events.push({
        id: `sim-ov-${modId}`,
        severity: 'warn',
        title: `Сработало РН «${mod.label}»: напряжение ${v} В`,
        detail: 'Вышло за безопасный диапазон 190–255 В — нагрузка по этой фазе отключена.',
        moduleId: modId,
      });
    }
  }

  // Energized terminals & wires
  for (const [key, st] of finalPass.states.entries()) {
    if (st.phases.size > 0 || st.dcPos) {
      energizedTerminals.add(key);
    }
  }
  for (const w of wires) {
    const a = finalPass.getState(w.from.nodeId, w.from.terminalId);
    const b = finalPass.getState(w.to.nodeId, w.to.terminalId);
    if (a.phases.size > 0 || b.phases.size > 0 || a.dcPos || b.dcPos) {
      energizedWireIds.add(w.id);
    } else if (a.neutrals.size > 0 || b.neutrals.size > 0 || a.dcNeg || b.dcNeg) {
      neutralLiveWireIds.add(w.id);
    }
  }

  // Per-module live status & active demand calculation
  let activeDemandKw = 0;
  let poweredCount = 0;

  for (const mod of shield.modules) {
    const terms = getModuleTerminals(mod);
    const phaseInTerms = terms.filter((t) => t.role === 'phase' && t.side === 'top');
    const phaseOutTerms = terms.filter((t) => t.role === 'phase' && t.side === 'bottom');
    const nInTerms = terms.filter((t) => t.role === 'neutral' && t.side === 'top');

    const livePhaseSet = new Set<'L1' | 'L2' | 'L3'>();
    for (const t of phaseInTerms) {
      finalPass.getState(mod.id, t.id).phases.forEach((p) => livePhaseSet.add(p));
    }
    const isDcMcb = mod.kind === 'mcb' && (mod.supplyVoltage === 12 || mod.supplyVoltage === 24);
    const hasDcIn = isDcMcb && finalPass.getState(mod.id, 'L_in').dcPos;
    const hasPhase = livePhaseSet.size > 0 || hasDcIn;
    const hasNeutral = nInTerms.some((t) => finalPass.getState(mod.id, t.id).neutrals.size > 0);
    const livePhases = Array.from(livePhaseSet).sort();

    let status: ModuleLiveStatus;
    let voltageDisplay = '0V';
    let reason: string | undefined;

    if (mod.kind === 'cross_module' && mod.crossMode === 'neutrals') {
      status = hasNeutral ? 'powered' : 'passive';
      voltageDisplay = '4×N';
    } else if (mod.kind === 'cross_module' || mod.kind === 'terminals') {
      status = hasPhase ? 'powered' : 'passive';
      voltageDisplay = hasPhase ? (livePhases.length > 1 ? '400V' : `${phaseVoltages[livePhases[0] ?? 'L1']}V`) : '0V';
    } else if (trippedShortIds.has(mod.id)) {
      status = 'tripped_short';
      voltageDisplay = 'TRIP!';
      reason = 'Сработала защита от короткого замыкания';
    } else if (trippedRcdIds.has(mod.id)) {
      status = 'tripped_rcd';
      voltageDisplay = 'TRIP!';
      reason = trippedRcdReasons.get(mod.id) ?? 'Сработала дифференциальная защита УЗО';
    } else if (mod.enabled === false) {
      status = 'off_manual';
      voltageDisplay = 'OFF';
      reason = 'Тумблер выключен вручную';
    } else if (finalPass.overvoltageModules.has(mod.id)) {
      status = 'overvoltage_trip';
      voltageDisplay = `${finalPass.overvoltageModules.get(mod.id)}V!`;
      reason = 'Напряжение вне нормы 190–255 В';
    } else if (mod.kind === 'contactor' && finalPass.coilOffModules.has(mod.id)) {
      status = 'coil_off';
      voltageDisplay = '0V';
      reason = 'Катушка A1/A2 обесточена или разорвана зона УЗО';
    } else if (mod.kind === 'dc_psu') {
      const dcLive = finalPass.getState(mod.id, 'DC_plus').dcPos;
      status = dcLive ? 'powered' : 'unpowered_upstream';
      voltageDisplay = dcLive ? `${mod.dcOutputVolts ?? 24}V` : '0V';
    } else if (mod.kind === 'spd') {
      status = hasPhase ? 'powered' : 'unpowered_upstream';
      voltageDisplay = hasPhase ? `${phaseVoltages[livePhases[0] ?? 'L1']}V` : '0V';
    } else if (hasPhase) {
      if (['voltage_relay', 'priority_relay', 'smart_relay', 'meter'].includes(mod.kind) && !hasNeutral) {
        status = 'unpowered_upstream';
        voltageDisplay = 'NO N';
        reason = 'Не подключён рабочий ноль N';
      } else {
        status = 'powered';
        if (hasDcIn) voltageDisplay = `${mod.supplyVoltage}V`;
        else if (livePhases.length >= 2) voltageDisplay = '400V';
        else voltageDisplay = `${phaseVoltages[livePhases[0] ?? 'L1']}V`;
      }
    } else {
      status = 'unpowered_upstream';
      voltageDisplay = '0V';
      reason = 'Нет питания сверху';
    }

    if (status === 'powered') {
      poweredCount++;
      if (mod.kind === 'mcb' || mod.kind === 'rcbo') {
        const outLive = isDcMcb
          ? finalPass.getState(mod.id, 'L_out').dcPos
          : phaseOutTerms.some((t) => finalPass.getState(mod.id, t.id).phases.size > 0);
        if (outLive && mod.powerKw) {
          activeDemandKw += mod.powerKw * (mod.demandFactor ?? 0.65);
        }
      }
    }

    moduleStates.set(mod.id, {
      status,
      hasPhase,
      hasNeutral,
      livePhases,
      voltageDisplay,
      reason,
    });
  }

  return {
    incomerOn,
    phaseVoltages,
    energizedWireIds,
    neutralLiveWireIds,
    faultWireIds,
    energizedTerminals,
    moduleStates,
    activeDemandKw: Number(activeDemandKw.toFixed(1)),
    poweredCount,
    trippedCount: trippedShortIds.size + trippedRcdIds.size + finalPass.overvoltageModules.size,
    events,
  };
}

