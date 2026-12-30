import { useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Info,
  Layers,
  Ruler,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import { SPD_VISUAL_GUIDES, type SpdDiagramId } from '../../data/spdGuide';

function StepDot({ x, y, n, color = '#c66b2b' }: { x: number; y: number; n: number; color?: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r="10.5" fill={color} stroke="#ffffff" strokeWidth="1.5" />
      <text
        x={x}
        y={y + 3.8}
        textAnchor="middle"
        fontSize="10.5"
        fontWeight="800"
        fontFamily="JetBrains Mono, monospace"
        fill="#ffffff"
      >
        {n}
      </text>
    </g>
  );
}

function GroundSymbol({ x, y, color = '#15803d' }: { x: number; y: number; color?: string }) {
  return (
    <g>
      <line x1={x} y1={y} x2={x} y2={y + 12} stroke={color} strokeWidth="2.4" />
      <line x1={x - 14} y1={y + 12} x2={x + 14} y2={y + 12} stroke={color} strokeWidth="2.4" />
      <line x1={x - 9} y1={y + 17} x2={x + 9} y2={y + 17} stroke={color} strokeWidth="2" />
      <line x1={x - 4} y1={y + 22} x2={x + 4} y2={y + 22} stroke={color} strokeWidth="1.8" />
    </g>
  );
}

function VaristorSymbol({ x, y, color = '#c2410c' }: { x: number; y: number; color?: string }) {
  return (
    <g>
      <rect x={x - 11} y={y - 19} width="22" height="38" rx="3" fill="#ffffff" stroke={color} strokeWidth="2" />
      <path d={`M${x - 15} ${y + 13} L${x - 15} ${y + 8} L${x + 15} ${y - 12}`} fill="none" stroke={color} strokeWidth="1.8" />
      <text x={x} y={y + 3.2} textAnchor="middle" fontSize="8" fontWeight="800" fill={color}>U</text>
    </g>
  );
}

function SparkGapSymbol({ x, y, color = '#1d4ed8' }: { x: number; y: number; color?: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r="17" fill="#eff6ff" stroke={color} strokeWidth="2" />
      <polygon points={`${x - 6},${y - 11} ${x + 6},${y - 11} ${x},${y - 2}`} fill={color} />
      <polygon points={`${x - 6},${y + 11} ${x + 6},${y + 11} ${x},${y + 2}`} fill={color} />
    </g>
  );
}

function FuseSymbol({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <g>
      <rect x={x - 20} y={y - 9} width="40" height="18" rx="3" fill="#fef3c7" stroke="#b45309" strokeWidth="1.8" />
      <line x1={x - 20} y1={y} x2={x + 20} y2={y} stroke="#b45309" strokeWidth="1.5" />
      <text x={x} y={y - 14} textAnchor="middle" fontSize="9.2" fontWeight="800" fill="#92400e">
        {label}
      </text>
    </g>
  );
}

function SpdCascadeSvg() {
  return (
    <svg viewBox="0 0 860 356" role="img" aria-label="Каскад трёх ступеней УЗИП T1, T2, T3 и сравнение с реле напряжения">
      {/* Light blueprint backdrop for crisp Light & Dark mode contrast */}
      <rect x="0" y="0" width="860" height="356" rx="12" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />

      {/* Top headline */}
      <text x="20" y="26" fontSize="11.5" fontWeight="800" fill="#1e2d3d">
        Зонная защита от молнии и импульсов: волна гасится по ступеням (от 6+ кВ до безопасных ≤ 1,2 кВ)
      </text>

      {/* Incoming line badge */}
      <rect x="16" y="68" width="90" height="110" rx="8" fill="#fef2f2" stroke="#dc2626" strokeWidth="2" />
      <text x="61" y="92" textAnchor="middle" fontSize="10.2" fontWeight="800" fill="#991b1b">ВЛ / СИП</text>
      <text x="61" y="114" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#7f1d1d">Импульс</text>
      <text x="61" y="132" textAnchor="middle" fontSize="12" fontWeight="800" fill="#dc2626">⚡ &gt; 6 кВ</text>
      <text x="61" y="152" textAnchor="middle" fontSize="8.8" fill="#7f1d1d">10/350 мкс</text>
      <text x="61" y="166" textAnchor="middle" fontSize="8.4" fill="#991b1b">(прямой удар)</text>

      {/* Main phase bus arrow 1 */}
      <line x1="106" y1="102" x2="140" y2="102" stroke="#8d4b18" strokeWidth="3.2" />
      <polygon points="140,102 132,97 132,107" fill="#8d4b18" />

      {/* Zone 1: T1 / T1+T2 */}
      <rect x="142" y="48" width="168" height="154" rx="10" fill="#fff7ed" stroke="#c2410c" strokeWidth="2.2" />
      <text x="226" y="70" textAnchor="middle" fontSize="11.2" fontWeight="800" fill="#9a3412">Ввод / ЩУ на опоре</text>
      <rect x="158" y="80" width="136" height="62" rx="7" fill="#ffffff" stroke="#c2410c" strokeWidth="1.6" />
      <text x="226" y="100" textAnchor="middle" fontSize="11" fontWeight="800" fill="#c2410c">УЗИП T1 (Класс I / B)</text>
      <text x="226" y="117" textAnchor="middle" fontSize="9.2" fill="#334155">или комб. T1+T2 (B+C)</text>
      <text x="226" y="133" textAnchor="middle" fontSize="9" fontWeight="700" fill="#9a3412">Iimp 12,5–25 кА · 10/350</text>
      <text x="226" y="164" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#1e2d3d">Остаток Up ≤ 2,5 кВ</text>
      <text x="226" y="180" textAnchor="middle" fontSize="8.6" fill="#475569">(у комб. T1+T2: ≤ 1,5 кВ)</text>
      <text x="226" y="194" textAnchor="middle" fontSize="8.4" fontWeight="700" fill="#15803d">Отвод тока в контур PE</text>

      {/* Gap: >= 10 m cable */}
      <line x1="310" y1="102" x2="386" y2="102" stroke="#8d4b18" strokeWidth="3" strokeDasharray="6 4" />
      <polygon points="386,102 378,97 378,107" fill="#8d4b18" />
      <rect x="315" y="114" width="66" height="44" rx="6" fill="#fef3c7" stroke="#d97706" strokeWidth="1.4" />
      <text x="348" y="131" textAnchor="middle" fontSize="9" fontWeight="800" fill="#92400e">≥ 10 м</text>
      <text x="348" y="143" textAnchor="middle" fontSize="7.8" fill="#92400e">кабеля*</text>
      <text x="348" y="153" textAnchor="middle" fontSize="7.2" fill="#78350f">(или B+C)</text>

      {/* Zone 2: House DB T2 + RN */}
      <rect x="388" y="48" width="210" height="154" rx="10" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="2.2" />
      <text x="493" y="70" textAnchor="middle" fontSize="11.2" fontWeight="800" fill="#1e3a8a">Распредщит дома (ВРУ)</text>
      <rect x="402" y="80" width="114" height="62" rx="7" fill="#ffffff" stroke="#1d4ed8" strokeWidth="1.6" />
      <text x="459" y="100" textAnchor="middle" fontSize="10.4" fontWeight="800" fill="#1d4ed8">T2 (Класс II)</text>
      <text x="459" y="117" textAnchor="middle" fontSize="8.8" fill="#334155">Варистор · ДО УЗО</text>
      <text x="459" y="133" textAnchor="middle" fontSize="8.6" fontWeight="700" fill="#1e3a8a">In 20 / Imax 40 кА</text>

      {/* Separate RN block next to T2 */}
      <rect x="524" y="80" width="62" height="62" rx="7" fill="#fefce8" stroke="#ca8a04" strokeWidth="1.6" />
      <text x="555" y="100" textAnchor="middle" fontSize="10.2" fontWeight="800" fill="#854d0e">РН</text>
      <text x="555" y="115" textAnchor="middle" fontSize="7.6" fontWeight="700" fill="#854d0e">после T2</text>
      <text x="555" y="129" textAnchor="middle" fontSize="7.4" fill="#713f12">от 380 В</text>

      <text x="493" y="164" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#1e2d3d">Остаток Up ≤ 1,5 кВ</text>
      <text x="493" y="180" textAnchor="middle" fontSize="8.6" fill="#475569">Бытовая техника Uw = 2,5 кВ</text>
      <text x="493" y="194" textAnchor="middle" fontSize="8.4" fontWeight="700" fill="#854d0e">РН гасит обрыв нуля (НЕ импульс!)</text>

      {/* Arrow 2 -> 3 */}
      <line x1="598" y1="102" x2="664" y2="102" stroke="#1d4ed8" strokeWidth="3" strokeDasharray="6 4" />
      <polygon points="664,102 656,97 656,107" fill="#1d4ed8" />
      <rect x="604" y="114" width="54" height="36" rx="6" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.4" />
      <text x="631" y="129" textAnchor="middle" fontSize="8.4" fontWeight="800" fill="#075985">до 5 м</text>
      <text x="631" y="142" textAnchor="middle" fontSize="7.5" fill="#075985">до прибора</text>

      {/* Zone 3: T3 near sensitive load */}
      <rect x="666" y="48" width="178" height="154" rx="10" fill="#ecfdf5" stroke="#15803d" strokeWidth="2.2" />
      <text x="755" y="70" textAnchor="middle" fontSize="11.2" fontWeight="800" fill="#166534">У котла / NAS / ТВ</text>
      <rect x="680" y="80" width="150" height="62" rx="7" fill="#ffffff" stroke="#15803d" strokeWidth="1.6" />
      <text x="755" y="100" textAnchor="middle" fontSize="10.8" fontWeight="800" fill="#15803d">T3 (Класс III / D)</text>
      <text x="755" y="117" textAnchor="middle" fontSize="9" fill="#334155">DIN-модуль или розетка</text>
      <text x="755" y="133" textAnchor="middle" fontSize="8.8" fontWeight="700" fill="#166534">Uoc 6–10 кВ · комб.</text>
      <text x="755" y="164" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#166534">Остаток Up ≤ 1,0–1,2 кВ</text>
      <text x="755" y="180" textAnchor="middle" fontSize="8.6" fill="#14532d">Плата котла / сервер</text>
      <text x="755" y="194" textAnchor="middle" fontSize="8.4" fontWeight="700" fill="#15803d">Uw = 1,5 кВ — защищено!</text>

      {/* Step dots in open top corners */}
      <StepDot x={156} y={48} n={1} color="#c2410c" />
      <StepDot x={402} y={48} n={2} color="#1d4ed8" />
      <StepDot x={680} y={48} n={3} color="#15803d" />

      {/* Grounding bar below */}
      <line x1="226" y1="202" x2="226" y2="232" stroke="#15803d" strokeWidth="2.8" />
      <line x1="459" y1="202" x2="459" y2="232" stroke="#15803d" strokeWidth="2.8" />
      <line x1="755" y1="202" x2="755" y2="232" stroke="#15803d" strokeWidth="2.8" />
      <line x1="226" y1="232" x2="755" y2="232" stroke="#15803d" strokeWidth="3.5" />
      <rect x="330" y="220" width="208" height="22" rx="6" fill="#dcfce7" stroke="#15803d" strokeWidth="1.5" />
      <text x="434" y="235" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="#166534">
        Шина PE / ГЗШ дома → контур заземления
      </text>

      {/* Bottom scale bar: Uw Impulse Withstand Categories */}
      <rect x="16" y="256" width="828" height="84" rx="9" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
      <text x="32" y="276" fontSize="10.2" fontWeight="800" fill="#1e2d3d">
        Категории стойкости изоляции Uw (ГОСТ Р 50571.4.44-2019 табл. 443.2) · правило: Up &lt; 0,8 × Uw
      </text>

      <rect x="32" y="286" width="186" height="42" rx="6" fill="#fef2f2" stroke="#dc2626" strokeWidth="1.4" />
      <text x="125" y="303" textAnchor="middle" fontSize="9.6" fontWeight="800" fill="#991b1b">Кат. IV · 6 кВ</text>
      <text x="125" y="319" textAnchor="middle" fontSize="8.4" fill="#7f1d1d">Ввод, счётчик (Up ≤ 4,8 кВ)</text>

      <rect x="234" y="286" width="186" height="42" rx="6" fill="#fff7ed" stroke="#c2410c" strokeWidth="1.4" />
      <text x="327" y="303" textAnchor="middle" fontSize="9.6" fontWeight="800" fill="#9a3412">Кат. III · 4 кВ</text>
      <text x="327" y="319" textAnchor="middle" fontSize="8.4" fill="#7c2d12">Щит, автоматы (Up ≤ 3,2 кВ)</text>

      <rect x="436" y="286" width="186" height="42" rx="6" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="1.4" />
      <text x="529" y="303" textAnchor="middle" fontSize="9.6" fontWeight="800" fill="#1e3a8a">Кат. II · 2,5 кВ</text>
      <text x="529" y="319" textAnchor="middle" fontSize="8.4" fill="#1e40af">Техника дома (Up ≤ 2,0 кВ)</text>

      <rect x="638" y="286" width="190" height="42" rx="6" fill="#ecfdf5" stroke="#15803d" strokeWidth="1.4" />
      <text x="733" y="303" textAnchor="middle" fontSize="9.6" fontWeight="800" fill="#166534">Кат. I · 1,5 кВ</text>
      <text x="733" y="319" textAnchor="middle" fontSize="8.4" fill="#14532d">Котлы, ПК, NAS (Up ≤ 1,2 кВ)</text>
    </svg>
  );
}

function SpdEarthingModesSvg() {
  return (
    <svg viewBox="0 0 860 358" role="img" aria-label="Сравнение схем подключения УЗИП: 4+0 для TN-C-S и 3+1 для TT">
      <rect x="0" y="0" width="860" height="358" rx="12" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />

      {/* Left Panel: TN-C-S 4+0 */}
      <rect x="16" y="16" width="406" height="252" rx="10" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="2" />
      <text x="34" y="39" fontSize="11.4" fontWeight="800" fill="#1e3a8a">
        TN-C-S / TN-S: схема 4+0 (3Ф) или 2+0 (1Ф)
      </text>
      <text x="34" y="55" fontSize="9.1" fill="#334155">
        После деления PEN · варисторы с L1/L2/L3/N прямо на PE
      </text>

      {/* Conductor bus lines */}
      <line x1="40" y1="84" x2="394" y2="84" stroke="#8d4b18" strokeWidth="2.8" />
      <text x="40" y="77" fontSize="9" fontWeight="800" fill="#8d4b18">L1</text>
      <line x1="40" y1="102" x2="394" y2="102" stroke="#1f2937" strokeWidth="2.8" />
      <text x="40" y="96" fontSize="9" fontWeight="800" fill="#1f2937">L2</text>
      <line x1="40" y1="120" x2="394" y2="120" stroke="#64748b" strokeWidth="2.8" />
      <text x="40" y="114" fontSize="9" fontWeight="800" fill="#475569">L3</text>
      <line x1="40" y1="138" x2="394" y2="138" stroke="#1b65b8" strokeWidth="2.8" />
      <text x="40" y="132" fontSize="9" fontWeight="800" fill="#1b65b8">N</text>

      {/* Taps to 4 varistors */}
      <line x1="118" y1="84" x2="118" y2="160" stroke="#8d4b18" strokeWidth="2.2" />
      <circle cx="118" cy="84" r="3.4" fill="#8d4b18" />
      <line x1="186" y1="102" x2="186" y2="160" stroke="#1f2937" strokeWidth="2.2" />
      <circle cx="186" cy="102" r="3.4" fill="#1f2937" />
      <line x1="254" y1="120" x2="254" y2="160" stroke="#64748b" strokeWidth="2.2" />
      <circle cx="254" cy="120" r="3.4" fill="#64748b" />
      <line x1="322" y1="138" x2="322" y2="160" stroke="#1b65b8" strokeWidth="2.2" />
      <circle cx="322" cy="138" r="3.4" fill="#1b65b8" />

      <VaristorSymbol x={118} y={179} color="#c2410c" />
      <VaristorSymbol x={186} y={179} color="#c2410c" />
      <VaristorSymbol x={254} y={179} color="#c2410c" />
      <VaristorSymbol x={322} y={179} color="#1b65b8" />

      {/* Bottom PE bar */}
      <line x1="118" y1="198" x2="118" y2="218" stroke="#15803d" strokeWidth="2.4" />
      <line x1="186" y1="198" x2="186" y2="218" stroke="#15803d" strokeWidth="2.4" />
      <line x1="254" y1="198" x2="254" y2="218" stroke="#15803d" strokeWidth="2.4" />
      <line x1="322" y1="198" x2="322" y2="218" stroke="#15803d" strokeWidth="2.4" />
      <line x1="76" y1="218" x2="394" y2="218" stroke="#15803d" strokeWidth="3.8" />
      <text x="52" y="222" fontSize="9.5" fontWeight="800" fill="#15803d">PE</text>
      <GroundSymbol x={368} y={218} />

      <text x="34" y="246" fontSize="8.8" fontWeight="700" fill="#1e3a8a">
        ✓ В TN-C-S допускается и 3+1. Монтаж — строго ДО групповых УЗО!
      </text>
      <text x="34" y="260" fontSize="8.4" fill="#475569">
        (В TN-C до деления PEN: схема 3+0 / 1+0 между фазами и PEN)
      </text>

      {/* Right Panel: TT 3+1 */}
      <rect x="438" y="16" width="406" height="252" rx="10" fill="#ecfdf5" stroke="#15803d" strokeWidth="2.2" />
      <text x="456" y="39" fontSize="11.4" fontWeight="800" fill="#166534">
        Система TT: СТРОГО схема 3+1 (3Ф) или 1+1 (1Ф)
      </text>
      <text x="456" y="55" fontSize="9.1" fill="#14532d">
        Варисторы L → N + газовый разрядник N → PE (без утечки!)
      </text>

      {/* Conductor bus lines */}
      <line x1="462" y1="84" x2="816" y2="84" stroke="#8d4b18" strokeWidth="2.8" />
      <text x="462" y="77" fontSize="9" fontWeight="800" fill="#8d4b18">L1</text>
      <line x1="462" y1="102" x2="816" y2="102" stroke="#1f2937" strokeWidth="2.8" />
      <text x="462" y="96" fontSize="9" fontWeight="800" fill="#1f2937">L2</text>
      <line x1="462" y1="120" x2="816" y2="120" stroke="#64748b" strokeWidth="2.8" />
      <text x="462" y="114" fontSize="9" fontWeight="800" fill="#475569">L3</text>

      {/* L1-L3 varistors joining intermediate N line */}
      <line x1="534" y1="84" x2="534" y2="132" stroke="#8d4b18" strokeWidth="2.2" />
      <circle cx="534" cy="84" r="3.4" fill="#8d4b18" />
      <line x1="600" y1="102" x2="600" y2="132" stroke="#1f2937" strokeWidth="2.2" />
      <circle cx="600" cy="102" r="3.4" fill="#1f2937" />
      <line x1="666" y1="120" x2="666" y2="132" stroke="#64748b" strokeWidth="2.2" />
      <circle cx="666" cy="120" r="3.4" fill="#64748b" />

      <VaristorSymbol x={534} y={151} color="#c2410c" />
      <VaristorSymbol x={600} y={151} color="#c2410c" />
      <VaristorSymbol x={666} y={151} color="#c2410c" />

      {/* Intermediate N collector bus */}
      <line x1="462" y1="184" x2="816" y2="184" stroke="#1b65b8" strokeWidth="3" />
      <text x="462" y="177" fontSize="9" fontWeight="800" fill="#1b65b8">N</text>
      <line x1="534" y1="170" x2="534" y2="184" stroke="#1b65b8" strokeWidth="2.2" />
      <line x1="600" y1="170" x2="600" y2="184" stroke="#1b65b8" strokeWidth="2.2" />
      <line x1="666" y1="170" x2="666" y2="184" stroke="#1b65b8" strokeWidth="2.2" />

      {/* N -> PE Spark Gap (GDT) */}
      <circle cx="742" cy="184" r="3.5" fill="#1b65b8" />
      <line x1="742" y1="184" x2="742" y2="195" stroke="#1d4ed8" strokeWidth="2.4" />
      <SparkGapSymbol x={742} y={212} color="#1d4ed8" />
      <text x="770" y="206" fontSize="8.2" fontWeight="800" fill="#1e3a8a">Разрядник</text>
      <text x="770" y="218" fontSize="7.8" fill="#1e3a8a">N → PE</text>

      {/* Bottom local PE */}
      <line x1="496" y1="238" x2="816" y2="238" stroke="#15803d" strokeWidth="3.8" />
      <line x1="742" y1="229" x2="742" y2="238" stroke="#15803d" strokeWidth="2.4" />
      <text x="468" y="242" fontSize="9.2" fontWeight="800" fill="#15803d">PE</text>
      <GroundSymbol x={792} y={238} />

      <text x="456" y="260" fontSize="8.6" fontWeight="700" fill="#166534">
        ✓ В норме разрядник разомкнут: 0 мА утечки на локальный контур PE!
      </text>

      {/* Step dots in clear top-right corners */}
      <StepDot x={402} y={32} n={1} color="#1d4ed8" />
      <StepDot x={824} y={32} n={2} color="#15803d" />

      {/* Red bottom warning box */}
      <rect x="16" y="282" width="828" height="62" rx="9" fill="#fef2f2" stroke="#dc2626" strokeWidth="2" />
      <text x="34" y="305" fontSize="10.4" fontWeight="800" fill="#991b1b">
        ✕ КАТЕГОРИЧЕСКИ ЗАПРЕЩЕНО:
      </text>
      <text x="34" y="322" fontSize="9.1" fill="#7f1d1d">
        1) Ставить схему 4+0 (варистор прямо L → PE) в системе TT — при старении или пробое фаза уйдёт на корпуса приборов через локальный контур PE!
      </text>
      <text x="34" y="336" fontSize="9.1" fill="#7f1d1d">
        2) Ставить УЗИП в старой квартире без PE (только 2 провода L+N) — импульсу некуда уйти; заземлять УЗИП на трубы или ложное зануление смертельно опасно!
      </text>
    </svg>
  );
}

function SpdFusePrioritySvg() {
  return (
    <svg viewBox="0 0 860 354" role="img" aria-label="Сравнение схем защиты УЗИП плавкими предохранителями gG: приоритет питания и приоритет защиты">
      <rect x="0" y="0" width="860" height="354" rx="12" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />

      {/* Left Panel: Continuity priority (F2 in branch) */}
      <rect x="16" y="16" width="406" height="240" rx="10" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="2" />
      <text x="34" y="39" fontSize="11.2" fontWeight="800" fill="#1e3a8a">
        А) Приоритет бесперебойности питания (F2 в ветви)
      </text>
      <text x="34" y="55" fontSize="8.9" fill="#475569">
        Свет в доме остаётся при пробое УЗИП (но защита от грозы пропадает!)
      </text>

      {/* Main horizontal line */}
      <line x1="36" y1="108" x2="108" y2="108" stroke="#8d4b18" strokeWidth="3.2" />
      <text x="48" y="99" fontSize="9" fontWeight="800" fill="#8d4b18">Ввод L</text>
      <FuseSymbol x={128} y={108} label="F1 (ввод)" />
      <line x1="148" y1="108" x2="310" y2="108" stroke="#8d4b18" strokeWidth="3.2" />
      <rect x="310" y="88" width="94" height="42" rx="7" fill="#ffffff" stroke="#1e2d3d" strokeWidth="1.8" />
      <text x="357" y="106" textAnchor="middle" fontSize="9.8" fontWeight="800" fill="#1e2d3d">Щит дома</text>
      <text x="357" y="121" textAnchor="middle" fontSize="8.4" fill="#15803d" fontWeight="700">✓ Свет есть</text>

      {/* Branch down through F2 gG -> SPD */}
      <circle cx="226" cy="108" r="4" fill="#8d4b18" />
      <line x1="226" y1="108" x2="226" y2="132" stroke="#8d4b18" strokeWidth="2.8" />
      <rect x="200" y="132" width="52" height="22" rx="3" fill="#fef3c7" stroke="#b45309" strokeWidth="1.8" />
      <text x="226" y="147" textAnchor="middle" fontSize="9" fontWeight="800" fill="#92400e">F2 gG</text>
      <text x="260" y="147" fontSize="8.1" fontWeight="700" fill="#991b1b">сгорает</text>
      <line x1="226" y1="154" x2="226" y2="168" stroke="#c2410c" strokeWidth="2.6" />
      <VaristorSymbol x={226} y={187} color="#c2410c" />
      <line x1="226" y1="206" x2="226" y2="218" stroke="#15803d" strokeWidth="2.6" />
      <GroundSymbol x={226} y={214} />

      <text x="34" y="218" fontSize="8.4" fontWeight="700" fill="#1e3a8a">Нужно проверять</text>
      <text x="34" y="232" fontSize="8.4" fontWeight="700" fill="#1e3a8a">окошко / контакт FM</text>

      {/* Right Panel: Protection priority (F1 in series) */}
      <rect x="438" y="16" width="406" height="240" rx="10" fill="#ecfdf5" stroke="#15803d" strokeWidth="2" />
      <text x="456" y="39" fontSize="11.2" fontWeight="800" fill="#166534">
        Б) Приоритет защиты (F1 последовательно на вводе)
      </text>
      <text x="456" y="55" fontSize="8.9" fill="#14532d">
        Дом обесточивается при пробое УЗИП — отказ невозможно пропустить!
      </text>

      {/* Main horizontal line */}
      <line x1="458" y1="108" x2="532" y2="108" stroke="#8d4b18" strokeWidth="3.2" />
      <text x="470" y="99" fontSize="9" fontWeight="800" fill="#8d4b18">Ввод L</text>
      <FuseSymbol x={552} y={108} label="F1 gG" />
      <line x1="572" y1="108" x2="648" y2="108" stroke="#8d4b18" strokeWidth="3.2" />

      {/* V-connection directly on SPD terminal */}
      <circle cx="648" cy="108" r="4" fill="#c2410c" />
      <line x1="648" y1="108" x2="648" y2="148" stroke="#c2410c" strokeWidth="2.8" />
      <path d="M648 148 L674 108 L732 108" fill="none" stroke="#8d4b18" strokeWidth="3" />
      <text x="664" y="142" fontSize="7.8" fontWeight="800" fill="#9a3412">V-клемма</text>

      <rect x="732" y="88" width="94" height="42" rx="7" fill="#ffffff" stroke="#1e2d3d" strokeWidth="1.8" />
      <text x="779" y="106" textAnchor="middle" fontSize="9.8" fontWeight="800" fill="#1e2d3d">Щит дома</text>
      <text x="779" y="121" textAnchor="middle" fontSize="8.3" fill="#dc2626" fontWeight="700">⚡ Отключён</text>

      <VaristorSymbol x={648} y={178} color="#c2410c" />
      <line x1="648" y1="197" x2="648" y2="218" stroke="#15803d" strokeWidth="2.6" />
      <GroundSymbol x={648} y={214} />

      <text x="456" y="146" fontSize="8.2" fontWeight="700" fill="#991b1b">При пробое</text>
      <text x="456" y="159" fontSize="8.2" fontWeight="700" fill="#991b1b">сгорает F1 gG</text>
      <text x="456" y="218" fontSize="8.4" fontWeight="700" fill="#166534">✓ Отказ сразу виден,</text>
      <text x="456" y="232" fontSize="8.4" fontWeight="700" fill="#166534">дом не сидит без защиты</text>

      {/* Step dots in clear top-right corners */}
      <StepDot x={402} y={32} n={1} color="#1d4ed8" />
      <StepDot x={824} y={32} n={2} color="#15803d" />

      {/* Bottom explanation strip */}
      <rect x="16" y="268" width="828" height="72" rx="9" fill="#fef3c7" stroke="#d97706" strokeWidth="1.8" />
      <text x="34" y="290" fontSize="10" fontWeight="800" fill="#92400e">
        Почему именно плавкие предохранители gG (строго по паспорту, обычно 63–125 А), а НЕ обычный автомат?
      </text>
      <text x="34" y="309" fontSize="9" fill="#78350f">
        Модульный АВ на импульсе молнии часто выбивает раньше времени (оставляя дом без защиты) или его контакты свариваются при токе КЗ.
      </text>
      <text x="34" y="325" fontSize="9" fill="#78350f">
        Если вводной АВ уже ≤ паспортного gG — дополнительный предохранитель F2 нужен только для схемы А (приоритет бесперебойности питания).
      </text>
    </svg>
  );
}

function SpdWiringLengthSvg() {
  return (
    <svg viewBox="0 0 860 340" role="img" aria-label="Правильное V-подключение УЗИП длиной до 0,5 метра против опасных петель">
      <rect x="0" y="0" width="860" height="340" rx="12" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />

      {/* Left: Correct V-connection */}
      <rect x="16" y="16" width="406" height="248" rx="10" fill="#ecfdf5" stroke="#15803d" strokeWidth="2.2" />
      <text x="34" y="39" fontSize="11.2" fontWeight="800" fill="#166534">
        ✓ ПРАВИЛЬНО: V-подключение (Кельвин), a + b + c ≤ 0,5 м
      </text>

      {/* Main phase bus top */}
      <line x1="36" y1="82" x2="176" y2="82" stroke="#8d4b18" strokeWidth="3.2" />
      <text x="42" y="74" fontSize="8.8" fontWeight="800" fill="#8d4b18">Ввод L (грязный)</text>

      {/* V-loop right into SPD double terminal */}
      <path d="M176 82 L176 118" fill="none" stroke="#8d4b18" strokeWidth="3.2" />
      <path d="M224 118 L224 82 L396 82" fill="none" stroke="#1d4ed8" strokeWidth="3.2" />
      <text x="278" y="74" fontSize="8.8" fontWeight="800" fill="#1e3a8a">На УЗО / нагрузку (чистый)</text>

      {/* SPD module */}
      <rect x="148" y="118" width="104" height="72" rx="7" fill="#ffffff" stroke="#15803d" strokeWidth="2.2" />
      <circle cx="176" cy="126" r="4" fill="#8d4b18" />
      <circle cx="224" cy="126" r="4" fill="#1d4ed8" />
      <text x="200" y="152" textAnchor="middle" fontSize="10.8" fontWeight="800" fill="#1e2d3d">УЗИП</text>
      <text x="200" y="168" textAnchor="middle" fontSize="8.4" fill="#15803d" fontWeight="700">Двойная клемма</text>
      <circle cx="200" cy="182" r="4" fill="#15803d" />

      {/* Short straight PE wire to GZSh */}
      <line x1="200" y1="186" x2="200" y2="218" stroke="#15803d" strokeWidth="3.8" />
      <rect x="116" y="218" width="168" height="28" rx="6" fill="#dcfce7" stroke="#15803d" strokeWidth="1.8" />
      <text x="200" y="236" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="#166534">
        Шина PE / ГЗШ (прямо!)
      </text>

      {/* Dimension labels */}
      <text x="150" y="106" textAnchor="end" fontSize="8.6" fontWeight="800" fill="#166534">a (0 см)</text>
      <text x="242" y="106" fontSize="8.6" fontWeight="800" fill="#166534">b (0 см)</text>
      <text x="214" y="206" fontSize="8.6" fontWeight="800" fill="#166534">c ≤ 0,3–0,5 м</text>

      {/* Wire section note */}
      <rect x="276" y="128" width="128" height="58" rx="7" fill="#ffffff" stroke="#15803d" strokeWidth="1.4" />
      <text x="340" y="146" textAnchor="middle" fontSize="8.6" fontWeight="800" fill="#166534">Медь к PE:</text>
      <text x="340" y="161" textAnchor="middle" fontSize="8.4" fill="#1e2d3d">T1 / I+II: ≥ 16 мм²</text>
      <text x="340" y="176" textAnchor="middle" fontSize="8.4" fill="#1e2d3d">T2: ≥ 6 мм² (мин. 4)</text>

      {/* Right: Wrong wiring with long stubs and DIN rail grounding */}
      <rect x="438" y="16" width="406" height="248" rx="10" fill="#fef2f2" stroke="#dc2626" strokeWidth="2.2" />
      <text x="456" y="39" fontSize="11.2" fontWeight="800" fill="#991b1b">
        ✕ ОШИБКИ: длинные хвосты, петли, жгут и DIN-рейка
      </text>

      {/* Main phase bus with T-stub */}
      <line x1="458" y1="82" x2="818" y2="82" stroke="#8d4b18" strokeWidth="3.2" />
      <circle cx="576" cy="82" r="4.5" fill="#dc2626" />
      <text x="466" y="74" fontSize="8.6" fontWeight="800" fill="#991b1b">Ввод L</text>
      <text x="724" y="74" fontSize="8.6" fontWeight="800" fill="#991b1b">На УЗО / дом</text>

      {/* Long winding T-stub */}
      <path d="M576 82 L576 112 L528 112 L528 134 L610 134" fill="none" stroke="#dc2626" strokeWidth="2.8" strokeDasharray="5 3" />
      <text x="519" y="127" textAnchor="end" fontSize="8.3" fontWeight="800" fill="#991b1b">хвост 0,6 м</text>

      {/* SPD module on right side */}
      <rect x="610" y="116" width="96" height="62" rx="7" fill="#ffffff" stroke="#dc2626" strokeWidth="2" />
      <text x="658" y="145" textAnchor="middle" fontSize="10.4" fontWeight="800" fill="#991b1b">УЗИП</text>
      <text x="658" y="161" textAnchor="middle" fontSize="8.1" fill="#7f1d1d">Up = 1,5 кВ</text>

      {/* Long winding PE loop to DIN rail */}
      <path d="M658 178 L658 200 L772 200 L772 146 L732 146" fill="none" stroke="#dc2626" strokeWidth="2.8" strokeDasharray="5 3" />
      <text x="678" y="216" fontSize="8.3" fontWeight="800" fill="#991b1b">петля PE &gt; 0,8 м (+1,4 кВ!)</text>

      {/* DIN rail bad target */}
      <rect x="724" y="130" width="98" height="32" rx="4" fill="#e2e8f0" stroke="#dc2626" strokeWidth="1.8" />
      <text x="773" y="149" textAnchor="middle" fontSize="8.2" fontWeight="800" fill="#991b1b">✕ На DIN-рейку</text>

      {/* Total impulse voltage badge */}
      <rect x="462" y="190" width="174" height="54" rx="7" fill="#fee2e2" stroke="#dc2626" strokeWidth="1.6" />
      <text x="549" y="210" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="#991b1b">Итого на технике:</text>
      <text x="549" y="226" textAnchor="middle" fontSize="9.8" fontWeight="800" fill="#dc2626">1,5 + 1,4 = 2,9 кВ!</text>
      <text x="549" y="238" textAnchor="middle" fontSize="7.8" fill="#7f1d1d">(приборы 2,5 кВ сгорят!)</text>

      {/* Step dots in clear top-right corners */}
      <StepDot x={402} y={32} n={1} color="#15803d" />
      <StepDot x={824} y={32} n={2} color="#dc2626" />

      {/* Bottom physics strip */}
      <rect x="16" y="276" width="828" height="50" rx="9" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="1.6" />
      <text x="34" y="297" fontSize="9.8" fontWeight="800" fill="#1e3a8a">
        Физика правила 0,5 м: ΔU = L × di/dt → каждые 10 см лишнего провода добавляют ~100 В (1 м ≈ +1 кВ на фронте молнии!).
      </text>
      <text x="34" y="314" fontSize="8.8" fill="#334155">
        Не стягивайте входные провода ДО УЗИП в один жгут с отходящими линиями ПОСЛЕ УЗИП — импульс наведётся напрямую через изоляцию!
      </text>
    </svg>
  );
}

function renderSpdDiagram(id: SpdDiagramId) {
  switch (id) {
    case 'cascade':
      return <SpdCascadeSvg />;
    case 'earthing-schemes':
      return <SpdEarthingModesSvg />;
    case 'fuse-priority':
      return <SpdFusePrioritySvg />;
    case 'kelvin-length':
      return <SpdWiringLengthSvg />;
  }
}

function SpdTabIcon({ id }: { id: SpdDiagramId }) {
  switch (id) {
    case 'cascade':
      return <Layers size={14} />;
    case 'earthing-schemes':
      return <ShieldAlert size={14} />;
    case 'fuse-priority':
      return <Zap size={14} />;
    case 'kelvin-length':
      return <Ruler size={14} />;
  }
}

export function SpdVisualAtlas() {
  const [activeId, setActiveId] = useState<SpdDiagramId>('cascade');
  const active = SPD_VISUAL_GUIDES.find((g) => g.id === activeId) ?? SPD_VISUAL_GUIDES[0];

  return (
    <div className="card">
      <div className="card-header" style={{ alignItems: 'flex-start', marginBottom: 10 }}>
        <div>
          <h2 className="section-heading" style={{ marginBottom: 4 }}>
            <Compass size={20} color="var(--copper)" />
            Атлас схем: подключение и монтаж УЗИП (для новичков)
          </h2>
          <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
            4 наглядных чертежа: каскад T1→T2→T3, различие схем 4+0 и 3+1 (TT), предохранители gG и V-подключение ≤ 0,5 м.
          </p>
        </div>
        <span className="badge badge-steel mono" style={{ fontSize: '0.72rem' }}>
          {active.normRef}
        </span>
      </div>

      <div className="pill-bar" role="tablist" aria-label="Схемы подключения и монтажа УЗИП" style={{ marginBottom: 14 }}>
        {SPD_VISUAL_GUIDES.map((guide) => {
          const isActive = guide.id === active.id;
          return (
            <button
              key={guide.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`pill-btn ${isActive ? 'active' : ''}`}
              onClick={() => setActiveId(guide.id)}
            >
              <SpdTabIcon id={guide.id} />
              {guide.tabLabel}
            </button>
          );
        })}
      </div>

      <div style={{ marginBottom: 10 }}>
        <h3 style={{ fontSize: '1.01rem', fontWeight: 800, marginBottom: 4 }}>{active.title}</h3>
        <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>{active.subtitle}</p>
      </div>

      <div className="diagram-svg-wrap" style={{ marginBottom: 14 }}>
        {renderSpdDiagram(active.id)}
      </div>

      <div className="grid-2">
        <div className="callout ok" style={{ flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800 }}>
            <CheckCircle2 size={17} />
            Пошаговое подключение и настройка
          </div>
          <ol style={{ paddingLeft: 18, display: 'grid', gap: 5, fontSize: '0.84rem' }}>
            {active.setupSteps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>

        <div className="callout info" style={{ flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800 }}>
            <Info size={17} />
            Контроль, замеры и частые ошибки
          </div>
          <ul style={{ paddingLeft: 18, display: 'grid', gap: 5, fontSize: '0.84rem' }}>
            {active.checkPoints.map((pt, i) => (
              <li key={i}>{pt}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
