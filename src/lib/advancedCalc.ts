function safeFinite(value: number, fallback: number, min: number, max = Infinity): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

// ==================== 1. BACKUP POWER (UPS / GENERATOR / ATS) ====================

export interface BackupPowerInput {
  mode: 'generator' | 'ups';
  phases: 1 | 3;
  essentialLoadKw: number;
  hasPumpOrFridge: boolean;
  autonomyHours: number;
  batteryVoltage: 12 | 24 | 48;
  dodPct: number; // Depth of discharge: 50 for AGM/GEL, 80 for LiFePO4
  incomerA: number;
}

export interface BackupPowerResult {
  recommendedGeneratorKva: number;
  recommendedSwitchA: number;
  switchPoles: 2 | 4;
  requiredBatteryWh: number;
  requiredBatteryAh: number;
  backupCableCuMm2: number;
  loadCurrentA: number;
  notes: string[];
}

export function calculateBackupPower(input: BackupPowerInput): BackupPowerResult {
  const safeLoad = safeFinite(input.essentialLoadKw, 1.5, 0.1, 100);
  const safeIncomer = safeFinite(input.incomerA, 25, 6, 250);
  const startFactor = input.hasPumpOrFridge ? 1.55 : 1.25;
  const powerFactor = input.mode === 'generator' ? 0.8 : 0.9;
  const recommendedGeneratorKva = Number(((safeLoad * startFactor) / powerFactor).toFixed(1));

  const switchPoles: 2 | 4 = input.phases === 3 ? 4 : 2;
  const voltage = input.phases === 3 ? 400 : 230;
  const loadA =
    input.phases === 3
      ? (safeLoad * 1000) / (Math.sqrt(3) * voltage * powerFactor)
      : (safeLoad * 1000) / (voltage * powerFactor);
  const generatorRatedA =
    input.mode === 'generator'
      ? input.phases === 3
        ? (recommendedGeneratorKva * 1000) / (Math.sqrt(3) * voltage)
        : (recommendedGeneratorKva * 1000) / voltage
      : loadA;

  const sizingA = Math.max(loadA, generatorRatedA);
  const switchBasisA = Math.max(safeIncomer, sizingA);
  const recommendedSwitchA =
    [40, 63, 80, 100, 125].find((r) => r >= switchBasisA) ?? Math.ceil(switchBasisA / 25) * 25;

  const eff = 0.88; // inverter efficiency
  const dod = safeFinite(input.dodPct, 80, 30, 95) / 100;
  const autonomy = safeFinite(input.autonomyHours, 4, 0.25, 168);
  const requiredBatteryWh = Math.round((safeLoad * 1000 * autonomy) / (eff * dod));
  const requiredBatteryAh = Math.round(requiredBatteryWh / input.batteryVoltage);
  const dcCurrentA = Math.round((safeLoad * 1000) / eff / input.batteryVoltage);

  // ГОСТ Р 50571.5.52 табл. B.52.2 / B.52.4 (скрыто, B2): 3Ф имеет меньшие пределы на 10 мм² (46 А) и 16 мм² (62 А)
  const backupCableCuMm2 =
    input.phases === 3
      ? sizingA <= 16 ? 2.5 : sizingA <= 25 ? 4 : sizingA <= 32 ? 6 : sizingA <= 46 ? 10 : sizingA <= 62 ? 16 : 25
      : sizingA <= 16 ? 2.5 : sizingA <= 25 ? 4 : sizingA <= 32 ? 6 : sizingA <= 50 ? 10 : sizingA <= 63 ? 16 : 25;

  const notes = [
    `Перекидной рубильник «I – 0 – II» ставьте строго ${switchPoles}P (с разрывом рабочего нуля N!) номиналом не ниже ${recommendedSwitchA} А.`,
    'Запрещено подключать генератор через «вилка-вилка» в розетку — это смертельно опасно для электриков на линии!',
    'Для фазозависимого газового котла требуется сквозная нейтраль (у ИБП) либо корректное заземление одного вывода генератора согласно паспорту котла.',
  ];
  if (input.mode === 'generator' && input.phases === 3) {
    notes.push(
      '3-фазный генератор даёт не более 1/3 мощности на фазу (допустимый перекос ≤ 20–25%). Для дома с 1Ф нагрузками часто практичнее 1Ф-генератор с питанием критичных групп.',
    );
  }
  if (input.hasPumpOrFridge && safeLoad <= 1.5) {
    notes.push(
      'Пусковой ток погружного насоса/компрессора достигает 3–6× от номинала — если на резерве работает один мощный насос, закладывайте запас выше ×1,55.',
    );
  }
  if (sizingA > 80) {
    notes.push(
      `ВНИМАНИЕ: расчётный ток резерва ${sizingA.toFixed(1)} А превышает 80 А — разделите линии или используйте 3-фазный ввод/генератор (сечение ввода подбирайте по проекту >25 мм² Cu).`,
    );
  }
  if (input.mode === 'ups' && dcCurrentA > 150) {
    notes.push(
      `Ток разряда АКБ ~${dcCurrentA} А при ${input.batteryVoltage} В слишком высок для бытовых клемм — перейдите на сборку ${input.batteryVoltage === 12 ? '24 В или 48 В' : '48 В'}.`,
    );
  }
  if (input.hasPumpOrFridge) {
    notes.push('Закладывается запас на пусковой ток компрессора холодильника / скважинного насоса (×1,55 по общей группе).');
  }

  return {
    recommendedGeneratorKva,
    recommendedSwitchA,
    switchPoles,
    requiredBatteryWh,
    requiredBatteryAh,
    backupCableCuMm2,
    loadCurrentA: Number(loadA.toFixed(1)),
    notes,
  };
}

// ==================== 2. UNDERFLOOR HEATING ====================

export interface FloorHeatingInput {
  totalAreaM2: number;
  furniturePct: number; // % covered by furniture/cabinets
  specificPowerWm2: number; // 100, 120, 150, 180, 200
  hoursPerDay: number;
  dutyCyclePct: number; // thermostat ON ratio ~35-55%
  tariffRub: number;
}

export interface FloorHeatingResult {
  heatedAreaM2: number;
  totalPowerW: number;
  currentA: number;
  recommendedBreakerA: number;
  recommendedCableMm2: number;
  recommendedContactorA: number;
  needsContactor: boolean;
  exceedsSingleCircuit: boolean;
  monthlyKwh: number;
  monthlyCostRub: number;
  rcdNote: string;
}

export function calculateUnderfloorHeating(input: FloorHeatingInput): FloorHeatingResult {
  const safeFurn = safeFinite(input.furniturePct, 25, 0, 90);
  const freeFraction = Math.max(0.1, Math.min(1, 1 - safeFurn / 100));
  const heatedAreaM2 = Number((safeFinite(input.totalAreaM2, 10, 0.5, 200) * freeFraction).toFixed(1));
  const totalPowerW = Math.round(heatedAreaM2 * safeFinite(input.specificPowerWm2, 150, 50, 300));
  const currentA = Number((totalPowerW / 230).toFixed(2));
  const recommendedBreakerA =
    [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100].find((b) => b >= currentA) ?? Math.ceil(currentA / 25) * 25;
  const recommendedCableMm2 =
    recommendedBreakerA <= 10
      ? 1.5
      : recommendedBreakerA <= 16
        ? 2.5
        : recommendedBreakerA <= 25
          ? 4
          : recommendedBreakerA <= 32
            ? 6
            : recommendedBreakerA <= 50
              ? 10
              : recommendedBreakerA <= 63
                ? 16
                : 25;
  const recommendedContactorA =
    [25, 40, 63, 100].find((c) => c >= currentA * 1.15) ?? Math.ceil((currentA * 1.15) / 25) * 25;
  const needsContactor = totalPowerW > 3200 || currentA > 14;
  const exceedsSingleCircuit = currentA > 32;

  const hours = safeFinite(input.hoursPerDay, 8, 0, 24);
  const duty = safeFinite(input.dutyCyclePct, 45, 10, 100);
  const tariff = safeFinite(input.tariffRub, 6, 0, 100);
  const monthlyKwh = Math.round((totalPowerW / 1000) * hours * (duty / 100) * 30);
  const monthlyCostRub = Math.round(monthlyKwh * tariff);

  let rcdNote = 'Обязательно УЗО 30 мА (для влажного санузла оптимально 10 мА), тип A.';
  if (exceedsSingleCircuit) {
    rcdNote = `Суммарный ток ${currentA} А (> 32 А): НЕ подключайте на одну бытовую линию! Разделите тёплый пол минимум на ${Math.ceil(currentA / 16)} отдельные зоны/линии (по ≤ 16 А с собственным терморегулятором и УЗО 30 мА, тип A).`;
  } else if (needsContactor) {
    rcdNote = `Мощность > 3,2 кВт (ток > 14 А): разделите на 2 зоны / мата или используйте контактор ≥ ${recommendedContactorA} А + групповое УЗО 30 мА, тип A.`;
  }

  return {
    heatedAreaM2,
    totalPowerW,
    currentA,
    recommendedBreakerA,
    recommendedCableMm2,
    recommendedContactorA,
    needsContactor,
    exceedsSingleCircuit,
    monthlyKwh,
    monthlyCostRub,
    rcdNote,
  };
}

// ==================== 3. EV CHARGER (WALLBOX) ====================

export interface EvChargerInput {
  chargerPowerKw: 3.7 | 7.4 | 11 | 22;
  batteryKwh: number;
  houseIncomerA: number;
  housePhases: 1 | 3;
  lengthM: number;
  baseLoadKw: number;
}

export interface EvChargerResult {
  phasesUsed: 1 | 3;
  currentA: number;
  recommendedBreakerA: number;
  recommendedCableCuMm2: number;
  voltageDropPct: number;
  dropOk: boolean;
  chargeTimeHours: number;
  phaseIncompatible: boolean;
  headroomOk: boolean;
  dlmRecommended: boolean;
  rcdRecommendation: string;
}

const EV_RATED_CURRENT: Record<EvChargerInput['chargerPowerKw'], number> = {
  3.7: 16,
  7.4: 32,
  11: 16,
  22: 32,
};

export function calculateEvCharger(input: EvChargerInput): EvChargerResult {
  const phasesUsed: 1 | 3 = input.chargerPowerKw >= 11 ? 3 : 1;
  const voltage = phasesUsed === 3 ? 400 : 230;
  // Standard EV charger marketing ratings (3.7/7.4/11/22 kW) correspond exactly to 16 A and 32 A per phase
  const currentA = EV_RATED_CURRENT[input.chargerPowerKw];
  const recommendedBreakerA = [16, 20, 25, 32, 40].find((b) => b >= currentA) ?? 40;

  const sections = [2.5, 4, 6, 10, 16];
  const maxSafe: Record<number, number> = { 2.5: 16, 4: 25, 6: 32, 10: 50, 16: 63 };
  // Рабочая температура жилы (~70 °C ПВХ, ГОСТ Р 50571.5.52 Приложение G)
  const rho = 0.0225;
  const factor = phasesUsed === 3 ? Math.sqrt(3) : 2;
  const safeLen = safeFinite(input.lengthM, 15, 1, 500);

  let recommendedCableCuMm2 = 16;
  let voltageDropPct = 0;
  for (const s of sections) {
    if (maxSafe[s] < recommendedBreakerA) continue;
    const dropV = (factor * currentA * safeLen * rho) / s;
    const pct = (dropV / voltage) * 100;
    recommendedCableCuMm2 = s;
    voltageDropPct = pct;
    if (pct <= 3) break;
  }

  const battery = safeFinite(input.batteryKwh, 60, 10, 200);
  const chargeTimeHours = Number(((battery * 0.8) / (input.chargerPowerKw * 0.9)).toFixed(1));
  const incomerPowerPerPhaseA = safeFinite(input.houseIncomerA, 25, 6, 250);
  const safeBaseKw = safeFinite(input.baseLoadKw, 0, 0, 150);
  const baseA =
    input.housePhases === 3
      ? (safeBaseKw * 1000) / (Math.sqrt(3) * 400)
      : (safeBaseKw * 1000) / 230;
  const phaseIncompatible = phasesUsed > input.housePhases;
  const headroomOk = !phaseIncompatible && baseA + currentA <= incomerPowerPerPhaseA;
  const dlmRecommended = !phaseIncompatible && (!headroomOk || baseA + currentA > incomerPowerPerPhaseA * 0.85);

  return {
    phasesUsed,
    currentA,
    recommendedBreakerA,
    recommendedCableCuMm2,
    voltageDropPct: Number(voltageDropPct.toFixed(2)),
    dropOk: voltageDropPct <= 3,
    chargeTimeHours,
    phaseIncompatible,
    headroomOk,
    dlmRecommended,
    rcdRecommendation:
      'По ГОСТ Р 50571.7.722-2017 (п. 722.531.2, Кс = 1,0 — длительная полная нагрузка) и ГОСТ IEC 61851-1 требуется индивидуальная линия и УДТ типа B (30 мА), либо типа A/F (30 мА) + встроенный в зарядку датчик RDC-DD 6 мА DC (IEC 62955). Для 22 кВт (32 А 3Ф) лучше закладывать кабель 10 мм² Cu и тепловой зазор рядом с автоматом.',
  };
}

// ==================== 4. VOLTAGE STABILIZER SIZING ====================

export interface StabilizerInput {
  totalLoadW: number;
  minInputVoltageV: number;
  hasMotorSurge: boolean;
  loadKind: 'electronics' | 'boiler_fridge' | 'workshop';
}

export interface StabilizerResult {
  deratingFactor: number;
  cosPhiUsed: number;
  recommendedVa: number;
  standardNominalKva: number;
  recommendedType: string;
  comparisonNote: string;
}

export function calculateStabilizer(input: StabilizerInput): StabilizerResult {
  const safeMinU = safeFinite(input.minInputVoltageV, 170, 90, 230);
  // ГОСТ 29322-2014 nominal is 230 V; derate proportionally below 230 V down to 90 V
  const deratingFactor = Number(Math.max(0.35, safeMinU / 230).toFixed(2));
  // Active-PFC electronics (~0.90), home boilers/fridges (~0.85), workshop tools/motors (~0.78)
  const cosPhiUsed = input.loadKind === 'electronics' ? 0.9 : input.loadKind === 'boiler_fridge' ? 0.85 : 0.78;
  const surgeFactor = input.hasMotorSurge ? 1.5 : 1.0;
  const reserveFactor = 1.25;
  const loadVa = safeFinite(input.totalLoadW, 1000, 50, 50000) / cosPhiUsed;

  const recommendedVa = Math.round((loadVa * surgeFactor * reserveFactor) / deratingFactor);
  const stdKva = [1, 1.5, 2, 3, 5, 8, 10, 12, 15, 20, 25, 30];
  const standardNominalKva = stdKva.find((k) => k * 1000 >= recommendedVa) ?? Math.ceil(recommendedVa / 1000);

  let recommendedType: string;
  let comparisonNote: string;
  if (input.loadKind === 'electronics' || input.loadKind === 'boiler_fridge') {
    recommendedType = 'Инверторный (двойного преобразования)';
    comparisonNote =
      'Идеальная синусоида ±2%, мгновенная реакция (0 мс), держит просадки до 90–110 В. Лучший выбор для газового котла, сервера и дорогой техники.';
  } else {
    recommendedType = 'Симисторный (или релейный с запасом ×2)';
    comparisonNote = 'Релейные модели (напр., класс АСН-5000) дешевле, но щёлкают при скачках и имеют изнашиваемые контакты — берите с запасом по мощности.';
  }

  return {
    deratingFactor,
    cosPhiUsed,
    recommendedVa,
    standardNominalKva,
    recommendedType,
    comparisonNote,
  };
}

// ==================== 5. SHORT-CIRCUIT CURRENT & B/C/D TRIP CHECK ====================

export interface ShortCircuitInput {
  gridImpedanceOhm: number; // Transformer + pole loop (~0.2-0.6 Ohm typical)
  feederLengthM: number;
  feederSectionMm2: number;
  feederMaterial: 'cu' | 'al';
  lineLengthM: number;
  lineSectionMm2: number;
  breakerRatingA: number;
}

export interface ShortCircuitResult {
  totalLoopOhm: number;
  iscMinA: number;
  curveBMaxA: number;
  curveCMaxA: number;
  curveDMaxA: number;
  curveBOk: boolean;
  curveCOk: boolean;
  curveDOk: boolean;
  recommendation: string;
}

export function calculateShortCircuit(input: ShortCircuitInput): ShortCircuitResult {
  // Heated conductor resistivity (+30% over 20°C per worst-case fault check)
  const rhoCuHot = 0.0225;
  const rhoAlHot = 0.036;

  const feederRho = input.feederMaterial === 'cu' ? rhoCuHot : rhoAlHot;
  const rFeeder =
    (2 * safeFinite(input.feederLengthM, 0, 0, 1000) * feederRho) /
    safeFinite(input.feederSectionMm2, 10, 1, 240);
  const rLine =
    (2 * safeFinite(input.lineLengthM, 0, 0, 1000) * rhoCuHot) /
    safeFinite(input.lineSectionMm2, 2.5, 1, 240);
  const totalLoopOhm = Number((safeFinite(input.gridImpedanceOhm, 0.3, 0.05, 20) + rFeeder + rLine).toFixed(3));

  // Conservative voltage factor 0.95 × 230V = 218.5V
  const iscMinA = Math.round((230 * 0.95) / totalLoopOhm);
  const rating = safeFinite(input.breakerRatingA, 16, 1, 250);
  const safety = 1.15;
  const curveBMaxA = Math.round(rating * 5 * safety);
  const curveCMaxA = Math.round(rating * 10 * safety);
  const curveDMaxA = Math.round(rating * 20 * safety);

  const curveBOk = iscMinA >= curveBMaxA;
  const curveCOk = iscMinA >= curveCMaxA;
  const curveDOk = iscMinA >= curveDMaxA;

  let recommendation = 'Автоматы B, C и D отключатся мгновенно (электромагнитный расцепитель).';
  if (!curveBOk) {
    recommendation = 'КРИТИЧНО: тока КЗ недостаточно даже для автомата B! Увеличьте сечение линии, проверьте вводные клеммы/стояк или снизьте номинал автомата. Важно: УЗО НЕ защищает от металлического КЗ L–N (только от утечки/замыкания L–PE)!';
  } else if (!curveCOk) {
    recommendation = 'Для этой линии НЕЛЬЗЯ ставить характеристику C — ставьте строго автомат кривой B!';
  } else if (!curveDOk) {
    recommendation = 'Подходят кривые B и C (для бытового щита оптимальна B в старых сетях и C в новых).';
  }

  return {
    totalLoopOhm,
    iscMinA,
    curveBMaxA,
    curveCMaxA,
    curveDMaxA,
    curveBOk,
    curveCOk,
    curveDOk,
    recommendation,
  };
}

// ==================== 6. CONDUIT FILL & ROOM LIGHTING ====================

export interface ConduitCableEntry {
  label: string;
  outerDiameterMm: number;
  count: number;
}

export interface ConduitOption {
  name: string;
  innerAreaMm2: number;
  fillPct: number;
  fitsRule40: boolean;
}

export const CONDUIT_SIZES: { name: string; innerAreaMm2: number }[] = [
  { name: 'Гофра Ø16 мм (внутр. ~10,7 мм)', innerAreaMm2: Math.PI * 5.35 * 5.35 },
  { name: 'Гофра Ø20 мм (внутр. ~14,1 мм)', innerAreaMm2: Math.PI * 7.05 * 7.05 },
  { name: 'Гофра Ø25 мм (внутр. ~18,3 мм)', innerAreaMm2: Math.PI * 9.15 * 9.15 },
  { name: 'Гофра Ø32 мм (внутр. ~24,3 мм)', innerAreaMm2: Math.PI * 12.15 * 12.15 },
  { name: 'Гофра Ø40 мм (внутр. ~31,2 мм)', innerAreaMm2: Math.PI * 15.6 * 15.6 },
  { name: 'Гофра Ø50 мм (внутр. ~39,6 мм)', innerAreaMm2: Math.PI * 19.8 * 19.8 },
  { name: 'Кабель-канал 40×25 мм', innerAreaMm2: 36 * 21 },
  { name: 'Кабель-канал 60×40 мм', innerAreaMm2: 56 * 36 },
];

export function calculateConduitFill(entries: ConduitCableEntry[]): {
  totalCableAreaMm2: number;
  options: ConduitOption[];
  hasValidOption: boolean;
  hasMixedVoltage: boolean;
  recommendedName: string;
} {
  let hasPower = false;
  let hasLowVoltage = false;
  const totalCableAreaMm2 = entries.reduce((acc, e) => {
    const cnt = safeFinite(e.count, 0, 0, 200);
    if (cnt > 0) {
      const lower = e.label.toLowerCase();
      if (/utp|ftp|витая|cat5|cat6|rs-?485|кпсэ|кспв|12\s*в|24\s*в|слаботоч/.test(lower)) hasLowVoltage = true;
      else hasPower = true;
    }
    const r = safeFinite(e.outerDiameterMm, 5, 0.5, 100) / 2;
    return acc + Math.PI * r * r * cnt;
  }, 0);

  const options = CONDUIT_SIZES.map((c) => {
    const fillPct = c.innerAreaMm2 > 0 ? Number(((totalCableAreaMm2 / c.innerAreaMm2) * 100).toFixed(1)) : 0;
    return {
      name: c.name,
      innerAreaMm2: Math.round(c.innerAreaMm2),
      fillPct,
      fitsRule40: totalCableAreaMm2 > 0 && fillPct <= 40,
    };
  });

  if (totalCableAreaMm2 <= 0) {
    return {
      totalCableAreaMm2: 0,
      options,
      hasValidOption: false,
      hasMixedVoltage: false,
      recommendedName: 'Добавьте хотя бы один кабель',
    };
  }

  const best = options.find((o) => o.fitsRule40);
  const hasMixedVoltage = hasPower && hasLowVoltage;
  return {
    totalCableAreaMm2: Number(totalCableAreaMm2.toFixed(1)),
    options,
    hasValidOption: Boolean(best) && !hasMixedVoltage,
    hasMixedVoltage,
    recommendedName: hasMixedVoltage
      ? 'Разделите на 2 отдельные трассы (или кабель-канал с перегородкой)'
      : best
        ? best.name
        : 'Нужен отдельный лоток / разнести на 2 гофры',
  };
}

export interface RoomLightingInput {
  areaM2: number;
  targetLux: number;
  fixtureLumens: number;
  ledStripWatts: number;
}

export interface RoomLightingResult {
  requiredLumens: number;
  fixtureCount: number;
  recommendedPsuWatts: number;
  recommendedLedCurrent24vA: number;
  recommendedLedCurrent12vA: number;
}

export function calculateRoomLighting(input: RoomLightingInput): RoomLightingResult {
  // Метод коэффициента использования: (Kz≈1.2 × Z≈1.1) / η≈0.68 ≈ 1.9 для жилых помещений
  const requiredLumens = Math.round(
    safeFinite(input.areaM2, 15, 1, 500) * safeFinite(input.targetLux, 200, 50, 2000) * 1.9,
  );
  const fixtureCount = Math.max(1, Math.ceil(requiredLumens / safeFinite(input.fixtureLumens, 700, 100, 50000)));
  const rawLedW = safeFinite(input.ledStripWatts, 0, 0, 5000);
  const recommendedPsuWatts = rawLedW > 0 ? Math.ceil((rawLedW * 1.3) / 10) * 10 : 0;
  return {
    requiredLumens,
    fixtureCount,
    recommendedPsuWatts,
    recommendedLedCurrent24vA: Number((rawLedW / 24).toFixed(1)),
    recommendedLedCurrent12vA: Number((rawLedW / 12).toFixed(1)),
  };
}
