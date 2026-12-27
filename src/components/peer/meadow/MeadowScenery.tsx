import React, { memo } from "react";
import { WORLD_HEIGHT, WORLD_WIDTH } from "@/lib/spatialWorld";

/** The heart-to-heart circle everything else is arranged around. */
const CIRCLE = { x: 500, y: 325, r: 150 };
const POND = { x: 806, y: 496, rx: 112, ry: 78 };

/** Same garden every visit: the scatter is random-looking but fixed. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const n = (v: number) => Math.round(v * 10) / 10;
const polar = (r: number, deg: number, cx = 0, cy = 0) => ({
  x: n(cx + r * Math.cos((deg * Math.PI) / 180)),
  y: n(cy + r * Math.sin((deg * Math.PI) / 180)),
});

const isOpenLawn = (x: number, y: number) =>
  Math.hypot(x - CIRCLE.x, y - CIRCLE.y) > 196 &&
  Math.hypot((x - POND.x) / (POND.rx + 26), (y - POND.y) / (POND.ry + 24)) > 1 &&
  Math.hypot(x - 340, y - 190) > 46;

const scatter = (() => {
  const rand = seeded(4171);
  const tufts: Array<{ x: number; y: number; s: number }> = [];
  const flowers: Array<{ x: number; y: number; s: number; tone: number; spin: number }> = [];
  while (tufts.length < 95) {
    const x = 50 + rand() * 900;
    const y = 40 + rand() * 575;
    if (isOpenLawn(x, y)) tufts.push({ x: n(x), y: n(y), s: n(0.7 + rand() * 0.7) });
  }
  // Flowers grow in drifts, not evenly: pick a few patches and gather around them.
  for (let patch = 0; patch < 17; patch++) {
    const px = 70 + rand() * 860;
    const py = 60 + rand() * 540;
    const tone = Math.floor(rand() * 4);
    for (let i = 0; i < 6; i++) {
      const x = px + (rand() - 0.5) * 78;
      const y = py + (rand() - 0.5) * 52;
      if (isOpenLawn(x, y)) flowers.push({ x: n(x), y: n(y), s: n(0.6 + rand() * 0.6), tone, spin: n(rand() * 72) });
    }
  }
  return { tufts, flowers };
})();

const FLOWER_TONES = ["#fffdf5", "var(--mdw-bloom-3)", "#f8dc8a", "#cdbdf2"];

const Flower: React.FC<{ x: number; y: number; s: number; tone: string; spin?: number }> = ({ x, y, s, tone, spin = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${s}) rotate(${spin})`}>
    {[0, 72, 144, 216, 288].map((a) => (
      <ellipse key={a} cx="0" cy="-3.3" rx="2.1" ry="3.1" transform={`rotate(${a})`} fill={tone} />
    ))}
    <circle r="1.7" fill="#eeb04c" />
  </g>
);

/** A tree seen from above: overlapping leaf masses, lit from the upper left. */
const Canopy: React.FC<{ x: number; y: number; r: number; seed: number; bloom?: boolean }> = ({
  x,
  y,
  r,
  seed,
  bloom = false,
}) => {
  const rand = seeded(seed);
  const tone = (i: number) => `var(--mdw-${bloom ? "bloom" : "leaf"}-${i})`;
  const lobes = (count: number, spread: number, size: number, dx: number, dy: number, fill: string, key: string) =>
    Array.from({ length: count }, (_, i) => {
      const p = polar(r * spread * (0.8 + rand() * 0.35), (360 / count) * i + rand() * 34);
      return <circle key={`${key}${i}`} cx={n(p.x + dx * r)} cy={n(p.y + dy * r)} r={n(r * size * (0.82 + rand() * 0.36))} fill={fill} />;
    });
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx={r * 0.16} cy={r * 0.24} rx={r * 1.06} ry={r * 0.98} fill="var(--mdw-shade)" opacity="0.2" />
      <g>
        {lobes(9, 0.62, 0.42, 0, 0, tone(1), "a")}
        <circle r={r * 0.6} fill={tone(1)} />
        {lobes(8, 0.5, 0.34, -0.05, -0.07, tone(2), "b")}
        <circle r={r * 0.4} fill={tone(2)} />
        {lobes(7, 0.42, 0.22, -0.12, -0.16, tone(3), "c")}
        {lobes(6, 0.34, 0.11, -0.2, -0.26, tone(4), "d")}
        {bloom &&
          Array.from({ length: 11 }, (_, i) => {
            const p = polar(r * (0.2 + rand() * 0.72), rand() * 360);
            return <Flower key={i} x={p.x} y={p.y} s={n(0.75 + rand() * 0.5)} tone={i % 3 ? "#fff6f8" : "var(--mdw-bloom-3)"} />;
          })}
      </g>
    </g>
  );
};

/** The living wall around the glade. Kept outside the walkable bounds. */
const HEDGE: Array<[number, number, number]> = [
  [18, 30, 74], [112, -6, 58], [205, -18, 62], [305, -20, 54], [402, -26, 58], [505, -30, 54], [604, -26, 58], [700, -20, 60],
  [798, -14, 62], [902, -8, 66], [988, 40, 78], [1006, 148, 60], [1012, 250, 62], [1010, 352, 58], [1012, 452, 62], [1000, 560, 66],
  [962, 648, 76], [858, 668, 60], [756, 674, 62], [655, 676, 56], [552, 680, 60], [450, 678, 56], [350, 674, 62], [248, 668, 58],
  [150, 664, 64], [28, 636, 82], [-8, 530, 62], [-12, 430, 58], [-10, 332, 62], [-10, 232, 58], [-6, 134, 62],
];

const PATHS: Array<Array<[number, number, number]>> = [
  [[372, 214, 14], [398, 236, 12]],
  [[650, 412, 13], [676, 430, 15], [702, 446, 12]],
  [[344, 414, 14], [316, 436, 12], [288, 452, 15], [258, 474, 12], [232, 494, 13]],
  [[640, 218, 12], [668, 200, 15], [698, 184, 12], [728, 168, 14], [760, 152, 12]],
];

const POST_ANGLES = [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5];
const POST_R = 200;

const wedge = (r1: number, r2: number, a1: number, a2: number) => {
  const p1 = polar(r2, a1);
  const p2 = polar(r2, a2);
  const p3 = polar(r1, a2);
  const p4 = polar(r1, a1);
  return `M${p1.x} ${p1.y}A${r2} ${r2} 0 0 1 ${p2.x} ${p2.y}L${p3.x} ${p3.y}A${r1} ${r1} 0 0 0 ${p4.x} ${p4.y}Z`;
};

const HeartCircle: React.FC = () => {
  const rand = seeded(97);
  return (
    <g transform={`translate(${CIRCLE.x} ${CIRCLE.y})`}>
      <circle r="164" cy="7" fill="var(--mdw-shade)" opacity="0.16" />
      <circle r="156" fill="var(--mdw-grout)" />
      {Array.from({ length: 30 }, (_, i) => (
        <path key={`o${i}`} d={wedge(131, 154, i * 12 + 0.6, i * 12 + 11.4)} fill={`var(--mdw-stone-${1 + Math.floor(rand() * 3)})`} />
      ))}
      {Array.from({ length: 20 }, (_, i) => (
        <path key={`i${i}`} d={wedge(108, 129, i * 18 + 9.7, i * 18 + 26.3)} fill={`var(--mdw-stone-${1 + Math.floor(rand() * 3)})`} />
      ))}
      <circle r="106" fill="url(#mdwFloor)" />
      <circle r="101" fill="none" stroke="var(--mdw-inlay-gold)" strokeWidth="1.6" opacity="0.85" />

      {/* Lotus inlay: three turns of petals opening from the heart */}
      {Array.from({ length: 16 }, (_, i) => (
        <path key={`p1${i}`} d="M0-97C10-84 11-68 0-52-11-68-10-84 0-97Z" transform={`rotate(${i * 22.5})`} fill="var(--mdw-inlay-gold)" opacity="0.32" />
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <path key={`p2${i}`} d="M0-80C13-66 14-48 0-30-14-48-13-66 0-80Z" transform={`rotate(${i * 30})`} fill="var(--mdw-inlay-soft)" stroke="var(--mdw-inlay-rose)" strokeWidth="1" opacity="0.62" />
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <path key={`p3${i}`} d="M0-54C11-44 12-31 0-17-12-31-11-44 0-54Z" transform={`rotate(${i * 45 + 22.5})`} fill="var(--mdw-inlay-rose)" opacity="0.5" />
      ))}
      <circle r="25" fill="var(--mdw-stone-1)" stroke="var(--mdw-inlay-gold)" strokeWidth="1.800" />
      <path d="M0 14C-19 1-14-13-5.500-12.500-2.500-12.300-.8-10.500 0-8.500.8-10.500 2.500-12.300 5.500-12.500 14-13 19 1 0 14Z" fill="var(--mdw-inlay-rose)" />
      {Array.from({ length: 16 }, (_, i) => {
        const p = polar(93, i * 22.5 + 11.25);
        return <circle key={`d${i}`} cx={p.x} cy={p.y} r="2.2" fill="var(--mdw-inlay-rose)" opacity="0.7" />;
      })}
    </g>
  );
};

const Cushion: React.FC<{ angle: number; tone: string }> = ({ angle, tone }) => {
  const p = polar(177, angle, CIRCLE.x, CIRCLE.y);
  return (
    <g transform={`translate(${p.x} ${p.y})`}>
      <ellipse cx="1.500" cy="5" rx="17" ry="15" fill="var(--mdw-shade)" opacity="0.25" />
      <circle r="16" fill={tone} />
      <circle r="16" fill="url(#mdwSheen)" />
      <circle r="11.500" fill="none" stroke="#fff" strokeOpacity="0.4" strokeWidth="1" strokeDasharray="2 2.600" />
      <circle r="2" fill="#fff" fillOpacity="0.7" />
    </g>
  );
};

const LanternRing: React.FC = () => (
  <g>
    {POST_ANGLES.map((a) => {
      const from = polar(POST_R, a, CIRCLE.x, CIRCLE.y);
      const to = polar(POST_R, a + 45, CIRCLE.x, CIRCLE.y);
      const dip = polar(POST_R + 17, a + 22.5, CIRCLE.x, CIRCLE.y);
      const at = (t: number) => ({
        x: n((1 - t) ** 2 * from.x + 2 * t * (1 - t) * dip.x + t * t * to.x),
        y: n((1 - t) ** 2 * from.y + 2 * t * (1 - t) * dip.y + t * t * to.y),
      });
      return (
        <g key={a}>
          <path d={`M${from.x} ${from.y}Q${dip.x} ${dip.y} ${to.x} ${to.y}`} fill="none" stroke="var(--mdw-wire)" strokeWidth="1.100" opacity="0.75" />
          {[0.2, 0.4, 0.6, 0.8].map((t) => {
            const b = at(t);
            return (
              <g key={t}>
                <circle cx={b.x} cy={b.y} r="9" fill="url(#mdwLamp)" />
                <circle cx={b.x} cy={b.y} r="2.300" fill="var(--mdw-lamp-core)" />
              </g>
            );
          })}
        </g>
      );
    })}
    {POST_ANGLES.map((a) => {
      const p = polar(POST_R, a, CIRCLE.x, CIRCLE.y);
      return (
        <g key={`post${a}`} transform={`translate(${p.x} ${p.y})`}>
          <circle r="34" fill="url(#mdwLamp)" />
          <ellipse cx="1" cy="3" rx="8" ry="7" fill="var(--mdw-shade)" opacity="0.3" />
          <circle r="7" fill="#7a4b32" />
          <circle r="5.200" fill="var(--mdw-lamp)" />
          <circle r="2.900" fill="var(--mdw-lamp-core)" />
        </g>
      );
    })}
  </g>
);

const LilyPad: React.FC<{ x: number; y: number; r: number; turn: number; bloom?: boolean }> = ({ x, y, r, turn, bloom }) => (
  <g transform={`translate(${x} ${y}) scale(${r / 12})`}>
    <ellipse cx="1.500" cy="2.500" rx="12" ry="11" fill="var(--mdw-water-3)" opacity="0.55" />
    <path d="M0 0 11.300-4A12 12 0 1 0 11.300 4Z" transform={`rotate(${turn})`} fill="var(--mdw-leaf-3)" stroke="var(--mdw-leaf-2)" strokeWidth="0.800" />
    {bloom && (
      <g>
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <path key={a} d="M0-9C3.500-6 3.500-2.500 0 0-3.500-2.500-3.500-6 0-9Z" transform={`rotate(${a})`} fill={a % 90 ? "var(--mdw-bloom-3)" : "var(--mdw-bloom-4)"} />
        ))}
        <circle r="2" fill="#f4c45f" />
      </g>
    )}
  </g>
);

const Koi: React.FC<{ tint: string }> = ({ tint }) => (
  <g>
    <path d="M-9 0C-6-4.600 5-4.600 10 0 5 4.600-6 4.600-9 0Z" fill="#fff8ef" />
    <path d="M-2-3.400C2-3.900 5-2.700 7-1.200 4 1.500 0 1-2-3.400ZM-8-.8C-6-2.600-4-2-4 .5-5 2-7 1.200-8-.8Z" fill={tint} />
    <path d="M-8 0-15-4.500C-13.500-1.500-13.500 1.500-15 4.500Z" fill={tint} opacity="0.85" />
  </g>
);

const Pond: React.FC = () => {
  const rand = seeded(311);
  const shore =
    "M-108-8C-104-52-58-80-8-76 46-82 104-58 110-10 116 34 74 74 20 76-34 82-112 44-108-8Z";
  return (
    <g transform={`translate(${POND.x} ${POND.y})`}>
      <ellipse cy="8" rx="124" ry="90" fill="var(--mdw-shade)" opacity="0.16" />
      {Array.from({ length: 34 }, (_, i) => {
        const a = (360 / 34) * i;
        const rad = (a * Math.PI) / 180;
        return (
          <ellipse
            key={i}
            cx={n(Math.cos(rad) * 114)}
            cy={n(Math.sin(rad) * 81)}
            rx={n(9 + rand() * 5)}
            ry={n(7 + rand() * 3)}
            transform={`rotate(${n(a + 90)} ${n(Math.cos(rad) * 114)} ${n(Math.sin(rad) * 81)})`}
            fill={`var(--mdw-stone-${1 + Math.floor(rand() * 3)})`}
            stroke="var(--mdw-grout)"
            strokeWidth="0.800"
          />
        );
      })}
      <path d={shore} fill="url(#mdwWater)" />
      <path d={shore} fill="none" stroke="var(--mdw-water-3)" strokeOpacity="0.5" strokeWidth="5" />
      {/* The sun or the moon, lying on the water */}
      <circle cx="-30" cy="-26" r="30" fill="var(--mdw-water-light)" opacity="0.18" />
      <circle cx="-30" cy="-26" r="15" fill="var(--mdw-water-light)" opacity="0.7" />
      <path d="M-58-2h34M-46 7h42M-20 16h26" stroke="var(--mdw-water-light)" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
    </g>
  );
};

/** Fish, lilies and a slow ripple, in a layer just the size of the pond. */
const PondLife: React.FC = () => (
  <div className="absolute" style={{ left: "69.4%", top: "64.300%", width: "22.400%", height: "24%" }}>
    <div className="absolute inset-0" style={{ transform: "scaleY(0.68)" }}>
      {[
        { cls: "mdw-koi", y: -60, s: 1.15, tint: "#ee7b45" },
        { cls: "mdw-koi-late", y: 42, s: 1, tint: "#d9495d" },
      ].map((k) => (
        <div key={k.cls} className={`${k.cls} absolute left-[15%] top-0 h-full w-[70%]`}>
          <svg className="h-full w-full" viewBox="-78 -78 156 156">
            <g transform={`translate(0 ${k.y}) scale(${k.s} ${k.s * 1.35})`}>
              <Koi tint={k.tint} />
            </g>
          </svg>
        </div>
      ))}
    </div>
    <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="-112 -78 224 156">
      <LilyPad x={62} y={-36} r={15} turn={-30} bloom />
      <LilyPad x={82} y={-10} r={10} turn={80} />
      <LilyPad x={-72} y={26} r={13} turn={150} />
      <LilyPad x={-48} y={44} r={16} turn={210} bloom />
      <LilyPad x={46} y={46} r={11} turn={20} />
    </svg>
  </div>
);

const PETALS = [[86, 6, 0], [78, 12, 5], [92, 20, 9], [70, 4, 13], [24, 60, 3], [16, 68, 11], [60, 26, 7.5]];
const FIREFLIES = [[16, 30], [27, 66], [38, 14], [61, 82], [70, 34], [84, 58], [90, 28], [12, 82], [48, 88], [76, 14]];

/**
 * Everything in the meadow that nobody interacts with. Memoised and prop-free, so walking
 * around re-renders the people and never the several hundred shapes underneath them.
 */
export const MeadowScenery: React.FC = memo(() => (
  <div className="pointer-events-none absolute inset-0" aria-hidden>
    {/* Still scenery: painted once onto its own layer. Anything that moves lives outside it,
        because one animated shape in here would repaint all of them on every frame. */}
    <svg className="mdw-still absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}>
      <defs>
        <radialGradient id="mdwGround" cx="0.5" cy="0.48" r="0.68">
          <stop offset="0" stopColor="var(--mdw-ground-1)" />
          <stop offset="0.42" stopColor="var(--mdw-ground-2)" />
          <stop offset="0.76" stopColor="var(--mdw-ground-3)" />
          <stop offset="1" stopColor="var(--mdw-ground-4)" />
        </radialGradient>
        <radialGradient id="mdwFloor">
          <stop offset="0" stopColor="var(--mdw-stone-1)" />
          <stop offset="1" stopColor="var(--mdw-stone-2)" />
        </radialGradient>
        <radialGradient id="mdwSheen" cx="0.35" cy="0.28" r="0.8">
          <stop offset="0" stopColor="#fff" stopOpacity="0.5" />
          <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#1b1020" stopOpacity="0.25" />
        </radialGradient>
        <radialGradient id="mdwLamp">
          <stop offset="0" stopColor="var(--mdw-lamp)" style={{ stopOpacity: "var(--mdw-lamp-strength)" }} />
          <stop offset="0.35" stopColor="var(--mdw-lamp)" stopOpacity="0.25" />
          <stop offset="1" stopColor="var(--mdw-lamp)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="mdwWater" cx="0.38" cy="0.3" r="0.85">
          <stop offset="0" stopColor="var(--mdw-water-1)" />
          <stop offset="0.45" stopColor="var(--mdw-water-2)" />
          <stop offset="1" stopColor="var(--mdw-water-3)" />
        </radialGradient>
        <radialGradient id="mdwSky" gradientUnits="userSpaceOnUse" cx="300" cy="-20" r="720">
          <stop offset="0" stopColor="var(--mdw-sky)" style={{ stopOpacity: "var(--mdw-sky-strength)" }} />
          <stop offset="1" stopColor="var(--mdw-sky)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="mdwVignette" gradientUnits="userSpaceOnUse" cx="500" cy="325" r="720">
          <stop offset="0.55" stopColor="var(--mdw-edge)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--mdw-edge)" stopOpacity="0.78" />
        </radialGradient>
        {/* Deeper woods for whatever shape of screen surrounds the garden */}
        <pattern id="mdwWoods" width="170" height="150" patternUnits="userSpaceOnUse">
          <rect width="170" height="150" fill="var(--mdw-leaf-1)" />
          {[[30, 32], [115, 22], [72, 92], [152, 98], [-18, 98], [30, 182], [115, 172]].map(([x, y]) => (
            <g key={`${x}${y}`} transform={`translate(${x} ${y})`}>
              <circle cx="4" cy="8" r="46" fill="var(--mdw-shade)" opacity="0.22" />
              <circle r="42" fill="var(--mdw-leaf-1)" />
              <circle cx="-7" cy="-7" r="30" fill="var(--mdw-leaf-2)" />
              <circle cx="-13" cy="-14" r="16" fill="var(--mdw-leaf-3)" opacity="0.8" />
            </g>
          ))}
        </pattern>
      </defs>

      <rect x="-1500" y="-1500" width="4000" height="3650" fill="url(#mdwWoods)" />
      <rect width={WORLD_WIDTH} height={WORLD_HEIGHT} fill="url(#mdwGround)" />
      {/* Mown rings echo the circle outwards across the lawn */}
      {[232, 288, 350].map((r, i) => (
        <circle key={r} cx={CIRCLE.x} cy={CIRCLE.y} r={r} fill="none" stroke="var(--mdw-lawn-ring)" strokeWidth="26" style={{ opacity: `calc(var(--mdw-lawn-ring-strength) * ${0.13 - i * 0.03})` }} />
      ))}

      {scatter.tufts.map((t, i) => (
        <path key={i} d="M-4 0Q-4-5-6-7M0 0Q0-7 .5-10M4 0Q4-5 6.500-7" transform={`translate(${t.x} ${t.y}) scale(${t.s})`} stroke="var(--mdw-tuft)" strokeWidth="1.500" strokeLinecap="round" fill="none" opacity="0.55" />
      ))}
      {scatter.flowers.map((f, i) => (
        <Flower key={i} x={f.x} y={f.y} s={f.s} spin={f.spin} tone={FLOWER_TONES[f.tone]} />
      ))}

      {PATHS.flat().map(([x, y, r]) => (
        <g key={`${x}-${y}`}>
          <ellipse cx={x + 1} cy={y + 3} rx={r * 1.05} ry={r * 0.85} fill="var(--mdw-shade)" opacity="0.22" />
          <ellipse cx={x} cy={y} rx={r} ry={r * 0.8} transform={`rotate(${(x * 7) % 40 - 20} ${x} ${y})`} fill="var(--mdw-step)" stroke="var(--mdw-grout)" strokeOpacity="0.5" />
        </g>
      ))}

      <Pond />
      <HeartCircle />
      <LanternRing />
      {[0, 45, 90, 135, 180, 270, 315].map((a, i) => (
        <Cushion key={a} angle={a} tone={["#c4475f", "#e3a34f", "#8d7bc4", "#5c9f95", "#c4475f", "#e3a34f", "#5c9f95"][i]} />
      ))}

      {HEDGE.map(([x, y, r], i) => (
        <Canopy key={i} x={x} y={y} r={r} seed={i * 131 + 7} bloom={i % 7 === 3} />
      ))}
      <Canopy x={852} y={112} r={66} seed={2027} bloom />
      <Canopy x={126} y={540} r={62} seed={905} bloom />
      <Canopy x={120} y={138} r={46} seed={1501} />

      <rect x="-1500" y="-1500" width="4000" height="3650" fill="url(#mdwSky)" />
      <rect x="-1500" y="-1500" width="4000" height="3650" fill="url(#mdwVignette)" />
    </svg>

    <PondLife />

    {POST_ANGLES.map((a, i) => {
      const p = polar(POST_R, a, CIRCLE.x, CIRCLE.y);
      return (
        <span
          key={`glow-${a}`}
          className="mdw-twinkle mdw-glow absolute"
          style={{ left: `${p.x / 10}%`, top: `${(p.y / WORLD_HEIGHT) * 100}%`, animationDelay: `${i * -0.7}s` }}
        />
      );
    })}

    {PETALS.map(([left, top, delay]) => (
      <span
        key={`petal-${left}`}
        className="mdw-petal absolute h-[7px] w-[10px] rounded-[70%_30%_70%_30%]"
        style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${delay}s`, background: "linear-gradient(135deg, var(--mdw-bloom-4), var(--mdw-bloom-2))" }}
      />
    ))}
    <div className="absolute inset-0" style={{ opacity: "var(--mdw-firefly)" }}>
      {FIREFLIES.map(([left, top], i) => (
        <span
          key={`fly-${left}`}
          className="mdw-fly absolute h-1 w-1 rounded-full bg-[#fff3b8]"
          style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${i * -1.3}s`, boxShadow: "0 0 8px 3px rgba(255, 226, 130, 0.55)" }}
        />
      ))}
    </div>
  </div>
));
MeadowScenery.displayName = "MeadowScenery";

export default MeadowScenery;
