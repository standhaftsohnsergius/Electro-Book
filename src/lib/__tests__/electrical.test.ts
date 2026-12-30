import { describe, expect, it } from 'vitest';
import { estimateBomUnitPrice } from '../../data/enclosures';
import { SHIELD_PRESETS } from '../../data/shieldPresets';
import {
  calculateCableAndBreaker,
  checkWireDiameter,
  estimateEarthingByKettle,
  evaluateRcdProtection,
} from '../electricalCalc';
import { analyzeShield, generateBom } from '../shieldEngine';
import type { ShieldConfig } from '../../types/electrical';

describe('electricalCalc', () => {
  it('picks 2.5 mm² and 16A breaker for typical 3.5 kW 1-phase resistive socket line', () => {
    const res = calculateCableAndBreaker({
      powerKw: 3.5,
      phases: 1,
      material: 'cu',
      lengthM: 20,
      cosPhi: 1.0,
      maxDropPct: 5,
      mounting: 'concealed',
    });
    expect(res.recommendedBreakerA).toBe(16);
    expect(res.recommendedSection).toBe(2.5);
    expect(res.dropOk).toBe(true);
  });

  it('upsizes cable cross-section on long line to stay within 3% voltage drop', () => {
    const res = calculateCableAndBreaker({
      powerKw: 3.0,
      phases: 1,
      material: 'cu',
      lengthM: 70,
      cosPhi: 1.0,
      maxDropPct: 3,
      mounting: 'concealed',
    });
    expect(res.recommendedSection).toBeGreaterThan(2.5);
    expect(res.voltageDropPct).toBeLessThanOrEqual(3);
    expect(res.ampacityOk).toBe(true);

    const overloaded = calculateCableAndBreaker({
      powerKw: 20,
      phases: 1,
      material: 'al',
      lengthM: 15,
      cosPhi: 1.0,
      maxDropPct: 5,
      mounting: 'concealed',
    });
    expect(overloaded.ampacityOk).toBe(false);
  });

  it('detects undersized TU wire vs honest GOST wire using ГОСТ 22483-2021 R20 limits', () => {
    const honest = checkWireDiameter(1.78, 2.5);
    expect(honest.verdict).toBe('gost');
    expect(honest.maxSafeBreakerA).toBe(16);
    expect(honest.gostMaxR20OhmKm).toBe(7.41);
    expect(honest.estimatedR20OhmKm).toBeLessThanOrEqual(7.41);

    const borderline = checkWireDiameter(1.74, 2.5);
    expect(borderline.verdict).toBe('borderline');
    expect(borderline.estimatedR20OhmKm).toBeLessThanOrEqual(7.41);

    const undersized = checkWireDiameter(1.5, 2.5);
    expect(undersized.verdict).toBe('undersized');
    expect(undersized.maxSafeBreakerA).toBe(10);
    expect(undersized.estimatedR20OhmKm).toBeGreaterThan(7.41);
  });

  it('evaluates RCD protection by upstream incomer OR downstream breaker sum', () => {
    const okByIncomer = evaluateRcdProtection(25, 40, [16, 16, 16, 10], 30);
    expect(okByIncomer.isProtected).toBe(true);
    expect(okByIncomer.protectedBy).toBe('incomer');

    const okBySum = evaluateRcdProtection(50, 40, [16, 16], 30);
    expect(okBySum.isProtected).toBe(true);
    expect(okBySum.protectedBy).toBe('sum');

    const unsafe = evaluateRcdProtection(50, 25, [16, 16], 30);
    expect(unsafe.isProtected).toBe(false);
    expect(unsafe.minRecommendedRcdA).toBe(40);
  });

  it('estimates earthing resistance from kettle voltage drop test', () => {
    const good = estimateEarthingByKettle(2000, 230, 222);
    expect(good.status).toBe('good');
    expect(good.estimatedResistanceOhm).toBe(1);

    const tooLow = estimateEarthingByKettle(2000, 230, 227);
    expect(tooLow.status).toBe('acceptable_tt');
    expect(tooLow.estimatedResistanceOhm).toBeLessThan(1);
    expect(tooLow.verdict).toContain('1 Ом');

    const acceptable = estimateEarthingByKettle(2000, 230, 90);
    expect(acceptable.status).toBe('acceptable_tt');
    expect(acceptable.estimatedResistanceOhm).toBeGreaterThan(30);
    expect(acceptable.estimatedResistanceOhm).toBeLessThanOrEqual(166);

    const poor = estimateEarthingByKettle(2000, 230, 25);
    expect(poor.status).toBe('poor');
    expect(poor.estimatedResistanceOhm).toBeGreaterThan(166);

    const veryPoor = estimateEarthingByKettle(2000, 230, 5);
    expect(veryPoor.status).toBe('poor');
    expect(veryPoor.estimatedResistanceOhm).toBeGreaterThan(1000);
  });

  it('enforces Al 16 mm² minimum, rejects 0.5 mm wire for power, and evaluates 4P RCD with 3P load', () => {
    const alRes = calculateCableAndBreaker({
      powerKw: 15,
      phases: 3,
      material: 'al',
      lengthM: 15,
      cosPhi: 0.95,
      maxDropPct: 3,
      mounting: 'concealed',
    });
    expect(alRes.recommendedSection).toBeGreaterThanOrEqual(16);

    expect(checkWireDiameter(0.5, 1.5).maxSafeBreakerA).toBe(0);

    const rcd4p = evaluateRcdProtection(40, 40, [16, 16, 16], 30, '4P', ['L1', 'L2', 'L3']);
    expect(rcd4p.isProtected).toBe(true);
    const rcd4pSinglePhase = evaluateRcdProtection(63, 40, [25, 25], 30, '4P', ['L1', 'L1']);
    expect(rcd4pSinglePhase.isProtected).toBe(false);
  });
});

describe('shieldEngine PUE auditor', () => {
  it('validates all built-in anonymized presets with zero critical errors', () => {
    for (const preset of SHIELD_PRESETS) {
      const analysis = analyzeShield(preset);
      expect(analysis.errorCount, `Preset ${preset.id} had errors`).toBe(0);
    }
    const home = SHIELD_PRESETS[0];
    const homeAnalysis = analyzeShield(home);
    expect(homeAnalysis.maxPhaseImbalancePct).toBeLessThanOrEqual(30);
    const bom = generateBom(home, homeAnalysis);
    expect(bom.length).toBeGreaterThan(8);
  });

  it('flags oversized breaker on 1.5 mm² cable, unprotected RCD, phase mismatch, and TT neutral break error', () => {
    const broken: ShieldConfig = {
      id: 'test-broken',
      name: 'Broken test shield',
      description: '',
      phases: 3,
      earthing: 'TT',
      incomerRating: 40,
      incomerCurve: 'C',
      railCount: 1,
      modulesPerRail: 12,
      modules: [
        {
          id: 'sw',
          kind: 'load_switch',
          railIndex: 0,
          label: 'Рубильник 3P',
          phase: '3P',
          poles: 3, // Error in TT: does not break neutral
          modules: 3,
          ratedCurrent: 63,
        },
        {
          id: 'rcd1',
          kind: 'rcd',
          railIndex: 0,
          label: 'УЗО L1',
          phase: 'L1',
          poles: 2,
          modules: 2,
          ratedCurrent: 25, // Error: incomer 40A > 25A and sum of MCBs 32A > 25A
          rcdType: 'A',
          rcdLeakageMa: 30,
          rcdMechanism: 'electromechanical',
        },
        {
          id: 'mcb1',
          kind: 'mcb',
          railIndex: 0,
          label: 'Свет',
          phase: 'L2', // Error: phase mismatch with L1 RCD
          poles: 1,
          modules: 1,
          ratedCurrent: 16, // Error: >10A on 1.5 mm²
          curve: 'B',
          cableSection: 1.5,
          parentRcdId: 'rcd1',
        },
        {
          id: 'mcb2',
          kind: 'mcb',
          railIndex: 0,
          label: 'Розетки',
          phase: 'L1',
          poles: 1,
          modules: 1,
          ratedCurrent: 16,
          curve: 'B',
          cableSection: 2.5,
          parentRcdId: 'rcd1',
        },
      ],
    };

    const analysis = analyzeShield(broken);
    const ids = analysis.findings.map((f) => f.id);
    expect(ids).toContain('tt-neutral-break-sw');
    expect(ids).toContain('rcd-unprotected-rcd1');
    expect(ids).toContain('rcd-phase-mismatch-mcb1');
    expect(ids).toContain('cable-over-mcb1');
    expect(ids).toContain('tt-two-stage');
    expect(analysis.errorCount).toBeGreaterThanOrEqual(5);
  });

  it('reminds about 3+1 SPD scheme per ГОСТ Р 50571.5.53-2013 in TT earthing', () => {
    const ttWithSpd: ShieldConfig = {
      id: 'tt-spd-test',
      name: 'TT SPD test',
      description: '',
      phases: 3,
      earthing: 'TT',
      incomerRating: 25,
      incomerCurve: 'C',
      railCount: 1,
      modulesPerRail: 12,
      modules: [
        {
          id: 'spd1',
          kind: 'spd',
          railIndex: 0,
          label: 'УЗИП I+II',
          phase: '3P',
          poles: 4,
          modules: 4,
          ratedCurrent: 40,
        },
      ],
    };
    const analysis = analyzeShield(ttWithSpd);
    const reminder = analysis.findings.find((f) => f.id === 'spd-reminder');
    expect(reminder).toBeDefined();
    expect(reminder?.severity).toBe('warning');
    expect(reminder?.detail).toContain('3+1');
    expect(reminder?.ruleRef).toContain('ГОСТ Р 50571.5.53-2013');
  });

  it('protects home preset router/HA and automation under dedicated non-disconnectable RCD and protects all garage phases', () => {
    const home = SHIELD_PRESETS.find((p) => p.id === 'preset-home-3f-15kw')!;
    const ndRcd = home.modules.find((m) => m.id === 'h-rcd-nd');
    const netMcb = home.modules.find((m) => m.id === 'h-mcb-net');
    const autoMcb = home.modules.find((m) => m.id === 'h-mcb-auto');
    expect(ndRcd?.kind).toBe('rcd');
    expect(ndRcd?.rcdType).toBe('A');
    expect(ndRcd?.rcdLeakageMa).toBe(30);
    expect(ndRcd?.isNonDisconnectable).toBe(true);
    expect(ndRcd?.note).toContain('АВДТ');
    expect(netMcb?.parentRcdId).toBe('h-rcd-nd');
    expect(autoMcb?.parentRcdId).toBe('h-rcd-nd');
    expect(analyzeShield(home).reservePct).toBeGreaterThanOrEqual(20);

    const garage = SHIELD_PRESETS.find((p) => p.id === 'preset-garage-bath')!;
    const garageAnalysis = analyzeShield(garage);
    expect(garageAnalysis.findings.some((f) => f.id === 'vr-partial-phases')).toBe(false);
    expect(garageAnalysis.findings.some((f) => f.id === 'vr-ok')).toBe(true);
    expect(garageAnalysis.reservePct).toBeGreaterThanOrEqual(20);
  });

  it('flags missing RCD on OPS/automation MCBs strictly in TT and warns in TN, checks RCBO AC/electronic/wet zone, and fixes TN 2+0 SPD hint', () => {
    const ttOps: ShieldConfig = {
      id: 'tt-ops-test',
      name: 'TT OPS test',
      description: '',
      phases: 1,
      earthing: 'TT',
      incomerRating: 25,
      incomerCurve: 'C',
      railCount: 1,
      modulesPerRail: 12,
      modules: [
        {
          id: 'ops',
          kind: 'mcb',
          railIndex: 0,
          label: 'ОПС',
          phase: 'L1',
          poles: 1,
          modules: 1,
          ratedCurrent: 6,
          isLowVoltageOrSecurity: true,
        },
        {
          id: 'auto',
          kind: 'mcb',
          railIndex: 0,
          label: 'Катушки',
          phase: 'L1',
          poles: 1,
          modules: 1,
          ratedCurrent: 6,
          isAutomationSupply: true,
        },
      ],
    };
    const ttRes = analyzeShield(ttOps);
    expect(ttRes.findings.find((f) => f.id === 'mcb-no-rcd-ops')?.severity).toBe('error');
    expect(ttRes.findings.find((f) => f.id === 'mcb-no-rcd-auto')?.severity).toBe('error');

    const tnMixed: ShieldConfig = {
      id: 'tn-mixed-test',
      name: 'TN mixed test',
      description: '',
      phases: 1,
      earthing: 'TN-C-S',
      incomerRating: 25,
      incomerCurve: 'C',
      railCount: 1,
      modulesPerRail: 18,
      modules: [
        {
          id: 'vr',
          kind: 'voltage_relay',
          railIndex: 0,
          label: 'РН',
          phase: 'L1',
          poles: 2,
          modules: 2,
          ratedCurrent: 63,
        },
        {
          id: 'ops',
          kind: 'mcb',
          railIndex: 0,
          label: 'ОПС',
          phase: 'L1',
          poles: 1,
          modules: 1,
          ratedCurrent: 6,
          isLowVoltageOrSecurity: true,
        },
        {
          id: 'km',
          kind: 'contactor',
          railIndex: 0,
          label: 'КМ',
          phase: 'L1',
          poles: 2,
          modules: 2,
          ratedCurrent: 40,
        },
        {
          id: 'rcbo-auto',
          kind: 'rcbo',
          railIndex: 0,
          label: 'Автоматика АВДТ',
          phase: 'L1',
          poles: 2,
          modules: 2,
          ratedCurrent: 6,
          curve: 'B',
          rcdType: 'AC',
          rcdLeakageMa: 30,
          rcdMechanism: 'electronic',
          isAutomationSupply: true,
        },
        {
          id: 'rcbo-wet-high',
          kind: 'rcbo',
          railIndex: 0,
          label: 'Ванная 100 мА',
          phase: 'L1',
          poles: 2,
          modules: 2,
          ratedCurrent: 16,
          curve: 'B',
          rcdType: 'A',
          rcdLeakageMa: 100,
          rcdMechanism: 'electromechanical',
          isWetZone: true,
        },
        {
          id: 'spd-tn',
          kind: 'spd',
          railIndex: 0,
          label: 'УЗИП 1Ф',
          phase: 'L1',
          poles: 2,
          modules: 2,
          ratedCurrent: 40,
        },
      ],
    };
    const tnRes = analyzeShield(tnMixed);
    expect(tnRes.findings.find((f) => f.id === 'mcb-rcd-exception-ops')?.severity).toBe('warning');
    expect(tnRes.findings.find((f) => f.id === 'rcbo-ac-rcbo-auto')?.severity).toBe('warning');
    expect(tnRes.findings.find((f) => f.id === 'rcbo-elec-rcbo-auto')?.severity).toBe('warning');
    expect(tnRes.findings.find((f) => f.id === 'wet-high-rcbo-rcbo-wet-high')?.severity).toBe('error');
    expect(tnRes.findings.some((f) => f.id === 'no-auto-breaker')).toBe(false);
    expect(tnRes.findings.find((f) => f.id === 'spd-reminder')?.detail).toContain('2+0');
    expect(tnRes.findings.find((f) => f.id === 'spd-reminder')?.detail).not.toContain('3+0');
  });

  it('supports 2P MCB under 2P RCD with distinct BOM price (1P < 2P < 3P) and catches pole/phase mismatches', () => {
    const valid2p: ShieldConfig = {
      id: 'valid-2p-test',
      name: 'Valid 2P MCB test',
      description: '',
      phases: 3,
      earthing: 'TN-C-S',
      incomerRating: 25,
      incomerCurve: 'C',
      railCount: 1,
      modulesPerRail: 18,
      modules: [
        { id: 'sw', kind: 'load_switch', railIndex: 0, label: 'ВН', phase: '3P', poles: 4, modules: 4, ratedCurrent: 63 },
        { id: 'vr1', kind: 'voltage_relay', railIndex: 0, label: 'РН L1', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 63 },
        { id: 'vr2', kind: 'voltage_relay', railIndex: 0, label: 'РН L2', phase: 'L2', poles: 2, modules: 2, ratedCurrent: 63 },
        { id: 'vr3', kind: 'voltage_relay', railIndex: 0, label: 'РН L3', phase: 'L3', poles: 2, modules: 2, ratedCurrent: 63 },
        {
          id: 'rcd1',
          kind: 'rcd',
          railIndex: 0,
          label: 'УЗО L1',
          phase: 'L1',
          poles: 2,
          modules: 2,
          ratedCurrent: 40,
          rcdType: 'A',
          rcdLeakageMa: 30,
          rcdMechanism: 'electromechanical',
        },
        {
          id: 'mcb1p',
          kind: 'mcb',
          railIndex: 0,
          label: 'Розетки',
          phase: 'L1',
          poles: 1,
          modules: 1,
          ratedCurrent: 16,
          curve: 'B',
          cableSection: 2.5,
          parentRcdId: 'rcd1',
        },
        {
          id: 'mcb2p',
          kind: 'mcb',
          railIndex: 0,
          label: 'Улица 2P',
          phase: 'L1',
          poles: 2,
          modules: 2,
          ratedCurrent: 16,
          curve: 'B',
          cableSection: 2.5,
          parentRcdId: 'rcd1',
        },
        {
          id: 'mcb3p',
          kind: 'mcb',
          railIndex: 0,
          label: 'Котел 3P',
          phase: '3P',
          poles: 3,
          modules: 3,
          ratedCurrent: 16,
          curve: 'C',
          cableSection: 2.5,
        },
      ],
    };

    const res = analyzeShield(valid2p);
    expect(res.findings.some((f) => f.id.startsWith('mcb-phase-mismatch-'))).toBe(false);

    const bom = generateBom(valid2p, res);
    const item1p = bom.find((b) => b.spec === 'B16 1P')!;
    const item2p = bom.find((b) => b.spec === 'B16 2P')!;
    const item3p = bom.find((b) => b.spec === 'C16 3P')!;
    expect(item1p).toBeDefined();
    expect(item2p).toBeDefined();
    expect(item3p).toBeDefined();

    const p1 = estimateBomUnitPrice(item1p, 'budget');
    const p2 = estimateBomUnitPrice(item2p, 'budget');
    const p3 = estimateBomUnitPrice(item3p, 'budget');
    expect(p1).toBeLessThan(p2);
    expect(p2).toBeLessThan(p3);

    const mismatch: ShieldConfig = {
      ...valid2p,
      modules: [
        { id: 'bad2p', kind: 'mcb', railIndex: 0, label: 'Bad 2P', phase: '3P', poles: 2, modules: 2, ratedCurrent: 16, curve: 'B' },
        { id: 'bad3p', kind: 'mcb', railIndex: 0, label: 'Bad 3P', phase: 'L1', poles: 3, modules: 3, ratedCurrent: 16, curve: 'C' },
      ],
    };
    const badRes = analyzeShield(mismatch);
    expect(badRes.findings.find((f) => f.id === 'mcb-phase-mismatch-bad2p')?.severity).toBe('error');
    expect(badRes.findings.find((f) => f.id === 'mcb-phase-mismatch-bad3p')?.severity).toBe('error');
  });

  it('uses separate 1F vs 3F ampacity, hot ΔU resistivity, safe NaN handling, and breaker <= ampacity', () => {
    const line1f = calculateCableAndBreaker({
      powerKw: 11,
      phases: 1,
      material: 'cu',
      lengthM: 25,
      cosPhi: 1.0,
      maxDropPct: 5,
      mounting: 'concealed',
    });
    const line3f = calculateCableAndBreaker({
      powerKw: 11,
      phases: 3,
      material: 'cu',
      lengthM: 25,
      cosPhi: 1.0,
      maxDropPct: 5,
      mounting: 'concealed',
    });
    expect(line1f.recommendedBreakerA).toBeLessThanOrEqual(line1f.ampacityA);
    expect(line3f.recommendedBreakerA).toBeLessThanOrEqual(line3f.ampacityA);
    expect(line1f.recommendedSection).toBeGreaterThan(line3f.recommendedSection);

    // Hot Cu resistivity (0.0225) gives higher ΔU than cold (0.0175)
    // 1Ф: I = 3500/230 = 15.22A, ΔU = 2 * 20 * 15.22 * 0.0225 / 2.5 = 5.48V -> 2.38%
    const dropTest = calculateCableAndBreaker({
      powerKw: 3.5,
      phases: 1,
      material: 'cu',
      lengthM: 20,
      cosPhi: 1.0,
      maxDropPct: 5,
      mounting: 'concealed',
    });
    expect(dropTest.voltageDropPct).toBeGreaterThan(2.2);

    // NaN / negative inputs safely clamp without producing NaN
    const safeRes = calculateCableAndBreaker({
      powerKw: -5,
      phases: 1,
      material: 'cu',
      lengthM: NaN,
      cosPhi: 0,
      maxDropPct: -1,
      mounting: 'concealed',
    });
    expect(Number.isFinite(safeRes.currentA)).toBe(true);
    expect(Number.isFinite(safeRes.voltageDropPct)).toBe(true);
  });

  it('enforces exact ГОСТ 22483-2021 R20 diameter boundary and kettle measurement invariants', () => {
    // 2.5 mm² Cu max R20 = 7.41 Ohm/km -> min d = sqrt(4 * 17.241 / (pi * 7.41)) ≈ 1.721 -> ceil 1.73
    expect(checkWireDiameter(1.73, 2.5).estimatedR20OhmKm).toBeLessThanOrEqual(7.41);
    expect(checkWireDiameter(1.72, 2.5).estimatedR20OhmKm).toBeGreaterThan(7.41);
    expect(checkWireDiameter(1.72, 2.5).verdict).toBe('undersized');

    // Inverted L-PE > L-N is flagged as measurementInvalid
    const invalid = estimateEarthingByKettle(2000, 220, 235);
    expect(invalid.measurementInvalid).toBe(true);
    expect(invalid.status).toBe('poor');

    // >166 Ohm fails TT 300mA touch-voltage criterion
    const highR = estimateEarthingByKettle(2000, 230, 12);
    expect(highR.estimatedResistanceOhm).toBeGreaterThan(166);
    expect(highR.status).toBe('poor');
  });

  it('allows 4xN neutral cross-module in 1-phase shields and keeps preset-garage-bath phase imbalance <= 30%', () => {
    const apt = JSON.parse(JSON.stringify(SHIELD_PRESETS.find((p) => p.id === 'preset-apt-1f-40a')!)) as ShieldConfig;
    apt.modules.push({
      id: 'apt-cm-n',
      kind: 'cross_module',
      railIndex: 1,
      label: 'Кросс нулей 4×7',
      phase: 'N',
      poles: 4,
      modules: 4,
      ratedCurrent: 100,
      crossMode: 'neutrals',
      crossHoles: 7,
    });
    const aptRes = analyzeShield(apt);
    expect(aptRes.errorCount).toBe(0);
    expect(aptRes.findings.some((f) => f.id.includes('single-phase-mismatch-apt-cm-n'))).toBe(false);

    const garage = SHIELD_PRESETS.find((p) => p.id === 'preset-garage-bath')!;
    const garageRes = analyzeShield(garage);
    expect(garageRes.maxPhaseImbalancePct).toBeLessThanOrEqual(30);
  });
});
