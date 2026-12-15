/**
 * Editorial vector illustration for "08 / AI Vector Engine".
 * Visualizes natural-language prompt embedding and semantic similarity clustering.
 */
export function SemanticVectorIllustration() {
  const matchedNodes = [
    { x: 325, y: 158, label: "CYBERPUNK", score: "0.96", color: "#f14337", delay: "0s" },
    { x: 356, y: 274, label: "NOIR MYSTERY", score: "0.91", color: "#e7c66a", delay: "0.4s" },
    { x: 268, y: 356, label: "PSYCHOLOGICAL", score: "0.88", color: "#f1eee7", delay: "0.8s" },
  ];

  const ambientNodes = [
    { x: 102, y: 122, r: 2.5, label: "SLICE OF LIFE" },
    { x: 405, y: 104, r: 2, label: "" },
    { x: 422, y: 378, r: 2.5, label: "SPACE ODYSSEY" },
    { x: 118, y: 394, r: 2, label: "DARK FANTASY" },
    { x: 196, y: 98, r: 2, label: "" },
    { x: 392, y: 204, r: 2, label: "" },
    { x: 148, y: 298, r: 2, label: "" },
  ];

  return (
    <svg
      className="feature-vector-svg"
      viewBox="0 0 480 560"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Editorial vector illustration of a semantic embedding space matching a prompt vector to nearby story clusters"
    >
      <defs>
        <radialGradient id="vectorFieldGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(215 248) rotate(90) scale(210 190)">
          <stop offset="0%" stopColor="#f14337" stopOpacity="0.2" />
          <stop offset="55%" stopColor="#f14337" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#141311" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="clusterGoldGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(345 250) rotate(90) scale(160 140)">
          <stop offset="0%" stopColor="#e7c66a" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#141311" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ink field */}
      <rect width="480" height="560" fill="#141311" />
      <rect width="480" height="560" fill="url(#vectorFieldGlow)" />
      <rect width="480" height="560" fill="url(#clusterGoldGlow)" />

      {/* Latent coordinate grid */}
      <g stroke="rgb(241 238 231 / 6%)" strokeWidth="1">
        <line x1="80" y1="32" x2="80" y2="528" />
        <line x1="215" y1="32" x2="215" y2="528" />
        <line x1="350" y1="32" x2="350" y2="528" />
        <line x1="32" y1="128" x2="448" y2="128" />
        <line x1="32" y1="248" x2="448" y2="248" />
        <line x1="32" y1="368" x2="448" y2="368" />
      </g>

      {/* Registration crosshairs */}
      <g stroke="rgb(241 238 231 / 25%)" strokeWidth="1">
        <path d="M 28 36 V 24 M 22 30 H 34" />
        <path d="M 452 36 V 24 M 446 30 H 458" />
      </g>

      {/* Top editorial metadata */}
      <text
        x="48"
        y="34"
        fill="rgb(241 238 231 / 42%)"
        fontSize="8.5"
        fontWeight="700"
        letterSpacing="2"
        fontFamily="Inria Sans, ui-sans-serif, system-ui, sans-serif"
      >
        LATENT SPACE // COSINE SIMILARITY
      </text>

      {/* Semantic search radius rings */}
      <circle cx="215" cy="248" r="68" stroke="rgb(241 67 55 / 22%)" strokeWidth="1" />
      <circle cx="215" cy="248" r="128" stroke="rgb(241 238 231 / 12%)" strokeWidth="1" strokeDasharray="3 5" />
      <circle cx="215" cy="248" r="186" stroke="rgb(241 238 231 / 7%)" strokeWidth="1" strokeDasharray="2 7" />

      {/* Background ambient constellation edges */}
      <g stroke="rgb(241 238 231 / 10%)" strokeWidth="1">
        <line x1="102" y1="122" x2="196" y2="98" />
        <line x1="196" y1="98" x2="325" y2="158" />
        <line x1="325" y1="158" x2="405" y2="104" />
        <line x1="392" y1="204" x2="356" y2="274" />
        <line x1="356" y1="274" x2="422" y2="378" />
        <line x1="268" y1="356" x2="118" y2="394" />
        <line x1="148" y1="298" x2="118" y2="394" />
      </g>

      {/* Ambient un-matched story nodes */}
      {ambientNodes.map((node, idx) => (
        <g key={idx}>
          <circle cx={node.x} cy={node.y} r={node.r} fill="rgb(241 238 231 / 34%)" />
          {node.label && (
            <text
              x={node.x}
              y={node.y - 9}
              textAnchor="middle"
              fill="rgb(241 238 231 / 32%)"
              fontSize="7.5"
              fontWeight="700"
              letterSpacing="1.4"
              fontFamily="Inria Sans, ui-sans-serif, system-ui, sans-serif"
            >
              {node.label}
            </text>
          )}
        </g>
      ))}

      {/* Active similarity vectors from query prompt to matched clusters */}
      {matchedNodes.map((node) => (
        <g key={node.label}>
          <line
            x1="215"
            y1="248"
            x2={node.x}
            y2={node.y}
            stroke={node.color}
            strokeOpacity="0.22"
            strokeWidth="3"
          />
          <line
            className="feature-vector-line"
            x1="215"
            y1="248"
            x2={node.x}
            y2={node.y}
            stroke={node.color}
            strokeOpacity="0.88"
            strokeWidth="1.35"
            strokeDasharray="5 4"
            style={{ animationDelay: node.delay }}
          />
          {/* Target cluster node */}
          <circle cx={node.x} cy={node.y} r="9" fill="#141311" stroke={node.color} strokeOpacity="0.35" strokeWidth="1" />
          <circle cx={node.x} cy={node.y} r="4.5" fill="#141311" stroke={node.color} strokeWidth="1.75" />

          {/* Score + cluster tag */}
          <text
            x={node.x + 14}
            y={node.y - 3}
            fill={node.color}
            fontSize="12"
            fontFamily='"DM Serif Display", Georgia, serif'
          >
            {node.score}
          </text>
          <text
            x={node.x + 14}
            y={node.y + 9}
            fill="rgb(241 238 231 / 78%)"
            fontSize="8"
            fontWeight="800"
            letterSpacing="1.5"
            fontFamily="Inria Sans, ui-sans-serif, system-ui, sans-serif"
          >
            {node.label}
          </text>
        </g>
      ))}

      {/* Query prompt vector origin */}
      <circle className="feature-vector-pulse" cx="215" cy="248" r="16" stroke="#f14337" strokeWidth="1.2" />
      <circle cx="215" cy="248" r="7" fill="#f14337" />
      <circle cx="215" cy="248" r="2.4" fill="#141311" />

      {/* Query label pill */}
      <g transform="translate(88, 232)">
        <rect x="0" y="0" width="106" height="24" fill="#1b1a17" stroke="rgb(241 67 55 / 55%)" strokeWidth="1" />
        <text
          x="53"
          y="15"
          textAnchor="middle"
          fill="#f1eee7"
          fontSize="7.5"
          fontWeight="800"
          letterSpacing="1.5"
          fontFamily="Inria Sans, ui-sans-serif, system-ui, sans-serif"
        >
          QUERY VECTOR
        </text>
      </g>
    </svg>
  );
}
