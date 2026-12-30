export type AppTab = 'guide' | 'builder' | 'calculators' | 'smarthome' | 'diagnostics';

export type PhaseKind = 'L1' | 'L2' | 'L3' | '3P' | 'N';

export type EarthingSystem = 'TN-C-S' | 'TN-S' | 'TT';

export type ShieldPurpose = 'distribution' | 'metering';

export type LoadPriority = 'critical' | 'normal' | 'non_priority';

export type CrossModuleMode = 'phases' | 'neutrals';
export type CrossModuleHoles = 7 | 11 | 15;

export type ModuleKind =
  | 'load_switch'      // Вводной рубильник (ВН)
  | 'mcb'              // Автоматический выключатель (АВ)
  | 'rcd'              // УЗО (ВДТ)
  | 'rcbo'             // Дифавтомат (АВДТ)
  | 'voltage_relay'    // Реле напряжения (РН)
  | 'meter'            // Счётчик / ВАР / энергомонитор
  | 'spd'              // УЗИП / ОПН
  | 'contactor'        // Контактор / промежуточное реле
  | 'smart_relay'      // Умное / импульсное реле / контроллер
  | 'cross_module'     // Кросс-модуль / распредблок
  | 'terminals'        // Клеммный блок на DIN-рейку
  | 'priority_relay'   // Реле приоритета / ограничения мощности (ОМ / РПН)
  | 'dc_psu'           // Блок питания 12/24 В DC на DIN-рейку
  | 'ats';             // Перекидной рубильник I-0-II / блок АВР

export type TripCurve = 'B' | 'C' | 'D';
export type RcdType = 'A' | 'AC' | 'A-S' | 'AC-S' | 'F' | 'B';
export type RcdMechanism = 'electromechanical' | 'electronic';

export interface DinModule {
  id: string;
  kind: ModuleKind;
  railIndex: number;
  label: string;
  phase: PhaseKind;
  poles: 1 | 2 | 3 | 4;
  modules: number; // Width in DIN modules (1M = 18mm)
  ratedCurrent: number; // Amps
  curve?: TripCurve;
  rcdType?: RcdType;
  rcdLeakageMa?: 10 | 30 | 100 | 300;
  rcdMechanism?: RcdMechanism;
  cableSection?: number; // mm² (0 = internal/none)
  powerKw?: number; // Connected installed power
  demandFactor?: number; // Кс (0.1 - 1.0)
  parentRcdId?: string; // Which RCD protects this MCB
  isWetZone?: boolean;
  isNonDisconnectable?: boolean; // Неотключаемая линия
  isLowVoltageOrSecurity?: boolean; // Стационарная ОПС без розеток (только TN, допускается без общего УЗО)
  isAutomationSupply?: boolean; // Питание автоматики / катушек (рекомендуется под УЗО/АВДТ 30 мА)
  loadPriority?: LoadPriority;
  supplyVoltage?: 230 | 400 | 24 | 12;
  dcOutputVolts?: 12 | 24;
  dcOutputWatts?: number;
  crossMode?: CrossModuleMode; // 'phases' (L1·L2·L3·N0, default) | 'neutrals' (4×N для нулей УЗО)
  crossHoles?: CrossModuleHoles; // 7 (4×7), 11 (4×11), 15 (4×15)
  room?: string; // Помещение / зона (для таблички на дверцу)
  enabled?: boolean; // Visual toggle simulation ON/OFF
  note?: string;
}

export type WireConductor = 'L1' | 'L2' | 'L3' | 'N' | 'PE' | 'PEN' | 'DC+' | 'DC-';
export type WireStyle = 'wire' | 'comb';

export interface WireEndpoint {
  nodeId: string; // DinModule.id or system bus id: 'sys:incomer' | 'sys:pe' | 'sys:n-main' | `sys:n-rcd:${rcdId}`
  terminalId: string;
}

export interface ShieldWire {
  id: string;
  from: WireEndpoint;
  to: WireEndpoint;
  conductor: WireConductor;
  sectionMm2: number;
  style?: WireStyle;
}

export interface ShieldConfig {
  id: string;
  schemaVersion?: number;
  purpose?: ShieldPurpose;
  name: string;
  description: string;
  phases: 1 | 3;
  earthing: EarthingSystem;
  incomerRating: number; // Номинал вводного автомата (на столбе/в этажном щите), А
  incomerCurve: TripCurve;
  railCount: number;
  modulesPerRail: 12 | 18 | 24;
  modules: DinModule[];
  wires?: ShieldWire[];
}

export type AuditSeverity = 'error' | 'warning' | 'pass';

export interface AuditFinding {
  id: string;
  severity: AuditSeverity;
  title: string;
  detail: string;
  moduleId?: string;
  ruleRef?: string;
}

export interface PhaseLoadStats {
  phase: 'L1' | 'L2' | 'L3';
  installedKw: number;
  demandKw: number;
  currentA: number;
  loadPct: number;
  lineCount: number;
}

export interface ShieldAnalysis {
  usedModules: number;
  totalSlots: number;
  freeSlots: number;
  reservePct: number;
  recommendedBoxModules: number;
  railUsage: number[];
  phaseStats: PhaseLoadStats[];
  totalInstalledKw: number;
  totalDemandKw: number;
  maxPhaseImbalancePct: number;
  findings: AuditFinding[];
  errorCount: number;
  warningCount: number;
  passCount: number;
  recommendedInternalWireMm2: number;
}

export interface ManufacturerRec {
  kind: ModuleKind | 'enclosure' | 'cable' | 'ferrules';
  categoryTitle: string;
  keySelectionTips: string[];
  tiers: {
    tier: 'Премиум' | 'Надёжный стандарт' | 'Проверенный бюджет';
    brands: string;
    note: string;
  }[];
}
