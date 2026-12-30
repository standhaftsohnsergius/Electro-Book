import { describe, expect, it } from 'vitest';
import { SHIELD_PRESETS } from '../../data/shieldPresets';
import {
  calculateBackupPower,
  calculateConduitFill,
  calculateEvCharger,
  calculateRoomLighting,
  calculateShortCircuit,
  calculateStabilizer,
  calculateUnderfloorHeating,
} from '../advancedCalc';
import { evaluateRcdProtection } from '../electricalCalc';
import { analyzeShield } from '../shieldEngine';
import {
  decodeShieldFromShareParam,
  encodeShieldToShareParam,
  validateAndNormalizeShield,
} from '../shieldStorage';
import type { ShieldConfig } from '../../types/electrical';

describe('shieldEngine v2 audit fixes', () => {
  it('checks 4P RCD overcurrent protection per phase rather than summing all phases together', () => {
    const shield: ShieldConfig = {
      id: 'rcd-4p-ok',
      purpose: 'distribution',
      name: '4P RCD Per-Phase Test',
      description: '',
      phases: 3,
      earthing: 'TN-C-S',
      incomerRating: 50,
      incomerCurve: 'C',
      railCount: 1,
      modulesPerRail: 18,
      modules: [
        { id: 'sw', kind: 'load_switch', railIndex: 0, label: 'ВН', phase: '3P', poles: 4, modules: 4, ratedCurrent: 63 },
        { id: 'vr1', kind: 'voltage_relay', railIndex: 0, label: 'РН L1', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 63 },
        { id: 'vr2', kind: 'voltage_relay', railIndex: 0, label: 'РН L2', phase: 'L2', poles: 2, modules: 2, ratedCurrent: 63 },
        { id: 'vr3', kind: 'voltage_relay', railIndex: 0, label: 'РН L3', phase: 'L3', poles: 2, modules: 2, ratedCurrent: 63 },
        { id: 'rcd4', kind: 'rcd', railIndex: 0, label: 'УЗО 4P', phase: '3P', poles: 4, modules: 4, ratedCurrent: 25, rcdType: 'A', rcdLeakageMa: 30, rcdMechanism: 'electromechanical' },
        { id: 'm1', kind: 'mcb', railIndex: 0, label: 'L1', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', cableSection: 2.5, parentRcdId: 'rcd4' },
        { id: 'm2', kind: 'mcb', railIndex: 0, label: 'L2', phase: 'L2', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', cableSection: 2.5, parentRcdId: 'rcd4' },
        { id: 'm3', kind: 'mcb', railIndex: 0, label: 'L3', phase: 'L3', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', cableSection: 2.5, parentRcdId: 'rcd4' },
      ],
    };

    const resOk = analyzeShield(shield);
    expect(resOk.findings.some((f) => f.id === 'rcd-unprotected-rcd4')).toBe(false);

    // Now overload only L1 under the 25A 4P RCD (16 + 16 = 32A > 25A)
    shield.modules.push({
      id: 'm4',
      kind: 'mcb',
      railIndex: 0,
      label: 'L1-2',
      phase: 'L1',
      poles: 1,
      modules: 1,
      ratedCurrent: 16,
      curve: 'B',
      cableSection: 2.5,
      parentRcdId: 'rcd4',
    });
    const resFail = analyzeShield(shield);
    expect(resFail.findings.some((f) => f.id === 'rcd-unprotected-rcd4')).toBe(true);
  });

  it('warns when a 3-phase panel only has a single-phase RN on L1', () => {
    const garage = JSON.parse(JSON.stringify(SHIELD_PRESETS.find((p) => p.id === 'preset-garage-bath')!)) as ShieldConfig;
    garage.modules = garage.modules.filter((m) => m.id !== 'g-vr2' && m.id !== 'g-vr3');
    const res = analyzeShield(garage);
    expect(res.errorCount).toBe(0);
    const partial = res.findings.find((f) => f.id === 'vr-partial-phases');
    expect(partial).toBeDefined();
    expect(partial?.detail).toContain('L2');
    expect(partial?.detail).toContain('L3');
  });

  it('uses explicit purpose: metering even when meter label is renamed', () => {
    const pole = JSON.parse(JSON.stringify(SHIELD_PRESETS.find((p) => p.id === 'preset-pole-3f-15kw')!)) as ShieldConfig;
    pole.purpose = 'metering';
    const meter = pole.modules.find((m) => m.kind === 'meter')!;
    meter.label = 'Коммерческий прибор учёта'; // removed word "счётчик"
    const res = analyzeShield(pole);
    expect(res.findings.some((f) => f.id === 'no-voltage-relay')).toBe(false);
    expect(res.errorCount).toBe(0);
  });

  it('audits priority_relay, dc_psu overload, and ATS neutral break', () => {
    const shield: ShieldConfig = {
      id: 'adv-audit',
      purpose: 'distribution',
      name: 'Advanced Audit',
      description: '',
      phases: 3,
      earthing: 'TT',
      incomerRating: 32,
      incomerCurve: 'C',
      railCount: 2,
      modulesPerRail: 18,
      modules: [
        { id: 'ats', kind: 'ats', railIndex: 0, label: 'Резерв', phase: '3P', poles: 3, modules: 3, ratedCurrent: 25 },
        { id: 'psu', kind: 'dc_psu', railIndex: 0, label: 'БП 24В', phase: 'L1', poles: 2, modules: 3, ratedCurrent: 4, dcOutputVolts: 24, dcOutputWatts: 60 },
        { id: 'led', kind: 'mcb', railIndex: 1, label: 'LED лента', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 6, supplyVoltage: 24, powerKw: 0.08 },
        { id: 'om', kind: 'priority_relay', railIndex: 1, label: 'ОМ', phase: '3P', poles: 3, modules: 3, ratedCurrent: 63 },
        { id: 'boiler', kind: 'mcb', railIndex: 1, label: 'Бойлер', phase: 'L2', poles: 1, modules: 1, ratedCurrent: 16, powerKw: 4.0, loadPriority: 'non_priority' },
      ],
    };
    const res = analyzeShield(shield);
    expect(res.findings.some((f) => f.id === 'ats-underrated-ats')).toBe(true);
    expect(res.findings.some((f) => f.id === 'ats-no-neutral-ats')).toBe(true);
    expect(res.findings.some((f) => f.id === 'dc-psu-overload')).toBe(true);
    expect(res.findings.some((f) => f.id === 'priority-ok')).toBe(true);
    expect(res.findings.some((f) => f.id === 'priority-needs-contactor')).toBe(true);
  });
});

describe('shieldStorage validation and share codec', () => {
  it('rejects malformed imported shield JSON with clear error messages', () => {
    expect(validateAndNormalizeShield(null).ok).toBe(false);
    expect(validateAndNormalizeShield({ name: 'X', phases: 2, earthing: 'TN-C-S', incomerRating: 25, railCount: 1, modules: [] }).ok).toBe(false);
    expect(
      validateAndNormalizeShield({
        name: 'Bad Mod',
        phases: 1,
        earthing: 'TN-C-S',
        incomerRating: 25,
        railCount: 1,
        modules: [{ id: '1', kind: 'unknown_kind', label: 'Oops', modules: 1, ratedCurrent: 16 }],
      }).ok,
    ).toBe(false);
  });

  it('round-trips a shield through compact base64url share encoding', () => {
    const home = SHIELD_PRESETS[0];
    const encoded = encodeShieldToShareParam(home, true);
    const decoded = decodeShieldFromShareParam(encoded);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.shield.name).toBe(home.name);
      expect(decoded.shield.modules.length).toBe(home.modules.length);
      expect(decoded.shield.purpose).toBe(home.purpose);
    }
  });
});

describe('advanced calculators & 4P RCD calc', () => {
  it('evaluates 4P RCD calculator per phase', () => {
    const res = evaluateRcdProtection(50, 25, [16, 16, 16], 30, '4P', ['L1', 'L2', 'L3']);
    expect(res.isProtected).toBe(true);
    expect(res.sumDownstreamA).toBe(16);
  });

  it('calculates backup power, floor heating, EV charger, stabilizer, short circuit, conduit fill, and lighting', () => {
    const bk = calculateBackupPower({
      mode: 'ups',
      phases: 1,
      essentialLoadKw: 1.5,
      hasPumpOrFridge: true,
      autonomyHours: 4,
      batteryVoltage: 24,
      dodPct: 80,
      incomerA: 25,
    });
    expect(bk.switchPoles).toBe(2);
    expect(bk.requiredBatteryAh).toBeGreaterThan(200);

    const fh = calculateUnderfloorHeating({
      totalAreaM2: 12,
      furniturePct: 25,
      specificPowerWm2: 150,
      hoursPerDay: 8,
      dutyCyclePct: 45,
      tariffRub: 6,
    });
    expect(fh.totalPowerW).toBe(1350);
    expect(fh.needsContactor).toBe(false);

    const ev = calculateEvCharger({
      chargerPowerKw: 11,
      batteryKwh: 65,
      houseIncomerA: 25,
      housePhases: 3,
      lengthM: 25,
      baseLoadKw: 4,
    });
    expect(ev.phasesUsed).toBe(3);
    expect(ev.recommendedBreakerA).toBe(16);

    // Standard 3.7 kW (16 A) and 7.4 kW (32 A) ratings match dropdown instead of rounding up to 20A/40A
    const ev37 = calculateEvCharger({ chargerPowerKw: 3.7, batteryKwh: 40, houseIncomerA: 25, housePhases: 1, lengthM: 10, baseLoadKw: 1 });
    expect(ev37.currentA).toBe(16);
    expect(ev37.recommendedBreakerA).toBe(16);
    const ev74 = calculateEvCharger({ chargerPowerKw: 7.4, batteryKwh: 60, houseIncomerA: 40, housePhases: 1, lengthM: 10, baseLoadKw: 1 });
    expect(ev74.currentA).toBe(32);
    expect(ev74.recommendedBreakerA).toBe(32);

    // Backup generator cable sizing uses full generator/incomer rated output current (25A -> 6 mm²)
    const bkGen = calculateBackupPower({
      mode: 'generator',
      phases: 1,
      essentialLoadKw: 3.2,
      hasPumpOrFridge: true,
      autonomyHours: 4,
      batteryVoltage: 24,
      dodPct: 80,
      incomerA: 25,
    });
    expect(bkGen.backupCableCuMm2).toBe(6);

    // Underfloor heating rcdNote matches needsContactor (>3.2 kW) and mentions type A
    const fhBig = calculateUnderfloorHeating({
      totalAreaM2: 30,
      furniturePct: 20,
      specificPowerWm2: 150,
      hoursPerDay: 8,
      dutyCyclePct: 45,
      tariffRub: 6,
    });
    expect(fhBig.needsContactor).toBe(true);
    expect(fhBig.rcdNote).toContain('тип A');
    expect(fhBig.rcdNote).toContain('3,2 кВт');

    const st = calculateStabilizer({
      totalLoadW: 3000,
      minInputVoltageV: 165,
      hasMotorSurge: true,
      loadKind: 'boiler_fridge',
    });
    expect(st.standardNominalKva).toBeGreaterThanOrEqual(8);

    const stLow = calculateStabilizer({
      totalLoadW: 1500,
      minInputVoltageV: 90,
      hasMotorSurge: false,
      loadKind: 'electronics',
    });
    expect(stLow.deratingFactor).toBeCloseTo(0.39, 2);
    expect(stLow.cosPhiUsed).toBe(0.9);
    const stWork = calculateStabilizer({
      totalLoadW: 1500,
      minInputVoltageV: 170,
      hasMotorSurge: false,
      loadKind: 'workshop',
    });
    expect(stWork.cosPhiUsed).toBe(0.78);

    const sc = calculateShortCircuit({
      gridImpedanceOhm: 0.3,
      feederLengthM: 25,
      feederSectionMm2: 16,
      feederMaterial: 'al',
      lineLengthM: 20,
      lineSectionMm2: 2.5,
      breakerRatingA: 16,
    });
    expect(sc.curveBOk).toBe(true);

    const scWeak = calculateShortCircuit({
      gridImpedanceOhm: 2.5,
      feederLengthM: 50,
      feederSectionMm2: 10,
      feederMaterial: 'al',
      lineLengthM: 40,
      lineSectionMm2: 1.5,
      breakerRatingA: 16,
    });
    expect(scWeak.curveBOk).toBe(false);
    expect(scWeak.recommendation).toContain('L–N');
    expect(scWeak.recommendation).toContain('L–PE');

    const ev22 = calculateEvCharger({
      chargerPowerKw: 22,
      batteryKwh: 80,
      houseIncomerA: 25,
      housePhases: 3,
      lengthM: 15,
      baseLoadKw: 5,
    });
    expect(ev22.recommendedCableCuMm2).toBeGreaterThanOrEqual(6);
    expect(ev22.headroomOk).toBe(false);
    expect(ev22.dlmRecommended).toBe(true);
    expect(ev22.rcdRecommendation).toContain('10 мм²');

    const cf = calculateConduitFill([{ label: 'ВВГнг 3×2,5', outerDiameterMm: 10, count: 2 }]);
    expect(cf.totalCableAreaMm2).toBeCloseTo(157.1, 0);

    const mixedCf = calculateConduitFill([
      { label: 'ВВГнг 3×2,5', outerDiameterMm: 10, count: 1 },
      { label: 'UTP Cat6', outerDiameterMm: 6, count: 1 },
    ]);
    expect(mixedCf.hasMixedVoltage).toBe(true);
    expect(mixedCf.hasValidOption).toBe(false);

    const lt = calculateRoomLighting({ areaM2: 20, targetLux: 250, fixtureLumens: 700, ledStripWatts: 60 });
    expect(lt.fixtureCount).toBeGreaterThanOrEqual(9);
    expect(lt.recommendedPsuWatts).toBeGreaterThanOrEqual(80);
  });

  it('sizes backup switch by max(incomer, load) and warns on >80A or >150A DC', () => {
    const bigGen = calculateBackupPower({
      mode: 'generator',
      phases: 1,
      essentialLoadKw: 18,
      hasPumpOrFridge: false,
      autonomyHours: 2,
      batteryVoltage: 24,
      dodPct: 80,
      incomerA: 25,
    });
    expect(bigGen.recommendedSwitchA).toBeGreaterThan(80);
    expect(bigGen.notes.some((n) => n.includes('80') || n.includes('100') || n.includes('А'))).toBe(true);

    const highDc = calculateBackupPower({
      mode: 'ups',
      phases: 1,
      essentialLoadKw: 3,
      hasPumpOrFridge: false,
      autonomyHours: 4,
      batteryVoltage: 12,
      dodPct: 80,
      incomerA: 25,
    });
    expect(highDc.notes.some((n) => n.includes('Ток разряда АКБ') && n.includes('48 В'))).toBe(true);
  });

  it('handles large underfloor heating, EV phase incompatibility / drop, and conduit fill flags', () => {
    const fhHuge = calculateUnderfloorHeating({
      totalAreaM2: 200,
      furniturePct: 0,
      specificPowerWm2: 200,
      hoursPerDay: 8,
      dutyCyclePct: 50,
      tariffRub: 6,
    });
    expect(fhHuge.exceedsSingleCircuit).toBe(true);
    expect(fhHuge.recommendedContactorA).toBeGreaterThanOrEqual(63);

    const evBadPhase = calculateEvCharger({
      chargerPowerKw: 11,
      batteryKwh: 65,
      houseIncomerA: 25,
      housePhases: 1,
      lengthM: 120,
      baseLoadKw: 2,
    });
    expect(evBadPhase.phaseIncompatible).toBe(true);

    const evLongDrop = calculateEvCharger({
      chargerPowerKw: 22,
      batteryKwh: 65,
      houseIncomerA: 40,
      housePhases: 3,
      lengthM: 250,
      baseLoadKw: 2,
    });
    expect(evLongDrop.dropOk).toBe(false);

    expect(calculateConduitFill([]).totalCableAreaMm2).toBe(0);
    const over = calculateConduitFill([{ label: 'ВВГнг 3×2,5', outerDiameterMm: 12, count: 15 }]);
    expect(over.hasValidOption).toBe(false);
    const mixed = calculateConduitFill([
      { label: 'ВВГнг 3×2,5', outerDiameterMm: 10, count: 1 },
      { label: 'UTP Cat6', outerDiameterMm: 6, count: 1 },
    ]);
    expect(mixed.hasMixedVoltage).toBe(true);
  });

  it('round-trips compressed z. share payload with wires and fits QR limit on 25M 3F preset', async () => {
    const { encodeShieldCompressed, decodeShieldParamAsync } = await import('../shieldStorage');
    const { generateAutoWiring } = await import('../wiringEngine');
    const home = SHIELD_PRESETS.find((p) => p.id === 'preset-home-3f-15kw')!;
    const wired: ShieldConfig = { ...home, wires: generateAutoWiring(home) };

    const fullCompressed = await encodeShieldCompressed(wired, false);
    expect(fullCompressed.startsWith('z.')).toBe(true);
    const decoded = await decodeShieldParamAsync(fullCompressed);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.shield.wires?.length).toBe(wired.wires?.length);
    }

    const compactCompressed = await encodeShieldCompressed(wired, true);
    const qrUrl = `https://standhaftsohnsergius.github.io/Electro-Book/#builder?s=${compactCompressed}`;
    expect(qrUrl.length).toBeLessThanOrEqual(2200);
  });
});
