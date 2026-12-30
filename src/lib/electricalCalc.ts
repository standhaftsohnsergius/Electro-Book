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
  ampacityOk: boolean;
}

function safeFinite(value: number, fallback: number, min: number, max = Infinity): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

const STANDARD_BREAKERS = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100];

// ГОСТ Р 50571.5.52-2011 табл. B.52.2 (2 нагруженные жилы — 1Ф) и B.52.4 (3 нагруженные жилы — 3Ф)
// Способ B2 (многожильный кабель в трубе/штробе)
const AMPACITY_CU_CONCEALED_1P: Record<number, number> = {
  1.5: 16.5,
  2.5: 23,
  4: 30,
  6: 38,
  10: 52,
  16: 69,
  25: 90,
};

const AMPACITY_CU_CONCEALED_3P: Record<number, number> = {
  1.5: 15,
  2.5: 20,
  4: 27,
  6: 34,
  10: 46,
  16: 62,
  25: 80,
};

// Способ C (открыто / по стене / лоток)
const AMPACITY_CU_OPEN_1P: Record<number, number> = {
  1.5: 19.5,
  2.5: 27,
  4: 36,
  6: 46,
  10: 63,
  16: 85,
  25: 112,
};

const AMPACITY_CU_OPEN_3P: Record<number, number> = {
  1.5: 17.5,
  2.5: 24,
  4: 32,
  6: 41,
  10: 57,
  16: 76,
  25: 96,
};

const AMPACITY_AL_CONCEALED_1P: Record<number, number> = {
  16: 53,
  25: 69,
  35: 85,
};

const AMPACITY_AL_CONCEALED_3P: Record<number, number> = {
  16: 46,
  25: 61,
  35: 75,
};

const AMPACITY_AL_OPEN_1P: Record<number, number> = {
  16: 66,
  25: 83,
  35: 103,
};

const AMPACITY_AL_OPEN_3P: Record<number, number> = {
  16: 59,
  25: 73,
  35: 90,
};

// Practical safe max MCB for standard sections (also constrained by ampMap[s] per ГОСТ Р 50571.4.43 п. 433.1: In ≤ Iz)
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
  16: 40,
  25: 63,
  35: 80,
};

function getAmpacityMap(input: Pick<CableCalcInput, 'material' | 'mounting' | 'phases'>): Record<number, number> {
  if (input.material === 'cu') {
    if (input.mounting === 'concealed') {
      return input.phases === 3 ? AMPACITY_CU_CONCEALED_3P : AMPACITY_CU_CONCEALED_1P;
    }
    return input.phases === 3 ? AMPACITY_CU_OPEN_3P : AMPACITY_CU_OPEN_1P;
  }
  if (input.mounting === 'concealed') {
    return input.phases === 3 ? AMPACITY_AL_CONCEALED_3P : AMPACITY_AL_CONCEALED_1P;
  }
  return input.phases === 3 ? AMPACITY_AL_OPEN_3P : AMPACITY_AL_OPEN_1P;
}

export function calculateCableAndBreaker(input: CableCalcInput): CableCalcResult {
  const voltage = input.phases === 3 ? 400 : 230;
  const powerKw = safeFinite(input.powerKw, 0.1, 0, 500);
  const lengthM = safeFinite(input.lengthM, 1, 0, 2000);
  const cosPhi = safeFinite(input.cosPhi, 1, 0.5, 1);
  const maxDropPct = safeFinite(input.maxDropPct, 4, 0.5, 20);

  const currentA =
    input.phases === 3
      ? (powerKw * 1000) / (Math.sqrt(3) * voltage * cosPhi)
      : (powerKw * 1000) / (voltage * cosPhi);

  const recommendedBreakerA = STANDARD_BREAKERS.find((b) => b >= currentA) ?? 100;

  // ГОСТ Р 50571.5.52-2011 табл. 52.2 / ПУЭ 1.7.131: минимум для силовых Al-кабелей, СИП и PEN — 16 мм²
  const sections = input.material === 'cu' ? [1.5, 2.5, 4, 6, 10, 16, 25] : [16, 25, 35];
  const safeMap = input.material === 'cu' ? SAFE_BREAKER_CU : SAFE_BREAKER_AL;
  const ampMap = getAmpacityMap(input);

  const minSectionByCurrent =
    sections.find((s) => safeMap[s] >= recommendedBreakerA && ampMap[s] >= recommendedBreakerA && ampMap[s] >= currentA) ??
    sections[sections.length - 1];

  // Рабочая температура жилы (~70 °C ПВХ, ГОСТ Р 50571.5.52 Приложение G: ρ₁ = 1,25 × ρ₂₀)
  const rho = input.material === 'cu' ? 0.0225 : 0.036;
  const factor = input.phases === 3 ? Math.sqrt(3) : 2;

  let recommendedSection = minSectionByCurrent;
  for (const s of sections) {
    if (s < minSectionByCurrent) continue;
    const dropV = (factor * currentA * lengthM * rho * cosPhi) / s;
    const dropPct = (dropV / voltage) * 100;
    recommendedSection = s;
    if (dropPct <= maxDropPct) break;
  }

  const voltageDropV = (factor * currentA * lengthM * rho * cosPhi) / recommendedSection;
  const voltageDropPct = (voltageDropV / voltage) * 100;
  const ampacityA = ampMap[recommendedSection] ?? 0;
  const ampacityOk =
    currentA <= ampacityA &&
    recommendedBreakerA <= ampacityA &&
    recommendedBreakerA <= (safeMap[recommendedSection] ?? 0);

  return {
    currentA: Number(currentA.toFixed(2)),
    recommendedBreakerA,
    minSectionByCurrent,
    recommendedSection,
    voltageDropV: Number(voltageDropV.toFixed(2)),
    voltageDropPct: Number(voltageDropPct.toFixed(2)),
    ampacityA,
    dropOk: voltageDropPct <= maxDropPct,
    ampacityOk,
  };
}

// ГОСТ 22483-2021 (IEC 60228:2004), Таблица 1 — макс. сопротивление медной жилы класса 1 при 20 °C (Ом/км)
export const GOST_22483_MAX_R20_CU_CLASS1: Record<number, number> = {
  1.5: 12.1,
  2.5: 7.41,
  4: 4.61,
  6: 3.08,
  10: 1.83,
  16: 1.15,
};

export interface WireCheckResult {
  measuredSectionMm2: number;
  declaredSectionMm2: number;
  deviationPct: number;
  estimatedR20OhmKm: number;
  gostMaxR20OhmKm: number | null;
  verdict: 'gost' | 'borderline' | 'undersized';
  verdictText: string;
  maxSafeBreakerA: number;
}

export function checkWireDiameter(diameterMm: number, declaredSectionMm2: number): WireCheckResult {
  const safeD = safeFinite(diameterMm, 0.1, 0.1, 25);
  const safeDeclared = safeFinite(declaredSectionMm2, 1.5, 0.5, 50);
  const measuredSectionMm2 = (Math.PI * safeD * safeD) / 4;
  const deviationPct = ((measuredSectionMm2 - safeDeclared) / safeDeclared) * 100;
  // IACS pure annealed copper resistivity at 20°C: 17.241 Ohm*mm²/km
  const estimatedR20OhmKm = 17.241 / measuredSectionMm2;
  const gostMaxR20OhmKm = GOST_22483_MAX_R20_CU_CLASS1[safeDeclared] ?? null;

  let verdict: WireCheckResult['verdict'] = 'gost';
  let verdictText =
    gostMaxR20OhmKm !== null
      ? `Отлично: расчётное R₂₀ (≈ ${estimatedR20OhmKm.toFixed(2)} Ом/км) укладывается в норму ГОСТ 22483-2021 (≤ ${gostMaxR20OhmKm} Ом/км) с запасом.`
      : 'Отлично: жила соответствует честному ГОСТ-сечению.';

  if ((gostMaxR20OhmKm !== null && estimatedR20OhmKm > gostMaxR20OhmKm) || deviationPct < -10) {
    verdict = 'undersized';
    verdictText =
      gostMaxR20OhmKm !== null
        ? `Заниженный «ТУ-кабель»! Даже из эталонной меди IACS сопротивление R₂₀ ≈ ${estimatedR20OhmKm.toFixed(2)} Ом/км превышает предел ГОСТ 22483-2021 (≤ ${gostMaxR20OhmKm} Ом/км). Берите автомат на ступень ниже или замените кабель.`
        : 'Сильно заниженный «ТУ-кабель»! Реальное сечение меньше заявленного более чем на 10% — берите автомат на ступень ниже или замените кабель.';
  } else if (deviationPct < -3.5) {
    verdict = 'borderline';
    verdictText =
      gostMaxR20OhmKm !== null
        ? `На грани допуска ГОСТ 22483-2021: диаметр немного меньше номинала, но проходит по R₂₀ (≤ ${gostMaxR20OhmKm} Ом/км) только при высокой чистоте отожжённой меди (расчёт ≈ ${estimatedR20OhmKm.toFixed(2)} Ом/км). Не нагружайте линию на 100%.`
        : 'Небольшое занижение (в пределах допусков по сопротивлению жилы ГОСТ 22483-2021, если медь чистая). Не нагружайте линию на 100%.';
  }

  // Exact minimum geometric areas S = 17.241 / R20_max (ГОСТ 22483-2021); < 0.75 mm² is unsuitable for 230 V power
  let maxSafeBreakerA = 0;
  if (measuredSectionMm2 >= 17.241 / 1.15) maxSafeBreakerA = 63;
  else if (measuredSectionMm2 >= 17.241 / 1.83) maxSafeBreakerA = 50;
  else if (measuredSectionMm2 >= 17.241 / 3.08) maxSafeBreakerA = 32;
  else if (measuredSectionMm2 >= 17.241 / 4.61) maxSafeBreakerA = 25;
  else if (measuredSectionMm2 >= 17.241 / 7.41) maxSafeBreakerA = 16;
  else if (measuredSectionMm2 >= 17.241 / 12.1) maxSafeBreakerA = 10;
  else if (measuredSectionMm2 >= 0.75) maxSafeBreakerA = 6;

  return {
    measuredSectionMm2: Number(measuredSectionMm2.toFixed(2)),
    declaredSectionMm2: safeDeclared,
    deviationPct: Number(deviationPct.toFixed(1)),
    estimatedR20OhmKm: Number(estimatedR20OhmKm.toFixed(2)),
    gostMaxR20OhmKm,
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
  const safeIncomerA = safeFinite(incomerA, 25, 1, 400);
  const safeRcdA = safeFinite(rcdA, 40, 1, 400);
  let sumDownstreamA = downstreamBreakers.reduce((a, b) => a + safeFinite(b, 0, 0, 400), 0);
  let phaseDetail = '';

  if (polesMode === '4P') {
    const perPhase = { L1: 0, L2: 0, L3: 0 };
    downstreamBreakers.forEach((amp, idx) => {
      const safeAmp = safeFinite(amp, 0, 0, 400);
      const ph = downstreamPhases?.[idx] ?? (idx % 3 === 0 ? 'L1' : idx % 3 === 1 ? 'L2' : 'L3');
      if (ph === '3P') {
        perPhase.L1 += safeAmp;
        perPhase.L2 += safeAmp;
        perPhase.L3 += safeAmp;
      } else {
        perPhase[ph] += safeAmp;
      }
    });
    sumDownstreamA = Math.max(perPhase.L1, perPhase.L2, perPhase.L3);
    phaseDetail = ` (макс. на фазу: L1=${perPhase.L1} А, L2=${perPhase.L2} А, L3=${perPhase.L3} А)`;
  }

  const byIncomer = safeIncomerA <= safeRcdA;
  const bySum = downstreamBreakers.length > 0 && sumDownstreamA <= safeRcdA;

  let protectedBy: RcdCheckResult['protectedBy'] = 'none';
  if (byIncomer) protectedBy = 'incomer';
  else if (bySum) protectedBy = 'sum';

  const isProtected = byIncomer || bySum;

  const standardRcd = [16, 25, 40, 63, 80, 100, 125];
  const minTarget = Math.min(safeIncomerA, sumDownstreamA || safeIncomerA);
  const minRecommendedRcdA = standardRcd.find((v) => v >= minTarget) ?? Math.ceil(minTarget / 25) * 25;

  let leakageWarning: string | null = null;
  if (rcdLeakageMa === 10 && downstreamBreakers.length > 2) {
    leakageWarning = `Под УЗО 10 мА подключено ${downstreamBreakers.length} линий — высок риск ложных срабатываний от естественных утечек. Оставьте 1–2 мокрые линии.`;
  } else if (rcdLeakageMa === 30 && downstreamBreakers.length > 6) {
    leakageWarning = `Под УЗО 30 мА подключено ${downstreamBreakers.length} линий — рекомендуется разбить на 2 группы (по 4–6 линий).`;
  }

  let explanation = '';
  if (byIncomer) {
    explanation = `УЗО (${safeRcdA} А, ${polesMode}) полностью защищено вводным автоматом (${safeIncomerA} А ≤ ${safeRcdA} А): нагрузка нижестоящих автоматов ${sumDownstreamA} А${phaseDetail} не опасна для контактов УЗО.`;
  } else if (bySum) {
    explanation = `Вводной автомат (${safeIncomerA} А) больше УЗО (${safeRcdA} А), но нижестоящие автоматы (${sumDownstreamA} А${phaseDetail} ≤ ${safeRcdA} А) защищают УЗО от перегрузки.`;
  } else {
    explanation = `ОПАСНО: ни вводной автомат (${safeIncomerA} А), ни нижестоящие (${sumDownstreamA} А${phaseDetail}) не ограничивают ток ниже номинала УЗО (${safeRcdA} А). При перегрузке контакты УЗО расплавятся! Поставьте УЗО ≥ ${minRecommendedRcdA} А.`;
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
  maxAllowedForTt300MaOhm: number;
  measurementInvalid?: boolean;
  status: 'good' | 'acceptable_tt' | 'poor';
  verdict: string;
}

export function estimateEarthingByKettle(
  powerW: number,
  voltageLN: number,
  voltageLPE: number,
): EarthingCheckResult {
  const safePower = safeFinite(powerW, 2000, 100, 20000);
  const safeULN = safeFinite(voltageLN, 230, 100, 300);
  const rawULPE = safeFinite(voltageLPE, 0, 1, 300);
  const maxAllowedForTt300MaOhm = 166; // Rа × 0.3 A ≤ 50 V (ГОСТ Р 50571.4.41-2022 п. 411.5.3)

  if (rawULPE > safeULN) {
    return {
      loadCurrentA: 0,
      deltaVoltageV: Number((safeULN - rawULPE).toFixed(1)),
      estimatedResistanceOhm: 0,
      maxAllowedForTt300MaOhm,
      measurementInvalid: true,
      status: 'poor',
      verdict:
        'Некорректный замер: напряжение L–PE выше, чем L–N! Возможно, перепутаны поля ввода либо на нейтрали N есть смещение потенциала. Повторите измерение мультиметром и проверьте вводной ноль.',
    };
  }

  const safeULPE = Math.max(1, rawULPE);
  const loadR = (230 * 230) / safePower;
  const loadCurrentA = safeULPE / loadR;
  const deltaVoltageV = Math.max(0, safeULN - safeULPE);
  const estimatedResistanceOhm = loadCurrentA > 0 ? deltaVoltageV / loadCurrentA : 999;
  const roundedR = Number(estimatedResistanceOhm.toFixed(1));

  let status: EarthingCheckResult['status'] = 'good';
  let verdict =
    'Контур показывает отличное низкое сопротивление (ориентировочно ≤ 10 Ом) — подходит и для повторного заземления ВЛ (ПУЭ 1.7.103 ≤ 30 Ом), и для TT (ГОСТ Р 50571.4.41-2022 п. 411.5.3: Rа × IΔn ≤ 50 В).';

  if (roundedR < 1) {
    status = 'acceptable_tt';
    verdict = `Подозрительно низкое Rз (${roundedR.toFixed(1)} Ом < 1 Ом)! Проверьте, точно ли вы ОТКЛЮЧИЛИ контур от шины PEN / рабочего нуля N перед опытом — иначе вы измеряете сопротивление всей сети подстанции, а не свой контур.`;
  } else if (roundedR > maxAllowedForTt300MaOhm) {
    status = 'poor';
    verdict = `ОПАСНО: ориентировочное сопротивление (${roundedR.toFixed(1)} Ом) НЕ проходит даже для схемы TT с УЗО 300 мА S (предел Rа ≤ ${maxAllowedForTt300MaOhm} Ом по ГОСТ Р 50571.4.41-2022 п. 411.5.3). Требуется углубить/расширить контур и сделать проф. замер прибором!`;
  } else if (roundedR > 30) {
    status = 'acceptable_tt';
    verdict =
      'Сопротивление выше ориентира 30 Ом (ПУЭ 1.7.103), но проходит предел TT с УЗО 300 мА S (Rа ≤ 166 Ом по ГОСТ Р 50571.4.41-2022 п. 411.5.3). Для надёжности и грозозащиты лучше добавить глубинные штыри и выполнить приборный замер.';
  } else if (roundedR > 10) {
    status = 'acceptable_tt';
    verdict =
      'Приемлемо для повторного заземления ВЛ (норма ПУЭ 1.7.103 ≤ 30 Ом) и схемы TT (ГОСТ Р 50571.4.41-2022 п. 411.5.3: Rа × IΔn ≤ 50 В), но для уверенного запаса лучше усилить контур.';
  }

  return {
    loadCurrentA: Number(loadCurrentA.toFixed(2)),
    deltaVoltageV: Number(deltaVoltageV.toFixed(1)),
    estimatedResistanceOhm: roundedR,
    maxAllowedForTt300MaOhm,
    status,
    verdict,
  };
}
