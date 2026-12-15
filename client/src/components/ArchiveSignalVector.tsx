/**
 * Editorial vector illustration for the "04—07 / The Wider Index" masthead.
 * Depicts a single vermilion signal splitting into four distinct archive trajectories.
 */
export function ArchiveSignalVector() {
  const archives = [
    {
      num: "04",
      label: "SEASONAL",
      y: 112,
      path: "M 136 250 C 235 250, 270 112, 430 112",
      color: "#f14337",
      delay: "0s",
    },
    {
      num: "05",
      label: "UPCOMING",
      y: 204,
      path: "M 136 250 C 235 250, 285 204, 430 204",
      color: "#f1eee7",
      delay: "0.35s",
    },
    {
      num: "06",
      label: "POPULAR",
      y: 296,
      path: "M 136 250 C 235 250, 285 296, 430 296",
      color: "#e7c66a",
      delay: "0.7s",
    },
    {
      num: "07",
      label: "TOP RATED",
      y: 388,
      path: "M 136 250 C 235 250, 270 388, 430 388",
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
      aria-label="Editorial vector illustration showing a signal splitting into four archive paths: 04 Seasonal, 05 Upcoming, 06 Popular, and 07 Top Rated"
    >
      <defs>
        <radialGradient id="signalGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(136 250) rotate(90) scale(210 210)">
          <stop offset="0%" stopColor="#f14337" stopOpacity="0.22" />
          <stop offset="55%" stopColor="#f14337" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#141311" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="amberGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(450 250) rotate(90) scale(220 180)">
          <stop offset="0%" stopColor="#e7c66a" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#141311" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="beamIn" x1="0" y1="250" x2="136" y2="250" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f14337" stopOpacity="0" />
          <stop offset="100%" stopColor="#f14337" stopOpacity="0.9" />
        </linearGradient>
      </defs>

      {/* Deep ink field */}
      <rect width="600" height="500" fill="#141311" />
      <rect width="600" height="500" fill="url(#signalGlow)" />
      <rect width="600" height="500" fill="url(#amberGlow)" />

      {/* Subtle architectural grid */}
      <g stroke="rgb(241 238 231 / 6%)" strokeWidth="1">
        <line x1="136" y1="24" x2="136" y2="476" />
        <line x1="283" y1="24" x2="283" y2="476" />
        <line x1="430" y1="24" x2="430" y2="476" />
        <line x1="24" y1="112" x2="576" y2="112" />
        <line x1="24" y1="250" x2="576" y2="250" />
        <line x1="24" y1="388" x2="576" y2="388" />
      </g>

      {/* Corner registration crosshairs */}
      <g stroke="rgb(241 238 231 / 28%)" strokeWidth="1">
        <path d="M 24 30 V 18 M 18 24 H 30" />
        <path d="M 576 30 V 18 M 570 24 H 582" />
        <path d="M 576 482 V 470 M 570 476 H 582" />
      </g>

      {/* Top-right editorial coordinate note */}
      <text
        x="560"
        y="40"
        textAnchor="end"
        fill="rgb(241 238 231 / 42%)"
        fontSize="9"
        fontWeight="700"
        letterSpacing="2.2"
        fontFamily="Inria Sans, ui-sans-serif, system-ui, sans-serif"
      >
        SIGNAL // 04—07
      </text>

      {/* Concentric signal rings around origin */}
      <circle cx="136" cy="250" r="46" stroke="rgb(241 238 231 / 14%)" strokeWidth="1" />
      <circle cx="136" cy="250" r="88" stroke="rgb(241 238 231 / 9%)" strokeWidth="1" strokeDasharray="3 5" />
      <circle cx="136" cy="250" r="134" stroke="rgb(241 67 55 / 16%)" strokeWidth="1" strokeDasharray="2 7" />

      {/* Incoming primary signal */}
      <line x1="0" y1="250" x2="136" y2="250" stroke="url(#beamIn)" strokeWidth="1.5" />

      {/* Four diverging signal paths & archive endpoints */}
      {archives.map((item) => (
        <g key={item.num}>
          {/* Subtle echo curve */}
          <path
            d={item.path}
            stroke={item.color}
            strokeOpacity="0.16"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          {/* Crisp primary signal trajectory */}
          <path
            className="masthead-signal-path"
            d={item.path}
            stroke={item.color}
            strokeOpacity="0.82"
            strokeWidth="1.35"
            strokeDasharray="6 4"
            style={{ animationDelay: item.delay }}
          />
          {/* Endpoint node */}
          <circle cx="430" cy={item.y} r="4" fill="#141311" stroke={item.color} strokeWidth="1.75" />
          <line x1="438" y1={item.y} x2="458" y2={item.y} stroke="rgb(241 238 231 / 22%)" strokeWidth="1" />

          {/* Archive number */}
          <text
            x="468"
            y={item.y + 5}
            fill={item.color}
            fontSize="20"
            fontFamily='"DM Serif Display", Georgia, serif'
            letterSpacing="-0.5"
          >
            {item.num}
          </text>

          {/* Archive label */}
          <text
            x="500"
            y={item.y + 3}
            fill="rgb(241 238 231 / 78%)"
            fontSize="9.5"
            fontWeight="800"
            letterSpacing="1.8"
            fontFamily="Inria Sans, ui-sans-serif, system-ui, sans-serif"
          >
            {item.label}
          </text>
        </g>
      ))}

      {/* Signal origin beacon */}
      <circle className="masthead-signal-pulse" cx="136" cy="250" r="14" stroke="#f14337" strokeWidth="1.2" />
      <circle cx="136" cy="250" r="6" fill="#f14337" />
      <circle cx="136" cy="250" r="2.2" fill="#141311" />

      {/* Subtle waveform scale ticks along vertical axis */}
      <g stroke="rgb(241 238 231 / 22%)" strokeWidth="1">
        <line x1="279" y1="154" x2="287" y2="154" />
        <line x1="279" y1="202" x2="287" y2="202" />
        <line x1="279" y1="298" x2="287" y2="298" />
        <line x1="279" y1="346" x2="287" y2="346" />
      </g>
    </svg>
  );
}
