export type Dish = "paratha" | "dosa" | "pizza" | "burger" | "noodles" | "biryani" | "roll" | "chai";

const plate = (
  <>
    <ellipse cx="64" cy="70" rx="56" ry="54" fill="#00105b" opacity=".18" />
    <circle cx="60" cy="60" r="55" fill="#fcf9ec" />
    <circle cx="60" cy="60" r="43" fill="#fcf9ec" />
  </>
);

const steelPlate = (
  <>
    <ellipse cx="64" cy="70" rx="56" ry="54" fill="#00105b" opacity=".18" />
    <circle cx="60" cy="60" r="55" fill="#fcf9ec" />
    <circle cx="60" cy="60" r="48" fill="#c9b5e0" />
  </>
);

const scatter = (points: number[][], fill: string, rx = 4, ry = 1.6) =>
  points.map(([x, y, a]) => (
    <ellipse key={`${x}-${y}`} cx={x} cy={y} rx={rx} ry={ry} fill={fill} transform={`rotate(${a} ${x} ${y})`} />
  ));

const art: Record<Dish, React.ReactNode> = {
  paratha: (
    <>
      {steelPlate}
      <circle cx="55" cy="58" r="37" fill="#6061b6" />
      <circle cx="53" cy="56" r="36" fill="#c9b5e0" />
      {scatter([[38, 44, 20], [62, 38, -30], [70, 60, 10], [46, 70, 40], [54, 54, 0], [34, 60, 70], [62, 76, -20]], "#6061b6", 6, 4)}
      <rect x="44" y="46" width="17" height="14" rx="3" fill="#fcf9ec" transform="rotate(14 52 53)" />
      <circle cx="91" cy="86" r="17" fill="#fcf9ec" />
      <circle cx="91" cy="86" r="13" fill="#6061b6" />
      <circle cx="87" cy="82" r="3" fill="#c9b5e0" />
    </>
  ),
  dosa: (
    <>
      {steelPlate}
      <path d="M14 66 88 24q14-3 14 12L32 92Q12 88 14 66Z" fill="#6061b6" />
      <path d="M14 62 86 20q14-1 14 10L30 84Q14 82 14 62Z" fill="#c9b5e0" />
      <path d="M26 62 88 28M30 73 96 36" stroke="#6061b6" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="80" cy="82" r="15" fill="#fcf9ec" />
      <circle cx="80" cy="82" r="11" fill="#6061b6" />
      <circle cx="50" cy="96" r="12" fill="#fcf9ec" />
      <circle cx="50" cy="96" r="8.5" fill="#fcf9ec" />
    </>
  ),
  pizza: (
    <>
      <ellipse cx="65" cy="70" rx="55" ry="53" fill="#00105b" opacity=".18" />
      <circle cx="60" cy="60" r="54" fill="#6061b6" />
      <circle cx="60" cy="60" r="46" fill="#6061b6" />
      <circle cx="60" cy="60" r="43" fill="#c9b5e0" />
      {[[42, 38], [78, 42], [36, 72], [66, 66], [84, 78], [58, 90]].map(([x, y]) => (
        <g key={x}>
          <circle cx={x} cy={y} r="8.5" fill="#6061b6" />
          <circle cx={x - 2} cy={y - 2} r="4.5" fill="#6061b6" />
        </g>
      ))}
      {scatter([[60, 30, 20], [52, 56, -30], [82, 60, 60], [48, 84, 10], [72, 88, -50]], "#6061b6", 6, 3)}
      <path d="M60 6v108M13 33l94 54M107 33 13 87" stroke="#6061b6" strokeWidth="1.6" />
    </>
  ),
  burger: (
    <>
      <ellipse cx="62" cy="106" rx="50" ry="8" fill="#00105b" opacity=".2" />
      <path d="M14 86h92v6q0 13-14 13H28q-14 0-14-13Z" fill="#c9b5e0" />
      <rect x="10" y="73" width="100" height="16" rx="8" fill="#00105b" />
      <path d="M12 68h96L92 82 76 70 58 84 42 70Z" fill="#c9b5e0" />
      <path d="M8 62q8-8 16 0t16 0 16 0 16 0 16 0 16 0 8 4l-4 8H12Z" fill="#6061b6" />
      <rect x="15" y="54" width="90" height="8" rx="4" fill="#6061b6" />
      <path d="M12 54Q14 14 60 14t48 40Z" fill="#c9b5e0" />
      <path d="M24 42Q32 22 56 20" stroke="#c9b5e0" strokeWidth="5" strokeLinecap="round" fill="none" />
      {scatter([[48, 30, 20], [66, 25, -20], [82, 36, 30], [64, 40, 0], [90, 47, 50]], "#fcf9ec", 3.4, 2)}
    </>
  ),
  noodles: (
    <>
      <ellipse cx="64" cy="70" rx="56" ry="54" fill="#00105b" opacity=".18" />
      <circle cx="60" cy="60" r="55" fill="#6061b6" />
      <circle cx="60" cy="60" r="46" fill="#00105b" />
      <circle cx="60" cy="60" r="42" fill="#c9b5e0" />
      <path d="M24 58c14-26 36 14 52-10s18 10 22 14M22 70c16-20 30 16 48-4s22 2 28 8M30 84c14-14 26 10 40-4s16 0 20 4M32 40c12-14 26 10 40-4s14 4 18 8" stroke="#c9b5e0" strokeWidth="4.5" strokeLinecap="round" fill="none" />
      {scatter([[46, 50, 20], [74, 56, -40], [54, 76, 70], [80, 76, 10], [62, 36, 0]], "#6061b6", 8, 2.6)}
      {scatter([[38, 66, 40], [66, 62, 10], [70, 86, -20], [82, 44, 60]], "#6061b6", 7, 2.6)}
      <path d="M70 58 116 8M78 62 120 18" stroke="#00105b" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  biryani: (
    <>
      <ellipse cx="64" cy="70" rx="56" ry="54" fill="#00105b" opacity=".18" />
      <circle cx="60" cy="60" r="55" fill="#6061b6" />
      <circle cx="60" cy="60" r="46" fill="#00105b" />
      <circle cx="60" cy="60" r="42" fill="#c9b5e0" />
      {scatter([[34, 48, 20], [46, 36, -30], [62, 30, 10], [78, 38, 50], [90, 54, 80], [30, 66, 100], [40, 82, 40], [56, 92, 0], [76, 88, -30], [88, 72, 60], [50, 54, 10], [70, 50, -20], [66, 78, 30], [44, 68, -50]], "#fcf9ec", 7, 2.2)}
      {scatter([[56, 42, 40], [82, 62, 0], [36, 56, -20], [62, 86, 60]], "#6061b6", 7, 2.2)}
      <path d="M46 60q6-12 20-8 14 4 10 15-5 9-17 6-15-3-13-13Z" fill="#6061b6" />
      <path d="M52 60q6-6 14-3" stroke="#6061b6" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path d="M78 74q8-8 14 0-8 7-14 0ZM40 40q8-7 13 1-8 6-13-1Z" fill="#6061b6" />
    </>
  ),
  roll: (
    <>
      {plate}
      <g transform="rotate(-32 60 60)">
        <rect x="14" y="38" width="92" height="19" rx="9.5" fill="#c9b5e0" />
        <path d="M14 47q0-9 10-9v19q-10 0-10-10Z" fill="#6061b6" />
        <circle cx="17" cy="47" r="4" fill="#6061b6" />
        <path d="M54 37h44q9 0 9 10t-9 11H54Z" fill="#fcf9ec" />
        <path d="M62 37v21M76 37v21M90 37v21" stroke="#6061b6" strokeWidth="4" />
        <rect x="14" y="66" width="92" height="19" rx="9.5" fill="#c9b5e0" />
        <path d="M14 75q0-9 10-9v19q-10 0-10-10Z" fill="#6061b6" />
        <circle cx="17" cy="75" r="4" fill="#c9b5e0" />
        <path d="M54 65h44q9 0 9 10t-9 11H54Z" fill="#fcf9ec" />
        <path d="M62 65v21M76 65v21M90 65v21" stroke="#6061b6" strokeWidth="4" />
      </g>
    </>
  ),
  chai: (
    <>
      <ellipse cx="62" cy="108" rx="34" ry="7" fill="#00105b" opacity=".2" />
      <path d="M32 34h56l-9 68q-1 6-8 6H49q-7 0-8-6Z" fill="#fcf9ec" />
      <path d="M35 46h50l-7 54q-1 5-7 5H49q-6 0-7-5Z" fill="#6061b6" />
      <path d="M35 46h50l-1 8q-24 6-48 0Z" fill="#c9b5e0" />
      <path d="M44 40l6 62M60 40v64M76 40l-6 62" stroke="#fcf9ec" strokeWidth="3" opacity=".35" />
      <ellipse cx="60" cy="34" rx="28" ry="5" fill="#fcf9ec" />
      <path d="M50 24q-7-8 0-15M68 24q-7-8 0-15" stroke="#fcf9ec" strokeWidth="4" strokeLinecap="round" fill="none" />
    </>
  ),
};

/** Drawn stand-in used until a restaurant uploads its own photo. */
export function DishArt({ dish, className }: { dish: Dish; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      {art[dish]}
    </svg>
  );
}
