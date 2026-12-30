import {
  generateAutoWiring,
  rcdNBusId,
  SYS_INCOMER,
  SYS_N_MAIN,
  SYS_PE,
  type LiveSimulationResult,
  type WiringAnalysis,
} from '../lib/wiringEngine';
import type { ShieldConfig } from '../types/electrical';

export interface WiringChallenge {
  id: string;
  num: number;
  title: string;
  shortTitle: string;
  difficulty: 'Базовый' | 'Средний' | 'Профи';
  symptom: string;
  hint: string;
  explanation: string;
  focusNodeIds: string[];
  buildShield: () => ShieldConfig;
}

export function isChallengeSolved(
  _shield: ShieldConfig,
  wiringAnalysis: WiringAnalysis,
  liveSim: LiveSimulationResult,
): boolean {
  return (
    wiringAnalysis.wireCount > 0 &&
    wiringAnalysis.errorCount === 0 &&
    wiringAnalysis.warningCount === 0 &&
    liveSim.trippedCount === 0 &&
    liveSim.incomerOn &&
    liveSim.poweredCount > 0
  );
}

export const WIRING_CHALLENGES: WiringChallenge[] = [
  {
    id: 'ch-1-rcd-n-mix',
    num: 1,
    title: 'Выбивает два УЗО сразу',
    shortTitle: 'Два УЗО',
    difficulty: 'Базовый',
    symptom:
      'При включении ввода оба групповых УЗО мгновенно отключаются. Автоматы целые, КЗ по фазам нет.',
    hint: 'Проверьте синие провода на верхних нулевых шинах «N · УЗО Группа 1» и «N · УЗО Группа 2».',
    explanation:
      'Между изолированными нулевыми шинами двух разных УЗО стояла лишняя перемычка. Ток возвращался мимо своих трансформаторов — оба УЗО честно сработали на дисбаланс.',
    focusNodeIds: ['ch1-rcd1', 'ch1-rcd2'],
    buildShield: () => {
      const cfg: ShieldConfig = {
        id: 'challenge-ch-1',
        schemaVersion: 2,
        name: 'Задача #1: Два УЗО',
        description: 'Тренажёр: найдите и удалите ошибочную перемычку между нулевыми шинами УЗО.',
        phases: 1,
        earthing: 'TN-C-S',
        incomerRating: 25,
        incomerCurve: 'C',
        railCount: 1,
        modulesPerRail: 12,
        modules: [
          { id: 'ch1-sw', kind: 'load_switch', railIndex: 0, label: 'ВН 63А', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 63, enabled: true },
          { id: 'ch1-rcd1', kind: 'rcd', railIndex: 0, label: 'УЗО Группа 1', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A', rcdLeakageMa: 30, rcdMechanism: 'electromechanical', enabled: true },
          { id: 'ch1-m1', kind: 'mcb', railIndex: 0, label: 'Розетки зал', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', cableSection: 2.5, powerKw: 2.0, demandFactor: 0.6, parentRcdId: 'ch1-rcd1', enabled: true },
          { id: 'ch1-rcd2', kind: 'rcd', railIndex: 0, label: 'УЗО Группа 2', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A', rcdLeakageMa: 30, rcdMechanism: 'electromechanical', enabled: true },
          { id: 'ch1-m2', kind: 'mcb', railIndex: 0, label: 'Кухня', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', cableSection: 2.5, powerKw: 2.2, demandFactor: 0.6, parentRcdId: 'ch1-rcd2', enabled: true },
        ],
      };
      const wires = generateAutoWiring(cfg);
      wires.push({
        id: 'fault-n-mix',
        from: { nodeId: rcdNBusId('ch1-rcd1'), terminalId: 'N' },
        to: { nodeId: rcdNBusId('ch1-rcd2'), terminalId: 'N' },
        conductor: 'N',
        sectionMm2: 6,
        style: 'wire',
      });
      return { ...cfg, wires };
    },
  },
  {
    id: 'ch-2-2p-n-bypass',
    num: 2,
    title: 'Ложная сработка на уличной линии',
    shortTitle: 'АВ 2P мимо УЗО',
    difficulty: 'Базовый',
    symptom:
      'Добавили двухполюсный автомат на улицу под УЗО. Как только его включают — выбивает УЗО группы.',
    hint: 'Посмотрите, откуда приходит рабочий ноль (N верхняя клемма) на «АВ 2P Улица».',
    explanation:
      'Фаза на «АВ 2P Улица» шла через УЗО, а рабочий ноль был взят с Главной шины N мимо УЗО. Исправление — перекинуть синий провод на шину «N · УЗО Группа».',
    focusNodeIds: ['ch2-mcb2p', 'ch2-rcd'],
    buildShield: () => {
      const cfg: ShieldConfig = {
        id: 'challenge-ch-2',
        schemaVersion: 2,
        name: 'Задача #2: АВ 2P мимо УЗО',
        description: 'Тренажёр: подключите ноль двухполюсного автомата к нулевой шине его УЗО.',
        phases: 1,
        earthing: 'TN-C-S',
        incomerRating: 25,
        incomerCurve: 'C',
        railCount: 1,
        modulesPerRail: 12,
        modules: [
          { id: 'ch2-sw', kind: 'load_switch', railIndex: 0, label: 'ВН 63А', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 63, enabled: true },
          { id: 'ch2-rcd', kind: 'rcd', railIndex: 0, label: 'УЗО Группа', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A', rcdLeakageMa: 30, rcdMechanism: 'electromechanical', enabled: true },
          { id: 'ch2-mcb1', kind: 'mcb', railIndex: 0, label: 'Свет', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 10, curve: 'B', cableSection: 1.5, powerKw: 0.4, demandFactor: 0.7, parentRcdId: 'ch2-rcd', enabled: true },
          { id: 'ch2-mcb2p', kind: 'mcb', railIndex: 0, label: 'АВ 2P Улица', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 16, curve: 'B', cableSection: 2.5, powerKw: 1.5, demandFactor: 0.6, parentRcdId: 'ch2-rcd', isWetZone: true, enabled: true },
        ],
      };
      const nBus = rcdNBusId('ch2-rcd');
      const wires = generateAutoWiring(cfg).map((w) => {
        if (w.to.nodeId === 'ch2-mcb2p' && w.to.terminalId === 'N_in' && w.from.nodeId === nBus) {
          return { ...w, from: { nodeId: SYS_N_MAIN, terminalId: 'N' } };
        }
        return w;
      });
      return { ...cfg, wires };
    },
  },
  {
    id: 'ch-3-pen-order',
    num: 3,
    title: 'Опасное деление PEN в TN-C-S',
    shortTitle: 'Деление PEN',
    difficulty: 'Средний',
    symptom:
      'В щите системы TN-C-S проводник PEN с ввода завели сразу на шину N. Аудитор бьёт тревогу о порядке деления.',
    hint: 'В TN-C-S провод PEN со ввода должен сначала приходить на «Шина PE (ГЗШ)», и только от неё перемычкой на «Главная шина N».',
    explanation:
      'При обрыве или отгорании нуля на ГЗШ шина PE обязана оставаться главной точкой деления PEN до рубильника и УЗО (ПУЭ 1.7.131 / 1.7.145).',
    focusNodeIds: [SYS_INCOMER, SYS_PE, SYS_N_MAIN],
    buildShield: () => {
      const cfg: ShieldConfig = {
        id: 'challenge-ch-3',
        schemaVersion: 2,
        name: 'Задача #3: Порядок деления PEN',
        description: 'Тренажёр: восстановите правильную цепочку PEN → PE (ГЗШ) → N (3Ф ввод, PEN ≥ 10 мм² Cu).',
        phases: 3,
        earthing: 'TN-C-S',
        incomerRating: 25,
        incomerCurve: 'C',
        railCount: 1,
        modulesPerRail: 12,
        modules: [
          { id: 'ch3-sw', kind: 'load_switch', railIndex: 0, label: 'ВН 63А', phase: '3P', poles: 4, modules: 4, ratedCurrent: 63, enabled: true },
          { id: 'ch3-rcd', kind: 'rcd', railIndex: 0, label: 'УЗО 40А', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A', rcdLeakageMa: 30, rcdMechanism: 'electromechanical', enabled: true },
          { id: 'ch3-m1', kind: 'mcb', railIndex: 0, label: 'Розетки', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', cableSection: 2.5, powerKw: 2.0, demandFactor: 0.6, parentRcdId: 'ch3-rcd', enabled: true },
        ],
      };
      const wires = generateAutoWiring(cfg)
        .filter((w) => !(w.from.nodeId === SYS_PE && w.to.nodeId === SYS_N_MAIN))
        .map((w) => {
          if (w.from.nodeId === SYS_INCOMER && w.from.terminalId === 'PEN') {
            return { ...w, sectionMm2: Math.max(10, w.sectionMm2), to: { nodeId: SYS_N_MAIN, terminalId: 'N' } };
          }
          return w;
        });
      return { ...cfg, wires };
    },
  },
  {
    id: 'ch-4-tt-n-pe',
    num: 4,
    title: 'Запрещённая перемычка N–PE в системе TT',
    shortTitle: 'N–PE в TT',
    difficulty: 'Средний',
    symptom:
      'В частном доме с собственным контуром заземления (система TT) электрик «по привычке» соединил шину N и шину PE перемычкой.',
    hint: 'Найдите и удалите лишний провод между «Главная шина N» и «Шина PE (ГЗШ)».',
    explanation:
      'В системе TT рабочий ноль N и локальное заземление PE должны быть полностью изолированы друг от друга (ПУЭ 1.7.59). Иначе при обрыве нуля на линии потенциал появится на всех корпусах приборов!',
    focusNodeIds: [SYS_N_MAIN, SYS_PE],
    buildShield: () => {
      const cfg: ShieldConfig = {
        id: 'challenge-ch-4',
        schemaVersion: 2,
        name: 'Задача #4: Ошибка N–PE в TT',
        description: 'Тренажёр: найдите запрещённую перемычку между N и PE в схеме TT.',
        phases: 1,
        earthing: 'TT',
        incomerRating: 25,
        incomerCurve: 'C',
        railCount: 1,
        modulesPerRail: 12,
        modules: [
          { id: 'ch4-sw', kind: 'load_switch', railIndex: 0, label: 'ВН 63А', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 63, enabled: true },
          { id: 'ch4-rcd-s', kind: 'rcd', railIndex: 0, label: 'УЗО S 100мА', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A-S', rcdLeakageMa: 100, rcdMechanism: 'electromechanical', enabled: true },
          { id: 'ch4-rcd', kind: 'rcd', railIndex: 0, label: 'УЗО 40А', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A', rcdLeakageMa: 30, rcdMechanism: 'electromechanical', enabled: true },
          { id: 'ch4-m1', kind: 'mcb', railIndex: 0, label: 'Дом линии', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', cableSection: 2.5, powerKw: 2.5, demandFactor: 0.6, parentRcdId: 'ch4-rcd', enabled: true },
        ],
      };
      const wires = generateAutoWiring(cfg);
      wires.push({
        id: 'fault-tt-n-pe',
        from: { nodeId: SYS_N_MAIN, terminalId: 'N' },
        to: { nodeId: SYS_PE, terminalId: 'PE' },
        conductor: 'N',
        sectionMm2: 6,
        style: 'wire',
      });
      return { ...cfg, wires };
    },
  },
  {
    id: 'ch-5-spd-thin',
    num: 5,
    title: 'УЗИП в воздухе и тонкая перемычка',
    shortTitle: 'УЗИП и ввод',
    difficulty: 'Средний',
    symptom:
      'На вводе 40 А монтаж выполнен с двумя грубыми ошибками: перемычка от ввода греется, а УЗИП не сможет отвести грозовой импульс.',
    hint: 'Проверьте сечение силовой перемычки L1 от «Ввод» к «ВН 63А» (для 40 А нужно ≥ 10 мм²) и нижнюю клемму PE на «УЗИП 2P».',
    explanation:
      'УЗИП без короткого подключения к шине PE бесполезен (ГОСТ Р 50571.5.53), а перемычка 1,5 мм² на вводе 40 А перегреется и оплавится — увеличьте её до 10 мм².',
    focusNodeIds: ['ch5-spd', 'ch5-sw'],
    buildShield: () => {
      const cfg: ShieldConfig = {
        id: 'challenge-ch-5',
        schemaVersion: 2,
        name: 'Задача #5: УЗИП и сечение ввода',
        description: 'Тренажёр: заземлите УЗИП на PE и увеличьте сечение перемычки на вводе 40 А.',
        phases: 1,
        earthing: 'TN-C-S',
        incomerRating: 40,
        incomerCurve: 'C',
        railCount: 1,
        modulesPerRail: 12,
        modules: [
          { id: 'ch5-sw', kind: 'load_switch', railIndex: 0, label: 'ВН 63А', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 63, enabled: true },
          { id: 'ch5-spd', kind: 'spd', railIndex: 0, label: 'УЗИП 2P', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, enabled: true },
          { id: 'ch5-rcd', kind: 'rcd', railIndex: 0, label: 'УЗО 63А', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 63, rcdType: 'A', rcdLeakageMa: 30, rcdMechanism: 'electromechanical', enabled: true },
          { id: 'ch5-m1', kind: 'mcb', railIndex: 0, label: 'Розетки', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', cableSection: 2.5, powerKw: 2.2, demandFactor: 0.6, parentRcdId: 'ch5-rcd', enabled: true },
        ],
      };
      const wires = generateAutoWiring(cfg)
        .filter((w) => !(w.from.nodeId === 'ch5-spd' && w.from.terminalId === 'PE'))
        .map((w) => {
          if (w.from.nodeId === SYS_INCOMER && w.from.terminalId === 'L1' && w.to.nodeId === 'ch5-sw') {
            return { ...w, sectionMm2: 1.5 };
          }
          return w;
        });
      return { ...cfg, wires };
    },
  },
  {
    id: 'ch-6-contactor-coil',
    num: 6,
    title: 'Катушка контактора выбивает УЗО',
    shortTitle: 'Катушка КМ',
    difficulty: 'Профи',
    symptom:
      'Мастер-выключатель собран на контакторе КМ. Фаза на катушку A1 идёт с автомата B6 под неотключаемым УЗО, но при запуске щита это УЗО мгновенно выбивает.',
    hint: 'Проверьте, откуда приходит ноль на клемму A2 контактора «КМ 40А».',
    explanation:
      'Фаза катушки A1 защищена «УЗО неоткл.», а ноль A2 ошибочно подключили к общей шине N мимо УЗО. Перенесите провод A2 на нулевую шину «N · УЗО неоткл.» — контактор включится, а розетки оживут!',
    focusNodeIds: ['ch6-km', 'ch6-rcd-nd'],
    buildShield: () => {
      const cfg: ShieldConfig = {
        id: 'challenge-ch-6',
        schemaVersion: 2,
        name: 'Задача #6: Катушка контактора',
        description: 'Тренажёр: согласуйте зону УЗО для цепи управления A1/A2 мастер-контактора.',
        phases: 1,
        earthing: 'TN-C-S',
        incomerRating: 25,
        incomerCurve: 'C',
        railCount: 1,
        modulesPerRail: 18,
        modules: [
          { id: 'ch6-sw', kind: 'load_switch', railIndex: 0, label: 'ВН 63А', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 63, enabled: true },
          { id: 'ch6-cross', kind: 'cross_module', railIndex: 0, label: 'Кросс-блок', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 100, enabled: true },
          { id: 'ch6-rcd-nd', kind: 'rcd', railIndex: 0, label: 'УЗО неоткл.', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A', rcdLeakageMa: 30, rcdMechanism: 'electromechanical', isNonDisconnectable: true, enabled: true },
          { id: 'ch6-auto', kind: 'mcb', railIndex: 0, label: 'B6 Автомат.', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 6, curve: 'B', cableSection: 1.5, powerKw: 0.1, demandFactor: 0.8, parentRcdId: 'ch6-rcd-nd', isNonDisconnectable: true, isAutomationSupply: true, enabled: true },
          { id: 'ch6-km', kind: 'contactor', railIndex: 0, label: 'КМ 40А', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, enabled: true },
          { id: 'ch6-rcd1', kind: 'rcd', railIndex: 0, label: 'УЗО Дом', phase: 'L1', poles: 2, modules: 2, ratedCurrent: 40, rcdType: 'A', rcdLeakageMa: 30, rcdMechanism: 'electromechanical', enabled: true },
          { id: 'ch6-m1', kind: 'mcb', railIndex: 0, label: 'Розетки', phase: 'L1', poles: 1, modules: 1, ratedCurrent: 16, curve: 'B', cableSection: 2.5, powerKw: 2.0, demandFactor: 0.6, parentRcdId: 'ch6-rcd1', enabled: true },
        ],
      };
      const ndBus = rcdNBusId('ch6-rcd-nd');
      const wires = generateAutoWiring(cfg).map((w) => {
        if (w.to.nodeId === 'ch6-km' && w.to.terminalId === 'A2' && w.from.nodeId === ndBus) {
          return { ...w, from: { nodeId: SYS_N_MAIN, terminalId: 'N' } };
        }
        return w;
      });
      return { ...cfg, wires };
    },
  },
];
