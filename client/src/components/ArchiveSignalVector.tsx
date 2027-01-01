/**
 * Editorial vector illustration for the "04—07 / The Wider Index" masthead.
 * Depicts a focused vermilion signal refracting through an architectural prism into four archive trajectories.
 */
export function ArchiveSignalVector() {
  const archives = [
    {
      num: "04",
      label: "SEASONAL",
      sub: "PRESENT MOMENT",
      y: 106,
      path: "M 152 250 C 242 250, 268 106, 404 106",
      ghostPath: "M 152 250 C 232 232, 262 126, 404 106",
      color: "#f14337",
      delay: "0s",
    },
    {
      num: "05",
      label: "UPCOMING",
      sub: "NEXT HORIZON",
      y: 202,
      path: "M 152 250 C 238 250, 282 202, 404 202",
      ghostPath: "M 152 250 C 236 240, 276 212, 404 202",
      color: "#f1eee7",
      delay: "0.35s",
    },
    {
      num: "06",
      label: "POPULAR",
      sub: "LONG CIRCULATION",
      y: 298,
      path: "M 152 250 C 238 250, 282 298, 404 298",
      ghostPath: "M 152 250 C 236 260, 276 288, 404 298",
      color: "#e7c66a",
      delay: "0.7s",
    },
    {
      num: "07",
      label: "TOP RATED",
      sub: "ENDURING CANON",
      y: 394,
      path: "M 152 250 C 242 250, 268 394, 404 394",
      ghostPath: "M 152 250 C 232 268, 262 374, 404 394",
      color: "#cab3a8",
      delay: "1.05s",
    },
  ];

  return (
    <svg
      className="masthead-signal-svg"
      viewBox="0 0 600 500"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Editorial vector illustration showing a signal refracting into four archive paths: 04 Seasonal, 05 Upcoming, 06 Popular, and 07 Top Rated"
    >
      <defs>
        <radialGradient id="signalGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(148 250) rotate(90) scale(220 220)">
          <stop offset="0%" stopColor="#f14337" stopOpacity="0.24" />
          <stop offset="48%" stopColor="#f14337" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#141311" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="amberGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(430 250) rotate(90) scale(230 190)">
          <stop offset="0%" stopColor="#e7c66a" stopOpacity="0.07" />
          <stop offset="100%" stopColor="#141311" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="beamIn" x1="0" y1="250" x2="148" y2="250" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f14337" stopOpacity="0" />
          <stop offset="60%" stopColor="#f14337" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#f14337" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="prismFill" x1="112" y1="205" x2="184" y2="295" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f1eee7" stopOpacity="0.07" />
          <stop offset="100%" stopColor="#f14337" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {/* Deep ink field & atmospheric glows */}
      <rect width="600" height="500" fill="#141311" />
      <rect width="600" height="500" fill="url(#signalGlow)" />
      <rect width="600" height="500" fill="url(#amberGlow)" />

      {/* Architectural coordinate grid */}
      <g stroke="rgb(241 238 231 / 5.5%)" strokeWidth="1">
        <line x1="148" y1="24" x2="148" y2="476" />
        <line x1="276" y1="24" x2="276" y2="476" />
        <line x1="404" y1="24" x2="404" y2="476" />
        <line x1="24" y1="106" x2="576" y2="106" />
        <line x1="24" y1="202" x2="576" y2="202" />
        <line x1="24" y1="250" x2="576" y2="250" />
        <line x1="24" y1="298" x2="576" y2="298" />
        <line x1="24" y1="394" x2="576" y2="394" />
      </g>

      {/* Outer editorial hairline frame */}
      <rect x="24" y="24" width="552" height="452" stroke="rgb(241 238 231 / 8%)" strokeWidth="1" />

      {/* Corner registration crosshairs */}
      <g stroke="rgb(241 238 231 / 32%)" strokeWidth="1">
        <path d="M 24 30 V 18 M 18 24 H 30" />
        <path d="M 576 30 V 18 M 570 24 H 582" />
        <path d="M 24 482 V 470 M 18 476 H 30" />
        <path d="M 576 482 V 470 M 570 476 H 582" />
      </g>

      {/* Top-right & bottom-left editorial coordinate notes */}
      <text
        x="560"
        y="44"
        textAnchor="end"
        fill="rgb(241 238 231 / 42%)"
        fontSize="8.5"
        fontWeight="700"
        letterSpacing="2.2"
        fontFamily="Inria Sans, ui-sans-serif, system-ui, sans-serif"
      >
        SIGNAL // 04—07
      </text>
      <text
        x="40"
        y="458"
        fill="rgb(241 238 231 / 35%)"
        fontSize="8"
        fontWeight="700"
        letterSpacing="2"
        fontFamily="Inria Sans, ui-sans-serif, system-ui, sans-serif"
      >
        ANIMA · REFRACTION PLATE · 4 ARCHIVES
      </text>

      {/* Concentric orbital rings & graduated arc around origin */}
      <circle cx="148" cy="250" r="38" stroke="rgb(241 238 231 / 14%)" strokeWidth="1" />
      <circle cx="148" cy="250" r="76" stroke="rgb(241 238 231 / 9%)" strokeWidth="1" strokeDasharray="2 5" />
      <circle cx="148" cy="250" r="118" stroke="rgb(241 67 55 / 16%)" strokeWidth="1" strokeDasharray="2 8" />
      <path d="M 148 106 A 144 144 0 0 1 292 250" stroke="rgb(241 238 231 / 8%)" strokeWidth="1" />
      <path d="M 148 394 A 144 144 0 0 0 292 250" stroke="rgb(241 238 231 / 8%)" strokeWidth="1" />

      {/* Architectural diamond prism around focal origin */}
      <polygon
        points="148,202 192,250 148,298 104,250"
        fill="url(#prismFill)"
        stroke="rgb(241 238 231 / 18%)"
        strokeWidth="1"
      />

      {/* Incoming primary signal */}
      <line x1="24" y1="250" x2="148" y2="250" stroke="url(#beamIn)" strokeWidth="1.6" />

      {/* Four diverging signal paths & archive endpoints */}
      {archives.map((item) => (
        <g key={item.num}>
          {/* Ghost harmonic curve */}
          <path d={item.ghostPath} stroke="rgb(241 238 231 / 6%)" strokeWidth="1" />

          {/* Soft glow under-stroke */}
          <path
            d={item.path}
            stroke={item.color}
            strokeOpacity="0.16"
            strokeWidth="4"
            strokeLinecap="round"
          />

          {/* Crisp primary animated trajectory */}
          <path
            className="masthead-signal-path"
            d={item.path}
            stroke={item.color}
            strokeOpacity="0.86"
            strokeWidth="1.35"
            strokeDasharray="6 4"
            style={{ animationDelay: item.delay }}
          />

          {/* Endpoint target ring & connector rule */}
          <circle cx="404" cy={item.y} r="7" stroke={item.color} strokeOpacity="0.28" strokeWidth="1" />
          <circle cx="404" cy={item.y} r="3.5" fill="#141311" stroke={item.color} strokeWidth="1.6" />
          <line x1="414" y1={item.y} x2="434" y2={item.y} stroke="rgb(241 238 231 / 22%)" strokeWidth="1" />

          {/* Archive number */}
          <text
            x="442"
            y={item.y + 5}
            fill={item.color}
            fontSize="21"
            fontFamily='"DM Serif Display", Georgia, serif'
            letterSpacing="-0.6"
          >
            {item.num}
          </text>

          {/* Archive label & sub-coordinate */}
          <text
            x="474"
            y={item.y - 1}
            fill="rgb(241 238 231 / 88%)"
            fontSize="9.5"
            fontWeight="800"
            letterSpacing="1.8"
            fontFamily="Inria Sans, ui-sans-serif, system-ui, sans-serif"
          >
            {item.label}
          </text>
          <text
            x="474"
            y={item.y + 11}
            fill="rgb(241 238 231 / 38%)"
            fontSize="7"
            fontWeight="700"
            letterSpacing="1.4"
            fontFamily="Inria Sans, ui-sans-serif, system-ui, sans-serif"
          >
            {item.sub}
          </text>
        </g>
      ))}

      {/* Signal origin beacon */}
      <circle className="masthead-signal-pulse" cx="148" cy="250" r="14" stroke="#f14337" strokeWidth="1.2" />
      <circle cx="148" cy="250" r="6" fill="#f14337" />
      <circle cx="148" cy="250" r="2.2" fill="#141311" />

      {/* Subtle calibration ticks along mid-axis */}
      <g stroke="rgb(241 238 231 / 22%)" strokeWidth="1">
        <line x1="272" y1="154" x2="280" y2="154" />
        <line x1="272" y1="202" x2="280" y2="202" />
        <line x1="272" y1="298" x2="280" y2="298" />
        <line x1="272" y1="346" x2="280" y2="346" />
      </g>
    </svg>
  );
}
