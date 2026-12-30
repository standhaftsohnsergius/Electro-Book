import { useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Gauge,
  Info,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Waypoints,
} from 'lucide-react';
import {
  EARTHING_RESISTANCE_TARGETS,
  EARTHING_VISUAL_GUIDES,
  type EarthingDiagramId,
} from '../../data/earthingGuide';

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

function PenSplitSvg() {
  return (
    <svg viewBox="0 0 860 326" role="img" aria-label="Схема деления PEN на PE и N в системе TN-C-S">
      <rect x="0" y="0" width="860" height="326" fill="transparent" />

      {/* Outer cabinet frame */}
      <rect x="196" y="16" width="500" height="240" rx="12" fill="#f8fafc" stroke="#334155" strokeWidth="2" strokeDasharray="6 4" />
      <text x="212" y="36" fontSize="11" fontWeight="800" fill="#334155">
        Щит ввода / ВРУ (зона ДО пломбы — доступно для осмотра и затяжки)
      </text>

      {/* Left: Pole / SIP-4 feeder */}
      <rect x="14" y="64" width="138" height="124" rx="10" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="2" />
      <text x="83" y="88" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e3a8a">Опора ВЛ / СИП-4</text>
      <text x="83" y="106" textAnchor="middle" fontSize="9.8" fill="#475569">4×16 мм² Al (или</text>
      <text x="83" y="120" textAnchor="middle" fontSize="9.8" fill="#475569">кабель ≥10 мм² Cu)</text>
      <text x="83" y="144" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#8d4b18">L1, L2, L3</text>
      <text x="83" y="168" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#15803d">PEN (совмещён)</text>

      {/* Phase wires L1-L3 -> QF1 */}
      <line x1="152" y1="98" x2="232" y2="98" stroke="#8d4b18" strokeWidth="2.6" />
      <line x1="152" y1="106" x2="232" y2="106" stroke="#1f2937" strokeWidth="2.6" />
      <line x1="152" y1="114" x2="232" y2="114" stroke="#64748b" strokeWidth="2.6" />
      <text x="176" y="91" fontSize="9" fontWeight="700" fill="#8d4b18">3L</text>

      {/* QF1 3P breaker */}
      <rect x="232" y="66" width="122" height="72" rx="8" fill="#ffffff" stroke="#1e2d3d" strokeWidth="2" />
      <text x="293" y="89" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1e2d3d">QF1 · АВ 3P</text>
      <text x="293" y="106" textAnchor="middle" fontSize="9.6" fill="#475569">Вводной C25–C40</text>
      <text x="293" y="122" textAnchor="middle" fontSize="9" fontWeight="700" fill="#166534">PEN НЕ рвётся!</text>

      {/* 3L QF1 -> Meter */}
      <line x1="354" y1="98" x2="418" y2="98" stroke="#8d4b18" strokeWidth="2.6" />
      <line x1="354" y1="106" x2="418" y2="106" stroke="#1f2937" strokeWidth="2.6" />
      <line x1="354" y1="114" x2="418" y2="114" stroke="#64748b" strokeWidth="2.6" />

      {/* Meter */}
      <rect x="418" y="66" width="124" height="78" rx="8" fill="#ffffff" stroke="#1e2d3d" strokeWidth="2" />
      <text x="480" y="90" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1e2d3d">Счётчик 3Ф</text>
      <text x="480" y="108" textAnchor="middle" fontSize="9.6" fill="#475569">L1, L2, L3 +</text>
      <text x="480" y="124" textAnchor="middle" fontSize="9.6" fontWeight="700" fill="#1b65b8">клемма N (после)</text>

      {/* Meter -> House shield */}
      <line x1="542" y1="98" x2="720" y2="98" stroke="#8d4b18" strokeWidth="2.6" />
      <line x1="542" y1="106" x2="720" y2="106" stroke="#1f2937" strokeWidth="2.6" />
      <line x1="542" y1="114" x2="720" y2="114" stroke="#64748b" strokeWidth="2.6" />
      <text x="630" y="90" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#334155">L1, L2, L3</text>

      {/* PEN wire with blue end-mark -> PE/GZSh */}
      <line x1="152" y1="176" x2="232" y2="176" stroke="#16a34a" strokeWidth="5" />
      <line x1="152" y1="176" x2="232" y2="176" stroke="#eab308" strokeWidth="2" strokeDasharray="8 8" />
      <rect x="218" y="170" width="9" height="12" rx="1" fill="#1b65b8" />
      <rect x="155" y="170" width="9" height="12" rx="1" fill="#1b65b8" />
      <text x="191" y="164" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#166534">PEN</text>

      {/* RBP-95 / PE (GZSh) busbar */}
      <rect x="232" y="156" width="166" height="54" rx="8" fill="#dcfce7" stroke="#15803d" strokeWidth="2.5" />
      <text x="315" y="178" textAnchor="middle" fontSize="11" fontWeight="800" fill="#166534">Шина PE / ГЗШ</text>
      <text x="315" y="196" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#14532d">РБП-95 (точка деления)</text>

      {/* Single PE -> N0 jumper */}
      <line x1="398" y1="178" x2="466" y2="178" stroke="#1b65b8" strokeWidth="4" />
      <text x="432" y="168" textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#1b65b8">1 перемычка</text>
      <text x="432" y="194" textAnchor="middle" fontSize="8.6" fontWeight="700" fill="#334155">≥10 мм² Cu</text>

      {/* Isolated N0 busbar */}
      <rect x="466" y="156" width="150" height="54" rx="8" fill="#dbeafe" stroke="#1d4ed8" strokeWidth="2.2" />
      <text x="541" y="178" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1e3a8a">Шина N0 (синяя)</text>
      <text x="541" y="196" textAnchor="middle" fontSize="9.2" fill="#1e40af">на изоляторах!</text>

      {/* N0 -> Meter N */}
      <path d="M510 156 L510 144" fill="none" stroke="#1b65b8" strokeWidth="2.8" />

      {/* N0 -> House shield */}
      <line x1="616" y1="178" x2="720" y2="178" stroke="#1b65b8" strokeWidth="3.2" />
      <text x="668" y="170" textAnchor="middle" fontSize="9.4" fontWeight="800" fill="#1b65b8">N</text>

      {/* PE -> House shield (bottom parallel line) */}
      <path d="M372 210 L372 232 L720 232" fill="none" stroke="#16a34a" strokeWidth="3.5" />
      <text x="548" y="226" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="#166534">
        PE в дом (отдельно от N, нигде не рвётся!)
      </text>

      {/* Prohibition badge between N and PE after split */}
      <rect x="652" y="189" width="38" height="32" rx="6" fill="#fef2f2" stroke="#dc2626" strokeWidth="1.8" />
      <text x="671" y="205" textAnchor="middle" fontSize="10" fontWeight="800" fill="#dc2626">✕</text>
      <text x="671" y="216" textAnchor="middle" fontSize="7.4" fontWeight="700" fill="#991b1b">N ≠ PE</text>

      {/* Right: House shield */}
      <rect x="720" y="64" width="126" height="190" rx="10" fill="#ffffff" stroke="#1e2d3d" strokeWidth="2" />
      <text x="783" y="88" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e2d3d">Щит дома</text>
      <text x="783" y="110" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#8d4b18">3L → ВН, РН</text>
      <text x="783" y="128" textAnchor="middle" fontSize="9.4" fill="#475569">→ УЗО / АВ</text>
      <line x1="734" y1="146" x2="832" y2="146" stroke="#cbd5e1" strokeWidth="1" />
      <text x="783" y="176" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#1b65b8">Шины N (по УЗО)</text>
      <text x="783" y="192" textAnchor="middle" fontSize="8.8" fill="#475569">изолированы!</text>
      <line x1="734" y1="208" x2="832" y2="208" stroke="#cbd5e1" strokeWidth="1" />
      <text x="783" y="232" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#15803d">Шина PE → линии</text>

      {/* Down from PE/GZSh to Re-earthing contour & SUP */}
      <line x1="274" y1="210" x2="274" y2="282" stroke="#15803d" strokeWidth="3.5" />
      <circle cx="274" cy="248" r="5" fill="#94a3b8" stroke="#0f172a" strokeWidth="1.5" />
      <text x="208" y="276" textAnchor="middle" fontSize="9" fontWeight="700" fill="#166534">Болт М8–М10</text>
      <text x="208" y="288" textAnchor="middle" fontSize="8.6" fill="#475569">(≥10 мм² Cu)</text>
      <line x1="252" y1="282" x2="296" y2="282" stroke="#15803d" strokeWidth="3" />
      <line x1="259" y1="290" x2="289" y2="290" stroke="#15803d" strokeWidth="2.5" />
      <line x1="266" y1="298" x2="282" y2="298" stroke="#15803d" strokeWidth="2" />
      <text x="274" y="315" textAnchor="middle" fontSize="9.6" fontWeight="800" fill="#166534">Повторный контур PE</text>

      {/* SUP branch */}
      <line x1="336" y1="210" x2="336" y2="286" stroke="#16a34a" strokeWidth="2.8" strokeDasharray="6 3" />
      <line x1="336" y1="286" x2="430" y2="286" stroke="#16a34a" strokeWidth="2.8" strokeDasharray="6 3" />
      <rect x="430" y="268" width="234" height="36" rx="7" fill="#ecfdf5" stroke="#15803d" strokeWidth="1.6" />
      <text x="547" y="284" textAnchor="middle" fontSize="9.6" fontWeight="800" fill="#166534">Основная СУП дома (≥6 мм² Cu)</text>
      <text x="547" y="298" textAnchor="middle" fontSize="8.6" fill="#14532d">Вода, отопление, котёл, фундамент, скважина</text>

      {/* Numbered step badges */}
      <StepDot x={191} y={196} n={1} color="#15803d" />
      <StepDot x={352} y={68} n={2} color="#c66b2b" />
      <StepDot x={300} y={248} n={3} color="#15803d" />
      <StepDot x={466} y={156} n={4} color="#1d4ed8" />
      <StepDot x={662} y={270} n={5} color="#15803d" />
    </svg>
  );
}

function TtWiringSvg() {
  return (
    <svg viewBox="0 0 860 326" role="img" aria-label="Схема подключения частного дома в системе заземления TT">
      <rect x="0" y="0" width="860" height="326" fill="transparent" />

      {/* Left: Pole & meter box */}
      <rect x="14" y="42" width="150" height="106" rx="10" fill="#fff7ed" stroke="#c2410c" strokeWidth="2" />
      <text x="89" y="64" textAnchor="middle" fontSize="11" fontWeight="800" fill="#9a3412">Опора ВЛ (старая)</text>
      <text x="89" y="82" textAnchor="middle" fontSize="9.6" fill="#7c2d12">ЩУ на столбе:</text>
      <text x="89" y="99" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1e2d3d">АВ + счётчик +</text>
      <rect x="26" y="109" width="126" height="28" rx="5" fill="#fee2e2" stroke="#b91c1c" strokeWidth="1.5" />
      <text x="89" y="122" textAnchor="middle" fontSize="9" fontWeight="800" fill="#991b1b">УЗО 100/300 мА (S)</text>
      <text x="89" y="133" textAnchor="middle" fontSize="8.2" fill="#7f1d1d">1-я ступень защиты</text>

      {/* Pole local ground */}
      <line x1="89" y1="148" x2="89" y2="218" stroke="#64748b" strokeWidth="2.6" strokeDasharray="5 3" />
      <line x1="70" y1="218" x2="108" y2="218" stroke="#64748b" strokeWidth="2.6" />
      <line x1="76" y1="226" x2="102" y2="226" stroke="#64748b" strokeWidth="2.2" />
      <line x1="82" y1="234" x2="96" y2="234" stroke="#64748b" strokeWidth="1.8" />
      <text x="89" y="251" textAnchor="middle" fontSize="8.8" fontWeight="700" fill="#475569">Заземление опоры</text>
      <text x="89" y="264" textAnchor="middle" fontSize="8.4" fill="#64748b">и брони (только здесь!)</text>

      {/* Underground armored cable */}
      <rect x="164" y="76" width="144" height="58" rx="6" fill="#f1f5f9" stroke="#64748b" strokeWidth="1.4" strokeDasharray="4 3" />
      <line x1="164" y1="88" x2="308" y2="88" stroke="#8d4b18" strokeWidth="2.8" />
      <line x1="164" y1="104" x2="308" y2="104" stroke="#1b65b8" strokeWidth="2.8" />
      <line x1="164" y1="122" x2="294" y2="122" stroke="#475569" strokeWidth="2.2" strokeDasharray="3 3" />
      <rect x="290" y="117" width="10" height="10" rx="2" fill="#dc2626" />
      <text x="236" y="68" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="#334155">ВБШв / АВБШв (4 жилы)</text>
      <text x="236" y="148" textAnchor="middle" fontSize="8.4" fontWeight="700" fill="#991b1b">Броню у дома изолировать!</text>
      <text x="236" y="160" textAnchor="middle" fontSize="8.2" fill="#475569">(не тащим потенциал ВЛ)</text>

      {/* House cabinet frame */}
      <rect x="308" y="20" width="382" height="222" rx="12" fill="#f8fafc" stroke="#1e2d3d" strokeWidth="2" />
      <text x="326" y="40" fontSize="11" fontWeight="800" fill="#1e2d3d">Щит дома (система TT — N и PE изолированы!)</text>

      {/* 4P Load switch */}
      <rect x="326" y="56" width="114" height="72" rx="8" fill="#fff7ed" stroke="#c2410c" strokeWidth="2" />
      <text x="383" y="78" textAnchor="middle" fontSize="10.6" fontWeight="800" fill="#9a3412">Рубильник 4P</text>
      <text x="383" y="95" textAnchor="middle" fontSize="9.2" fill="#9a3412">(или 2P для 1Ф)</text>
      <text x="383" y="111" textAnchor="middle" fontSize="9" fontWeight="800" fill="#9a3412">Рвёт 3L + N!</text>

      {/* Switch -> RCD stage 2 */}
      <line x1="440" y1="88" x2="478" y2="88" stroke="#8d4b18" strokeWidth="2.8" />
      <line x1="440" y1="104" x2="478" y2="104" stroke="#1b65b8" strokeWidth="2.8" />

      {/* Stage 2 RCD */}
      <rect x="478" y="56" width="194" height="72" rx="8" fill="#fef2f2" stroke="#b91c1c" strokeWidth="2" />
      <text x="575" y="77" textAnchor="middle" fontSize="10.6" fontWeight="800" fill="#991b1b">РН + УЗО 30/10 мА (A)</text>
      <text x="575" y="94" textAnchor="middle" fontSize="9.2" fill="#7f1d1d">2-я ступень защиты (электромех.)</text>
      <text x="575" y="111" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1e2d3d">У каждого УЗО — своя шина N!</text>

      {/* SPD 3+1 branch */}
      <line x1="459" y1="88" x2="459" y2="188" stroke="#8d4b18" strokeWidth="2" />
      <line x1="459" y1="188" x2="478" y2="188" stroke="#8d4b18" strokeWidth="2" />
      <line x1="448" y1="104" x2="448" y2="202" stroke="#1b65b8" strokeWidth="2" />
      <line x1="448" y1="202" x2="478" y2="202" stroke="#1b65b8" strokeWidth="2" />
      <rect x="478" y="160" width="194" height="62" rx="8" fill="#fefce8" stroke="#ca8a04" strokeWidth="1.8" />
      <text x="575" y="180" textAnchor="middle" fontSize="10.2" fontWeight="800" fill="#854d0e">УЗИП схема 3+1 (1+1)</text>
      <text x="575" y="196" textAnchor="middle" fontSize="8.9" fill="#854d0e">N ↔ PE только через разрядник!</text>
      <text x="575" y="210" textAnchor="middle" fontSize="8.4" fill="#713f12">(Без утечки варистора на PE)</text>

      {/* Barrier N != PE */}
      <rect x="698" y="106" width="32" height="54" rx="6" fill="#fef2f2" stroke="#dc2626" strokeWidth="2" />
      <text x="714" y="128" textAnchor="middle" fontSize="12" fontWeight="800" fill="#dc2626">✕</text>
      <text x="714" y="143" textAnchor="middle" fontSize="7.8" fontWeight="800" fill="#991b1b">N ≠ PE</text>
      <text x="714" y="154" textAnchor="middle" fontSize="6.9" fontWeight="700" fill="#991b1b">ИЗОЛ.</text>

      {/* Right: Independent house PE bus & contour */}
      <rect x="738" y="56" width="108" height="148" rx="10" fill="#ecfdf5" stroke="#15803d" strokeWidth="2.4" />
      <text x="792" y="80" textAnchor="middle" fontSize="11" fontWeight="800" fill="#166534">Своя PE</text>
      <text x="792" y="98" textAnchor="middle" fontSize="9.2" fill="#14532d">Шина PE дома</text>
      <text x="792" y="114" textAnchor="middle" fontSize="9.2" fill="#14532d">→ корпуса</text>
      <text x="792" y="130" textAnchor="middle" fontSize="9.2" fill="#14532d">→ СУП/ДСУП</text>
      <line x1="752" y1="145" x2="832" y2="145" stroke="#86efac" strokeWidth="1" />
      <text x="792" y="166" textAnchor="middle" fontSize="9" fontWeight="800" fill="#166534">От столба:</text>
      <text x="792" y="182" textAnchor="middle" fontSize="9.4" fontWeight="800" fill="#15803d">≥ 15–20 м</text>

      {/* SPD spark-gap PE lead (right side) */}
      <path d="M672 191 L738 191" fill="none" stroke="#16a34a" strokeWidth="2.6" strokeDasharray="5 3" />

      {/* Ground symbol under house PE */}
      <line x1="792" y1="204" x2="792" y2="256" stroke="#15803d" strokeWidth="3.5" />
      <line x1="766" y1="256" x2="818" y2="256" stroke="#15803d" strokeWidth="3" />
      <line x1="774" y1="264" x2="810" y2="264" stroke="#15803d" strokeWidth="2.5" />
      <line x1="782" y1="272" x2="802" y2="272" stroke="#15803d" strokeWidth="2" />
      <text x="792" y="290" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#166534">Свой контур дома</text>
      <text x="792" y="304" textAnchor="middle" fontSize="8.6" fill="#14532d">Rа ≤ 166 Ом (цель ≤30)</text>

      {/* Bottom distance & formula bar */}
      <line x1="118" y1="224" x2="758" y2="262" stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="4 4" />
      <rect x="200" y="264" width="490" height="44" rx="8" fill="#fef3c7" stroke="#d97706" strokeWidth="1.6" />
      <text x="445" y="282" textAnchor="middle" fontSize="10" fontWeight="800" fill="#92400e">
        Формула TT: Rа × IΔn ≤ 50 В  ·  время отключения ≤ 0,2 с (при 230 В)
      </text>
      <text x="445" y="298" textAnchor="middle" fontSize="9" fill="#92400e">
        При УЗО 300 мА S → макс. 166 Ом; при 30 мА → макс. 1666 Ом (на практике делают ≤ 10–30 Ом).
      </text>

      {/* Step dots */}
      <StepDot x={28} y={42} n={1} color="#b91c1c" />
      <StepDot x={236} y={122} n={2} color="#dc2626" />
      <StepDot x={383} y={55} n={3} color="#c2410c" />
      <StepDot x={575} y={55} n={4} color="#b91c1c" />
      <StepDot x={792} y={55} n={5} color="#15803d" />
    </svg>
  );
}

function SoilContourSvg() {
  return (
    <svg viewBox="0 0 860 368" role="img" aria-label="Разрез грунта: модульно-штыревое заземление, треугольник и узел перехода сталь-медь">
      <rect x="0" y="0" width="860" height="368" fill="transparent" />

      {/* Sky / Surface */}
      <rect x="14" y="14" width="406" height="60" rx="8" fill="#e0f2fe" stroke="#bae6fd" strokeWidth="1" />
      <rect x="440" y="14" width="406" height="60" rx="8" fill="#e0f2fe" stroke="#bae6fd" strokeWidth="1" />
      <text x="217" y="34" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#0f172a">
        А. Модульно-штыревое (глубинное 6–15 м)
      </text>
      <text x="217" y="50" textAnchor="middle" fontSize="9.2" fill="#334155">
        Пятачок 0,5×0,5 м · круглогодично стабильное Rз
      </text>
      <text x="643" y="34" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#0f172a">
        Б. Классический контур (в линию / «треугольник»)
      </text>
      <text x="643" y="50" textAnchor="middle" fontSize="9.2" fill="#334155">
        Траншея 0,7–0,8 м · 3 электрода с шагом 2,5–3 м
      </text>

      {/* Soil cross-section left */}
      <rect x="14" y="74" width="406" height="72" fill="#e7d6c0" />
      <rect x="14" y="146" width="406" height="96" rx="0" fill="#d4be9f" />
      <rect x="14" y="74" width="406" height="168" fill="none" stroke="#92400e" strokeWidth="1.4" />
      {/* Soil cross-section right */}
      <rect x="440" y="74" width="406" height="72" fill="#e7d6c0" />
      <rect x="440" y="146" width="406" height="96" fill="#d4be9f" />
      <rect x="440" y="74" width="406" height="168" fill="none" stroke="#92400e" strokeWidth="1.4" />

      {/* Ground level 0.0m & frost line */}
      <line x1="14" y1="74" x2="420" y2="74" stroke="#15803d" strokeWidth="3.5" />
      <line x1="440" y1="74" x2="846" y2="74" stroke="#15803d" strokeWidth="3.5" />
      <line x1="14" y1="146" x2="420" y2="146" stroke="#2563eb" strokeWidth="1.6" strokeDasharray="6 4" />
      <line x1="440" y1="146" x2="846" y2="146" stroke="#2563eb" strokeWidth="1.6" strokeDasharray="6 4" />
      <rect x="20" y="129" width="108" height="14" rx="3" fill="rgba(231, 214, 192, 0.92)" />
      <text x="24" y="139" fontSize="8.6" fontWeight="700" fill="#1d4ed8">Промерзание ~1,5 м</text>
      <text x="24" y="162" fontSize="8.6" fill="#5b3a17">Влажный незамерзающий</text>
      <text x="24" y="173" fontSize="8.6" fill="#5b3a17">грунт (ниже 1,5 м)</text>
      <rect x="520" y="131" width="112" height="13" rx="3" fill="rgba(231, 214, 192, 0.92)" />
      <text x="576" y="140" textAnchor="middle" fontSize="8.4" fontWeight="700" fill="#1d4ed8">Промерзание (~1,5 м)</text>

      {/* Left: Deep modular rod */}
      {/* Pit 0.5x0.5 */}
      <rect x="132" y="74" width="44" height="28" fill="#cbd5e1" stroke="#475569" strokeWidth="1.2" />
      <text x="154" y="68" textAnchor="middle" fontSize="8.2" fontWeight="700" fill="#334155">0,5×0,5 м</text>
      {/* Rod sections */}
      <rect x="150" y="92" width="8" height="142" fill="#b45309" stroke="#78350f" strokeWidth="1" />
      {/* Couplings */}
      <rect x="148" y="128" width="12" height="7" rx="1" fill="#eab308" stroke="#713f12" strokeWidth="0.9" />
      <rect x="148" y="176" width="12" height="7" rx="1" fill="#eab308" stroke="#713f12" strokeWidth="0.9" />
      {/* Pointed tip */}
      <polygon points="150,234 158,234 154,242" fill="#78350f" />
      {/* Clamp */}
      <rect x="144" y="88" width="20" height="10" rx="2" fill="#f59e0b" stroke="#78350f" strokeWidth="1" />
      {/* Lead strip to house */}
      <path d="M164 93 L386 93 L386 64" fill="none" stroke="#334155" strokeWidth="3.5" />
      <text x="292" y="88" textAnchor="middle" fontSize="8.6" fontWeight="700" fill="#1e293b">Полоса / провод к дому</text>

      {/* Left annotations */}
      <text x="180" y="131" fontSize="9.1" fontWeight="700" fill="#0f172a">Муфта + паста</text>
      <text x="180" y="179" fontSize="9.1" fontWeight="700" fill="#0f172a">Штыри по 1,5 м</text>
      <text x="180" y="196" fontSize="8.8" fill="#334155">Нерж./цинк Ø ≥16 мм</text>
      <text x="180" y="210" fontSize="8.8" fill="#334155">или Cu Ø ≥14 (≥250 мкм)</text>
      <text x="180" y="226" fontSize="8.8" fontWeight="800" fill="#166534">6–15 м ниже промерзания!</text>

      {/* Right: Classic 3-rod contour in trench 0.7-0.8m */}
      {/* Trench fill */}
      <rect x="494" y="74" width="286" height="36" fill="#bfae96" />
      {/* Horizontal welded steel strip */}
      <line x1="510" y1="106" x2="770" y2="106" stroke="#334155" strokeWidth="4.5" />
      <path d="M770 106 L812 106 L812 64" fill="none" stroke="#334155" strokeWidth="3.5" />
      {/* 3 Vertical rods */}
      {[510, 640, 770].map((rx) => (
        <g key={rx}>
          <rect x={rx - 4} y="104" width="8" height="114" fill="#475569" stroke="#1e293b" strokeWidth="1" />
          <polygon points={`${rx - 4},218 ${rx + 4},218 ${rx},225`} fill="#1e293b" />
          {/* Weld joint highlighted with bitumen */}
          <rect x={rx - 8} y="100" width="16" height="12" rx="2" fill="#18181b" stroke="#f59e0b" strokeWidth="1.2" />
        </g>
      ))}
      {/* Dimension arrows */}
      <line x1="514" y1="90" x2="636" y2="90" stroke="#0f172a" strokeWidth="1.2" />
      <text x="575" y="86" textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#0f172a">≥ 2,5–3 м</text>
      <line x1="644" y1="90" x2="766" y2="90" stroke="#0f172a" strokeWidth="1.2" />
      <text x="705" y="86" textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#0f172a">≥ 2,5–3 м</text>
      <text x="480" y="96" textAnchor="end" fontSize="8.4" fontWeight="700" fill="#0f172a">0,7 м</text>
      <text x="640" y="236" textAnchor="middle" fontSize="8.8" fontWeight="700" fill="#0f172a">
        Уголок 50×50×5 или Ø ≥16 мм · полоса 40×4 / 40×5 · НЕ красить!
      </text>
      <text x="575" y="128" textAnchor="middle" fontSize="8.2" fontWeight="700" fill="#92400e">Мастика ТОЛЬКО на швы</text>
      <text x="795" y="176" textAnchor="middle" fontSize="8.4" fontWeight="700" fill="#1e293b">2,5–3 м</text>

      {/* Bottom full-width box: Steel-to-Copper Transition Node */}
      <rect x="14" y="260" width="832" height="94" rx="10" fill="#f8fafc" stroke="#1e2d3d" strokeWidth="2" />
      <text x="30" y="280" fontSize="11" fontWeight="800" fill="#1e2d3d">
        В. Узел перехода «Сталь → Медь» на цоколе дома (разборный для замера Rз по ГОСТ п. 542.4.2)
      </text>

      {/* Steel strip from ground */}
      <rect x="34" y="299" width="142" height="16" rx="2" fill="#475569" />
      <text x="105" y="332" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#334155">Стальная полоса из земли</text>
      <text x="105" y="344" textAnchor="middle" fontSize="8.4" fill="#64748b">(битум на выходе из грунта)</text>

      {/* Inspection box */}
      <rect x="176" y="288" width="214" height="54" rx="7" fill="#fef3c7" stroke="#b45309" strokeWidth="1.8" />
      <circle cx="242" cy="307" r="10" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.8" />
      <circle cx="242" cy="307" r="4" fill="#334155" />
      <text x="262" y="305" fontSize="9.6" fontWeight="800" fill="#78350f">Болт М8–М10 + гровер</text>
      <text x="262" y="320" fontSize="8.8" fill="#78350f">Сухая коробка над отмосткой</text>
      <text x="262" y="334" fontSize="8.4" fontWeight="700" fill="#92400e">+ наконечник ТМЛ на медь</text>

      {/* Copper wire -> GZSh */}
      <line x1="390" y1="307" x2="554" y2="307" stroke="#16a34a" strokeWidth="5" />
      <line x1="390" y1="307" x2="554" y2="307" stroke="#eab308" strokeWidth="2" strokeDasharray="8 8" />
      <text x="472" y="299" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="#166534">Медь ≥ 10 мм² Cu</text>
      <text x="472" y="326" textAnchor="middle" fontSize="8.6" fill="#334155">(при УЗИП I+II: ≥ 16 мм² Cu)</text>

      {/* GZSh in shield */}
      <rect x="554" y="290" width="136" height="46" rx="8" fill="#dcfce7" stroke="#15803d" strokeWidth="2" />
      <text x="622" y="311" textAnchor="middle" fontSize="10.8" fontWeight="800" fill="#166534">Шина PE / ГЗШ</text>
      <text x="622" y="326" textAnchor="middle" fontSize="8.8" fill="#14532d">в электрощите</text>

      {/* Rule badge */}
      <rect x="704" y="290" width="128" height="46" rx="7" fill="#fef2f2" stroke="#dc2626" strokeWidth="1.5" />
      <text x="768" y="308" textAnchor="middle" fontSize="9" fontWeight="800" fill="#991b1b">✕ Нельзя:</text>
      <text x="768" y="321" textAnchor="middle" fontSize="8.3" fill="#7f1d1d">рифлёную арматуру</text>
      <text x="768" y="331" textAnchor="middle" fontSize="8.3" fill="#7f1d1d">и краску на штырях</text>
    </svg>
  );
}

function SupDsupSvg() {
  return (
    <svg viewBox="0 0 860 314" role="img" aria-label="Схемы основной СУП частного дома и ДСУП ванной комнаты в коробке КУП">
      <rect x="0" y="0" width="860" height="314" fill="transparent" />

      {/* Left Panel: Main SUP of house */}
      <rect x="12" y="14" width="414" height="286" rx="12" fill="#f0fdf4" stroke="#15803d" strokeWidth="2" />
      <text x="219" y="38" textAnchor="middle" fontSize="11.8" fontWeight="800" fill="#166534">
        Основная СУП частного дома (≥ 6 мм² Cu)
      </text>

      {/* Central GZSh */}
      <rect x="30" y="128" width="110" height="62" rx="9" fill="#15803d" />
      <text x="85" y="154" textAnchor="middle" fontSize="12" fontWeight="800" fill="#ffffff">ГЗШ</text>
      <text x="85" y="172" textAnchor="middle" fontSize="8.8" fill="#dcfce7">Главная шина PE</text>

      {/* Star connections */}
      {[
        { y: 74, label: 'Контур заземления PE', sub: '≥ 10 мм² Cu (болт М8–М10)', fill: '#dcfce7', stroke: '#15803d' },
        { y: 118, label: 'Водопровод (металл)', sub: '≥ 6 мм² Cu, хомут', fill: '#e0f2fe', stroke: '#0284c7' },
        { y: 162, label: 'Отопление и котёл', sub: '≥ 6 мм² Cu', fill: '#fff7ed', stroke: '#ea580c' },
        { y: 206, label: 'Фундамент / скважина', sub: '≥ 6 мм² Cu', fill: '#f1f5f9', stroke: '#475569' },
      ].map((n) => (
        <g key={n.label}>
          <path d={`M140 159 C170 159, 165 ${n.y}, 200 ${n.y}`} fill="none" stroke="#16a34a" strokeWidth="2.6" />
          <rect x="200" y={n.y - 17} width="208" height="34" rx="7" fill={n.fill} stroke={n.stroke} strokeWidth="1.6" />
          <text x="304" y={n.y - 2} textAnchor="middle" fontSize="9.8" fontWeight="800" fill="#0f172a">{n.label}</text>
          <text x="304" y={n.y + 11} textAnchor="middle" fontSize="8.5" fill="#475569">{n.sub}</text>
        </g>
      ))}

      {/* Gas pipe with dielectric insert */}
      <path d="M140 166 C168 166, 162 254, 200 254" fill="none" stroke="#16a34a" strokeWidth="2.6" />
      <rect x="200" y="236" width="132" height="38" rx="7" fill="#fefce8" stroke="#ca8a04" strokeWidth="1.8" />
      <text x="266" y="253" textAnchor="middle" fontSize="9.6" fontWeight="800" fill="#854d0e">Газ (в доме)</text>
      <text x="266" y="266" textAnchor="middle" fontSize="8.2" fill="#854d0e">ПОСЛЕ вставки!</text>
      <rect x="336" y="242" width="18" height="26" rx="4" fill="#eab308" stroke="#713f12" strokeWidth="1.5" />
      <text x="345" y="258" textAnchor="middle" fontSize="7.4" fontWeight="800" fill="#0f172a">ДЭ</text>
      <rect x="358" y="239" width="50" height="32" rx="6" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.4" />
      <text x="383" y="254" textAnchor="middle" fontSize="8.4" fontWeight="700" fill="#334155">Труба</text>
      <text x="383" y="265" textAnchor="middle" fontSize="7.8" fill="#475569">улица</text>
      <text x="219" y="290" textAnchor="middle" fontSize="8.4" fontWeight="700" fill="#854d0e">
        ДЭ — диэлектрическая муфта (изолирует уличную магистраль)
      </text>

      {/* Right Panel: Bathroom DSUP / KUP */}
      <rect x="434" y="14" width="414" height="286" rx="12" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="2" />
      <text x="641" y="38" textAnchor="middle" fontSize="11.8" fontWeight="800" fill="#1e3a8a">
        ДСУП в ванной комнате (коробка КУП)
      </text>

      {/* Shield PE -> KUP */}
      <rect x="452" y="102" width="104" height="44" rx="8" fill="#1e3a8a" />
      <text x="504" y="122" textAnchor="middle" fontSize="10.2" fontWeight="800" fill="#ffffff">Шина PE</text>
      <text x="504" y="137" textAnchor="middle" fontSize="8.5" fill="#bfdbfe">в щитке</text>

      <line x1="504" y1="146" x2="504" y2="176" stroke="#16a34a" strokeWidth="3.5" />
      <text x="496" y="165" textAnchor="end" fontSize="8.2" fontWeight="700" fill="#166534">4–6 мм² Cu</text>

      <rect x="452" y="176" width="104" height="58" rx="8" fill="#15803d" stroke="#14532d" strokeWidth="1.5" />
      <text x="504" y="200" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#ffffff">КУП</text>
      <text x="504" y="216" textAnchor="middle" fontSize="8.4" fill="#dcfce7">сухая коробка</text>
      <text x="504" y="227" textAnchor="middle" fontSize="8" fill="#bbf7d0">вне мокрой зоны</text>

      {/* Radial star wires (NO daisy-chaining!) */}
      {[
        { y: 74, label: 'Ванна / металл. поддон', sub: '≥2,5 в гофре / ≥4 мм² откр.' },
        { y: 118, label: 'Полотенцесушитель', sub: 'отдельный луч от КУП' },
        { y: 162, label: 'Стояки воды (металл)', sub: 'пластик не заземляется' },
        { y: 206, label: 'Каркас инсталляции', sub: 'металл. рама унитаза' },
        { y: 250, label: 'PE розеток ванной', sub: '>0,6 м, ≥IP44, УЗО ≤30 мА' },
      ].map((n) => (
        <g key={n.label}>
          <path d={`M556 205 C586 205, 586 ${n.y}, 620 ${n.y}`} fill="none" stroke="#16a34a" strokeWidth="2.4" />
          <rect x="620" y={n.y - 17} width="212" height="34" rx="7" fill="#ffffff" stroke="#1d4ed8" strokeWidth="1.5" />
          <text x="726" y={n.y - 2} textAnchor="middle" fontSize="9.6" fontWeight="800" fill="#0f172a">{n.label}</text>
          <text x="726" y={n.y + 11} textAnchor="middle" fontSize="8.4" fill="#475569">{n.sub}</text>
        </g>
      ))}

      {/* Warning caption */}
      <text x="641" y="286" textAnchor="middle" fontSize="8.6" fontWeight="800" fill="#991b1b">
        Строго ЛУЧАМИ (не шлейфом!) · Только при реальной PE в стояке!
      </text>
    </svg>
  );
}

function TestTuningSvg() {
  return (
    <svg viewBox="0 0 860 324" role="img" aria-label="Проверка земли в квартире мультиметром и приборный 3-полюсный замер контура ИС-10">
      <rect x="0" y="0" width="860" height="324" fill="transparent" />

      {/* Left: Apartment multimeter check */}
      <rect x="12" y="14" width="356" height="296" rx="12" fill="#f8fafc" stroke="#1d4ed8" strokeWidth="2" />
      <text x="190" y="38" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#1e3a8a">
        А. Проверка розетки мультиметром (~V AC)
      </text>

      {/* Euro socket illustration */}
      <rect x="34" y="64" width="118" height="118" rx="14" fill="#ffffff" stroke="#334155" strokeWidth="2.2" />
      <circle cx="93" cy="123" r="42" fill="#f1f5f9" stroke="#64748b" strokeWidth="1.8" />
      {/* PE clips top & bottom */}
      <rect x="85" y="76" width="16" height="12" rx="2" fill="#16a34a" stroke="#14532d" strokeWidth="1.2" />
      <rect x="85" y="158" width="16" height="12" rx="2" fill="#16a34a" stroke="#14532d" strokeWidth="1.2" />
      <text x="93" y="60" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="#15803d">PE (усики)</text>
      {/* L & N holes */}
      <circle cx="72" cy="123" r="8" fill="#1e293b" stroke="#8d4b18" strokeWidth="2" />
      <circle cx="114" cy="123" r="8" fill="#1e293b" stroke="#1b65b8" strokeWidth="2" />
      <text x="72" y="146" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#8d4b18">L</text>
      <text x="114" y="146" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#1b65b8">N</text>

      {/* Multimeter body */}
      <rect x="176" y="58" width="172" height="148" rx="12" fill="#1e293b" stroke="#0f172a" strokeWidth="2" />
      <rect x="190" y="72" width="144" height="84" rx="6" fill="#d9f99d" stroke="#4d7c0f" strokeWidth="1.4" />
      <text x="262" y="92" textAnchor="middle" fontSize="10.2" fontWeight="800" fontFamily="JetBrains Mono, monospace" fill="#1a2e05">
        L – N : 228 V
      </text>
      <text x="262" y="114" textAnchor="middle" fontSize="10.2" fontWeight="800" fontFamily="JetBrains Mono, monospace" fill="#1a2e05">
        L – PE: 227 V
      </text>
      <text x="262" y="136" textAnchor="middle" fontSize="10.2" fontWeight="800" fontFamily="JetBrains Mono, monospace" fill="#14532d">
        N – PE: 0,8 V
      </text>
      <text x="262" y="150" textAnchor="middle" fontSize="8" fontWeight="700" fill="#365314">
        ЭТАЛОН (предел ≥250 V~)
      </text>
      <circle cx="262" cy="181" r="14" fill="#334155" stroke="#94a3b8" strokeWidth="1.5" />
      <line x1="262" y1="181" x2="253" y2="171" stroke="#f59e0b" strokeWidth="2.5" />
      <text x="294" y="185" fontSize="8.6" fontWeight="700" fill="#fbbf24">V~</text>

      {/* Bottom tips inside left card */}
      <rect x="28" y="220" width="324" height="74" rx="8" fill="#fef3c7" stroke="#d97706" strokeWidth="1.6" />
      <text x="42" y="240" fontSize="9.4" fontWeight="800" fill="#92400e">
        Обязательно загляните в этажный щиток:
      </text>
      <text x="42" y="256" fontSize="8.8" fill="#78350f">
        • Синяя шина N — на изоляторах (не на металле).
      </text>
      <text x="42" y="271" fontSize="8.8" fill="#78350f">
        • PE — на корпусе и к стояку. Мультиметр не
      </text>
      <text x="42" y="285" fontSize="8.8" fill="#78350f">
        отличит настоящую PE от перемычки на ноль!
      </text>

      {/* Right: 3-pole earth resistance tester (IS-10 / MRU) */}
      <rect x="380" y="14" width="468" height="296" rx="12" fill="#f0fdf4" stroke="#15803d" strokeWidth="2" />
      <text x="614" y="38" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#166534">
        Б. 3-полюсный замер контура (ИС-10 / MRU)
      </text>

      {/* House shield with disconnected bolt */}
      <rect x="398" y="58" width="122" height="72" rx="8" fill="#ffffff" stroke="#1e2d3d" strokeWidth="1.8" />
      <text x="459" y="79" textAnchor="middle" fontSize="10.2" fontWeight="800" fill="#1e2d3d">Щит дома</text>
      <text x="459" y="96" textAnchor="middle" fontSize="9" fontWeight="700" fill="#166534">Шина ГЗШ / PE</text>
      <rect x="408" y="104" width="102" height="18" rx="4" fill="#fef2f2" stroke="#dc2626" strokeWidth="1.2" />
      <text x="459" y="116" textAnchor="middle" fontSize="7.9" fontWeight="800" fill="#991b1b">РАЗОМКНУТЬ БОЛТ!</text>

      {/* Gap indicating bolt disconnected */}
      <line x1="459" y1="130" x2="459" y2="148" stroke="#16a34a" strokeWidth="3" strokeDasharray="3 3" />
      <circle cx="459" cy="148" r="5" fill="#dc2626" />
      <text x="470" y="143" fontSize="8.2" fontWeight="800" fill="#dc2626">✕ отсоединить</text>

      {/* Instrument IS-10 */}
      <rect x="572" y="58" width="186" height="68" rx="10" fill="#1e2d3d" stroke="#0f172a" strokeWidth="2" />
      <text x="665" y="81" textAnchor="middle" fontSize="11.2" fontWeight="800" fill="#f8fafc">ИС-10 / MRU</text>
      <text x="665" y="97" textAnchor="middle" fontSize="9.2" fontFamily="JetBrains Mono, monospace" fill="#4ade80">Rз = 8,4 Ом ✓</text>
      <text x="612" y="116" textAnchor="middle" fontSize="9" fontWeight="800" fill="#4ade80">E</text>
      <text x="665" y="116" textAnchor="middle" fontSize="9" fontWeight="800" fill="#60a5fa">P (S)</text>
      <text x="720" y="116" textAnchor="middle" fontSize="9" fontWeight="800" fill="#f87171">C (H)</text>

      {/* Test leads E, P, C */}
      <path d="M612 126 L612 156 L459 156 L459 194" fill="none" stroke="#16a34a" strokeWidth="2.6" />
      <path d="M665 126 L665 170 L672 170 L672 194" fill="none" stroke="#2563eb" strokeWidth="2.6" />
      <path d="M720 126 L720 156 L802 156 L802 194" fill="none" stroke="#dc2626" strokeWidth="2.6" />

      {/* Soil bar */}
      <rect x="398" y="194" width="432" height="58" rx="6" fill="#d4be9f" stroke="#92400e" strokeWidth="1.4" />
      <line x1="398" y1="194" x2="830" y2="194" stroke="#15803d" strokeWidth="3.2" />

      {/* E contour */}
      <rect x="453" y="194" width="12" height="46" fill="#15803d" stroke="#14532d" strokeWidth="1" />
      <text x="459" y="268" textAnchor="middle" fontSize="9.6" fontWeight="800" fill="#166534">E (контур)</text>
      <text x="459" y="280" textAnchor="middle" fontSize="8.2" fill="#475569">0 м</text>

      {/* P probe (25m = 62% of 40m) */}
      <rect x="668" y="194" width="8" height="38" fill="#2563eb" stroke="#1e3a8a" strokeWidth="1" />
      <text x="672" y="268" textAnchor="middle" fontSize="9.6" fontWeight="800" fill="#1e3a8a">P (зонд)</text>
      <text x="672" y="280" textAnchor="middle" fontSize="8.2" fill="#475569">~25 м (62%)</text>

      {/* C probe (40m) */}
      <rect x="798" y="194" width="8" height="38" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1" />
      <text x="798" y="268" textAnchor="middle" fontSize="9.6" fontWeight="800" fill="#991b1b">C (ток)</text>
      <text x="798" y="280" textAnchor="middle" fontSize="8.2" fill="#475569">~40 м</text>

      {/* Distance labels on soil */}
      <line x1="470" y1="224" x2="662" y2="224" stroke="#0f172a" strokeWidth="1.2" />
      <text x="566" y="219" textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#0f172a">~25 м (проверка ±2 м)</text>
      <line x1="682" y1="224" x2="792" y2="224" stroke="#0f172a" strokeWidth="1.2" />
      <text x="737" y="219" textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#0f172a">~15 м</text>

      {/* Tuning hint footer */}
      <text x="614" y="299" textAnchor="middle" fontSize="8.6" fontWeight="700" fill="#14532d">
        Если Rз велико → добивайте глубже 1,5 м или ставьте доп. штырь с шагом ≥3 м (НЕ соль!)
      </text>
    </svg>
  );
}

function renderDiagram(id: EarthingDiagramId) {
  switch (id) {
    case 'pen-split':
      return <PenSplitSvg />;
    case 'tt-wiring':
      return <TtWiringSvg />;
    case 'soil-contour':
      return <SoilContourSvg />;
    case 'sup-dsup':
      return <SupDsupSvg />;
    case 'test-tuning':
      return <TestTuningSvg />;
  }
}

function DiagramTabIcon({ id }: { id: EarthingDiagramId }) {
  switch (id) {
    case 'pen-split':
      return <Waypoints size={14} />;
    case 'tt-wiring':
      return <ShieldAlert size={14} />;
    case 'soil-contour':
      return <Layers size={14} />;
    case 'sup-dsup':
      return <ShieldCheck size={14} />;
    case 'test-tuning':
      return <Gauge size={14} />;
  }
}

export function EarthingVisualAtlas() {
  const [activeId, setActiveId] = useState<EarthingDiagramId>('pen-split');
  const active = EARTHING_VISUAL_GUIDES.find((g) => g.id === activeId) ?? EARTHING_VISUAL_GUIDES[0];

  return (
    <div className="card">
      <div className="card-header" style={{ alignItems: 'flex-start', marginBottom: 10 }}>
        <div>
          <h2 className="section-heading" style={{ marginBottom: 4 }}>
            <Compass size={20} color="var(--copper)" />
            Атлас схем: подключение и настройка заземления (для новичков)
          </h2>
          <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
            Наглядные чертежи всех ключевых узлов — от деления PEN до замера Ом прибором ИС-10.
          </p>
        </div>
        <span className="badge badge-steel mono" style={{ fontSize: '0.72rem' }}>
          {active.normRef}
        </span>
      </div>

      <div className="pill-bar" role="tablist" aria-label="Схемы подключения и настройки заземления" style={{ marginBottom: 14 }}>
        {EARTHING_VISUAL_GUIDES.map((guide) => {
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
              <DiagramTabIcon id={guide.id} />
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
        {renderDiagram(active.id)}
      </div>

      <div className="grid-2" style={{ marginBottom: active.id === 'test-tuning' ? 14 : 0 }}>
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

      {active.id === 'test-tuning' && (
        <div>
          <h4 style={{ fontSize: '0.92rem', fontWeight: 800, marginBottom: 8 }}>
            Светофор сопротивления контура Rз: на какую цифру настраивать
          </h4>
          <div className="earthing-target-grid">
            {EARTHING_RESISTANCE_TARGETS.map((t) => (
              <div key={t.value} className={`earthing-target-card is-${t.tone}`}>
                <div className="earthing-target-head">
                  <span className={`badge badge-${t.tone} mono`}>{t.value}</span>
                </div>
                <div className="earthing-target-label">{t.label}</div>
                <div className="earthing-target-norm">{t.norm}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
