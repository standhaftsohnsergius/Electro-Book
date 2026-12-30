import type { ShieldAnalysis, ShieldConfig } from '../types/electrical';
import type { BomItem } from '../lib/shieldEngine';

export type PriceTier = 'budget' | 'standard' | 'premium';

export interface EnclosureItem {
  id: string;
  brand: string;
  series: string;
  modules: number;
  rows: number;
  modulesPerRow: number;
  mounting: 'встраиваемый' | 'навесной';
  ip: string;
  material: 'пластик' | 'металл';
  dimensionsMm: string; // В×Ш×Г
  tier: PriceTier;
  busbarNote: string;
  approxPriceRub: number;
}

export const ENCLOSURE_CATALOG: EnclosureItem[] = [
  {
    id: 'iek-shrn-12',
    brand: 'IEK',
    series: 'ЩРН-12 / TITAN',
    modules: 12,
    rows: 1,
    modulesPerRow: 12,
    mounting: 'навесной',
    ip: 'IP54',
    material: 'металл',
    dimensionsMm: '265×310×120',
    tier: 'budget',
    busbarNote: 'Шина N/PE в комплекте, для ЩУ и гаража',
    approxPriceRub: 2900,
  },
  {
    id: 'tekfor-bnk-18',
    brand: 'Tekfor',
    series: 'BNK 41-18',
    modules: 18,
    rows: 1,
    modulesPerRow: 18,
    mounting: 'навесной',
    ip: 'IP41',
    material: 'пластик',
    dimensionsMm: '250×410×115',
    tier: 'standard',
    busbarNote: 'Держатели шин N/PE, съёмная рама',
    approxPriceRub: 3200,
  },
  {
    id: 'abb-m65-18',
    brand: 'ABB',
    series: 'Mistral65 18M',
    modules: 18,
    rows: 1,
    modulesPerRow: 18,
    mounting: 'навесной',
    ip: 'IP65',
    material: 'пластик',
    dimensionsMm: '250×430×155',
    tier: 'premium',
    busbarNote: 'Усиленный уличный корпус с шинами N/PE',
    approxPriceRub: 6800,
  },
  {
    id: 'ekf-shrn-p-24',
    brand: 'EKF',
    series: 'ЩРН-П 24M',
    modules: 24,
    rows: 2,
    modulesPerRow: 12,
    mounting: 'навесной',
    ip: 'IP41',
    material: 'пластик',
    dimensionsMm: '360×285×100',
    tier: 'budget',
    busbarNote: 'Компактный, за рейками тесно — нужен запас',
    approxPriceRub: 2400,
  },
  {
    id: 'hager-volta-24',
    brand: 'Hager',
    series: 'Volta VU24NC',
    modules: 24,
    rows: 2,
    modulesPerRow: 12,
    mounting: 'встраиваемый',
    ip: 'IP30',
    material: 'пластик',
    dimensionsMm: '505×348×94',
    tier: 'premium',
    busbarNote: 'Металлическая дверца, шины QuickConnect',
    approxPriceRub: 8900,
  },
  {
    id: 'tekfor-bkp-24',
    brand: 'Tekfor',
    series: 'BKP 65-24',
    modules: 24,
    rows: 2,
    modulesPerRow: 12,
    mounting: 'навесной',
    ip: 'IP65',
    material: 'пластик',
    dimensionsMm: '420×310×140',
    tier: 'standard',
    busbarNote: 'Отлично подходит для бани, гаража и мастерской',
    approxPriceRub: 4300,
  },
  {
    id: 'iek-shrn-36',
    brand: 'IEK',
    series: 'ЩРН-36 PRIME',
    modules: 36,
    rows: 3,
    modulesPerRow: 12,
    mounting: 'навесной',
    ip: 'IP54',
    material: 'металл',
    dimensionsMm: '540×310×120',
    tier: 'budget',
    busbarNote: 'Базовые шины, есть место под ввод снизу',
    approxPriceRub: 4900,
  },
  {
    id: 'hager-golf-36',
    brand: 'Hager',
    series: 'Golf VS312',
    modules: 36,
    rows: 3,
    modulesPerRow: 12,
    mounting: 'навесной',
    ip: 'IP40',
    material: 'пластик',
    dimensionsMm: '500×282×99',
    tier: 'premium',
    busbarNote: 'Удобная разводка, качественные держатели шин',
    approxPriceRub: 9200,
  },
  {
    id: 'se-easy9-36',
    brand: 'Systeme Electric',
    series: 'City9 Box 36M',
    modules: 36,
    rows: 3,
    modulesPerRow: 12,
    mounting: 'встраиваемый',
    ip: 'IP40',
    material: 'пластик',
    dimensionsMm: '575×310×110',
    tier: 'standard',
    busbarNote: 'Клеммы N/PE, съёмная рама для сборки на столе',
    approxPriceRub: 5600,
  },
  {
    id: 'tekfor-bnk-54',
    brand: 'Tekfor',
    series: 'BNK 41-54',
    modules: 54,
    rows: 3,
    modulesPerRow: 18,
    mounting: 'навесной',
    ip: 'IP41',
    material: 'пластик',
    dimensionsMm: '560×410×115',
    tier: 'standard',
    busbarNote: 'Народный стандарт под 3Ф щиты 18M в ряд',
    approxPriceRub: 6900,
  },
  {
    id: 'abb-m41-54',
    brand: 'ABB',
    series: 'Mistral41W 54M',
    modules: 54,
    rows: 3,
    modulesPerRow: 18,
    mounting: 'навесной',
    ip: 'IP41',
    material: 'пластик',
    dimensionsMm: '600×430×120',
    tier: 'premium',
    busbarNote: 'Просторно за DIN-рейками, модульные шины N/PE',
    approxPriceRub: 16500,
  },
  {
    id: 'dkc-st-54',
    brand: 'DKC',
    series: 'RAM base / ST IP66',
    modules: 54,
    rows: 3,
    modulesPerRow: 18,
    mounting: 'навесной',
    ip: 'IP66',
    material: 'металл',
    dimensionsMm: '600×400×200',
    tier: 'standard',
    busbarNote: 'Глубина 200 мм — идеально под клеммы и автоматику',
    approxPriceRub: 12900,
  },
  {
    id: 'hager-volta-48',
    brand: 'Hager',
    series: 'Volta VU48NC',
    modules: 48,
    rows: 4,
    modulesPerRow: 12,
    mounting: 'встраиваемый',
    ip: 'IP30',
    material: 'пластик',
    dimensionsMm: '755×348×94',
    tier: 'premium',
    busbarNote: 'Съёмная металлическая дверца, QuickConnect',
    approxPriceRub: 14900,
  },
  {
    id: 'abb-uk600-60',
    brand: 'ABB',
    series: 'UK660 / 60M (5×12)',
    modules: 60,
    rows: 5,
    modulesPerRow: 12,
    mounting: 'встраиваемый',
    ip: 'IP30',
    material: 'пластик',
    dimensionsMm: '872×384×97',
    tier: 'premium',
    busbarNote: 'Сменная дверца, огромный короб для кабелей',
    approxPriceRub: 19800,
  },
  {
    id: 'iek-shrn-72',
    brand: 'IEK',
    series: 'ЩРН-72 PRIME',
    modules: 72,
    rows: 4,
    modulesPerRow: 18,
    mounting: 'навесной',
    ip: 'IP54',
    material: 'металл',
    dimensionsMm: '760×410×140',
    tier: 'budget',
    busbarNote: 'Выгодный большой шкаф под дом с автоматикой',
    approxPriceRub: 9800,
  },
  {
    id: 'abb-m41-72',
    brand: 'ABB',
    series: 'Mistral41W 72M',
    modules: 72,
    rows: 4,
    modulesPerRow: 18,
    mounting: 'навесной',
    ip: 'IP41',
    material: 'пластик',
    dimensionsMm: '735×430×120',
    tier: 'premium',
    busbarNote: 'Свободная укладка жгутов, идеален для 3Ф + УД',
    approxPriceRub: 21500,
  },
  {
    id: 'se-kaedra-72',
    brand: 'Systeme Electric',
    series: 'Kaedra / City9 Box 72M',
    modules: 72,
    rows: 4,
    modulesPerRow: 18,
    mounting: 'навесной',
    ip: 'IP65',
    material: 'пластик',
    dimensionsMm: '842×448×160',
    tier: 'standard',
    busbarNote: 'Глубокий корпус IP65 для котельной или мастерской',
    approxPriceRub: 15800,
  },
  {
    id: 'iek-shrn-96',
    brand: 'IEK',
    series: 'ЩРН-96 / TITAN 5',
    modules: 96,
    rows: 4,
    modulesPerRow: 24,
    mounting: 'навесной',
    ip: 'IP54',
    material: 'металл',
    dimensionsMm: '800×550×160',
    tier: 'budget',
    busbarNote: 'Просторный металлический шкаф под большой дом и автоматику',
    approxPriceRub: 14500,
  },
  {
    id: 'dkc-ram-96',
    brand: 'DKC',
    series: 'RAM block / ST 96M',
    modules: 96,
    rows: 4,
    modulesPerRow: 24,
    mounting: 'навесной',
    ip: 'IP65',
    material: 'металл',
    dimensionsMm: '850×600×200',
    tier: 'standard',
    busbarNote: 'Глубина 200 мм — удобно под DIN-клеммы, БП и контроллеры',
    approxPriceRub: 21800,
  },
  {
    id: 'abb-at-108',
    brand: 'ABB',
    series: 'TwinLine / Mistral65 108M',
    modules: 108,
    rows: 6,
    modulesPerRow: 18,
    mounting: 'навесной',
    ip: 'IP55',
    material: 'металл',
    dimensionsMm: '1100×550×225',
    tier: 'premium',
    busbarNote: 'Промышленный запас под умный дом, АВР и резерв',
    approxPriceRub: 42500,
  },
];

export function getMatchingEnclosures(shield: ShieldConfig, analysis: ShieldAnalysis): EnclosureItem[] {
  const minMods = Math.max(analysis.usedModules, analysis.recommendedBoxModules);
  const matching = ENCLOSURE_CATALOG.filter((e) => e.modules >= minMods);
  if (matching.length === 0) {
    return ENCLOSURE_CATALOG.slice(-3);
  }
  const exactOrNext = matching.filter((e) => e.modules <= minMods + 24);
  const pool = exactOrNext.length > 0 ? exactOrNext : matching.slice(0, 4);

  // Prefer matching row width when possible
  return [...pool].sort((a, b) => {
    const aRowMatch = a.modulesPerRow === shield.modulesPerRail ? 0 : 1;
    const bRowMatch = b.modulesPerRow === shield.modulesPerRail ? 0 : 1;
    if (a.modules !== b.modules) return a.modules - b.modules;
    if (aRowMatch !== bRowMatch) return aRowMatch - bRowMatch;
    return a.approxPriceRub - b.approxPriceRub;
  }).slice(0, 6);
}

const TIER_MULTIPLIER: Record<PriceTier, number> = {
  budget: 1.0,
  standard: 1.75,
  premium: 3.1,
};

function guessBaseUnitPriceRub(item: BomItem, poles?: number): number {
  const cat = item.category.toLowerCase();
  const spec = item.spec.toLowerCase();
  const inferredPoles =
    poles ??
    (spec.includes('4p') ? 4 : spec.includes('3p') ? 3 : spec.includes('2p') ? 2 : spec.includes('1p') ? 1 : 0);
  const is3or4P = inferredPoles >= 3;

  if (cat.includes('рубильник (вн)')) return is3or4P ? 1450 : 950;
  if (cat.includes('перекидной') || cat.includes('авр')) return is3or4P ? 3600 : 2400;
  if (cat.includes('предохранитель')) return is3or4P ? 1950 : 950;
  if (cat.includes('автомат') && !cat.includes('дифавтомат')) {
    if (inferredPoles === 4) return 1550;
    if (inferredPoles === 3) return 1200;
    if (inferredPoles === 2) return 800;
    return 420;
  }
  if (cat.includes('узо')) {
    if (spec.includes('-s') || spec.includes('100ма') || spec.includes('300ма')) return is3or4P ? 4900 : 3900;
    if (spec.includes('10ма')) return is3or4P ? 4400 : 3400;
    return is3or4P ? 3200 : 2400;
  }
  if (cat.includes('дифавтомат')) {
    if (is3or4P) return spec.includes('10ма') ? 5900 : 4600;
    return spec.includes('10ма') ? 4100 : 2800;
  }
  if (cat.includes('реле напряжения')) return is3or4P ? 4800 : 2300;
  if (cat.includes('реле приоритета')) return 3200;
  if (cat.includes('блок питания')) return 2600;
  if (cat.includes('счётчик') || cat.includes('энергомонитор')) return spec.includes('3ф') ? 4800 : 2100;
  if (cat.includes('узип')) return is3or4P ? 6400 : 3800;
  if (cat.includes('контактор')) return is3or4P ? 2600 : 1850;
  if (cat.includes('умное')) return 3800;
  if (cat.includes('кросс')) {
    if (spec.includes('×15')) return 1950;
    if (spec.includes('×11')) return 1500;
    return 1100;
  }
  if (cat.includes('клемм')) return 900;
  if (cat.includes('корпус')) {
    const m = spec.match(/(\d+)\s*мод/);
    const mods = m ? Number(m[1]) : 36;
    if (mods <= 18) return 2900;
    if (mods <= 24) return 3200;
    if (mods <= 36) return 4900;
    if (mods <= 54) return 6900;
    if (mods <= 72) return 9800;
    if (mods <= 96) return 14500;
    return 21500;
  }
  if (cat.includes('провод')) return spec.includes('16 мм') ? 290 : spec.includes('1,5 мм') ? 42 : 145; // per meter
  if (cat.includes('наконечник')) return 6; // per ferrule
  if (cat.includes('шины') || cat.includes('распредблок')) return spec.includes('в кросс-модуле 4×n') ? 750 : 1100;
  return 600;
}

export function estimateBomUnitPrice(item: BomItem, tier: PriceTier, poles?: number): number {
  const base = guessBaseUnitPriceRub(item, poles);
  // Consumables scale less dramatically across brand tiers
  const isConsumable =
    item.category.toLowerCase().includes('провод') || item.category.toLowerCase().includes('наконечник');
  const mult = isConsumable ? 1 + (TIER_MULTIPLIER[tier] - 1) * 0.25 : TIER_MULTIPLIER[tier];
  const raw = base * mult;
  return raw >= 1000 ? Math.round(raw / 50) * 50 : raw >= 50 ? Math.round(raw / 10) * 10 : Math.round(raw);
}

export function estimateBomCost(
  bom: BomItem[],
  tier: PriceTier,
  overrides: Record<string, number> = {},
): { items: { key: string; unitPrice: number; totalPrice: number }[]; totalRub: number } {
  const items = bom.map((item) => {
    const unitPrice = overrides[item.key] ?? estimateBomUnitPrice(item, tier);
    return { key: item.key, unitPrice, totalPrice: unitPrice * item.qty };
  });
  return {
    items,
    totalRub: items.reduce((acc, i) => acc + i.totalPrice, 0),
  };
}
