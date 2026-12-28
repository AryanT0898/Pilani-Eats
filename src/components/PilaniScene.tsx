/** Original Pilani illustration: clock tower, dunes, khejri tree and a delivery scooter at sunset. */
export function PilaniScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMax slice" className={className} role="img" aria-label="A delivery scooter riding past a clock tower and sand dunes at sunset">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#00105b" />
          <stop offset="1" stopColor="#6061b6" />
        </linearGradient>
        <linearGradient id="dune" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c9b5e0" />
          <stop offset="1" stopColor="#c9b5e0" />
        </linearGradient>
      </defs>
      <rect width="640" height="360" fill="url(#sky)" />
      <circle cx="446" cy="170" r="92" fill="#c9b5e0" />
      <circle cx="446" cy="170" r="70" fill="#c9b5e0" />
      <path d="M0 246q90-52 200-14t210-12 230 10v130H0Z" fill="#00105b" />

      {/* long campus building */}
      <path d="M176 210h330v66H176Z" fill="#fcf9ec" />
      <path d="M176 210h330v9H176Z" fill="#fcf9ec" />
      {Array.from({ length: 13 }, (_, i) => 188 + i * 24.5).map((x) =>
        x > 300 && x < 366 ? null : <path key={x} d={`M${x} 276v-30q8-13 16 0v30Z`} fill="#6061b6" />,
      )}

      {/* clock tower, lit from the right */}
      <path d="M306 92h56v184h-56Z" fill="#fcf9ec" />
      <path d="M306 92h20v184h-20Z" fill="#c9b5e0" />
      <path d="M298 84h72v12h-72Z" fill="#fcf9ec" />
      <path d="M308 84V60h52v24Z" fill="#fcf9ec" />
      <path d="M308 84V60h18v24Z" fill="#c9b5e0" />
      <path d="M304 60q30-38 60 0Z" fill="#c9b5e0" />
      <path d="M334 41V22" stroke="#c9b5e0" strokeWidth="4" strokeLinecap="round" />
      <circle cx="336" cy="126" r="20" fill="#6061b6" />
      <circle cx="336" cy="126" r="16" fill="#fcf9ec" />
      <path d="M336 126v-11M336 126l8 5" stroke="#00105b" strokeWidth="3" strokeLinecap="round" />
      <path d="M326 276v-46q10-16 20 0v46Z" fill="#6061b6" />
      <path d="M328 164h16v34h-16Z" fill="#6061b6" />

      <path d="M0 292q120-48 270-20t370-16v104H0Z" fill="url(#dune)" />
      <path d="M0 292q120-48 270-20-120 6-270 58Z" fill="#c9b5e0" />

      {/* khejri tree */}
      <path d="M92 306q8-46-6-84M92 262q14-14 26-20" stroke="#00105b" strokeWidth="9" strokeLinecap="round" fill="none" />
      <path d="M22 216q4-34 42-34 18-24 48-8 36-2 36 30 0 22-30 22-22 14-48 2-44 10-48-12Z" fill="#6061b6" />
      <path d="M60 188q14-14 36-10 26-4 34 14-34-10-70-4Z" fill="#6061b6" />

      <path d="M0 326h640v34H0Z" fill="#00105b" />
      <path d="M10 343h50M110 343h50M210 343h50M310 343h50M410 343h50M510 343h50M610 343h30" stroke="#c9b5e0" strokeWidth="4" />

      {/* scooter and rider, heading left */}
      <g className="ride">
        <ellipse cx="516" cy="340" rx="66" ry="6" fill="#00105b" opacity=".5" />
        <path d="M538 244h50v44h-50Z" fill="#6061b6" />
        <path d="M538 244h50v11h-50Z" fill="#6061b6" />
        <path d="M552 266h22M552 274h15" stroke="#fcf9ec" strokeWidth="4" strokeLinecap="round" />
        <path d="M480 314h40l12-24h48q8 0 8 14v14h-22a18 18 0 0 0-34 0h-52Z" fill="#fcf9ec" />
        <path d="M532 290h48q8 0 8 14h-62Z" fill="#fcf9ec" />
        <path d="M526 284h46v8h-46Z" fill="#00105b" />
        <path d="M480 316 470 252h-12" stroke="#fcf9ec" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <circle cx="462" cy="266" r="7" fill="#c9b5e0" />
        <path d="M546 284 512 286l-6 26" stroke="#6061b6" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M546 286q-8-38-16-48 14-10 22 4 6 20 6 44Z" fill="#c9b5e0" />
        <path d="M534 250l-30 14-34-8" stroke="#c9b5e0" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <circle cx="530" cy="222" r="12" fill="#6061b6" />
        <path d="M514 220q0-20 18-20t18 20l-2 6h-14l-4-8Z" fill="#6061b6" />
        {[482, 550].map((x) => (
          <g key={x} className="wheel">
            <circle cx={x} cy="322" r="16" fill="#00105b" />
            <circle cx={x} cy="322" r="8" fill="#c9b5e0" />
            <path d={`M${x - 8} 322h16M${x} 314v16`} stroke="#00105b" strokeWidth="2" />
          </g>
        ))}
      </g>
    </svg>
  );
}
