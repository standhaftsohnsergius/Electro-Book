import type {
  AuditFinding,
  DinModule,
  ModuleKind,
  PhaseLoadStats,
  ShieldAnalysis,
  ShieldConfig,
} from '../types/electrical';

export const MAX_BREAKER_FOR_CABLE_CU: Record<number, number> = {
  1.5: 10,
  2.5: 16,
  4: 25,
  6: 32,
  10: 50,
  16: 63,
};

export const MODULE_KIND_LABELS: Record<ModuleKind, string> = {
  load_switch: 'Рубильник (ВН)',
  mcb: 'Автомат (АВ)',
  rcd: 'УЗО (ВДТ)',
  rcbo: 'Дифавтомат (АВДТ)',
  voltage_relay: 'Реле напряжения (РН)',
  meter: 'Счётчик / Монитор',
  spd: 'УЗИП / ОПН',
  contactor: 'Контактор',
  smart_relay: 'Умное / имп. реле',
  cross_module: 'Кросс-модуль',
  terminals: 'Клеммы DIN',
  priority_relay: 'Реле приоритета (ОМ)',
  dc_psu: 'Блок питания DC',
  ats: 'Перекидной I-0-II / АВР',
};

const STANDARD_ENCLOSURES = [12, 18, 24, 36, 54, 72, 96, 120, 144];

export function getRecommendedInternalWireMm2(incomerRating: number): number {
  if (incomerRating <= 32) return 6;
  if (incomerRating <= 50) return 10;
  return 16;
}

export function isClass1Spd(label: string): boolean {
  return /(?:^|[^A-ZА-ЯЁ0-9])(I\+II|I(?!I)|T1|Т1|B|B\+C|1\+2|класс\s*1|тип\s*1)(?![A-ZА-ЯЁ0-9])/i.test(label);
}

export function getRecommendedBoxModules(usedModules: number): number {
  const withReserve = Math.ceil(usedModules * 1.28);
  return STANDARD_ENCLOSURES.find((size) => size >= withReserve) ?? Math.ceil(withReserve / 24) * 24;
}

export function formatModuleCode(mod: DinModule): string {
  switch (mod.kind) {
    case 'load_switch':
      return `ВН ${mod.poles}P ${mod.ratedCurrent}А`;
    case 'mcb':
      return `${mod.curve ?? 'B'}${mod.ratedCurrent} ${mod.poles}P`;
    case 'rcd':
      return `УЗО ${mod.poles}P ${mod.ratedCurrent}А/${mod.rcdLeakageMa ?? 30}мА ${mod.rcdType ?? 'A'}`;
    case 'rcbo':
      return `ДИФ ${mod.poles}P ${mod.curve ?? 'C'}${mod.ratedCurrent}/${mod.rcdLeakageMa ?? 30}мА ${mod.rcdType ?? 'A'}`;
    case 'voltage_relay':
      return `РН ${mod.poles >= 3 ? '3P ' : ''}${mod.ratedCurrent}А`;
    case 'meter':
      return mod.poles >= 3 ? 'СЧ/ЭМ 3Ф' : 'ВАР/ЭМ 1Ф';
    case 'spd':
      return `УЗИП ${mod.poles}P`;
    case 'contactor':
      return `КМ ${mod.ratedCurrent}А ${mod.poles}P`;
    case 'smart_relay':
      return `SMART ${mod.ratedCurrent}А`;
    case 'cross_module': {
      const holes = mod.crossHoles ?? 7;
      return mod.crossMode === 'neutrals' ? `КРОСС 4×${holes} (4×N)` : `КРОСС ${mod.poles}×${holes}`;
    }
    case 'terminals':
      return `КЛЕММЫ ${mod.modules}M`;
    case 'priority_relay':
      return `ОМ ${mod.poles >= 3 ? '3P ' : ''}${mod.ratedCurrent}А`;
    case 'dc_psu':
      return `БП ${mod.dcOutputVolts ?? 24}В ${mod.dcOutputWatts ?? 100}Вт`;
    case 'ats':
      return `АВР/I-0-II ${mod.poles}P ${mod.ratedCurrent}А`;
  }
}

export interface NeutralCrossSlot {
  crossModId: string;
  slotIndex: 1 | 2 | 3 | 4;
  inTermId: 'N1_in' | 'N2_in' | 'N3_in' | 'N4_in';
  outTermId: 'N1_out' | 'N2_out' | 'N3_out' | 'N4_out';
  rcdId: string;
}

export function getNeutralCrossSlots(shield: ShieldConfig): Map<string, NeutralCrossSlot> {
  const result = new Map<string, NeutralCrossSlot>();
  const neutralCrosses = shield.modules.filter(
    (m) => m.kind === 'cross_module' && m.crossMode === 'neutrals',
  );
  if (neutralCrosses.length === 0) return result;
  const groupRcds = shield.modules.filter(
    (m) => m.kind === 'rcd' && (m.rcdLeakageMa ?? 30) < 100,
  );
  let rcdCursor = 0;
  for (const cross of neutralCrosses) {
    for (const slotIndex of [1, 2, 3, 4] as const) {
      const rcd = groupRcds[rcdCursor];
      if (!rcd) break;
      result.set(rcd.id, {
        crossModId: cross.id,
        slotIndex,
        inTermId: `N${slotIndex}_in`,
        outTermId: `N${slotIndex}_out`,
        rcdId: rcd.id,
      });
      rcdCursor++;
    }
  }
  return result;
}

export function analyzeShield(shield: ShieldConfig): ShieldAnalysis {
  const findings: AuditFinding[] = [];
  const railUsage = Array.from({ length: shield.railCount }, () => 0);

  for (const mod of shield.modules) {
    if (mod.railIndex >= 0 && mod.railIndex < railUsage.length) {
      railUsage[mod.railIndex] += mod.modules;
    }
  }

  const usedModules = shield.modules.reduce((acc, m) => acc + m.modules, 0);
  const totalSlots = shield.railCount * shield.modulesPerRail;
  const freeSlots = Math.max(0, totalSlots - usedModules);
  const reservePct = totalSlots > 0 ? Math.round((freeSlots / totalSlots) * 100) : 0;
  const recommendedBoxModules = getRecommendedBoxModules(usedModules);

  // 1. Rail overflow check
  railUsage.forEach((used, idx) => {
    if (used > shield.modulesPerRail) {
      findings.push({
        id: `rail-overflow-${idx}`,
        severity: 'error',
        title: `Переполнение DIN-рейки №${idx + 1}`,
        detail: `Занято ${used} мод. из ${shield.modulesPerRail} доступных. Перенесите часть аппаратов на другую рейку или увеличьте ширину ряда.`,
        ruleRef: 'Компоновка щита',
      });
    }
  });

  // 2. Load switch check
  const loadSwitches = shield.modules.filter((m) => m.kind === 'load_switch');
  const incomerBreakers = shield.modules.filter(
    (m) => m.kind === 'mcb' && (m.poles === 3 || m.poles === 4 || (shield.phases === 1 && m.poles === 2)) && m.ratedCurrent >= shield.incomerRating,
  );

  if (loadSwitches.length === 0 && incomerBreakers.length === 0) {
    findings.push({
      id: 'no-load-switch',
      severity: 'warning',
      title: 'Нет вводного рубильника (выключателя нагрузки)',
      detail: 'Рекомендуется поставить вводной рубильник (номиналом ≥ вводного автомата), чтобы быстро обесточивать весь щит в одной интуитивно заметной точке.',
      ruleRef: 'Практика сборки',
    });
  } else {
    const mainSwitch = loadSwitches[0];
    const meteringIncomerMcb = !mainSwitch ? incomerBreakers[0] : undefined;
    if (mainSwitch && mainSwitch.ratedCurrent < shield.incomerRating) {
      findings.push({
        id: `switch-underrated-${mainSwitch.id}`,
        severity: 'error',
        title: `Рубильник «${mainSwitch.label}» слабее вводного автомата`,
        detail: `Номинал рубильника ${mainSwitch.ratedCurrent} А меньше вводного автомата ${shield.incomerRating} А — контакты могут перегреваться. Возьмите рубильник ≥ ${Math.max(40, shield.incomerRating)} А (оптимально 63 А).`,
        moduleId: mainSwitch.id,
        ruleRef: 'ПУЭ 3.1',
      });
    }
    const ttIncomerDev = mainSwitch ?? meteringIncomerMcb;
    if (shield.earthing === 'TT' && ttIncomerDev) {
      const needsNeutralBreak = (shield.phases === 3 && ttIncomerDev.poles < 4) || (shield.phases === 1 && ttIncomerDev.poles < 2);
      if (needsNeutralBreak) {
        findings.push({
          id: `tt-neutral-break-${ttIncomerDev.id}`,
          severity: 'error',
          title: `В системе TT вводной ${ttIncomerDev.kind === 'mcb' ? 'автомат' : 'рубильник'} должен разрывать ноль`,
          detail: `Сейчас выбран ${ttIncomerDev.poles}P аппарат. В схеме TT рабочий ноль N нужно отключать вместе с фазами (4P для 3Ф или 2P для 1Ф).`,
          moduleId: ttIncomerDev.id,
          ruleRef: 'ГОСТ Р 50571.5.53 / ПУЭ 1.7.145',
        });
      }
    }
  }

  // 3. Voltage relays check & explicit shield purpose
  const voltageRelays = shield.modules.filter((m) => m.kind === 'voltage_relay');
  const isMetering = (shield.purpose ?? (shield.id === 'preset-pole-3f-15kw' ? 'metering' : 'distribution')) === 'metering';

  if (voltageRelays.length === 0 && !isMetering) {
    findings.push({
      id: 'no-voltage-relay',
      severity: 'warning',
      title: 'Нет реле напряжения (защиты от обрыва нуля)',
      detail: 'В жилых щитах реле напряжения (например, РН-263Т или УЗМ-51М) обязательно для защиты бытовой техники от перенапряжений и обрыва нейтрали.',
      ruleRef: 'Защита техники',
    });
  } else if (voltageRelays.length > 0) {
    const underratedVr = voltageRelays.find((vr) => vr.ratedCurrent < shield.incomerRating);
    const has3pVr = voltageRelays.some((vr) => vr.poles >= 3 || vr.phase === '3P');
    const isSingle3pVr = shield.phases === 3 && !isMetering && voltageRelays.length === 1 && voltageRelays[0].poles >= 3;
    const coveredPhases = new Set(voltageRelays.map((vr) => vr.phase));
    const missingPhases = (['L1', 'L2', 'L3'] as const).filter((p) => !coveredPhases.has(p));

    if (underratedVr) {
      findings.push({
        id: `vr-underrated-${underratedVr.id}`,
        severity: 'error',
        title: `Реле напряжения «${underratedVr.label}» меньше вводного тока`,
        detail: `Номинал контактов реле (${underratedVr.ratedCurrent} А) меньше вводного автомата (${shield.incomerRating} А). Используйте РН на 63 А или коммутацию через контактор.`,
        moduleId: underratedVr.id,
        ruleRef: 'Номиналы',
      });
    }
    if (isSingle3pVr) {
      findings.push({
        id: `single-3p-vr-${voltageRelays[0].id}`,
        severity: 'warning',
        title: 'Одно 3-фазное реле напряжения отключит сразу весь дом',
        detail: 'Для дома с однофазными потребителями лучше поставить 3 отдельных однофазных РН (на L1, L2, L3): при аварии одной фазы две другие продолжат работать.',
        moduleId: voltageRelays[0].id,
        ruleRef: 'Отказоустойчивость',
      });
    } else if (!underratedVr && shield.phases === 3 && !isMetering && !has3pVr && missingPhases.length > 0) {
      findings.push({
        id: 'vr-partial-phases',
        severity: 'warning',
        title: `Реле напряжения не защищает фазы: ${missingPhases.join(', ')}`,
        detail: `В 3-фазном щите однофазное РН установлено только на часть фаз. При обрыве нуля техника на ${missingPhases.join(', ')} останется без защиты — добавьте РН на эти фазы.`,
        moduleId: voltageRelays[0].id,
        ruleRef: 'Защита техники',
      });
    } else if (!underratedVr) {
      findings.push({
        id: 'vr-ok',
        severity: 'pass',
        title: 'Защита от перенапряжений установлена корректно',
        detail: shield.phases === 3 && missingPhases.length === 0
          ? 'Установлены раздельные однофазные реле напряжения на L1, L2 и L3 — авария на одной фазе не погасит весь дом.'
          : 'Техника защищена от обрыва нуля и скачков напряжения.',
      });
    }
  }

  // 4. Cable vs Breaker check (with safe floor lookup for non-standard sections)
  const cuSectionsAsc = Object.keys(MAX_BREAKER_FOR_CABLE_CU).map(Number).sort((a, b) => a - b);
  const maxBreakerForCu = (sec: number): number => {
    if (MAX_BREAKER_FOR_CABLE_CU[sec] !== undefined) return MAX_BREAKER_FOR_CABLE_CU[sec];
    let best = 0;
    for (const s of cuSectionsAsc) {
      if (s <= sec) best = MAX_BREAKER_FOR_CABLE_CU[s];
    }
    return best;
  };
  const outgoingLines = shield.modules.filter((m) => m.kind === 'mcb' || m.kind === 'rcbo');
  let cableErrors = 0;

  for (const mod of outgoingLines) {
    if (mod.cableSection && mod.cableSection > 0) {
      const maxA = maxBreakerForCu(mod.cableSection);
      if (mod.ratedCurrent > maxA) {
        cableErrors++;
        findings.push({
          id: `cable-over-${mod.id}`,
          severity: 'error',
          title: `Кабель ${mod.cableSection} мм² не защищён автоматом ${mod.ratedCurrent} А («${mod.label}»)`,
          detail: maxA > 0
            ? `Для медного кабеля ${mod.cableSection} мм² максимальный допустимый номинал автомата — ${maxA} А! Иначе при перегрузке изоляция расплавится раньше, чем отключится автомат.`
            : `Сечение меди ${mod.cableSection} мм² слишком мало (< 1,5 мм²) для защиты силовым автоматом ${mod.ratedCurrent} А.`,
          moduleId: mod.id,
          ruleRef: 'ГОСТ Р 50571.4.43 / ГОСТ 31996',
        });
      }
    }
  }

  if (outgoingLines.length > 0 && cableErrors === 0) {
    findings.push({
      id: 'cables-ok',
      severity: 'pass',
      title: 'Все кабели соответствуют номиналам автоматов',
      detail: 'Связка «сечение меди → номинал автомата» выдержана без риска перегрева кабельных линий.',
    });
  }

  // 4b. Comprehensive phase consistency checks (1Ф shields, RCBOs, RCDs)
  if (shield.phases === 1) {
    for (const mod of shield.modules) {
      if (mod.kind === 'cross_module' && mod.crossMode === 'neutrals') continue;
      if (mod.phase === 'L2' || mod.phase === 'L3' || mod.phase === '3P' || mod.poles >= 3) {
        findings.push({
          id: `single-phase-mismatch-${mod.id}`,
          severity: 'error',
          title: `Несовпадение фазности у «${mod.label}» в 1-фазном щите`,
          detail: `Щит настроен как 1Ф (230 В), но модуль имеет фазу ${mod.phase} / ${mod.poles}P. Переведите его на L1 (1P/2P).`,
          moduleId: mod.id,
          ruleRef: 'Фазность',
        });
      }
    }
  }

  // 5. RCD audit: per-phase protection for 4P RCDs, phase mismatch, count of lines, type A vs AC, electronic
  const rcds = shield.modules.filter((m) => m.kind === 'rcd');
  const rcbos = shield.modules.filter((m) => m.kind === 'rcbo');
  const rcdMap = new Map(rcds.map((r) => [r.id, r]));

  for (const rcd of rcds) {
    const children = shield.modules.filter((m) => m.kind === 'mcb' && m.parentRcdId === rcd.id);
    const is4P = rcd.poles >= 3 || rcd.phase === '3P';
    const isSelectiveUpstream = (rcd.rcdLeakageMa ?? 30) >= 100;

    // Rule 1: Protection by upstream incomer OR sum of downstream MCBs (per phase for 4P RCD!)
    const protectedByIncomer = shield.incomerRating <= rcd.ratedCurrent;
    let protectedByDownstream = false;
    let sumDetailText = '';

    if (is4P) {
      const perPhase = { L1: 0, L2: 0, L3: 0 };
      for (const c of children) {
        if (c.phase === '3P' || c.poles >= 3) {
          perPhase.L1 += c.ratedCurrent;
          perPhase.L2 += c.ratedCurrent;
          perPhase.L3 += c.ratedCurrent;
        } else if (c.phase === 'L2') {
          perPhase.L2 += c.ratedCurrent;
        } else if (c.phase === 'L3') {
          perPhase.L3 += c.ratedCurrent;
        } else {
          perPhase.L1 += c.ratedCurrent;
        }
      }
      const maxPhaseSum = Math.max(perPhase.L1, perPhase.L2, perPhase.L3);
      protectedByDownstream = children.length > 0 && maxPhaseSum <= rcd.ratedCurrent;
      sumDetailText = `максимум по фазе ${maxPhaseSum} А (L1: ${perPhase.L1} А, L2: ${perPhase.L2} А, L3: ${perPhase.L3} А)`;
    } else {
      const sumChildrenA = children.reduce((acc, c) => acc + c.ratedCurrent, 0);
      protectedByDownstream = children.length > 0 && sumChildrenA <= rcd.ratedCurrent;
      sumDetailText = `сумма нижестоящих автоматов ${sumChildrenA} А`;
    }

    if (!protectedByIncomer && !protectedByDownstream && !isSelectiveUpstream) {
      findings.push({
        id: `rcd-unprotected-${rcd.id}`,
        severity: 'error',
        title: `УЗО «${rcd.label}» (${rcd.ratedCurrent} А) не защищено от сверхтока!`,
        detail: `Вводной автомат (${shield.incomerRating} А) больше номинала УЗО (${rcd.ratedCurrent} А), а ${sumDetailText} также превышает ${rcd.ratedCurrent} А. Поставьте УЗО на ${Math.max(shield.incomerRating, 40)} А (или 63 А) либо разгрузите группу.`,
        moduleId: rcd.id,
        ruleRef: 'Правило УЗО №1',
      });
    } else if (isSelectiveUpstream && shield.incomerRating > rcd.ratedCurrent) {
      findings.push({
        id: `rcd-selective-underrated-${rcd.id}`,
        severity: 'error',
        title: `Вводное УЗО «${rcd.label}» (${rcd.ratedCurrent} А) слабее вводного автомата (${shield.incomerRating} А)`,
        detail: `Противопожарное УЗО на вводе должно иметь номинальный ток ≥ вводного автомата (${shield.incomerRating} А), обычно 40 А или 63 А.`,
        moduleId: rcd.id,
        ruleRef: 'ПУЭ 7.1.75',
      });
    }

    // Selective type S is forbidden on <= 30 mA personal protection RCDs
    if ((rcd.rcdType === 'A-S' || rcd.rcdType === 'AC-S') && (rcd.rcdLeakageMa ?? 30) <= 30) {
      findings.push({
        id: `rcd-selective-30ma-${rcd.id}`,
        severity: 'error',
        title: `Селективное УЗО типа S не допускается для номинала ${rcd.rcdLeakageMa ?? 30} мА («${rcd.label}»)`,
        detail: 'Задержка отключения типа S (0,13–0,5 с) недопустима для защиты человека от поражения током (нужно ≤ 0,04–0,3 с). Для ≤ 30 мА используйте тип A (или F/B) без задержки S.',
        moduleId: rcd.id,
        ruleRef: 'ГОСТ IEC 61008-1 / ГОСТ Р 50571.4.41-2022',
      });
    }

    // Fire-only RCD (100/300 mA) must not directly feed regular outgoing 230/400V circuits without 30mA stage
    if (isSelectiveUpstream) {
      for (const child of children) {
        if (
          !child.isLowVoltageOrSecurity &&
          child.supplyVoltage !== 12 &&
          child.supplyVoltage !== 24 &&
          !(isMetering && child.poles >= 3)
        ) {
          findings.push({
            id: `rcd-fire-only-${child.id}`,
            severity: 'error',
            title: `Линия «${child.label}» подключена напрямую к противопожарному УЗО ${rcd.rcdLeakageMa} мА`,
            detail: `УЗО ${rcd.rcdLeakageMa} мА защищает от пожара, но НЕ защищает человека от поражения током! Подключите линию через групповое УЗО ≤ 30 мА (или замените автомат на дифавтомат 30/10 мА).`,
            moduleId: child.id,
            ruleRef: 'ГОСТ Р 50571.4.41-2022 / ПУЭ 7.1.83',
          });
        }
      }
    }

    // Rule 2: Phase mismatch on 2P and 4P RCDs
    if (rcd.poles === 2 && rcd.phase === '3P') {
      findings.push({
        id: `rcd-2p-3p-mismatch-${rcd.id}`,
        severity: 'error',
        title: `2-полюсное УЗО «${rcd.label}» не может быть трёхфазным (3P)`,
        detail: 'Укажите конкретную фазу L1, L2 или L3 для 2P УЗО либо замените аппарат на 4P.',
        moduleId: rcd.id,
        ruleRef: 'Правило УЗО №2',
      });
    } else if (rcd.poles >= 3 && rcd.phase !== '3P') {
      findings.push({
        id: `rcd-4p-phase-mismatch-${rcd.id}`,
        severity: 'error',
        title: `4-полюсное УЗО «${rcd.label}» должно иметь фазу 3P`,
        detail: `Сейчас выбрана фаза ${rcd.phase}. Для 3/4-полюсного УЗО выберите «3P (L1+L2+L3)».`,
        moduleId: rcd.id,
        ruleRef: 'Правило УЗО №2',
      });
    } else if (rcd.poles === 2 && rcd.phase !== '3P') {
      for (const child of children) {
        if (child.phase !== rcd.phase || child.poles >= 3) {
          findings.push({
            id: `rcd-phase-mismatch-${child.id}`,
            severity: 'error',
            title: `Смешивание фаз/нулей у «${child.label}» (${child.phase}) под УЗО «${rcd.label}» (${rcd.phase})`,
            detail: 'Фаза автомата и фаза его УЗО не совпадают! Если взять фазу и ноль от разных фаз/УЗО, дифзащита будет мгновенно срабатывать.',
            moduleId: child.id,
            ruleRef: 'Правило УЗО №2',
          });
        }
      }
    }

    // Natural leakage accumulation
    if ((rcd.rcdLeakageMa ?? 30) === 10 && children.length > 2) {
      findings.push({
        id: `rcd10-many-${rcd.id}`,
        severity: 'warning',
        title: `Слишком много линий (${children.length}) под чувствительным УЗО 10 мА «${rcd.label}»`,
        detail: 'УЗО 10 мА рассчитано на 1–2 выделенные влажные линии (санузел, бойлер). При большом числе кабелей накопятся естественные утечки и начнутся ложные сработки.',
        moduleId: rcd.id,
        ruleRef: 'ПУЭ 7.1.83',
      });
    } else if ((rcd.rcdLeakageMa ?? 30) === 30 && children.length > 6) {
      findings.push({
        id: `rcd30-many-${rcd.id}`,
        severity: 'warning',
        title: `Под УЗО «${rcd.label}» подключено ${children.length} линий`,
        detail: 'Рекомендуется вешать не более 5–6 линий под одно групповое УЗО 30 мА, чтобы минимизировать ложные срабатывания и сузить зону отключения при аварии.',
        moduleId: rcd.id,
        ruleRef: 'Практика сборки',
      });
    }

    // Type AC vs A
    if ((rcd.rcdType === 'AC' || rcd.rcdType === 'AC-S') && (rcd.rcdLeakageMa ?? 30) <= 30) {
      findings.push({
        id: `rcd-ac-${rcd.id}`,
        severity: 'warning',
        title: `УЗО «${rcd.label}» типа AC — лучше тип A`,
        detail: 'Современные LED-лампы, стиральные машины, ПК и зарядки имеют импульсные БП. УЗО типа A (электромеханика) надёжно ловит и пульсирующие утечки.',
        moduleId: rcd.id,
        ruleRef: 'Современный стандарт',
      });
    }

    // Electronic RCD risk
    if (rcd.rcdMechanism === 'electronic') {
      findings.push({
        id: `rcd-elec-${rcd.id}`,
        severity: voltageRelays.length === 0 ? 'error' : 'warning',
        title: `Электронное УЗО «${rcd.label}» зависит от напряжения сети`,
        detail: 'При обрыве нуля электронное УЗО теряет питание и перестаёт защищать человека. В домашний щит рекомендуется ставить электромеханическое УЗО.',
        moduleId: rcd.id,
        ruleRef: 'Надёжность дифзащиты',
      });
    }
  }

  // Check RCBOs for phase mismatch, selective 30mA, >30mA leakage, wet zone leakage, type AC, and electronic mechanism
  for (const rcbo of rcbos) {
    if ((rcbo.poles <= 2 && rcbo.phase === '3P') || (rcbo.poles >= 3 && rcbo.phase !== '3P')) {
      findings.push({
        id: `rcbo-phase-mismatch-${rcbo.id}`,
        severity: 'error',
        title: `Несовпадение полюсов и фазы у дифавтомата «${rcbo.label}» (${rcbo.poles}P / ${rcbo.phase})`,
        detail: 'Для 1–2P дифавтомата укажите фазу L1/L2/L3; для 3–4P — выберите 3P.',
        moduleId: rcbo.id,
        ruleRef: 'Правило УЗО №2',
      });
    }
    if ((rcbo.rcdType === 'A-S' || rcbo.rcdType === 'AC-S') && (rcbo.rcdLeakageMa ?? 30) <= 30) {
      findings.push({
        id: `rcbo-selective-30ma-${rcbo.id}`,
        severity: 'error',
        title: `Селективный АВДТ типа S не допускается для номинала ${rcbo.rcdLeakageMa ?? 30} мА («${rcbo.label}»)`,
        detail: 'Задержка отключения типа S недопустима для защиты человека на линии ≤ 30 мА. Выберите тип A (или F/B) без задержки S.',
        moduleId: rcbo.id,
        ruleRef: 'ГОСТ Р 50571.4.41-2022',
      });
    }
    if ((rcbo.rcdLeakageMa ?? 30) > 30) {
      findings.push({
        id: rcbo.isWetZone ? `wet-high-rcbo-${rcbo.id}` : `rcbo-fire-only-${rcbo.id}`,
        severity: 'error',
        title: rcbo.isWetZone
          ? `Влажная линия «${rcbo.label}» на дифавтомате >30 мА (${rcbo.rcdLeakageMa} мА)`
          : `Отходящая линия «${rcbo.label}» на противопожарном АВДТ (${rcbo.rcdLeakageMa} мА)`,
        detail: 'Для защиты людей на розеточных и осветительных линиях требуется дифзащита не более 30 мА (для санузлов и мокрых зон рекомендуется 10 мА).',
        moduleId: rcbo.id,
        ruleRef: 'ГОСТ Р 50571.4.41-2022 / ГОСТ Р 50571.7.701-2024',
      });
    }
    if ((rcbo.rcdType === 'AC' || rcbo.rcdType === 'AC-S') && (rcbo.rcdLeakageMa ?? 30) <= 30) {
      findings.push({
        id: `rcbo-ac-${rcbo.id}`,
        severity: 'warning',
        title: `Дифавтомат «${rcbo.label}» типа AC — лучше тип A`,
        detail: 'Современные LED-лампы, стиральные машины, ПК и роутеры имеют импульсные БП. АВДТ типа A (электромеханика) надёжно ловит и пульсирующие утечки.',
        moduleId: rcbo.id,
        ruleRef: 'Современный стандарт',
      });
    }
    if (rcbo.rcdMechanism === 'electronic') {
      findings.push({
        id: `rcbo-elec-${rcbo.id}`,
        severity: voltageRelays.length === 0 ? 'error' : 'warning',
        title: `Электронный дифавтомат «${rcbo.label}» зависит от напряжения сети`,
        detail: 'При обрыве нуля электронный АВДТ теряет питание и перестаёт защищать человека. В домашний щит рекомендуется ставить электромеханический АВДТ (и обязательно защищать ввод реле напряжения).',
        moduleId: rcbo.id,
        ruleRef: 'Надёжность дифзащиты',
      });
    }
  }

  // 6. Unprotected outgoing MCBs & Wet zone check
  const mcbs = shield.modules.filter((m) => m.kind === 'mcb');
  for (const mcb of mcbs) {
    if ((mcb.poles <= 2 && mcb.phase === '3P') || (mcb.poles >= 3 && mcb.phase !== '3P')) {
      findings.push({
        id: `mcb-phase-mismatch-${mcb.id}`,
        severity: 'error',
        title: `Несовпадение полюсов и фазы у автомата «${mcb.label}» (${mcb.poles}P / ${mcb.phase})`,
        detail: 'Для 1P/2P автомата укажите конкретную фазу L1, L2 или L3 (2P разрывает фазу + ноль N); для 3P/4P — выберите 3P.',
        moduleId: mcb.id,
        ruleRef: 'Фазность',
      });
    }
    // Skip main incomer breaker in 3P or 1P metering shield
    if (isMetering && (mcb.poles >= 3 || (shield.phases === 1 && mcb.poles === 2 && mcb.ratedCurrent >= shield.incomerRating))) continue;
    // Skip low-voltage 12/24V DC lines (fed from DC PSU, no AC RCD needed on secondary side)
    if (mcb.supplyVoltage === 12 || mcb.supplyVoltage === 24) continue;
    const parentRcd = mcb.parentRcdId ? rcdMap.get(mcb.parentRcdId) : undefined;
    if (!parentRcd) {
      const hasExceptionFlag = Boolean(mcb.isLowVoltageOrSecurity || mcb.isAutomationSupply);
      if (shield.earthing === 'TT') {
        findings.push({
          id: `mcb-no-rcd-${mcb.id}`,
          severity: 'error',
          title: `В схеме TT линия «${mcb.label}» без дифзащиты (УЗО) опасна!`,
          detail: hasExceptionFlag
            ? 'В системе TT ток замыкания на землю недостаточен для отключения автомата. Даже для ОПС, роутера и автоматики 230 В обязательно ставьте УЗО/АВДТ 30 мА тип A (без УЗО допустима только вторичка 12/24 В DC).'
            : 'Привяжите автомат к групповому УЗО ≤30 мА или замените на дифавтомат — в системе TT ни одна линия 230 В не должна оставаться без УЗО.',
          moduleId: mcb.id,
          ruleRef: 'ГОСТ Р 50571.4.41-2022 п. 411.5.3 / ПУЭ 1.7.59',
        });
      } else if (hasExceptionFlag) {
        findings.push({
          id: `mcb-rcd-exception-${mcb.id}`,
          severity: 'warning',
          title: `Линия «${mcb.label}» отмечена как исключение без УЗО`,
          detail: mcb.isLowVoltageOrSecurity
            ? 'Без УЗО 30 мА допустима только строго стационарная ОПС/пожарная сигнализация без обычных розеток (и только в TN). Для роутера и Home Assistant в розетках ставьте отдельное УЗО или АВДТ 30 мА тип A!'
            : 'Если 230 В выходит за пределы щита (к настенным кнопкам, выключателям или внешним реле), защитите линию УЗО/АВДТ 30 мА тип A. Без УЗО допустимо только питание внутри щита или вторичка 12/24 В DC.',
          moduleId: mcb.id,
          ruleRef: 'ГОСТ Р 50571.4.41-2022 п. 411.3.3',
        });
      } else {
        findings.push({
          id: `mcb-no-rcd-${mcb.id}`,
          severity: mcb.isWetZone ? 'error' : 'warning',
          title: `Линия «${mcb.label}» без дифзащиты (УЗО)`,
          detail: mcb.isWetZone
            ? 'Влажная зона (ванная, бойлер, улица) ОБЯЗАТЕЛЬНО должна быть защищена УЗО ≤30 мА (оптимально 10 мА)!'
            : 'Привяжите автомат к групповому УЗО 30 мА в инспекторе или замените на дифавтомат (исключение только в TN для стационарной ОПС без розеток и внутренних цепей щита).',
          moduleId: mcb.id,
          ruleRef: 'ГОСТ Р 50571.4.41-2022 / ГОСТ Р 50571.7.701-2024',
        });
      }
    } else if (mcb.isWetZone && (parentRcd.rcdLeakageMa ?? 30) > 30) {
      findings.push({
        id: `wet-high-rcd-${mcb.id}`,
        severity: 'error',
        title: `Влажная линия «${mcb.label}» защищена только противопожарным УЗО (>30 мА)`,
        detail: 'Для защиты людей требуется УЗО не более 30 мА (а для санузлов и мокрых зон рекомендуется 10 мА).',
        moduleId: mcb.id,
        ruleRef: 'ГОСТ Р 50571.4.41-2022 / ГОСТ Р 50571.7.701-2024',
      });
    }
  }

  // 7. TT two-stage RCD check (requires proper pole count on selective RCD & <=30mA on group stage)
  if (shield.earthing === 'TT' && !isMetering) {
    const reqPoles = shield.phases === 3 ? 4 : 2;
    const hasSelective = rcds.some(
      (r) =>
        (r.rcdLeakageMa ?? 30) >= 100 &&
        (r.rcdType === 'A-S' || r.rcdType === 'AC-S') &&
        r.poles >= reqPoles,
    );
    const has30or10 =
      rcds.some((r) => (r.rcdLeakageMa ?? 30) <= 30) ||
      rcbos.some((r) => (r.rcdLeakageMa ?? 30) <= 30);
    if (!hasSelective || !has30or10) {
      findings.push({
        id: 'tt-two-stage',
        severity: 'error',
        title: 'В схеме заземления TT обязательна двухступенчатая дифзащита',
        detail: `При TT ток замыкания на землю слишком мал для автомата. Обязательно наличие вводного селективного ${reqPoles}P УЗО 100/300 мА (S) И групповых УЗО/дифов ≤ 30 мА.`,
        ruleRef: 'ГОСТ Р 50571.4.41-2022 п. 411.5.3 / ПУЭ 1.7.59',
      });
    } else {
      findings.push({
        id: 'tt-ok',
        severity: 'pass',
        title: 'Требование 2-ступенчатой дифзащиты для TT выполнено',
        detail: `В схеме присутствуют селективное вводное ${reqPoles}P УЗО и групповая дифзащита ≤30 мА.`,
      });
    }
  }

  // 7a. TN-C-S on 1-phase distribution shield note (ПУЭ 1.7.132)
  if (shield.earthing === 'TN-C-S' && shield.phases === 1 && !isMetering) {
    findings.push({
      id: 'tncs-1p-note',
      severity: 'warning',
      title: '1-фазный ввод в системе TN-C-S: проверьте сечение PEN',
      detail: 'Делить PEN допускается только при 3-фазном вводе (или однофазном с жилой ≥ 10 мм² Cu / 16 мм² Al, ПУЭ 1.7.132). В новостройке с 3-жильным стояком выбирайте систему TN-S; в старом фонде без земли — проконсультируйтесь перед делением нуля.',
      ruleRef: 'ПУЭ 1.7.131 / 1.7.132',
    });
  }

  // 7b. ATS / Changeover switch audit
  const atsSwitches = shield.modules.filter((m) => m.kind === 'ats');
  for (const ats of atsSwitches) {
    if (ats.ratedCurrent < shield.incomerRating) {
      findings.push({
        id: `ats-underrated-${ats.id}`,
        severity: 'error',
        title: `Перекидной рубильник «${ats.label}» слабее вводного автомата`,
        detail: `Номинал ${ats.ratedCurrent} А меньше ввода ${shield.incomerRating} А. Выберите I-0-II / АВР минимум на ${Math.max(40, shield.incomerRating)} А.`,
        moduleId: ats.id,
        ruleRef: 'Резервное питание',
      });
    }
    const needsNBreak = (shield.phases === 3 && ats.poles < 4) || (shield.phases === 1 && ats.poles < 2);
    if (needsNBreak) {
      findings.push({
        id: `ats-no-neutral-${ats.id}`,
        severity: shield.earthing === 'TT' ? 'error' : 'warning',
        title: `Перекидной рубильник «${ats.label}» не разрывает рабочий ноль N`,
        detail: 'При подключении генератора/ИБП обязательно разрывать не только фазы, но и нейтраль (4P для 3Ф или 2P для 1Ф), чтобы избежать опасного обратного потенциала.',
        moduleId: ats.id,
        ruleRef: 'ПУЭ 1.7.145 / Генератор',
      });
    }
  }

  // 7b2. Contactor current rating vs incomer
  const contactors = shield.modules.filter((m) => m.kind === 'contactor');
  for (const km of contactors) {
    if (km.ratedCurrent < shield.incomerRating) {
      findings.push({
        id: `contactor-underrated-${km.id}`,
        severity: 'error',
        title: `Контактор «${km.label}» (${km.ratedCurrent} А) слабее вводного автомата (${shield.incomerRating} А)`,
        detail: `Мастер-контактор на вводе должен выдерживать ток не ниже вводного автомата (рекомендуем запас ≥ 40 А / 63 А для AC-7a/7b).`,
        moduleId: km.id,
        ruleRef: 'ГОСТ IEC 61095',
      });
    }
  }

  // 7c. Priority relay (ОМ / РПН) audit (fixed 3P current formula & rating check)
  const priorityRelays = shield.modules.filter((m) => m.kind === 'priority_relay');
  const nonPriorityLines = outgoingLines.filter((m) => m.loadPriority === 'non_priority');
  const hasContactor = contactors.length > 0;
  for (const pr of priorityRelays) {
    if (pr.ratedCurrent < shield.incomerRating) {
      findings.push({
        id: `priority-underrated-${pr.id}`,
        severity: 'error',
        title: `Реле приоритета «${pr.label}» (${pr.ratedCurrent} А) слабее вводного автомата (${shield.incomerRating} А)`,
        detail: `Через встроенный датчик тока проходит вся нагрузка фазы — выберите ОМ с номиналом ≥ ${shield.incomerRating} А или внешним трансформатором тока.`,
        moduleId: pr.id,
        ruleRef: 'Ограничение мощности',
      });
    }
  }
  if (priorityRelays.length > 0) {
    if (nonPriorityLines.length === 0) {
      findings.push({
        id: 'priority-no-lines',
        severity: 'warning',
        title: 'Установлено реле приоритета, но не помечены неприоритетные линии',
        detail: 'В инспекторе линий задайте «Приоритет → Неприоритетная (под ОМ)» для бойлера, конвекторов или EV-зарядки.',
        moduleId: priorityRelays[0].id,
        ruleRef: 'Ограничение мощности',
      });
    } else {
      const shedKw = Number(nonPriorityLines.reduce((acc, m) => acc + (m.powerKw ?? 0), 0).toFixed(2));
      const has3pLoad = nonPriorityLines.some((m) => m.phase === '3P' || m.poles >= 3);
      const shedA = Math.round(
        (shedKw * 1000) / (shield.phases === 3 && has3pLoad ? Math.sqrt(3) * 400 : 230),
      );
      findings.push({
        id: 'priority-ok',
        severity: 'pass',
        title: `Реле приоритета: можно разгрузить до ${shedKw} кВт (~${shedA} А${shield.phases === 3 && has3pLoad ? ' на фазу' : ''})`,
        detail: `Отключаемых неприоритетных линий: ${nonPriorityLines.length} шт. (${nonPriorityLines.map((l) => l.label).join(', ')}).`,
      });
      if (shedA > 16 && !hasContactor) {
        findings.push({
          id: 'priority-needs-contactor',
          severity: 'warning',
          title: 'Для разгрузки неприоритетных линий (>16 А) нужен контактор',
          detail: 'Встроенные контакты реле приоритета обычно рассчитаны на 8–16 А — коммутируйте мощную группу через модульный контактор.',
          moduleId: priorityRelays[0].id,
          ruleRef: 'Узел №8',
        });
      }
    }
  }

  // 7d. DC 12/24V PSU audit (including DC output voltage mismatch)
  const dcPsus = shield.modules.filter((m) => m.kind === 'dc_psu');
  const dcLoads = outgoingLines.filter((m) => m.supplyVoltage === 12 || m.supplyVoltage === 24);
  if (dcLoads.length > 0) {
    const totalDcLoadW = Math.round(dcLoads.reduce((acc, m) => acc + (m.powerKw ?? 0) * 1000, 0));
    const totalPsuWatts = dcPsus.reduce((acc, p) => acc + (p.dcOutputWatts ?? 100), 0);
    if (dcPsus.length === 0) {
      findings.push({
        id: 'dc-no-psu',
        severity: 'error',
        title: `Есть линии 12/24 В DC (${totalDcLoadW} Вт), но нет блока питания`,
        detail: 'Добавьте модуль «БП 12/24 В DC» с запасом мощности ≥25% от суммарной нагрузки LED/автоматики.',
        moduleId: dcLoads[0].id,
        ruleRef: 'Цепи 12/24 В',
      });
    } else {
      const availableVolts = new Set(dcPsus.map((p) => p.dcOutputVolts ?? 24));
      for (const dl of dcLoads) {
        if (dl.supplyVoltage && !availableVolts.has(dl.supplyVoltage as 12 | 24)) {
          findings.push({
            id: `dc-volt-mismatch-${dl.id}`,
            severity: 'error',
            title: `Несовпадение напряжения DC у «${dl.label}» (${dl.supplyVoltage} В)`,
            detail: `В щите нет блока питания на ${dl.supplyVoltage} В (установлены: ${Array.from(availableVolts).join('/')} В). Подключение 12 В ленты к БП 24 В мгновенно её сожжёт!`,
            moduleId: dl.id,
            ruleRef: 'Цепи 12/24 В',
          });
        }
      }
      if (totalDcLoadW * 1.25 > totalPsuWatts) {
        findings.push({
          id: 'dc-psu-overload',
          severity: totalDcLoadW > totalPsuWatts ? 'error' : 'warning',
          title: `Недостаточный запас мощности БП DC (${totalPsuWatts} Вт при нагрузке ${totalDcLoadW} Вт)`,
          detail: `С рекомендуемым запасом +25% нужен блок питания не менее ${Math.ceil(totalDcLoadW * 1.25)} Вт, иначе БП будет перегреваться.`,
          moduleId: dcPsus[0].id,
          ruleRef: 'Цепи 12/24 В',
        });
      } else {
        findings.push({
          id: 'dc-psu-ok',
          severity: 'pass',
          title: `Блок питания DC подобран с запасом (${totalDcLoadW} / ${totalPsuWatts} Вт)`,
          detail: 'Нагрузка линий 12/24 В укладывается в мощность БП с резервом ≥25%.',
        });
      }
    }
  }

  // 7e. Neutral cross-module (4×N) hole capacity & RCD slot audit
  const neutralCrosses = shield.modules.filter(
    (m) => m.kind === 'cross_module' && m.crossMode === 'neutrals',
  );
  if (neutralCrosses.length > 0) {
    const groupRcds = rcds.filter((r) => (r.rcdLeakageMa ?? 30) < 100);
    const neutralSlots = getNeutralCrossSlots(shield);
    for (const rcd of groupRcds) {
      const slot = neutralSlots.get(rcd.id);
      if (!slot) continue;
      const crossMod = neutralCrosses.find((c) => c.id === slot.crossModId);
      if (!crossMod) continue;
      const holes = crossMod.crossHoles ?? 7;
      const childCount = shield.modules.filter(
        (m) => m.kind === 'mcb' && m.parentRcdId === rcd.id,
      ).length;
      const neededHoles = 1 + childCount;
      if (neededHoles > holes) {
        findings.push({
          id: `cross-n-holes-${crossMod.id}-${rcd.id}`,
          severity: 'warning',
          title: `Не хватит отверстий в кроссе 4×${holes} для УЗО «${rcd.label}» (нужно ${neededHoles})`,
          detail: `На шине N${slot.slotIndex} кросс-модуля 4×${holes} всего ${holes} отверстий: 1 займёт ввод N от УЗО и останется ${holes - 1} под отходящие линии, а под этим УЗО ${childCount} автоматов. Выберите типоразмер 4×11 или 4×15 (ГОСТ IEC 60947-7-1 — по 1 жиле под винт).`,
          moduleId: crossMod.id,
          ruleRef: 'ГОСТ IEC 60947-7-1',
        });
      }
    }
    if (groupRcds.length > neutralCrosses.length * 4) {
      findings.push({
        id: 'cross-n-overflow',
        severity: 'warning',
        title: `В кроссе 4×N не хватает шин для всех УЗО (${groupRcds.length} УЗО на ${neutralCrosses.length * 4} шин)`,
        detail: 'Оставшиеся групповые УЗО автоматически вынесены на отдельные изолированные шины N в верхней части корпуса (либо добавьте второй кросс-модуль 4×N).',
        moduleId: neutralCrosses[0].id,
        ruleRef: 'Компоновка нулей',
      });
    }
  }

  // 8. SPD safety note (flag 3P SPD in TT)
  const spds = shield.modules.filter((m) => m.kind === 'spd');
  if (spds.length > 0) {
    if (shield.earthing === 'TT') {
      const bad3pSpd = spds.find((s) => s.poles === 3);
      if (bad3pSpd) {
        findings.push({
          id: `spd-tt-3p-${bad3pSpd.id}`,
          severity: 'error',
          title: `УЗИП 3P «${bad3pSpd.label}» недопустим в системе TT`,
          detail: 'В системе TT обязательно 4-полюсное исполнение 3+1 (3Ф) или 2-полюсное 1+1 (1Ф) с газоразрядником N–PE, чтобы исключить ток утечки и пробой на локальный контур PE.',
          moduleId: bad3pSpd.id,
          ruleRef: 'ГОСТ Р 50571.5.53-2013 п. 534.2.1',
        });
      }
    }
    const schemeHint =
      shield.earthing === 'TT'
        ? 'Для системы TT используйте строго схему 3+1 (3Ф) / 1+1 (1Ф) с разрядником N–PE.'
        : 'Для системы TN-C-S / TN-S используйте схему 4+0 (3Ф) / 2+0 (1Ф) (либо 3+1 / 1+1).';
    findings.push({
      id: 'spd-reminder',
      severity: 'warning',
      title: 'Установлен УЗИП / ОПН — проверьте схему, защиту и контур',
      detail: `${schemeHint} Ставьте УЗИП ДО селективного УЗО; перед УЗИП обязательны плавкие предохранители gG по паспорту, качественный контур заземления и короткие провода подключения (≤0,5 м).`,
      moduleId: spds[0].id,
      ruleRef: 'ГОСТ Р 50571.5.53-2013 разд. 534',
    });
  }

  // 9. Automation control protection
  const hasAutomation = shield.modules.some((m) => m.kind === 'contactor' || m.kind === 'smart_relay' || m.kind === 'priority_relay');
  const hasAutomationBreaker = shield.modules.some(
    (m) => (m.kind === 'mcb' || m.kind === 'rcbo') && (m.isAutomationSupply || m.ratedCurrent <= 6),
  );
  if (hasAutomation && !hasAutomationBreaker) {
    findings.push({
      id: 'no-auto-breaker',
      severity: 'warning',
      title: 'Нет отдельной защиты цепей автоматики и катушек контакторов',
      detail: 'Поставьте отдельный автомат B2–B6 (или клеммы с предохранителями) на питание контроллеров, умных реле, кнопок и катушек контакторов.',
      ruleRef: 'Узел №5 и №9',
    });
  }

  // 10. Reserve space check (exempt compact metering shields ЩУ)
  if (!isMetering && reservePct < 20 && totalSlots > 0) {
    findings.push({
      id: 'low-reserve',
      severity: 'warning',
      title: `Малый резерв свободного места (${reservePct}%)`,
      detail: `Занято ${usedModules} из ${totalSlots} мод. Рекомендуемый запас — не менее 20–30% для удобной укладки жгутов, маркировки и будущих расширений. Оптимальный корпус: ${recommendedBoxModules} мод.`,
      ruleRef: 'Узел №14',
    });
  } else if (usedModules > 0) {
    findings.push({
      id: 'reserve-ok',
      severity: 'pass',
      title: isMetering
        ? `Компоновка ЩУ: ${usedModules} из ${totalSlots} мод.`
        : `Хороший запас места в корпусе (${reservePct}%)`,
      detail: `Свободно ${freeSlots} мод. из ${totalSlots} — хватит и для аккуратных жгутов, и для будущего расширения.`,
    });
  }

  // 11. 3x25A selectivity note
  if (shield.phases === 3 && shield.incomerRating === 25 && outgoingLines.length > 2) {
    findings.push({
      id: 'selectivity-25a',
      severity: 'warning',
      title: 'Напоминание про селективность на 3×25 А (15 кВт)',
      detail: 'При жёстком КЗ на отходящей линии вводной C25 на столбе может отключаться вместе с групповым B16/C16. По утечкам селективность решается УЗО типа S (100/300 мА) на столбе.',
      ruleRef: 'Селективность',
    });
  }

  // 12. Phase Load Balancing Calculation
  const phaseBuckets: Record<'L1' | 'L2' | 'L3', { installedKw: number; demandKw: number; lineCount: number }> = {
    L1: { installedKw: 0, demandKw: 0, lineCount: 0 },
    L2: { installedKw: 0, demandKw: 0, lineCount: 0 },
    L3: { installedKw: 0, demandKw: 0, lineCount: 0 },
  };

  for (const mod of outgoingLines) {
    if (mod.enabled === false) continue;
    const kw = mod.powerKw ?? 0;
    if (kw <= 0) continue;
    const kf = mod.demandFactor ?? 0.65;
    const effKw = kw * kf;

    if (mod.phase === '3P' && shield.phases === 3) {
      (['L1', 'L2', 'L3'] as const).forEach((p) => {
        phaseBuckets[p].installedKw += kw / 3;
        phaseBuckets[p].demandKw += effKw / 3;
        phaseBuckets[p].lineCount += 1;
      });
    } else {
      const targetPhase: 'L1' | 'L2' | 'L3' =
        shield.phases === 1 ? 'L1' : mod.phase === 'L2' || mod.phase === 'L3' ? mod.phase : 'L1';
      phaseBuckets[targetPhase].installedKw += kw;
      phaseBuckets[targetPhase].demandKw += effKw;
      phaseBuckets[targetPhase].lineCount += 1;
    }
  }

  const activePhases: ('L1' | 'L2' | 'L3')[] = shield.phases === 3 ? ['L1', 'L2', 'L3'] : ['L1'];
  const phaseStats: PhaseLoadStats[] = activePhases.map((phase) => {
    const b = phaseBuckets[phase];
    const currentA = (b.demandKw * 1000) / 230;
    const loadPct = shield.incomerRating > 0 ? Math.round((currentA / shield.incomerRating) * 100) : 0;
    return {
      phase,
      installedKw: Number(b.installedKw.toFixed(2)),
      demandKw: Number(b.demandKw.toFixed(2)),
      currentA: Number(currentA.toFixed(1)),
      loadPct,
      lineCount: b.lineCount,
    };
  });

  const totalInstalledKw = Number(phaseStats.reduce((a, p) => a + p.installedKw, 0).toFixed(2));
  const totalDemandKw = Number(phaseStats.reduce((a, p) => a + p.demandKw, 0).toFixed(2));

  let maxPhaseImbalancePct = 0;
  if (shield.phases === 3) {
    const currents = phaseStats.map((p) => p.currentA);
    const maxI = Math.max(...currents);
    const minI = Math.min(...currents);
    if (maxI > 0.5) {
      maxPhaseImbalancePct = Math.round(((maxI - minI) / maxI) * 100);
      if (maxPhaseImbalancePct > 30) {
        findings.push({
          id: 'phase-imbalance',
          severity: 'warning',
          title: `Перекос нагрузки по фазам: ${maxPhaseImbalancePct}%`,
          detail: 'Распределите мощные однофазные линии (кухня, духовка, стиральная машина, бойлер) равномернее между L1, L2 и L3, чтобы не выбивало вводной автомат.',
          ruleRef: 'Балансировка 3Ф',
        });
      } else {
        findings.push({
          id: 'phase-balance-ok',
          severity: 'pass',
          title: `Фазы хорошо сбалансированы (разброс ${maxPhaseImbalancePct}%)`,
          detail: 'Расчётная нагрузка распределена ровно по фазам L1, L2 и L3.',
        });
      }
    }
  }

  for (const ps of phaseStats) {
    if (ps.loadPct > 100) {
      findings.push({
        id: `phase-overload-${ps.phase}`,
        severity: 'error',
        title: `Перегрузка фазы ${ps.phase}: ${ps.currentA} А при вводе ${shield.incomerRating} А`,
        detail: `Расчётный ток (${ps.loadPct}% от номинала вводного автомата) превышает лимит. Перекиньте часть нагрузок или поставьте реле приоритета.`,
        ruleRef: 'Мощность ввода',
      });
    }
  }

  const errorCount = findings.filter((f) => f.severity === 'error').length;
  const warningCount = findings.filter((f) => f.severity === 'warning').length;
  const passCount = findings.filter((f) => f.severity === 'pass').length;

  return {
    usedModules,
    totalSlots,
    freeSlots,
    reservePct,
    recommendedBoxModules,
    railUsage,
    phaseStats,
    totalInstalledKw,
    totalDemandKw,
    maxPhaseImbalancePct,
    findings,
    errorCount,
    warningCount,
    passCount,
    recommendedInternalWireMm2: getRecommendedInternalWireMm2(shield.incomerRating),
  };
}

export interface BomItem {
  key: string;
  category: string;
  spec: string;
  qty: number;
  modulesEach: number;
  note?: string;
}

export function generateBom(shield: ShieldConfig, analysis: ShieldAnalysis): BomItem[] {
  const map = new Map<string, BomItem>();

  for (const mod of shield.modules) {
    const spec = formatModuleCode(mod);
    const category = MODULE_KIND_LABELS[mod.kind];
    const key = `${mod.kind}|${spec}|${mod.modules}`;
    const existing = map.get(key);
    if (existing) {
      existing.qty += 1;
    } else {
      map.set(key, {
        key,
        category,
        spec,
        qty: 1,
        modulesEach: mod.modules,
      });
    }
  }

  const items = Array.from(map.values()).sort((a, b) => a.category.localeCompare(b.category, 'ru'));

  // Add consumables & enclosure
  const wireMm2 = analysis.recommendedInternalWireMm2;
  const approxWireMeters = Math.max(4, Math.ceil(analysis.usedModules * 0.35));
  const approxNshvi = Math.max(20, shield.modules.length * 4);
  const groupRcdCount = shield.modules.filter((m) => m.kind === 'rcd' && (m.rcdLeakageMa ?? 30) < 100).length;
  const neutralSlots = getNeutralCrossSlots(shield);
  const enclosureRcdNCount = Math.max(0, groupRcdCount - neutralSlots.size);
  const hasCombCandidates = Array.from({ length: shield.railCount }, (_, r) =>
    shield.modules.filter((m) => m.railIndex === r && m.kind === 'mcb' && m.poles === 1).length,
  ).some((cnt) => cnt >= 2);
  const hasControlCircuits = shield.modules.some((m) =>
    ['contactor', 'smart_relay', 'priority_relay', 'voltage_relay', 'dc_psu'].includes(m.kind),
  );
  const spdsInShield = shield.modules.filter((m) => m.kind === 'spd');
  const hasClass1Spd = spdsInShield.some((s) => isClass1Spd(s.label));
  const boxSpec =
    analysis.recommendedBoxModules === shield.railCount * shield.modulesPerRail
      ? `Щит на ${analysis.recommendedBoxModules} модулей (${shield.railCount}×${shield.modulesPerRail})`
      : `Щит на ${analysis.recommendedBoxModules} модулей (запас ≥25% от ${analysis.usedModules} M)`;

  items.push({
    key: 'bom-box',
    category: 'Корпус щита',
    spec: boxSpec,
    qty: 1,
    modulesEach: 0,
    note: 'Рекомендуем с просторным местом за DIN-рейками',
  });

  if (wireMm2 >= 16) {
    items.push(
      {
        key: 'bom-wire',
        category: 'Монтажный провод',
        spec: `ПуГВ (ПВ-3) 16 мм² (ввод и шины: ${shield.phases === 3 ? 'коричн./чёрн./сер.' : 'коричн.'}, синий N, жёлто-зелёный PE)`,
        qty: approxWireMeters,
        modulesEach: 0,
        note: 'м (ориентировочно суммарно)',
      },
      {
        key: 'bom-nshvi',
        category: 'Наконечники',
        spec: 'НШВИ 16-12 (ввод) + НШВИ 6/10 для отходящих (в клеммы без НШВИ(2) 16)',
        qty: approxNshvi,
        modulesEach: 0,
        note: 'шт. с запасом',
      },
      {
        key: 'bom-rbd',
        category: 'Распредблок (РБД)',
        spec: 'РБД-80 / РБД-125 на DIN-рейку (для деления ввода 16 мм² без НШВИ(2))',
        qty: 1,
        modulesEach: 0,
        note: 'На вводе 63 А сдвоенный НШВИ(2) 16 не помещается в клеммы модульки',
      },
    );
  } else {
    items.push(
      {
        key: 'bom-wire',
        category: 'Монтажный провод',
        spec: `ПуГВ (ПВ-3) ${wireMm2} мм² (цвета: ${shield.phases === 3 ? 'коричн./чёрн./сер.' : 'коричн.'}, синий N, жёлто-зелёный PE)`,
        qty: approxWireMeters,
        modulesEach: 0,
        note: 'м (ориентировочно суммарно)',
      },
      {
        key: 'bom-nshvi',
        category: 'Наконечники',
        spec: `НШВИ ${wireMm2}-12 и НШВИ(2) ${wireMm2}-12/14`,
        qty: approxNshvi,
        modulesEach: 0,
        note: 'шт. с запасом',
      },
    );
  }

  if (hasControlCircuits) {
    items.push({
      key: 'bom-wire-ctrl',
      category: 'Монтажный провод',
      spec: 'ПуГВ 1,5 мм² (цепи управления, катушки A1/A2, питание РН/ЭМ/БП)',
      qty: Math.max(3, Math.ceil(shield.modules.length * 0.25)),
      modulesEach: 0,
      note: 'м (под защитой B2–B6)',
    });
  }

  if (spdsInShield.length > 0) {
    const spdPeMm2 = hasClass1Spd ? 16 : Math.max(6, wireMm2);
    items.push(
      {
        key: 'bom-spd-pe',
        category: 'Монтажный провод',
        spec: `ПуГВ ${spdPeMm2} мм² жёлто-зелёный (подключение УЗИП к PE/ГЗШ, ≤ 0,5 м)`,
        qty: 2,
        modulesEach: 0,
        note: hasClass1Spd ? 'ГОСТ Р 50571.5.53 п. 534.2.10: ≥16 мм² для I/I+II' : '≥6 мм² для класса II',
      },
      {
        key: 'bom-spd-fuse',
        category: 'Предохранитель gG (для УЗИП)',
        spec: `Держатель ПЦ/ППН + плавкая вставка gG ${shield.phases === 3 ? '3P' : '1P'} (номинал по паспорту УЗИП)`,
        qty: 1,
        modulesEach: 0,
        note: 'Обязательная резервная защита УЗИП перед ним',
      },
    );
  }

  const combPrefix = hasCombCandidates ? 'Гребёнка PIN/FORK 1P (63 А) + ' : '';
  items.push({
    key: 'bom-comb',
    category: 'Соединительные шины',
    spec:
      neutralSlots.size > 0
        ? `${combPrefix}шина N0 + ${enclosureRcdNCount > 0 ? `${enclosureRcdNCount} изолир. шин УЗО (остальные в кросс-модуле 4×N)` : 'нули УЗО в кросс-модуле 4×N'} + шина PE`
        : `${combPrefix}изолированные нулевые шины N (минимум ${Math.max(1, groupRcdCount + 1)} шт.) и шина PE`,
    qty: 1,
    modulesEach: 0,
    note:
      neutralSlots.size > 0
        ? 'Шина PE всегда держится отдельно от нулей!'
        : 'По 1 изолированной шине N на каждое УЗО (или кросс-модуль 4×N)!',
  });

  return items;
}

export function bomToMarkdown(shield: ShieldConfig, analysis: ShieldAnalysis, bom: BomItem[]): string {
  const lines = [
    `# Спецификация щита: ${shield.name}`,
    '',
    `- Сеть: **${shield.phases === 3 ? '3 фазы (400/230 В)' : '1 фаза (230 В)'}**`,
    `- Вводной автомат: **${shield.incomerCurve}${shield.incomerRating}**`,
    `- Заземление: **${shield.earthing}**`,
    `- Занято модулей: **${analysis.usedModules} из ${analysis.totalSlots}** (резерв ${analysis.reservePct}%)`,
    `- Рекомендуемый корпус: **${analysis.recommendedBoxModules} модулей**`,
    `- Внутрищитовая разводка: **ПуГВ ${analysis.recommendedInternalWireMm2} мм²**`,
    '',
    '| Категория | Позиция / Номинал | Кол-во | Примечание |',
    '|---|---|---:|---|',
    ...bom.map((item) => `| ${item.category} | ${item.spec} | ${item.qty} | ${item.note ?? ''} |`),
  ];
  return lines.join('\n');
}
