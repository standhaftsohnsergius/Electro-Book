import { describe, expect, it } from 'vitest';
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
  });

  it('detects undersized TU wire vs honest GOST wire', () => {
    const honest = checkWireDiameter(1.78, 2.5);
    expect(honest.verdict).toBe('gost');
    expect(honest.maxSafeBreakerA).toBe(16);

    const undersized = checkWireDiameter(1.5, 2.5);
    expect(undersized.verdict).toBe('undersized');
    expect(undersized.maxSafeBreakerA).toBe(10);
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
    expect(good.estimatedResistanceOhm).toBeLessThan(5);

    const poor = estimateEarthingByKettle(2000, 230, 90);
    expect(poor.status).toBe('poor');
    expect(poor.estimatedResistanceOhm).toBeGreaterThan(30);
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
});
