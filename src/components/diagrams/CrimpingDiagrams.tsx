export function CrimpingGuideDiagram() {
  return (
    <div className="diagram-svg-wrap">
      <svg viewBox="0 0 820 330" width="820" height="330" role="img" aria-label="Схема правильного и неправильного обжима НШВИ и гильз ГМЛ">
        {/* Title */}
        <text x="20" y="26" fontFamily="JetBrains Mono, monospace" fontSize="13" fontWeight="700" fill="#1e2d3d">
          НШВИ / НШВИ(2) НА МНОГОПРОВОЛОЧНЫЙ ПРОВОД ПуГВ (ПВ-3)
        </text>

        {/* GOOD НШВИ */}
        <g transform="translate(20, 44)">
          <rect x="0" y="0" width="380" height="122" rx="8" fill="#ecfdf5" stroke="#15803d" strokeWidth="1.8" />
          <text x="14" y="22" fontFamily="sans-serif" fontSize="12" fontWeight="800" fill="#15803d">✓ ПРАВИЛЬНО: Зачистка ровно по длине гильзы</text>
          {/* Insulation */}
          <rect x="20" y="48" width="90" height="20" rx="3" fill="#8d4b18" />
          {/* Plastic collar */}
          <rect x="110" y="42" width="36" height="32" rx="4" fill="#e11d48" stroke="#9f1239" strokeWidth="1" />
          {/* Metal sleeve crimped */}
          <rect x="146" y="49" width="84" height="18" fill="#cbd5e1" stroke="#334155" strokeWidth="1.5" />
          <line x1="162" y1="49" x2="162" y2="67" stroke="#475569" strokeWidth="1.2" />
          <line x1="184" y1="49" x2="184" y2="67" stroke="#475569" strokeWidth="1.2" />
          <line x1="206" y1="49" x2="206" y2="67" stroke="#475569" strokeWidth="1.2" />
          {/* Copper tip flush */}
          <line x1="230" y1="51" x2="230" y2="65" stroke="#d97706" strokeWidth="3" />
          <text x="14" y="94" fontFamily="sans-serif" fontSize="10.5" fill="#065f46">
            Срезано заподлицо, юбка закрывает изоляцию,
          </text>
          <text x="14" y="109" fontFamily="sans-serif" fontSize="10.5" fill="#065f46">
            жилы внутри гильзы не скручены!
          </text>
        </g>

        {/* BAD НШВИ */}
        <g transform="translate(420, 44)">
          <rect x="0" y="0" width="380" height="122" rx="8" fill="#fef2f2" stroke="#dc2626" strokeWidth="1.8" />
          <text x="14" y="22" fontFamily="sans-serif" fontSize="12" fontWeight="800" fill="#dc2626">✕ ОШИБКИ: Перекушен, длинный край, пайка</text>
          <rect x="20" y="48" width="70" height="20" rx="3" fill="#8d4b18" />
          {/* Bare gap */}
          <line x1="90" y1="52" x2="118" y2="52" stroke="#d97706" strokeWidth="2.5" />
          <line x1="90" y1="58" x2="118" y2="58" stroke="#d97706" strokeWidth="2.5" />
          <line x1="90" y1="64" x2="118" y2="64" stroke="#d97706" strokeWidth="2.5" />
          {/* Collar crushed */}
          <rect x="118" y="44" width="34" height="28" rx="4" fill="#fca5a5" stroke="#991b1b" strokeWidth="1.5" strokeDasharray="3,2" />
          <rect x="152" y="49" width="72" height="18" fill="#cbd5e1" stroke="#dc2626" strokeWidth="1.5" />
          <line x1="224" y1="52" x2="258" y2="50" stroke="#d97706" strokeWidth="2" />
          <line x1="224" y1="58" x2="258" y2="60" stroke="#d97706" strokeWidth="2" />
          <text x="14" y="94" fontFamily="sans-serif" fontSize="10.5" fill="#991b1b">
            Оголённая медь, обжим по юбке,
          </text>
          <text x="14" y="109" fontFamily="sans-serif" fontSize="10.5" fill="#991b1b">
            лужение припоем под винтовой зажим!
          </text>
        </g>

        {/* GML Sleeve Section */}
        <text x="20" y="192" fontFamily="JetBrains Mono, monospace" fontSize="13" fontWeight="700" fill="#1e2d3d">
          СОЕДИНЕНИЕ В РАСПРЕДКОРОБКЕ: ГИЛЬЗА ГМЛ + ТЕРМОУСАДКА 3:1 С КЛЕЕМ
        </text>
        <g transform="translate(20, 206)">
          <rect x="0" y="0" width="780" height="106" rx="8" fill="#f8fafc" stroke="#64748b" strokeWidth="1.5" />
          {/* Wires entering directly into sleeve (no exposed copper gap) */}
          <rect x="20" y="34" width="128" height="10" rx="2" fill="#8d4b18" />
          <rect x="20" y="50" width="128" height="10" rx="2" fill="#8d4b18" />
          {/* Adhesive heatshrink outer */}
          <rect x="116" y="24" width="152" height="46" rx="6" fill="none" stroke="#1e2d3d" strokeWidth="2" strokeDasharray="6,3" />
          {/* GML sleeve */}
          <rect x="146" y="30" width="96" height="34" rx="3" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.8" />
          {/* Hexagonal crimp bands */}
          <polygon points="158,34 176,34 182,47 176,60 158,60 152,47" fill="#64748b" stroke="#1e293b" strokeWidth="1.1" />
          <polygon points="204,34 222,34 228,47 222,60 204,60 198,47" fill="#64748b" stroke="#1e293b" strokeWidth="1.1" />

          <text x="292" y="28" fontFamily="sans-serif" fontSize="11.2" fontWeight="700" fill="#1e2d3d">
            1. Заполните гильзу ГМЛ на 100% (при нужде добавьте обрезок жилы).
          </text>
          <text x="292" y="48" fontFamily="sans-serif" fontSize="11.2" fill="#334155">
            2. Обожмите гексагональной матрицей (2–3 пояска) пресс-клещами
          </text>
          <text x="292" y="63" fontFamily="sans-serif" fontSize="11.2" fill="#334155">
            ПКГ / ПГР, не оставляя оголённой меди у края гильзы.
          </text>
          <text x="292" y="83" fontFamily="sans-serif" fontSize="11.2" fill="#334155">
            3. Закройте клеевой термоусадкой 3:1 с заходом на изоляцию 15–20 мм.
          </text>
        </g>
      </svg>
    </div>
  );
}

