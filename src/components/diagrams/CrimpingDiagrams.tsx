export function CrimpingGuideDiagram() {
  return (
    <div className="diagram-svg-wrap">
      <svg viewBox="0 0 760 290" width="760" height="290" role="img" aria-label="Схема правильного и неправильного обжима НШВИ и гильз ГМЛ">
        {/* Title */}
        <text x="20" y="26" fontFamily="JetBrains Mono, monospace" fontSize="13" fontWeight="700" fill="#1e2d3d">
          НШВИ / НШВИ(2) НА МНОГОПРОВОЛОЧНЫЙ ПРОВОД ПуГВ (ПВ-3)
        </text>

        {/* GOOD НШВИ */}
        <g transform="translate(20, 44)">
          <rect x="0" y="0" width="350" height="106" rx="8" fill="#ecfdf5" stroke="#15803d" strokeWidth="1.8" />
          <text x="14" y="22" fontFamily="sans-serif" fontSize="12" fontWeight="800" fill="#15803d">✓ ПРАВИЛЬНО: Зачистка ровно по длине гильзы</text>
          {/* Insulation */}
          <rect x="20" y="46" width="90" height="20" rx="3" fill="#8d4b18" />
          {/* Plastic collar */}
          <rect x="110" y="40" width="36" height="32" rx="4" fill="#e11d48" stroke="#9f1239" strokeWidth="1" />
          {/* Metal sleeve crimped */}
          <rect x="146" y="47" width="84" height="18" fill="#cbd5e1" stroke="#334155" strokeWidth="1.5" />
          <line x1="162" y1="47" x2="162" y2="65" stroke="#475569" strokeWidth="1.2" />
          <line x1="184" y1="47" x2="184" y2="65" stroke="#475569" strokeWidth="1.2" />
          <line x1="206" y1="47" x2="206" y2="65" stroke="#475569" strokeWidth="1.2" />
          {/* Copper tip flush */}
          <line x1="230" y1="49" x2="230" y2="63" stroke="#d97706" strokeWidth="3" />
          <text x="14" y="92" fontFamily="sans-serif" fontSize="10.5" fill="#065f46">
            Срезано заподлицо, юбка закрывает изоляцию, жилы не скручены!
          </text>
        </g>

        {/* BAD НШВИ */}
        <g transform="translate(390, 44)">
          <rect x="0" y="0" width="350" height="106" rx="8" fill="#fef2f2" stroke="#dc2626" strokeWidth="1.8" />
          <text x="14" y="22" fontFamily="sans-serif" fontSize="12" fontWeight="800" fill="#dc2626">✕ ОШИБКИ: Перекушен, длинный край, пайка</text>
          <rect x="20" y="46" width="70" height="20" rx="3" fill="#8d4b18" />
          {/* Bare gap */}
          <line x1="90" y1="50" x2="118" y2="50" stroke="#d97706" strokeWidth="2.5" />
          <line x1="90" y1="56" x2="118" y2="56" stroke="#d97706" strokeWidth="2.5" />
          <line x1="90" y1="62" x2="118" y2="62" stroke="#d97706" strokeWidth="2.5" />
          {/* Collar crushed */}
          <rect x="118" y="42" width="34" height="28" rx="4" fill="#fca5a5" stroke="#991b1b" strokeWidth="1.5" strokeDasharray="3,2" />
          <rect x="152" y="47" width="72" height="18" fill="#cbd5e1" stroke="#dc2626" strokeWidth="1.5" />
          <line x1="224" y1="50" x2="258" y2="48" stroke="#d97706" strokeWidth="2" />
          <line x1="224" y1="56" x2="258" y2="58" stroke="#d97706" strokeWidth="2" />
          <text x="14" y="92" fontFamily="sans-serif" fontSize="10.5" fill="#991b1b">
            Оголённая медь, обжим по юбке, лужение припоем под винт!
          </text>
        </g>

        {/* GML Sleeve Section */}
        <text x="20" y="176" fontFamily="JetBrains Mono, monospace" fontSize="13" fontWeight="700" fill="#1e2d3d">
          СОЕДИНЕНИЕ В РАСПРЕДКОРОБКЕ: ГИЛЬЗА ГМЛ + ТЕРМОУСАДКА 3:1 С КЛЕЕМ
        </text>
        <g transform="translate(20, 190)">
          <rect x="0" y="0" width="720" height="86" rx="8" fill="#f8fafc" stroke="#64748b" strokeWidth="1.5" />
          {/* Wires from left */}
          <rect x="20" y="24" width="120" height="10" rx="2" fill="#8d4b18" />
          <rect x="20" y="40" width="120" height="10" rx="2" fill="#8d4b18" />
          {/* Bare copper entering sleeve */}
          <rect x="140" y="26" width="110" height="22" fill="#d97706" opacity="0.85" />
          {/* Adhesive heatshrink outer */}
          <rect x="128" y="17" width="154" height="40" rx="6" fill="none" stroke="#1e2d3d" strokeWidth="2" strokeDasharray="6,3" />
          {/* GML sleeve */}
          <rect x="160" y="22" width="90" height="30" rx="3" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.8" />
          <polygon points="180,22 185,30 190,22" fill="#1e293b" />
          <polygon points="220,22 225,30 230,22" fill="#1e293b" />
          <polygon points="180,52 185,44 190,52" fill="#1e293b" />
          <polygon points="220,52 225,44 230,52" fill="#1e293b" />

          <text x="304" y="31" fontFamily="sans-serif" fontSize="11.5" fontWeight="700" fill="#1e2d3d">
            1. Заполните гильзу ГМЛ на 100% (при нужде добейте обрезком жилы).
          </text>
          <text x="304" y="49" fontFamily="sans-serif" fontSize="11.5" fill="#334155">
            2. Обожмите гексагональной матрицей (2–3 точки) пресс-клещами ПКГ/ПГР.
          </text>
          <text x="304" y="67" fontFamily="sans-serif" fontSize="11.5" fill="#334155">
            3. Закройте клеевой термоусадкой 3:1 с заходом на изоляцию по 15–20 мм.
          </text>
        </g>
      </svg>
    </div>
  );
}
