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
  notes: string[];
}

export function calculateBackupPower(input: BackupPowerInput): BackupPowerResult {
  const safeLoad = Math.max(0.1, input.essentialLoadKw);
  const startFactor = input.hasPumpOrFridge ? 1.55 : 1.25;
  const powerFactor = input.mode === 'generator' ? 0.8 : 0.9;
  const recommendedGeneratorKva = Number(((safeLoad * startFactor) / powerFactor).toFixed(1));

  const switchPoles: 2 | 4 = input.phases === 3 ? 4 : 2;
  const recommendedSwitchA = input.incomerA <= 40 ? 40 : input.incomerA <= 63 ? 63 : 80;

  const eff = 0.88; // inverter efficiency
  const dod = Math.max(0.3, Math.min(0.95, input.dodPct / 100));
  const requiredBatteryWh = Math.round((safeLoad * 1000 * Math.max(0.25, input.autonomyHours)) / (eff * dod));
  const requiredBatteryAh = Math.round(requiredBatteryWh / input.batteryVoltage);

  const voltage = input.phases === 3 ? 400 : 230;
  const loadA =
    input.phases === 3
      ? (safeLoad * 1000) / (Math.sqrt(3) * voltage * powerFactor)
      : (safeLoad * 1000) / (voltage * powerFactor);
  const backupCableCuMm2 = loadA <= 16 ? 2.5 : loadA <= 25 ? 4 : loadA <= 32 ? 6 : loadA <= 50 ? 10 : 16;

  const notes = [
    `Перекидной рубильник «I – 0 – II» ставьте строго ${switchPoles}P (с разрывом рабочего нуля N!) номиналом не ниже ${recommendedSwitchA} А.`,
    'Запрещено подключать генератор через «вилка-вилка» в розетку — это смертельно опасно для электриков на линии!',
    'Для фазозависимого газового котла требуется сквозная нейтраль (у ИБП) либо корректное заземление одного вывода генератора согласно паспорту котла.',
  ];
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
  needsContactor: boolean;
  monthlyKwh: number;
  monthlyCostRub: number;
  rcdNote: string;
}

export function calculateUnderfloorHeating(input: FloorHeatingInput): FloorHeatingResult {
  const freeFraction = Math.max(0.1, Math.min(1, 1 - input.furniturePct / 100));
  const heatedAreaM2 = Number((Math.max(0.5, input.totalAreaM2) * freeFraction).toFixed(1));
  const totalPowerW = Math.round(heatedAreaM2 * Math.max(50, input.specificPowerWm2));
  const currentA = Number((totalPowerW / 230).toFixed(2));
  const recommendedBreakerA = [6, 10, 16, 20, 25, 32].find((b) => b >= currentA) ?? 32;
  const recommendedCableMm2 = recommendedBreakerA <= 10 ? 1.5 : recommendedBreakerA <= 16 ? 2.5 : recommendedBreakerA <= 25 ? 4 : 6;
  const needsContactor = totalPowerW > 3200 || currentA > 14;

  const monthlyKwh = Math.round(
    (totalPowerW / 1000) * Math.max(0, input.hoursPerDay) * (Math.max(10, input.dutyCyclePct) / 100) * 30,
  );
  const monthlyCostRub = Math.round(monthlyKwh * Math.max(0, input.tariffRub));

  return {
    heatedAreaM2,
    totalPowerW,
    currentA,
    recommendedBreakerA,
    recommendedCableMm2,
    needsContactor,
    monthlyKwh,
    monthlyCostRub,
    rcdNote: !needsContactor
      ? 'Обязательно УЗО 30 мА (для влажного санузла оптимально 10 мА), тип A.'
      : 'Мощность > 3,2 кВт (ток > 14 А): разделите на 2 зоны / мата или используйте контактор + групповое УЗО 30 мА, тип A.',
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
  chargeTimeHours: number;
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
  const rho = 0.0175;
  const factor = phasesUsed === 3 ? Math.sqrt(3) : 2;

  let recommendedCableCuMm2 = 16;
  let voltageDropPct = 0;
  for (const s of sections) {
    if (maxSafe[s] < recommendedBreakerA) continue;
    const dropV = (factor * currentA * Math.max(1, input.lengthM) * rho) / s;
    const pct = (dropV / voltage) * 100;
    recommendedCableCuMm2 = s;
    voltageDropPct = pct;
    if (pct <= 3) break;
  }

  const chargeTimeHours = Number(((Math.max(10, input.batteryKwh) * 0.8) / (input.chargerPowerKw * 0.9)).toFixed(1));
  const incomerPowerPerPhaseA = input.houseIncomerA;
  const baseA =
    input.housePhases === 3
      ? (input.baseLoadKw * 1000) / (Math.sqrt(3) * 400)
      : (input.baseLoadKw * 1000) / 230;
  const headroomOk =
    phasesUsed <= input.housePhases && baseA + currentA <= incomerPowerPerPhaseA;
  const dlmRecommended = !headroomOk || baseA + currentA > incomerPowerPerPhaseA * 0.85;

  return {
    phasesUsed,
    currentA,
    recommendedBreakerA,
    recommendedCableCuMm2,
    voltageDropPct: Number(voltageDropPct.toFixed(2)),
    chargeTimeHours,
    headroomOk,
    dlmRecommended,
    rcdRecommendation:
      'По ГОСТ Р 50571.7.722-2017 (п. 722.531.2) и ГОСТ IEC 61851-1 требуется индивидуальная линия и либо УДТ типа B (30 мА), либо УДТ типа A/F (30 мА) + встроенный в зарядную станцию датчик утечки постоянной составляющей RDC-DD 6 мА DC (IEC 62955).',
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
  recommendedVa: number;
  standardNominalKva: number;
  recommendedType: string;
  comparisonNote: string;
}

export function calculateStabilizer(input: StabilizerInput): StabilizerResult {
  const safeMinU = Math.max(110, Math.min(220, input.minInputVoltageV));
  // Stabilizers derate proportionally as input voltage drops below 220V
  const deratingFactor = Number(Math.max(0.45, safeMinU / 220).toFixed(2));
  const surgeFactor = input.hasMotorSurge ? 1.5 : 1.0;
  const reserveFactor = 1.25;

  const recommendedVa = Math.round((Math.max(200, input.totalLoadW) * surgeFactor * reserveFactor) / deratingFactor);
  const stdKva = [1, 1.5, 2, 3, 5, 8, 10, 12, 15, 20];
  const standardNominalKva = stdKva.find((k) => k * 1000 >= recommendedVa) ?? Math.ceil(recommendedVa / 1000);

  let recommendedType = 'Симисторный / тиристорный';
  let comparisonNote = 'Бесшумный, быстрое переключение (10–20 мс), ресурс 10+ лет. Оптимален для дома и дачи.';
  if (input.loadKind === 'electronics' || input.loadKind === 'boiler_fridge') {
    recommendedType = 'Инверторный (двойного преобразования)';
    comparisonNote =
      'Идеальная синусоида ±2%, мгновенная реакция (0 мс), держит просадки до 90–110 В. Лучший выбор для газового котла, сервера и дорогой техники.';
  } else if (input.loadKind === 'workshop') {
    recommendedType = 'Симисторный (или релейный с запасом ×2)';
    comparisonNote = 'Релейные модели (напр., класс АСН-5000) дешевле, но щёлкают при скачках и имеют изнашиваемые контакты — берите с запасом по мощности.';
  }

  return {
    deratingFactor,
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
  const rFeeder = (2 * Math.max(0, input.feederLengthM) * feederRho) / Math.max(1, input.feederSectionMm2);
  const rLine = (2 * Math.max(0, input.lineLengthM) * rhoCuHot) / Math.max(1, input.lineSectionMm2);
  const totalLoopOhm = Number((Math.max(0.05, input.gridImpedanceOhm) + rFeeder + rLine).toFixed(3));

  // Conservative voltage factor 0.95 × 230V = 218.5V
  const iscMinA = Math.round((230 * 0.95) / totalLoopOhm);
  const safety = 1.15;
  const curveBMaxA = Math.round(input.breakerRatingA * 5 * safety);
  const curveCMaxA = Math.round(input.breakerRatingA * 10 * safety);
  const curveDMaxA = Math.round(input.breakerRatingA * 20 * safety);

  const curveBOk = iscMinA >= curveBMaxA;
  const curveCOk = iscMinA >= curveCMaxA;
  const curveDOk = iscMinA >= curveDMaxA;

  let recommendation = 'Автоматы B, C и D отключатся мгновенно (электромагнитный расцепитель).';
  if (!curveBOk) {
    recommendation = 'КРИТИЧНО: тока КЗ недостаточно даже для автомата B! Увеличьте сечение линии, проверьте вводной стояк или снизьте номинал автомата + обязательно используйте УЗО.';
  } else if (!curveCOk) {
    recommendation = 'Для этой линии НЕЛЬЗЯ ставить характеристику C — ставьте строго автомат кривой B (и УЗО)!';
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
  recommendedName: string;
} {
  const totalCableAreaMm2 = entries.reduce((acc, e) => {
    const r = Math.max(0.5, e.outerDiameterMm) / 2;
    return acc + Math.PI * r * r * Math.max(0, e.count);
  }, 0);

  const options = CONDUIT_SIZES.map((c) => {
    const fillPct = c.innerAreaMm2 > 0 ? Number(((totalCableAreaMm2 / c.innerAreaMm2) * 100).toFixed(1)) : 0;
    return {
      name: c.name,
      innerAreaMm2: Math.round(c.innerAreaMm2),
      fillPct,
      fitsRule40: fillPct <= 40,
    };
  });

  const best = options.find((o) => o.fitsRule40);
  return {
    totalCableAreaMm2: Number(totalCableAreaMm2.toFixed(1)),
    options,
    recommendedName: best ? best.name : 'Нужен отдельный лоток / разнести на 2 гофры',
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
  // Maintenance & utilization factor ~1.35 for typical residential ceilings
  const requiredLumens = Math.round(Math.max(1, input.areaM2) * Math.max(50, input.targetLux) * 1.35);
  const fixtureCount = Math.max(1, Math.ceil(requiredLumens / Math.max(100, input.fixtureLumens)));
  const rawLedW = Math.max(0, input.ledStripWatts);
  const recommendedPsuWatts = rawLedW > 0 ? Math.ceil((rawLedW * 1.3) / 10) * 10 : 0;
  return {
    requiredLumens,
    fixtureCount,
    recommendedPsuWatts,
    recommendedLedCurrent24vA: Number((rawLedW / 24).toFixed(1)),
    recommendedLedCurrent12vA: Number((rawLedW / 12).toFixed(1)),
  };
}
