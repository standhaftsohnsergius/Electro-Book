import { describe, expect, it } from 'vitest';
import { SHIELD_PRESETS } from '../../data/shieldPresets';
import { isChallengeSolved, WIRING_CHALLENGES } from '../../data/wiringChallenges';
import { analyzeShield, getNeutralCrossSlots, isClass1Spd } from '../shieldEngine';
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
      { id: 'p1', from: { nodeId: SYS_INCOMER, terminalId: 'PEN' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'PEN', sectionMm2: 10 },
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
      { id: 'w1', from: { nodeId: SYS_INCOMER, terminalId: 'PEN' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'PEN', sectionMm2: 10 },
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
      { id: 'p1', from: { nodeId: SYS_INCOMER, terminalId: 'PEN' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'PEN', sectionMm2: 10 },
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
        { id: 'ok1', from: { nodeId: SYS_INCOMER, terminalId: 'PEN' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'PEN', sectionMm2: 10 },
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

describe('4-block GOST/PUE overhaul regressions', () => {
  it('supports TN-S preset cleanly and catches N-PE re-bond faults', () => {
    const apt = SHIELD_PRESETS.find((p) => p.id === 'preset-apt-1f-40a')!;
    expect(apt.earthing).toBe('TN-S');
    const wires = generateAutoWiring(apt);
    const wired = withWires(apt, wires);
    const val = validateWiring(wired);
    expect(val.errorCount).toBe(0);
    expect(val.warningCount).toBe(0);
    expect(simulateLiveWiring(wired).trippedCount).toBe(0);

    const rebonded = withWires(wired, [
      ...wires,
      { id: 'bad-tns-rebond', from: { nodeId: SYS_N_MAIN, terminalId: 'N' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'N', sectionMm2: 6 },
    ]);
    expect(validateWiring(rebonded).findings.some((f) => f.id.startsWith('wire-n-pe-fault-'))).toBe(true);
  });

  it('enforces PEN >= 10 mm² and forbids switching PEN through load_switch', () => {
    const s: ShieldConfig = {
      id: 'pen-test',
      name: 'PEN test',
      description: '',
      phases: 3,
      earthing: 'TN-C-S',
      incomerRating: 25,
      incomerCurve: 'C',
      railCount: 1,
      modulesPerRail: 12,
      modules: [
        { id: 'sw', kind: 'load_switch', railIndex: 0, label: 'ВН 63А', phase: '3P', poles: 4, modules: 4, ratedCurrent: 63 },
      ],
      wires: [
        { id: 'pen-thin', from: { nodeId: SYS_INCOMER, terminalId: 'PEN' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'PEN', sectionMm2: 6 },
        { id: 'pen-sw', from: { nodeId: SYS_INCOMER, terminalId: 'PEN' }, to: { nodeId: 'sw', terminalId: 'N_in' }, conductor: 'PEN', sectionMm2: 10 },
      ],
    };
    const res = validateWiring(s);
    expect(res.findings.some((f) => f.id === 'wire-pen-undersized-pen-thin')).toBe(true);
    expect(res.findings.some((f) => f.id === 'wire-pen-switched-sw')).toBe(true);
  });

  it('distinguishes Class I/I+II SPD from Class II SPD, wires pole SPD before selective RCD, and flags SPD after RCD', () => {
    expect(isClass1Spd('УЗИП класс I+II')).toBe(true);
    expect(isClass1Spd('УЗИП T1+T2')).toBe(true);
    expect(isClass1Spd('УЗИП B+C')).toBe(true);
    expect(isClass1Spd('УЗИП класс II')).toBe(false);
    expect(isClass1Spd('УЗИП II')).toBe(false);
    expect(isClass1Spd('УЗИП T2')).toBe(false);

    const pole = SHIELD_PRESETS.find((p) => p.id === 'preset-pole-3f-15kw')!;
    const poleWires = generateAutoWiring(pole);
    const poleWired = withWires(pole, poleWires);
    const poleVal = validateWiring(poleWired);
    expect(poleVal.errorCount).toBe(0);
    expect(poleVal.warningCount).toBe(0);
    const spdPeWire = poleWires.find((w) => w.conductor === 'PE' && (w.from.nodeId.includes('spd') || w.to.nodeId.includes('spd')));
    expect(spdPeWire?.sectionMm2).toBeGreaterThanOrEqual(16);

    const class2Shield: ShieldConfig = {
      id: 'spd-t2-test',
      name: 'SPD II test',
      description: '',
      phases: 1,
      earthing: 'TN-C-S',
      incomerRating: 25,
      incomerCurve: 'C',
      railCount: 1,
      modulesPerRail: 12,
      modules: [
        { id: 'sw', kind: 'load_switch', railIndex: 0, label: 'ВН 40А', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40 },
        { id: 'spd2', kind: 'spd', railIndex: 0, label: 'УЗИП II', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40 },
        { id: 'rcd', kind: 'rcd', railIndex: 0, label: 'УЗО 40А', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A', rcdLeakageMa: 30 },
      ],
    };
    const c2Wires = generateAutoWiring(class2Shield);
    const c2Pe = c2Wires.find((w) => w.conductor === 'PE' && (w.from.nodeId === 'spd2' || w.to.nodeId === 'spd2'));
    expect(c2Pe?.sectionMm2).toBe(6);

    // Wiring SPD downstream of RCD triggers wire-spd-after-rcd error
    const spdAfterRcd: ShieldConfig = {
      ...class2Shield,
      wires: [
        { id: 'p1', from: { nodeId: SYS_INCOMER, terminalId: 'PEN' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'PEN', sectionMm2: 10 },
        { id: 'p2', from: { nodeId: SYS_PE, terminalId: 'PE' }, to: { nodeId: SYS_N_MAIN, terminalId: 'N' }, conductor: 'N', sectionMm2: 6 },
        { id: 'l1', from: { nodeId: SYS_INCOMER, terminalId: 'L1' }, to: { nodeId: 'sw', terminalId: 'L1_in' }, conductor: 'L1', sectionMm2: 6 },
        { id: 'l2', from: { nodeId: 'sw', terminalId: 'L1_out' }, to: { nodeId: 'rcd', terminalId: 'L_in' }, conductor: 'L1', sectionMm2: 6 },
        { id: 'n1', from: { nodeId: SYS_N_MAIN, terminalId: 'N' }, to: { nodeId: 'rcd', terminalId: 'N_in' }, conductor: 'N', sectionMm2: 6 },
        { id: 'badL', from: { nodeId: 'rcd', terminalId: 'L_out' }, to: { nodeId: 'spd2', terminalId: 'L' }, conductor: 'L1', sectionMm2: 6 },
        { id: 'badN', from: { nodeId: rcdNBusId('rcd'), terminalId: 'N' }, to: { nodeId: 'spd2', terminalId: 'N' }, conductor: 'N', sectionMm2: 6 },
        { id: 'badPE', from: { nodeId: 'spd2', terminalId: 'PE' }, to: { nodeId: SYS_PE, terminalId: 'PE' }, conductor: 'PE', sectionMm2: 6 },
      ],
    };
    expect(validateWiring(spdAfterRcd).findings.some((f) => f.id.startsWith('wire-spd-after-rcd-'))).toBe(true);
  });

  it('isolates selective RCD neutral zone (N_sRcd:) in validateWiring and simulateLiveWiring', () => {
    const s: ShieldConfig = {
      id: 'sel-rcd-test',
      name: 'Selective RCD test',
      description: '',
      phases: 1,
      earthing: 'TT',
      incomerRating: 32,
      incomerCurve: 'C',
      railCount: 1,
      modulesPerRail: 12,
      modules: [
        { id: 'sw', kind: 'load_switch', railIndex: 0, label: 'ВН 40А', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40 },
        { id: 'sRcd', kind: 'rcd', railIndex: 0, label: 'УЗО S 100мА', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A-S', rcdLeakageMa: 100 },
        { id: 'gRcd', kind: 'rcd', railIndex: 0, label: 'УЗО 30мА', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A', rcdLeakageMa: 30 },
        { id: 'm1', kind: 'mcb', railIndex: 0, label: 'Розетки', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', parentRcdId: 'gRcd' },
      ],
    };
    const goodWires = generateAutoWiring(s);
    const badWires: ShieldWire[] = [
      ...goodWires,
      { id: 'bypass-s', from: { nodeId: 'sRcd', terminalId: 'N_out' }, to: { nodeId: SYS_INCOMER, terminalId: 'N' }, conductor: 'N', sectionMm2: 6 },
    ];
    const sim = simulateLiveWiring(withWires(s, badWires));
    expect(sim.moduleStates.get('sRcd')?.status).toBe('tripped_rcd');
  });

  it('prevents trivial exploits in Challenge #2 (delete N) and Challenge #5 (comb thin wire)', () => {
    const ch2 = WIRING_CHALLENGES.find((c) => c.id === 'ch-2-2p-n-bypass')!;
    const s2 = ch2.buildShield();
    const s2NoN = withWires(
      s2,
      (s2.wires ?? []).filter((w) => w.conductor !== 'N'),
    );
    expect(isChallengeSolved(s2NoN, validateWiring(s2NoN), simulateLiveWiring(s2NoN))).toBe(false);

    const ch5 = WIRING_CHALLENGES.find((c) => c.id === 'ch-5-spd-thin')!;
    const s5 = ch5.buildShield();
    const s5Comb = withWires(
      s5,
      (s5.wires ?? []).map((w) => (w.conductor === 'PE' ? { ...w, style: 'comb' as const, sectionMm2: 1.5 } : w)),
    );
    expect(validateWiring(s5Comb).errorCount).toBeGreaterThan(0);
    expect(isChallengeSolved(s5Comb, validateWiring(s5Comb), simulateLiveWiring(s5Comb))).toBe(false);
  });

  it('scopes 30 mA leak test, suppresses overvoltage_trip when VR lacks N, and auto-wires DC PSU + 24V MCB', () => {
    const s: ShieldConfig = {
      id: 'sim-edge-test',
      name: 'Sim edge test',
      description: '',
      phases: 1,
      earthing: 'TN-S',
      incomerRating: 40,
      incomerCurve: 'C',
      railCount: 1,
      modulesPerRail: 18,
      modules: [
        { id: 'sw', kind: 'load_switch', railIndex: 0, label: 'ВН 40А', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40 },
        { id: 'vr', kind: 'voltage_relay', railIndex: 0, label: 'РН 63А', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 63 },
        { id: 'fire', kind: 'rcbo', railIndex: 0, label: 'АВДТ 300мА', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 25, curve: 'C', rcdType: 'A-S', rcdLeakageMa: 300 },
        { id: 'rcd', kind: 'rcd', railIndex: 0, label: 'УЗО 30мА', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A', rcdLeakageMa: 30 },
        { id: 'mOff', kind: 'mcb', railIndex: 0, label: 'Выключенный', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', parentRcdId: 'rcd', enabled: false },
        { id: 'psu', kind: 'dc_psu', railIndex: 0, label: 'БП 24В', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 6, dcOutputVolts: 24, dcOutputWatts: 100 },
        { id: 'dcMcb', kind: 'mcb', railIndex: 0, label: 'LED 24В', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 4, curve: 'B', supplyVoltage: 24 },
      ],
    };
    const wired = withWires(s, generateAutoWiring(s));
    expect(validateWiring(wired).errorCount).toBe(0);
    expect(simulateLiveWiring(wired).trippedCount).toBe(0);

    // 30 mA leak on OFF MCB does not trip RCD, and on 300 mA RCBO does not trip fire RCBO
    const leakOff = simulateLiveWiring(wired, { leakTestModuleId: 'mOff' });
    expect(leakOff.moduleStates.get('rcd')?.status).not.toBe('tripped_rcd');
    const leakFire = simulateLiveWiring(wired, { leakTestModuleId: 'fire' });
    expect(leakFire.moduleStates.get('fire')?.status).not.toBe('tripped_rcd');

    // Removing N from voltage_relay prevents false overvoltage_trip
    const vrNoN = withWires(
      wired,
      (wired.wires ?? []).filter(
        (w) => !(w.to.nodeId === 'vr' && w.to.terminalId === 'N') && !(w.from.nodeId === 'vr' && w.from.terminalId === 'N'),
      ),
    );
    const vrSim = simulateLiveWiring(vrNoN, { phaseVoltages: { L1: 275, L2: 230, L3: 230 } });
    expect(vrSim.moduleStates.get('vr')?.hasNeutral).toBe(false);
    expect(vrSim.moduleStates.get('vr')?.status).not.toBe('overvoltage_trip');
  });

  it('audits fire-only RCD outgoing AC MCB, A-S on 30 mA, underrated 3P VR, dc_psu voltage mismatch, and 3P SPD in TT', () => {
    const s: ShieldConfig = {
      id: 'audit-4block',
      name: 'Audit 4-block',
      description: '',
      phases: 3,
      earthing: 'TT',
      incomerRating: 40,
      incomerCurve: 'C',
      railCount: 1,
      modulesPerRail: 24,
      modules: [
        { id: 'vr3', kind: 'voltage_relay', railIndex: 0, label: 'РН-3Ф 25А', phase: '3P', poles: 3, modules: 3, ratedCurrent: 25 },
        { id: 'spd3', kind: 'spd', railIndex: 0, label: 'УЗИП 3P II', phase: '3P', poles: 3, modules: 3, ratedCurrent: 40 },
        { id: 'fire', kind: 'rcd', railIndex: 0, label: 'Пожарное 300мА', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A-S', rcdLeakageMa: 300 },
        { id: 'mFire', kind: 'mcb', railIndex: 0, label: 'Розетки под пожарным', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', cableSection: 2.5, parentRcdId: 'fire' },
        { id: 'sel30', kind: 'rcd', railIndex: 0, label: 'Селект 30мА', phase: 'L2', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A-S', rcdLeakageMa: 30 },
        { id: 'psu12', kind: 'dc_psu', railIndex: 0, label: 'БП 12В', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 6, dcOutputVolts: 12, dcOutputWatts: 60 },
        { id: 'dc24', kind: 'mcb', railIndex: 0, label: 'Ветка 24В', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 4, curve: 'B', supplyVoltage: 24, cableSection: 1.5 },
      ],
    };
    const res = analyzeShield(s);
    const ids = res.findings.map((f) => f.id);
    expect(ids).toContain('rcd-fire-only-mFire');
    expect(ids).toContain('rcd-selective-30ma-sel30');
    expect(ids).toContain('vr-underrated-vr3');
    expect(ids).toContain('dc-volt-mismatch-dc24');
    expect(ids).toContain('spd-tt-3p-spd3');
  });

  it('round-trips earthing TN-S, cableSection: 0, and explicit demandFactor: 0.65 through share codec', () => {
    const src: ShieldConfig = {
      id: 'codec-test',
      name: 'Codec TN-S',
      description: '',
      phases: 1,
      earthing: 'TN-S',
      incomerRating: 40,
      incomerCurve: 'C',
      railCount: 1,
      modulesPerRail: 12,
      modules: [
        { id: 'm0', kind: 'mcb', railIndex: 0, label: 'Ввод без кабеля', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', cableSection: 0, powerKw: 2, demandFactor: 0.65 },
      ],
    };
    const enc = encodeShieldToShareParam(src, false);
    const dec = decodeShieldFromShareParam(enc);
    expect(dec.ok).toBe(true);
    if (dec.ok) {
      expect(dec.shield.earthing).toBe('TN-S');
      expect(dec.shield.modules[0].cableSection).toBe(0);
      expect(dec.shield.modules[0].demandFactor).toBe(0.65);
    }
  });
});


