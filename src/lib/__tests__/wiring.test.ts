import { describe, expect, it } from 'vitest';
import { SHIELD_PRESETS } from '../../data/shieldPresets';
import { isChallengeSolved, WIRING_CHALLENGES } from '../../data/wiringChallenges';
import { analyzeShield, getNeutralCrossSlots } from '../shieldEngine';
import { decodeShieldFromShareParam, encodeShieldToShareParam, validateAndNormalizeShield } from '../shieldStorage';
import {
  generateAutoWiring,
  getSystemBuses,
  rcdNBusId,
  simulateLiveWiring,
  SYS_INCOMER,
  SYS_N_MAIN,
  SYS_PE,
  validateWiring,
} from '../wiringEngine';
import type { ShieldConfig, ShieldWire } from '../../types/electrical';

function withWires(shield: ShieldConfig, wires: ShieldWire[]): ShieldConfig {
  return { ...shield, wires };
}

describe('wiringEngine auto-wiring', () => {
  it('generates zero-error wiring for all 4 non-empty built-in presets', () => {
    const nonEmpty = SHIELD_PRESETS.filter((p) => p.modules.length > 0);
    expect(nonEmpty.length).toBeGreaterThanOrEqual(4);

    for (const preset of nonEmpty) {
      const wires = generateAutoWiring(preset);
      expect(wires.length, `Expected auto-wires for ${preset.id}`).toBeGreaterThan(0);
      const res = validateWiring(withWires(preset, wires));
      const errors = res.findings.filter((f) => f.severity === 'error');
      expect(
        res.errorCount,
        `Preset ${preset.id} had wiring errors: ${errors.map((e) => `${e.id}: ${e.title}`).join('; ')}`,
      ).toBe(0);
      const warns = res.findings.filter((f) => f.severity === 'warning');
      expect(
        res.warningCount,
        `Preset ${preset.id} had wiring warnings: ${warns.map((w) => `${w.id}: ${w.title}`).join('; ')}`,
      ).toBe(0);
    }
  });

  it('never marks load_switch as tripped_short and detects reverse RCD zone mismatch', () => {
    const shorted: ShieldConfig = {
      id: 'sw-short',
      name: 'SW short',
      description: '',
      phases: 1,
      earthing: 'TN-C-S',
      incomerRating: 40,
      incomerCurve: 'C',
      railCount: 1,
      modulesPerRail: 12,
      modules: [
        { id: 'sw', kind: 'load_switch', railIndex: 0, label: 'ВН', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 63, enabled: true },
        { id: 'rcd1', kind: 'rcd', railIndex: 0, label: 'УЗО 1', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A', rcdLeakageMa: 30, enabled: true },
        { id: 'mcb2p', kind: 'mcb', railIndex: 0, label: '2P', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 16, curve: 'B', parentRcdId: 'rcd1', enabled: true },
      ],
      wires: [
        { id: 'w1', from: { nodeId: SYS_INCOMER, terminalId: 'L1' }, to: { nodeId: 'sw', terminalId: 'L1_in' }, conductor: 'L1', sectionMm2: 10 },
        { id: 'w2', from: { nodeId: SYS_INCOMER, terminalId: 'N' }, to: { nodeId: 'sw', terminalId: 'N_in' }, conductor: 'N', sectionMm2: 10 },
        { id: 'w3', from: { nodeId: 'sw', terminalId: 'L1_out' }, to: { nodeId: 'sw', terminalId: 'N_out' }, conductor: 'L1', sectionMm2: 10 },
      ],
    };
    const sim = simulateLiveWiring(shorted);
    expect(sim.moduleStates.get('sw')?.status).not.toBe('tripped_short');

    const revZone: ShieldConfig = {
      ...shorted,
      id: 'rev-zone',
      earthing: 'TT',
      wires: [
        { id: 'w1', from: { nodeId: SYS_INCOMER, terminalId: 'L1' }, to: { nodeId: 'sw', terminalId: 'L1_in' }, conductor: 'L1', sectionMm2: 10 },
        { id: 'w2', from: { nodeId: SYS_INCOMER, terminalId: 'N' }, to: { nodeId: 'sw', terminalId: 'N_in' }, conductor: 'N', sectionMm2: 10 },
        { id: 'w3', from: { nodeId: 'sw', terminalId: 'L1_out' }, to: { nodeId: 'rcd1', terminalId: 'L_in' }, conductor: 'L1', sectionMm2: 10 },
        { id: 'w4', from: { nodeId: 'sw', terminalId: 'N_out' }, to: { nodeId: 'rcd1', terminalId: 'N_in' }, conductor: 'N', sectionMm2: 10 },
        // Reverse mismatch: phase from BEFORE rcd1, neutral from AFTER rcd1
        { id: 'w5', from: { nodeId: 'sw', terminalId: 'L1_out' }, to: { nodeId: 'mcb2p', terminalId: 'L_in' }, conductor: 'L1', sectionMm2: 10 },
        { id: 'w6', from: { nodeId: 'rcd1', terminalId: 'N_out' }, to: { nodeId: 'mcb2p', terminalId: 'N_in' }, conductor: 'N', sectionMm2: 10 },
      ],
    };
    const val = validateWiring(revZone);
    expect(val.findings.some((f) => f.id.startsWith('wire-rcd-zone-nmismatch-mcb2p'))).toBe(true);
  });
});

describe('wiringEngine graph validator', () => {
  const base3p: ShieldConfig = {
    id: 'test-wire-3p',
    name: 'Test 3P Wiring',
    description: '',
    phases: 3,
    earthing: 'TN-C-S',
    incomerRating: 25,
    incomerCurve: 'C',
    railCount: 1,
    modulesPerRail: 18,
    modules: [
      { id: 'sw', kind: 'load_switch', railIndex: 0, label: 'ВН', phase: '3P', poles: 4, modules: 4, ratedCurrent: 63 },
      { id: 'rcd1', kind: 'rcd', railIndex: 0, label: 'УЗО 1', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A', rcdLeakageMa: 30 },
      { id: 'rcd2', kind: 'rcd', railIndex: 0, label: 'УЗО 2', phase: 'L2', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A', rcdLeakageMa: 30 },
      { id: 'mcb2p', kind: 'mcb', railIndex: 0, label: 'Улица 2P', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 16, curve: 'B', parentRcdId: 'rcd1' },
      { id: 'mcbA', kind: 'mcb', railIndex: 0, label: 'А', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', parentRcdId: 'rcd1' },
      { id: 'mcbB', kind: 'mcb', railIndex: 0, label: 'Б', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', parentRcdId: 'rcd1' },
      { id: 'mcbC', kind: 'mcb', railIndex: 0, label: 'В', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', parentRcdId: 'rcd1' },
    ],
  };

  it('detects L1-L2, L-N, and L-PE shorts', () => {
    const shorted = withWires(base3p, [
      { id: 'p1', from: { nodeId: SYS_INCOMER, terminalId: 'PEN' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'PEN', sectionMm2: 6 },
      { id: 'p2', from: { nodeId: SYS_PE, terminalId: 'PE' }, to: { nodeId: SYS_N_MAIN, terminalId: 'N' }, conductor: 'N', sectionMm2: 6 },
      { id: 'w1', from: { nodeId: SYS_INCOMER, terminalId: 'L1' }, to: { nodeId: SYS_INCOMER, terminalId: 'L2' }, conductor: 'L1', sectionMm2: 6 },
      { id: 'w2', from: { nodeId: SYS_INCOMER, terminalId: 'L3' }, to: { nodeId: SYS_N_MAIN, terminalId: 'N' }, conductor: 'L3', sectionMm2: 6 },
      { id: 'w3', from: { nodeId: SYS_INCOMER, terminalId: 'L3' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'PE', sectionMm2: 6 },
    ]);
    const res = validateWiring(shorted);
    const ids = res.findings.map((f) => f.id);
    expect(ids.some((id) => id.startsWith('wire-short-phase-'))).toBe(true);
    expect(ids.some((id) => id.startsWith('wire-short-ln-'))).toBe(true);
    expect(ids.some((id) => id.startsWith('wire-short-lpe-'))).toBe(true);
  });

  it('detects RCD neutral mixing, N_main bypass, and N-PE faults in both TT and TN-C-S', () => {
    const mixAndBypass = withWires(base3p, [
      { id: 'w1', from: { nodeId: SYS_INCOMER, terminalId: 'PEN' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'PEN', sectionMm2: 6 },
      { id: 'w2', from: { nodeId: SYS_PE, terminalId: 'PE' }, to: { nodeId: SYS_N_MAIN, terminalId: 'N' }, conductor: 'N', sectionMm2: 6 },
      { id: 'w3', from: { nodeId: rcdNBusId('rcd1'), terminalId: 'N' }, to: { nodeId: rcdNBusId('rcd2'), terminalId: 'N' }, conductor: 'N', sectionMm2: 6 },
      { id: 'w4', from: { nodeId: SYS_N_MAIN, terminalId: 'N' }, to: { nodeId: rcdNBusId('rcd1'), terminalId: 'N' }, conductor: 'N', sectionMm2: 6 },
      { id: 'w5', from: { nodeId: rcdNBusId('rcd2'), terminalId: 'N' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'N', sectionMm2: 6 },
    ]);
    const resTn = validateWiring(mixAndBypass);
    expect(resTn.findings.some((f) => f.id.startsWith('wire-rcd-n-mix-'))).toBe(true);
    expect(resTn.findings.some((f) => f.id.startsWith('wire-rcd-n-bypass-'))).toBe(true);
    expect(resTn.findings.some((f) => f.id.startsWith('wire-n-pe-fault-'))).toBe(true);

    const ttBridge: ShieldConfig = {
      ...base3p,
      earthing: 'TT',
      wires: [
        { id: 't1', from: { nodeId: SYS_INCOMER, terminalId: 'N' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'N', sectionMm2: 6 },
      ],
    };
    const resTt = validateWiring(ttBridge);
    expect(resTt.findings.some((f) => f.id.startsWith('wire-n-pe-fault-'))).toBe(true);
  });

  it('detects RCD zone mismatch on 2P MCB, overcrowded clamp, and undersized feeder jumper', () => {
    const faulty = withWires(base3p, [
      { id: 'p1', from: { nodeId: SYS_INCOMER, terminalId: 'PEN' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'PEN', sectionMm2: 6 },
      { id: 'p2', from: { nodeId: SYS_PE, terminalId: 'PE' }, to: { nodeId: SYS_N_MAIN, terminalId: 'N' }, conductor: 'N', sectionMm2: 6 },
      // Undersized 1.5 mm² feeder on 25A incomer
      { id: 'f1', from: { nodeId: SYS_INCOMER, terminalId: 'L1' }, to: { nodeId: 'sw', terminalId: 'L1_in' }, conductor: 'L1', sectionMm2: 1.5 },
      { id: 'f2', from: { nodeId: 'sw', terminalId: 'L1_out' }, to: { nodeId: 'rcd1', terminalId: 'L_in' }, conductor: 'L1', sectionMm2: 6 },
      { id: 'f3', from: { nodeId: SYS_N_MAIN, terminalId: 'N' }, to: { nodeId: 'rcd1', terminalId: 'N_in' }, conductor: 'N', sectionMm2: 6 },
      // 2P MCB phase from RCD1, neutral wrongly taken from N_main
      { id: 'z1', from: { nodeId: 'rcd1', terminalId: 'L_out' }, to: { nodeId: 'mcb2p', terminalId: 'L_in' }, conductor: 'L1', sectionMm2: 6 },
      { id: 'z2', from: { nodeId: SYS_N_MAIN, terminalId: 'N' }, to: { nodeId: 'mcb2p', terminalId: 'N_in' }, conductor: 'N', sectionMm2: 6 },
      // Overcrowd mcbA:L_in with 3 non-comb wires
      { id: 'o1', from: { nodeId: 'rcd1', terminalId: 'L_out' }, to: { nodeId: 'mcbA', terminalId: 'L_in' }, conductor: 'L1', sectionMm2: 6 },
      { id: 'o2', from: { nodeId: 'mcbA', terminalId: 'L_in' }, to: { nodeId: 'mcbB', terminalId: 'L_in' }, conductor: 'L1', sectionMm2: 6 },
      { id: 'o3', from: { nodeId: 'mcbA', terminalId: 'L_in' }, to: { nodeId: 'mcbC', terminalId: 'L_in' }, conductor: 'L1', sectionMm2: 6 },
    ]);
    const res = validateWiring(faulty);
    expect(res.findings.some((f) => f.id.startsWith('wire-undersized-f1'))).toBe(true);
    expect(res.findings.some((f) => f.id.startsWith('wire-rcd-zone-mismatch-mcb2p'))).toBe(true);
    expect(res.findings.some((f) => f.id.startsWith('wire-overcrowded-mcbA-L_in'))).toBe(true);
  });

  it('round-trips wires through share URL codec and prunes dangling wires on import', () => {
    const home = SHIELD_PRESETS.find((p) => p.id === 'preset-home-3f-15kw')!;
    const wired = withWires(home, generateAutoWiring(home));
    const encoded = encodeShieldToShareParam(wired, false);
    const decoded = decodeShieldFromShareParam(encoded);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.shield.wires?.length).toBe(wired.wires?.length);
      expect(validateWiring(decoded.shield).errorCount).toBe(0);
    }

    const withDangling = {
      ...home,
      wires: [
        { id: 'ok1', from: { nodeId: SYS_INCOMER, terminalId: 'PEN' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'PEN', sectionMm2: 6 },
        { id: 'bad1', from: { nodeId: 'missing-node', terminalId: 'L_in' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'L1', sectionMm2: 6 },
      ],
    };
    const norm = validateAndNormalizeShield(withDangling);
    expect(norm.ok).toBe(true);
    if (norm.ok) {
      expect(norm.shield.wires?.length).toBe(1);
      expect(norm.shield.wires?.[0].id).toBe('ok1');
    }
  });
});

describe('Stage 2 simulateLiveWiring', () => {
  it('simulates zero live trips on all 4 non-empty built-in presets when auto-wired', () => {
    const nonEmpty = SHIELD_PRESETS.filter((p) => p.modules.length > 0);
    for (const preset of nonEmpty) {
      const wired = withWires(preset, generateAutoWiring(preset));
      const sim = simulateLiveWiring(wired);
      expect(sim.trippedCount, `Unexpected live trip in ${preset.id}: ${sim.events.map((e) => e.title).join('; ')}`).toBe(0);
      expect(sim.poweredCount).toBeGreaterThan(0);
    }
  });

  it('drops master contactor coil when automation MCB is off while keeping 24/7 lines powered', () => {
    const home = SHIELD_PRESETS.find((p) => p.id === 'preset-home-3f-15kw')!;
    const wired = withWires(home, generateAutoWiring(home));
    const toggled: ShieldConfig = {
      ...wired,
      modules: wired.modules.map((m) => (m.id === 'h-mcb-auto' ? { ...m, enabled: false } : m)),
    };
    const sim = simulateLiveWiring(toggled);
    expect(sim.moduleStates.get('h-km-master')?.status).toBe('coil_off');
    expect(sim.moduleStates.get('h-rcd-l1')?.status).toBe('unpowered_upstream');
    expect(sim.moduleStates.get('h-rcbo-fridge')?.status).toBe('powered');
    expect(sim.moduleStates.get('h-mcb-net')?.status).toBe('powered');
  });

  it('trips voltage relay h-vr1 on L1 275V overvoltage while keeping L2/L3 powered', () => {
    const home = SHIELD_PRESETS.find((p) => p.id === 'preset-home-3f-15kw')!;
    const wired = withWires(home, generateAutoWiring(home));
    const sim = simulateLiveWiring(wired, { phaseVoltages: { L1: 275, L2: 230, L3: 232 } });
    expect(sim.moduleStates.get('h-vr1')?.status).toBe('overvoltage_trip');
    expect(sim.moduleStates.get('h-vr2')?.status).toBe('powered');
    expect(sim.moduleStates.get('h-vr3')?.status).toBe('powered');
    expect(sim.moduleStates.get('h-rcbo-fridge')?.status).toBe('unpowered_upstream');
  });

  it('trips upstream 30mA RCD on leakage test and warns on unprotected MCB', () => {
    const home = SHIELD_PRESETS.find((p) => p.id === 'preset-home-3f-15kw')!;
    const wired = withWires(home, generateAutoWiring(home));
    const protectedLeak = simulateLiveWiring(wired, { leakTestModuleId: 'h-mcb-l1-2' });
    expect(protectedLeak.moduleStates.get('h-rcd-l1')?.status).toBe('tripped_rcd');
    expect(protectedLeak.events.some((e) => e.id.startsWith('sim-leak-ok-'))).toBe(true);

    // Build an unprotected MCB directly from incomer
    const unprotected: ShieldConfig = {
      id: 'unprot',
      name: 'Unprot',
      description: '',
      phases: 1,
      earthing: 'TN-C-S',
      incomerRating: 25,
      incomerCurve: 'C',
      railCount: 1,
      modulesPerRail: 12,
      modules: [
        { id: 'u-mcb', kind: 'mcb', railIndex: 0, label: 'Без УЗО', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', enabled: true },
      ],
      wires: [
        { id: 'uw1', from: { nodeId: SYS_INCOMER, terminalId: 'L1' }, to: { nodeId: 'u-mcb', terminalId: 'L_in' }, conductor: 'L1', sectionMm2: 6 },
      ],
    };
    const badLeak = simulateLiveWiring(unprotected, { leakTestModuleId: 'u-mcb' });
    expect(badLeak.events.some((e) => e.id === 'sim-leak-danger-u-mcb')).toBe(true);
  });
});

describe('Stage 2 WIRING_CHALLENGES trainer', () => {
  it('starts every challenge unsolved and solves cleanly when auto-wired correctly', () => {
    expect(WIRING_CHALLENGES.length).toBe(6);
    for (const ch of WIRING_CHALLENGES) {
      const broken = ch.buildShield();
      const brokenVal = validateWiring(broken);
      const brokenSim = simulateLiveWiring(broken);
      expect(
        isChallengeSolved(broken, brokenVal, brokenSim),
        `Challenge ${ch.id} should NOT start solved`,
      ).toBe(false);

      const fixed = withWires(broken, generateAutoWiring(broken));
      const fixedVal = validateWiring(fixed);
      const fixedSim = simulateLiveWiring(fixed);
      expect(
        isChallengeSolved(fixed, fixedVal, fixedSim),
        `Challenge ${ch.id} failed to solve on auto-wire: err=${fixedVal.errorCount}, warn=${fixedVal.warningCount}, trip=${fixedSim.trippedCount} (${fixedVal.findings.map((f) => f.id).join(', ')})`,
      ).toBe(true);
    }
  });
});

describe('4xN neutral cross-module', () => {
  it('maps 4 group RCDs to N1..N4, hides top sys:n-rcd buses, auto-wires cleanly, detects N1-N2 mix, and audits hole capacity', () => {
    const home = SHIELD_PRESETS.find((p) => p.id === 'preset-home-3f-15kw')!;
    const crossN = {
      id: 'test-cm-n',
      kind: 'cross_module' as const,
      railIndex: 2,
      label: 'Кросс нулей 4×7',
      phase: 'N' as const,
      poles: 4 as const,
      modules: 4,
      ratedCurrent: 100,
      crossMode: 'neutrals' as const,
      crossHoles: 7 as const,
      enabled: true,
    };
    const withCross: ShieldConfig = { ...home, modules: [...home.modules, crossN] };

    // Slot mapping & hiding top enclosure RCD N-buses
    const slots = getNeutralCrossSlots(withCross);
    expect(slots.size).toBe(4);
    const buses = getSystemBuses(withCross);
    expect(buses.filter((b) => b.kind === 'n_rcd').length).toBe(0);
    expect(buses.some((b) => b.kind === 'n_main')).toBe(true);

    // Auto-wire cleanly with 0 errors and 0 warnings
    const wired = withWires(withCross, generateAutoWiring(withCross));
    const val = validateWiring(wired);
    expect(val.errorCount).toBe(0);
    expect(val.warningCount).toBe(0);

    // Live simulation powers 4xN cross-module & all devices
    const sim = simulateLiveWiring(wired);
    expect(sim.moduleStates.get('test-cm-n')?.status).toBe('powered');
    expect(sim.moduleStates.get('test-cm-n')?.voltageDisplay).toBe('4×N');
    expect(sim.trippedCount).toBe(0);

    // Manual short between N1_out and N2_out triggers RCD neutral mixing error & trips RCDs
    const shorted = withWires(wired, [
      ...(wired.wires ?? []),
      {
        id: 'bad-mix',
        from: { nodeId: 'test-cm-n', terminalId: 'N1_out' },
        to: { nodeId: 'test-cm-n', terminalId: 'N2_out' },
        conductor: 'N',
        sectionMm2: 6,
      },
    ]);
    const shortVal = validateWiring(shorted);
    expect(shortVal.errorCount).toBeGreaterThan(0);
    expect(shortVal.findings.some((f) => f.id.includes('mix'))).toBe(true);
    const shortSim = simulateLiveWiring(shorted);
    expect(shortSim.trippedCount).toBeGreaterThan(0);

    // Hole capacity audit: add 7 MCBs under h-rcd-l1 → 4×7 warns (8 > 7), 4×11 clears warning
    const extraMcbs = Array.from({ length: 5 }, (_, i) => ({
      id: `extra-l1-${i}`,
      kind: 'mcb' as const,
      railIndex: 1,
      label: `Доп. линия ${i + 1}`,
      phase: 'L1' as const,
      poles: 1 as const,
      modules: 1,
      ratedCurrent: 16,
      curve: 'B' as const,
      cableSection: 2.5,
      parentRcdId: 'h-rcd-l1',
      enabled: true,
    }));
    const overloaded7: ShieldConfig = { ...withCross, modules: [...withCross.modules, ...extraMcbs] };
    const audit7 = analyzeShield(overloaded7);
    expect(audit7.findings.some((f) => f.id.startsWith('cross-n-holes-test-cm-n-h-rcd-l1'))).toBe(true);

    const upgraded11: ShieldConfig = {
      ...overloaded7,
      modules: overloaded7.modules.map((m) => (m.id === 'test-cm-n' ? { ...m, crossHoles: 11 as const } : m)),
    };
    const audit11 = analyzeShield(upgraded11);
    expect(audit11.findings.some((f) => f.id.startsWith('cross-n-holes-test-cm-n-h-rcd-l1'))).toBe(false);
  });
});

