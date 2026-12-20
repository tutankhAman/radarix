const signals = [
  { name: "Internships", x: 117, y: 182, width: 124 },
  { name: "Jobs", x: 391, y: 302, width: 76 },
  { name: "Programs", x: 192, y: 389, width: 114 },
];

export function Landscape() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 500 500"
      className="h-full w-full"
      fill="#171717"
    >
      <defs>
        <pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="12" cy="12" r="1" />
        </pattern>
        <radialGradient id="fade">
          <stop offset=".5" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id="grid">
          <circle cx="250" cy="250" r="250" fill="url(#fade)" />
        </mask>
        <linearGradient
          id="beam"
          x1="250"
          y1="98"
          x2="326"
          y2="174"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopOpacity="0" />
          <stop offset="1" stopOpacity=".1" />
        </linearGradient>
        <filter id="lift" x="-30%" y="-50%" width="160%" height="200%">
          <feDropShadow dx="0" dy="3" stdDeviation="4" floodOpacity=".07" />
        </filter>
      </defs>
      <rect
        width="500"
        height="500"
        mask="url(#grid)"
        fill="url(#dots)"
        opacity=".18"
      />
      <g fill="none" stroke="#171717">
        {[48, 99, 150, 201].map((r, index) => (
          <circle
            key={r}
            cx="250"
            cy="250"
            r={r}
            strokeOpacity={0.22 - index * 0.04}
          />
        ))}
        <circle
          cx="250"
          cy="250"
          r="219"
          strokeDasharray="1 5"
          strokeLinecap="round"
          strokeOpacity=".21"
        />
        <path
          d="M250 31V469M31 250H469"
          strokeDasharray="4 6"
          strokeOpacity=".18"
        />
      </g>
      <path d="M250 250V49A201 201 0 0 1 392 108Z" fill="url(#beam)" />
      <path d="M250 250 392 108" stroke="#171717" strokeOpacity=".55" />
      <circle cx="392" cy="108" r="4" />
      <circle cx="110" cy="315" r="3" />
      <circle cx="316" cy="439" r="3" />
      <circle cx="250" cy="250" r="39" filter="url(#lift)" />
      <image
        href="/radarix-icon.svg"
        x="232"
        y="232"
        width="36"
        height="36"
        style={{ filter: "invert(1)" }}
      />
      {signals.map(({ name, x, y, width }) => (
        <g key={name} transform={`translate(${x} ${y})`}>
          <circle r="13" opacity=".08" />
          <circle r="7" stroke="#fff" strokeWidth="3" />
          <rect
            x={-width / 2}
            y="-58"
            width={width}
            height="38"
            rx="12"
            fill="#fff"
            stroke="#dedede"
            filter="url(#lift)"
          />
          <text
            y="-33"
            textAnchor="middle"
            fontFamily="DM Sans, sans-serif"
            fontSize="17"
            fontWeight="550"
            letterSpacing="-.3"
          >
            {name}
          </text>
        </g>
      ))}
    </svg>
  );
}
