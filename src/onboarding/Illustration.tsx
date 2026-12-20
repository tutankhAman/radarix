const trees = [
  [4, 453, 133],
  [26, 466, 100],
  [51, 480, 126],
  [87, 493, 84],
  [108, 490, 97],
  [138, 512, 70],
  [164, 526, 61],
  [187, 536, 41],
  [410, 506, 60],
  [438, 492, 84],
  [463, 468, 114],
  [489, 448, 85],
  [521, 452, 162],
  [555, 451, 121],
] as const;
export function Landscape() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 560 560"
      className="h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#aad8ca" />
          <stop offset=".68" stopColor="#fff4cf" />
        </linearGradient>
        <linearGradient id="beam">
          <stop stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" stopOpacity=".64" />
        </linearGradient>
        <pattern id="dots" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".95" fill="#004c42" opacity=".24" />
        </pattern>
        <path
          id="pine"
          d="M0 0 -15 1 -8 -20 -13 -18 -6 -40 -10 -37 -4 -58 -7 -56 0 -100 7 -56 4 -58 10 -37 6 -40 13 -18 8 -20 15 1Z"
        />
      </defs>
      <path fill="url(#sky)" d="M0 0H560V560H0z" />
      <path fill="url(#dots)" d="M0 0H560V340H0z" />
      <circle fill="#ffdc82" cx="281" cy="304" r="104" />
      <g fill="none" stroke="#fff" strokeOpacity=".76">
        {[70, 132, 194, 256].map((r) => (
          <circle key={r} cx="280" cy="275" r={r} />
        ))}
        <path d="M0 275H560M280 0V520" strokeDasharray="4 6" />
        <path
          fill="url(#beam)"
          stroke="none"
          d="M280 275 264 20A256 256 0 0 1 473 107Z"
        />
        <path strokeWidth="2" d="M280 275 473 107" />
      </g>
      <path
        fill="#91c4aa"
        d="M0 271Q51 249 140 305T330 317Q444 253 560 248V560H0Z"
      />
      <path
        fill="#67ad97"
        d="M0 294C126 304 127 390 299 354S448 288 560 314V560H0Z"
      />
      <path
        fill="#368c7a"
        d="M0 408C134 397 153 350 317 373Q478 404 560 331V560H0Z"
      />
      <path fill="#19715f" d="M0 320Q78 324 187 392T560 418V560H0Z" />
      <path
        fill="#fff1c2"
        d="M287 364Q408 383 291 415C168 442 302 458 339 486L405 560H214Q238 509 180 475C88 416 440 399 287 364"
      />
      <path
        fill="#095548"
        d="M0 392Q120 404 232 508L280 560H0ZM560 392Q450 387 323 499L273 560H560Z"
      />
      <g fill="#073f38">
        {trees.map(([x, y, h]) => (
          <use
            key={x}
            href="#pine"
            transform={`translate(${x} ${y}) scale(${h / 100})`}
          />
        ))}
      </g>
      <path
        fill="#073f38"
        d="M0 441Q210 489 246 560H0ZM560 407Q420 460 362 560H560Z"
      />
      {[
        [117, 175],
        [383, 155],
        [446, 257],
        [207, 111],
      ].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <circle r="14" fill="#fff" opacity=".55" />
          <circle r="7" fill="#006556" stroke="white" strokeWidth="3" />
        </g>
      ))}
      <circle
        cx="280"
        cy="275"
        r="49"
        fill="#006556"
        stroke="#fff"
        strokeWidth="5"
      />
      <g
        stroke="white"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="3.5"
        fill="none"
      >
        <path d="M280 299V276Q280 252 307 252Q306 277 280 277M280 287Q251 287 251 264Q275 263 280 282M265 299H295" />
      </g>
    </svg>
  );
}
export function Brand() {
  return (
    <span className="inline-flex items-center gap-2 text-[25px] font-bold tracking-[-.06em] text-[#063f35]">
      <svg
        aria-hidden="true"
        viewBox="0 0 40 40"
        width="36"
        height="36"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M20 34V19Q20 4 36 4Q36 20 20 20M20 27Q3 27 3 12Q18 12 20 23M12 34H28" />
      </svg>
      Sprout
    </span>
  );
}
