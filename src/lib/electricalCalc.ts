export interface CableCalcInput {
  powerKw: number;
  phases: 1 | 3;
  material: 'cu' | 'al';
  lengthM: number;
  cosPhi: number;
  maxDropPct: number; // 3 for lighting, 5 for power
  mounting: 'concealed' | 'open';
}

export interface CableCalcResult {
  currentA: number;
  recommendedBreakerA: number;
  minSectionByCurrent: number;
  recommendedSection: number;
  voltageDropV: number;
  voltageDropPct: number;
  ampacityA: number;
  dropOk: boolean;
}

const STANDARD_BREAKERS = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100];

// Conservative PUE 7 / GOST R 50571 residential continuous ampacity (A)
const AMPACITY_CU_CONCEALED: Record<number, number> = {
  1.5: 15,
  2.5: 21,
  4: 27,
  6: 34,
  10: 50,
  16: 70,
  25: 90,
};

const AMPACITY_CU_OPEN: Record<number, number> = {
  1.5: 19,
  2.5: 27,
  4: 38,
  6: 46,
  10: 70,
  16: 85,
  25: 115,
};

const AMPACITY_AL_CONCEALED: Record<number, number> = {
  2.5: 16,
  4: 21,
  6: 26,
  10: 38,
  16: 55,
  25: 70,
};

const AMPACITY_AL_OPEN: Record<number, number> = {
  2.5: 20,
  4: 28,
  6: 36,
  10: 50,
  16: 65,
  25: 85,
};

// Practical safe max MCB for standard sections (matches residential cable protection)
const SAFE_BREAKER_CU: Record<number, number> = {
  1.5: 10,
  2.5: 16,
  4: 25,
  6: 32,
  10: 50,
  16: 63,
  25: 80,
};

const SAFE_BREAKER_AL: Record<number, number> = {
  2.5: 10,
  4: 16,
  6: 20,
  10: 32,
  16: 50,
  25: 63,
};

export function calculateCableAndBreaker(input: CableCalcInput): CableCalcResult {
  const voltage = input.phases === 3 ? 400 : 230;
  const cosPhi = Math.max(0.5, Math.min(1, input.cosPhi));
  const currentA =
    input.phases === 3
      ? (input.powerKw * 1000) / (Math.sqrt(3) * voltage * cosPhi)
      : (input.powerKw * 1000) / (voltage * cosPhi);

  const recommendedBreakerA = STANDARD_BREAKERS.find((b) => b >= currentA) ?? 100;

  const sections = input.material === 'cu' ? [1.5, 2.5, 4, 6, 10, 16, 25] : [2.5, 4, 6, 10, 16, 25];
  const safeMap = input.material === 'cu' ? SAFE_BREAKER_CU : SAFE_BREAKER_AL;
  const ampMap =
    input.material === 'cu'
      ? input.mounting === 'concealed'
        ? AMPACITY_CU_CONCEALED
        : AMPACITY_CU_OPEN
      : input.mounting === 'concealed'
        ? AMPACITY_AL_CONCEALED
        : AMPACITY_AL_OPEN;

  const minSectionByCurrent =
    sections.find((s) => safeMap[s] >= recommendedBreakerA && ampMap[s] >= currentA) ?? sections[sections.length - 1];

  const rho = input.material === 'cu' ? 0.0175 : 0.0282; // Ohm*mm²/m at ~20C
  const factor = input.phases === 3 ? Math.sqrt(3) : 2;

  let recommendedSection = minSectionByCurrent;
  for (const s of sections) {
    if (s < minSectionByCurrent) continue;
    const dropV = (factor * currentA * input.lengthM * rho * cosPhi) / s;
    const dropPct = (dropV / voltage) * 100;
    recommendedSection = s;
    if (dropPct <= input.maxDropPct) break;
  }

  const voltageDropV = (factor * currentA * input.lengthM * rho * cosPhi) / recommendedSection;
  const voltageDropPct = (voltageDropV / voltage) * 100;
  const ampacityA = ampMap[recommendedSection] ?? 0;

  return {
    currentA: Number(currentA.toFixed(2)),
    recommendedBreakerA,
    minSectionByCurrent,
    recommendedSection,
    voltageDropV: Number(voltageDropV.toFixed(2)),
    voltageDropPct: Number(voltageDropPct.toFixed(2)),
    ampacityA,
    dropOk: voltageDropPct <= input.maxDropPct,
  };
}

export interface WireCheckResult {
  measuredSectionMm2: number;
  declaredSectionMm2: number;
  deviationPct: number;
  verdict: 'gost' | 'borderline' | 'undersized';
  verdictText: string;
  maxSafeBreakerA: number;
}

export function checkWireDiameter(diameterMm: number, declaredSectionMm2: number): WireCheckResult {
  const safeD = Math.max(0.1, diameterMm);
  const measuredSectionMm2 = (Math.PI * safeD * safeD) / 4;
  const deviationPct = ((measuredSectionMm2 - declaredSectionMm2) / declaredSectionMm2) * 100;

  let verdict: WireCheckResult['verdict'] = 'gost';
  let verdictText = 'Отлично: жила соответствует честному ГОСТ-сечению.';

  if (deviationPct < -12) {
    verdict = 'undersized';
    verdictText =
      'Сильно заниженный «ТУ-кабель»! Реальное сечение меньше заявленного более чем на 12% — берите автомат на ступень ниже или замените кабель.';
  } else if (deviationPct < -5) {
    verdict = 'borderline';
    verdictText =
      'Небольшое занижение (в пределах допусков по сопротивлению жилы ГОСТ 22483, если медь чистая). Не нагружайте линию на 100%.';
  }

  let maxSafeBreakerA = 6;
  if (measuredSectionMm2 >= 14.5) maxSafeBreakerA = 63;
  else if (measuredSectionMm2 >= 9.0) maxSafeBreakerA = 50;
  else if (measuredSectionMm2 >= 5.4) maxSafeBreakerA = 32;
  else if (measuredSectionMm2 >= 3.6) maxSafeBreakerA = 25;
  else if (measuredSectionMm2 >= 2.2) maxSafeBreakerA = 16;
  else if (measuredSectionMm2 >= 1.32) maxSafeBreakerA = 10;

  return {
    measuredSectionMm2: Number(measuredSectionMm2.toFixed(2)),
    declaredSectionMm2,
    deviationPct: Number(deviationPct.toFixed(1)),
    verdict,
    verdictText,
    maxSafeBreakerA,
  };
}

export interface RcdCheckResult {
  isProtected: boolean;
  protectedBy: 'incomer' | 'sum' | 'none';
  sumDownstreamA: number;
  minRecommendedRcdA: number;
  leakageWarning: string | null;
  explanation: string;
}

export function evaluateRcdProtection(
  incomerA: number,
  rcdA: number,
  downstreamBreakers: number[],
  rcdLeakageMa: 10 | 30 | 100 | 300,
  polesMode: '2P' | '4P' = '2P',
  downstreamPhases?: ('L1' | 'L2' | 'L3' | '3P')[],
): RcdCheckResult {
  let sumDownstreamA = downstreamBreakers.reduce((a, b) => a + b, 0);
  let phaseDetail = '';

  if (polesMode === '4P') {
    const perPhase = { L1: 0, L2: 0, L3: 0 };
    downstreamBreakers.forEach((amp, idx) => {
      const ph = downstreamPhases?.[idx] ?? (idx % 3 === 0 ? 'L1' : idx % 3 === 1 ? 'L2' : 'L3');
      if (ph === '3P') {
        perPhase.L1 += amp;
        perPhase.L2 += amp;
        perPhase.L3 += amp;
      } else {
        perPhase[ph] += amp;
      }
    });
    sumDownstreamA = Math.max(perPhase.L1, perPhase.L2, perPhase.L3);
    phaseDetail = ` (макс. на фазу: L1=${perPhase.L1} А, L2=${perPhase.L2} А, L3=${perPhase.L3} А)`;
  }

  const byIncomer = incomerA <= rcdA;
  const bySum = downstreamBreakers.length > 0 && sumDownstreamA <= rcdA;

  let protectedBy: RcdCheckResult['protectedBy'] = 'none';
  if (byIncomer) protectedBy = 'incomer';
  else if (bySum) protectedBy = 'sum';

  const isProtected = byIncomer || bySum;

  const standardRcd = [16, 25, 40, 63, 80, 100];
  const minTarget = Math.min(incomerA, sumDownstreamA || incomerA);
  const minRecommendedRcdA = standardRcd.find((v) => v >= minTarget) ?? 100;

  let leakageWarning: string | null = null;
  if (rcdLeakageMa === 10 && downstreamBreakers.length > 2) {
    leakageWarning = `Под УЗО 10 мА подключено ${downstreamBreakers.length} линий — высок риск ложных срабатываний от естественных утечек. Оставьте 1–2 мокрые линии.`;
  } else if (rcdLeakageMa === 30 && downstreamBreakers.length > 6) {
    leakageWarning = `Под УЗО 30 мА подключено ${downstreamBreakers.length} линий — рекомендуется разбить на 2 группы (по 4–6 линий).`;
  }

  let explanation = '';
  if (byIncomer) {
    explanation = `УЗО (${rcdA} А, ${polesMode}) полностью защищено вводным автоматом (${incomerA} А ≤ ${rcdA} А): нагрузка нижестоящих автоматов ${sumDownstreamA} А${phaseDetail} не опасна для контактов УЗО.`;
  } else if (bySum) {
    explanation = `Вводной автомат (${incomerA} А) больше УЗО (${rcdA} А), но нижестоящие автоматы (${sumDownstreamA} А${phaseDetail} ≤ ${rcdA} А) защищают УЗО от перегрузки.`;
  } else {
    explanation = `ОПАСНО: ни вводной автомат (${incomerA} А), ни нижестоящие (${sumDownstreamA} А${phaseDetail}) не ограничивают ток ниже номинала УЗО (${rcdA} А). При перегрузке контакты УЗО расплавятся! Поставьте УЗО ≥ ${minRecommendedRcdA} А.`;
  }

  return {
    isProtected,
    protectedBy,
    sumDownstreamA,
    minRecommendedRcdA,
    leakageWarning,
    explanation,
  };
}

export interface EarthingCheckResult {
  loadCurrentA: number;
  deltaVoltageV: number;
  estimatedResistanceOhm: number;
  maxAllowedForTt30MaOhm: number;
  status: 'good' | 'acceptable_tt' | 'poor';
  verdict: string;
}

export function estimateEarthingByKettle(
  powerW: number,
  voltageLN: number,
  voltageLPE: number,
): EarthingCheckResult {
  const safeULN = Math.max(100, voltageLN);
  const safeULPE = Math.max(10, Math.min(safeULN, voltageLPE));
  const loadR = (230 * 230) / Math.max(100, powerW);
  const loadCurrentA = safeULPE / loadR;
  const deltaVoltageV = Math.max(0, safeULN - safeULPE);
  const estimatedResistanceOhm = loadCurrentA > 0 ? deltaVoltageV / loadCurrentA : 999;

  // TT rule: Rz <= 50V / 0.03A = 1666 Ohm (with 300mA selective: <= 166 Ohm), PUE re-earthing <= 30 Ohm, 3F <= 4 Ohm
  const maxAllowedForTt30MaOhm = 166; // conservative for 300mA S upstream

  let status: EarthingCheckResult['status'] = 'good';
  let verdict =
    'Контур показывает отличное низкое сопротивление (ориентировочно ≤ 10 Ом) — подходит и для повторного заземления, и для TT.';

  if (estimatedResistanceOhm > 30) {
    status = 'poor';
    verdict =
      'Сопротивление контура слишком велико (> 30 Ом) — просадка напряжения заметная. Нужно добавить глубинные штыри, улучшить сварные/болтовые соединения или пролить влажный участок.';
  } else if (estimatedResistanceOhm > 10) {
    status = 'acceptable_tt';
    verdict =
      'Приемлемо для повторного заземления ВЛ (норма ПУЭ ≤ 30 Ом) и схемы TT с УЗО 30/300 мА, но для уверенного запаса лучше усилить контур.';
  }

  return {
    loadCurrentA: Number(loadCurrentA.toFixed(2)),
    deltaVoltageV: Number(deltaVoltageV.toFixed(1)),
    estimatedResistanceOhm: Number(estimatedResistanceOhm.toFixed(1)),
    maxAllowedForTt30MaOhm,
    status,
    verdict,
  };
}
