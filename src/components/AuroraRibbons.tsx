import { useEffect, useRef } from "react";

/**
 * Crisp, layered silk-ribbon renderer inspired by the reference image and video.
 *
 * The previous version painted at 0.32x resolution and applied blur(34px), which melted
 * every curve into amorphous pink fog. Here we render two synchronized layers:
 * 1. A soft, low-res aura canvas (blurred once by the compositor) for warm burgundy,
 *    rose, and champagne glow that spills naturally behind the frosted glass cards.
 * 2. A crisp full-resolution silk canvas drawing sweeping translucent ribbon sheets and
 *    luminous upper crest filaments with a slow horizontal shimmer wave — matching the
 *    graceful diagonal rise and breathing undulation of the reference video.
 *
 * Animation uses elapsed wall time (consistent across 60–144Hz), stops when the tab is
 * hidden, and paints one rich static frame under `prefers-reduced-motion` or low-bandwidth.
 */

interface SilkSheet {
  /** Vertical anchor at left edge (0..1 of viewport height). */
  yStart: number;
  /** Vertical anchor at right edge (0..1 of viewport height). */
  yEnd: number;
  /** Primary arch height (negative lifts the ribbon upward). */
  arch: number;
  /** Arch center along X (0..1). */
  archPos: number;
  /** Secondary counter-curve amplitude for graceful S-sweep. */
  sCurve: number;
  /** Ribbon half-thickness at peak swell (fraction of height). */
  thickness: number;
  /** Gradient color stops along X: [start, mid, highlight, end]. */
  stops: [
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ];
  /** Crest filament RGB highlight. */
  crest: [number, number, number];
  /** Overall sheet opacity (0..1). */
  opacity: number;
  /** Crest filament opacity (0..1). */
  crestOpacity: number;
  /** Wave phase offset (radians). */
  phase: number;
  /** Breathing wave speed multiplier. */
  speed: number;
  /** Whether to draw the bright inner crest ridge. */
  hasCrest: boolean;
}

const DARK_SHEETS: SilkSheet[] = [
  // Deep crimson backdrop swell sweeping bottom-left → upper-right
  {
    yStart: 0.72,
    yEnd: 0.28,
    arch: -0.22,
    archPos: 0.56,
    sCurve: 0.08,
    thickness: 0.22,
    stops: [
      [115, 22, 42],
      [165, 42, 62],
      [196, 84, 78],
      [120, 24, 44],
    ],
    crest: [242, 160, 146],
    opacity: 0.34,
    crestOpacity: 0.35,
    phase: 0.4,
    speed: 0.85,
    hasCrest: true,
  },
  // Signature warm rose-to-champagne diagonal silk wave passing behind the portal cards
  {
    yStart: 0.56,
    yEnd: 0.58,
    arch: -0.24,
    archPos: 0.64,
    sCurve: -0.09,
    thickness: 0.145,
    stops: [
      [158, 36, 56],
      [216, 98, 96],
      [246, 178, 132],
      [172, 48, 68],
    ],
    crest: [255, 220, 186],
    opacity: 0.48,
    crestOpacity: 0.82,
    phase: 1.35,
    speed: 1.0,
    hasCrest: true,
  },
  // Intersecting rose-pink counter-ribbon curving low across cards 1-2 and lifting right
  {
    yStart: 0.48,
    yEnd: 0.46,
    arch: 0.21,
    archPos: 0.44,
    sCurve: 0.06,
    thickness: 0.115,
    stops: [
      [138, 32, 58],
      [214, 92, 108],
      [244, 154, 132],
      [156, 42, 66],
    ],
    crest: [255, 198, 186],
    opacity: 0.38,
    crestOpacity: 0.72,
    phase: 2.6,
    speed: 0.76,
    hasCrest: true,
  },
  // Crisp amber-gold silk fold slicing gracefully from lower-left behind Counselor/Peer cards
  {
    yStart: 0.74,
    yEnd: 0.42,
    arch: 0.14,
    archPos: 0.34,
    sCurve: -0.075,
    thickness: 0.085,
    stops: [
      [168, 52, 62],
      [234, 136, 98],
      [252, 194, 146],
      [194, 72, 86],
    ],
    crest: [255, 232, 206],
    opacity: 0.42,
    crestOpacity: 0.88,
    phase: 3.9,
    speed: 1.15,
    hasCrest: true,
  },
  // Soft lower burgundy veil cradling the emergency helpline card
  {
    yStart: 0.86,
    yEnd: 0.74,
    arch: -0.14,
    archPos: 0.52,
    sCurve: 0.04,
    thickness: 0.13,
    stops: [
      [108, 22, 42],
      [182, 56, 74],
      [214, 98, 96],
      [126, 28, 48],
    ],
    crest: [244, 156, 152],
    opacity: 0.24,
    crestOpacity: 0.44,
    phase: 5.1,
    speed: 0.72,
    hasCrest: true,
  },
];

const LIGHT_SHEETS: SilkSheet[] = DARK_SHEETS.map((sheet, i) => ({
  ...sheet,
  stops: [
    [206, 92, 108],
    [224, 128, 124],
    [240, 178, 146],
    [210, 108, 122],
  ],
  crest: [232, 136, 132],
  opacity: i === 1 || i === 3 ? 0.22 : 0.14,
  crestOpacity: i === 1 || i === 3 ? 0.42 : 0.24,
}));

const AURA_SCALE = 0.28;
const STEPS = 72;

const rgba = ([r, g, b]: [number, number, number], a: number) =>
  `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

function sampleSheet(
  s: SilkSheet,
  u: number,
  t: number,
  w: number,
  h: number
): { x: number; y: number; halfThick: number; swell: number } {
  // Smooth baseline interpolation with subtle horizontal wave breathing
  const linear = s.yStart + (s.yEnd - s.yStart) * u;

  // Shifting arch center mimics the video's horizontal wave glide
  const movingArchPos = s.archPos + Math.sin(t * 0.22 * s.speed + s.phase) * 0.09;
  const dist = (u - movingArchPos) / 0.38;
  const gaussArch = Math.exp(-dist * dist) * s.arch;

  // Flowing S-curve and multi-harmonic silk drift (incommensurate frequencies avoid visible loop)
  const driftA = Math.sin(u * Math.PI * 2.1 - t * 0.36 * s.speed + s.phase) * 0.036;
  const driftB = Math.sin(u * Math.PI * 3.4 + t * 0.27 * s.speed + s.phase * 1.4) * 0.018;
  const sWave = Math.sin((u - 0.12) * Math.PI * 2 + Math.sin(t * 0.18 + s.phase) * 0.45) * s.sCurve;

  const y = (linear + gaussArch + sWave + driftA + driftB) * h;

  // Envelope tapers gently near screen edges so ribbons enter and exit seamlessly
  const edgeFade = Math.pow(Math.sin(Math.PI * u), 0.7);
  const breath = 0.78 + 0.22 * Math.sin(u * Math.PI * 2.2 - t * 0.48 * s.speed + s.phase);
  const swell = Math.max(0.05, edgeFade * breath);
  const halfThick = s.thickness * h * swell;

  return { x: u * w, y, halfThick, swell };
}

export const AuroraRibbons = ({ className = "" }: { className?: string }) => {
  const auraRef = useRef<HTMLCanvasElement | null>(null);
  const silkRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const auraCanvas = auraRef.current;
    const silkCanvas = silkRef.current;
    if (!auraCanvas || !silkCanvas) return;

    const auraCtx = auraCanvas.getContext("2d", { alpha: true });
    const silkCtx = silkCanvas.getContext("2d", { alpha: true });
    if (!auraCtx || !silkCtx) return;

    const isStill = () =>
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.classList.contains("low-bandwidth");

    const isDark = () => document.documentElement.classList.contains("dark");

    let auraW = 1;
    let auraH = 1;
    let silkW = 1;
    let silkH = 1;
    let frame = 0;
    let running = false;
    let lastTs = 0;
    let elapsed = 0;
    let checkCounter = 0;

    const resize = () => {
      const rect = silkCanvas.getBoundingClientRect();
      const cssW = Math.max(1, rect.width);
      const cssH = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, cssW < 640 ? 1 : 1.35);

      silkW = Math.max(1, Math.floor(cssW * dpr));
      silkH = Math.max(1, Math.floor(cssH * dpr));
      silkCanvas.width = silkW;
      silkCanvas.height = silkH;

      auraW = Math.max(1, Math.floor(cssW * AURA_SCALE));
      auraH = Math.max(1, Math.floor(cssH * AURA_SCALE));
      auraCanvas.width = auraW;
      auraCanvas.height = auraH;
    };

    const drawRibbonSet = (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      t: number,
      mode: "aura" | "silk"
    ) => {
      ctx.clearRect(0, 0, w, h);
      const dark = isDark();
      const sheets = dark ? DARK_SHEETS : LIGHT_SHEETS;
      ctx.globalCompositeOperation = dark ? "screen" : "source-over";

      for (const s of sheets) {
        const pts: { x: number; y: number; halfThick: number; swell: number }[] = new Array(STEPS + 1);
        for (let i = 0; i <= STEPS; i++) {
          pts[i] = sampleSheet(s, i / STEPS, t, w, h);
        }

        // Traveling shimmer highlight sweeping left → right across each ribbon
        const shimmerPos = ((t * 0.085 * s.speed + s.phase / (Math.PI * 2)) % 1.35) - 0.175;

        const bodyGrad = ctx.createLinearGradient(0, 0, w, 0);
        const alphaMul = mode === "aura" ? 1.15 : 0.72;
        bodyGrad.addColorStop(0, rgba(s.stops[0], 0));
        bodyGrad.addColorStop(0.18, rgba(s.stops[0], s.opacity * alphaMul * 0.75));
        bodyGrad.addColorStop(
          Math.max(0.24, Math.min(0.68, shimmerPos * 0.5 + 0.3)),
          rgba(s.stops[1], s.opacity * alphaMul)
        );
        bodyGrad.addColorStop(
          Math.max(0.45, Math.min(0.86, shimmerPos * 0.4 + 0.52)),
          rgba(s.stops[2], s.opacity * alphaMul * 1.12)
        );
        bodyGrad.addColorStop(1, rgba(s.stops[3], 0));

        // 1. Filled silk band
        ctx.beginPath();
        const topEdge = (i: number) => pts[i].y - pts[i].halfThick * (mode === "aura" ? 1.25 : 0.88);
        const botEdge = (i: number) => pts[i].y + pts[i].halfThick * (mode === "aura" ? 1.25 : 0.62);

        ctx.moveTo(pts[0].x, topEdge(0));
        for (let i = 1; i <= STEPS; i++) {
          ctx.lineTo(pts[i].x, topEdge(i));
        }
        for (let i = STEPS; i >= 0; i--) {
          ctx.lineTo(pts[i].x, botEdge(i));
        }
        ctx.closePath();
        ctx.fillStyle = bodyGrad;
        ctx.fill();

        if (mode !== "silk" || !s.hasCrest) continue;

        // 2. Inner soft fold highlight sitting just beneath the upper crest
        const foldGrad = ctx.createLinearGradient(0, 0, w, 0);
        const peak = Math.max(0.2, Math.min(0.85, shimmerPos));
        foldGrad.addColorStop(0, rgba(s.crest, 0));
        foldGrad.addColorStop(Math.max(0.05, peak - 0.25), rgba(s.stops[2], s.crestOpacity * 0.14));
        foldGrad.addColorStop(peak, rgba(s.crest, s.crestOpacity * 0.42));
        foldGrad.addColorStop(Math.min(0.95, peak + 0.25), rgba(s.stops[1], s.crestOpacity * 0.14));
        foldGrad.addColorStop(1, rgba(s.stops[2], 0));

        ctx.beginPath();
        ctx.moveTo(pts[0].x, topEdge(0));
        for (let i = 1; i <= STEPS; i++) ctx.lineTo(pts[i].x, topEdge(i));
        for (let i = STEPS; i >= 0; i--) {
          ctx.lineTo(pts[i].x, topEdge(i) + pts[i].halfThick * 0.42);
        }
        ctx.closePath();
        ctx.fillStyle = foldGrad;
        ctx.fill();

        // 3. Crisp glowing ridge line (double stroke avoids expensive shadowBlur on mobile)
        const strokeCrest = (lineWidth: number, opacityFactor: number) => {
          const lineGrad = ctx.createLinearGradient(0, 0, w, 0);
          lineGrad.addColorStop(0, rgba(s.crest, 0));
          lineGrad.addColorStop(0.14, rgba(s.stops[1], s.crestOpacity * opacityFactor * 0.45));
          lineGrad.addColorStop(Math.max(0.18, peak - 0.16), rgba(s.stops[2], s.crestOpacity * opacityFactor * 0.72));
          lineGrad.addColorStop(peak, rgba([255, 240, 224], Math.min(1, s.crestOpacity * opacityFactor * 1.15)));
          lineGrad.addColorStop(Math.min(0.88, peak + 0.2), rgba(s.crest, s.crestOpacity * opacityFactor * 0.68));
          lineGrad.addColorStop(1, rgba(s.stops[2], 0));

          ctx.beginPath();
          ctx.moveTo(pts[0].x, topEdge(0));
          for (let i = 1; i <= STEPS; i++) {
            ctx.lineTo(pts[i].x, topEdge(i));
          }
          ctx.strokeStyle = lineGrad;
          ctx.lineWidth = lineWidth;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.stroke();
        };

        const baseStroke = Math.max(1.1, (h / 720) * 1.45);
        strokeCrest(baseStroke * 4.2, 0.22);
        strokeCrest(baseStroke * 1.1, 0.92);

        // 4. Secondary delicate lower edge filament on hero waves
        if (s.opacity >= 0.38) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, botEdge(0));
          for (let i = 1; i <= STEPS; i++) ctx.lineTo(pts[i].x, botEdge(i));
          const botGrad = ctx.createLinearGradient(0, 0, w, 0);
          botGrad.addColorStop(0, rgba(s.stops[1], 0));
          botGrad.addColorStop(0.35, rgba(s.stops[2], s.crestOpacity * 0.22));
          botGrad.addColorStop(0.7, rgba(s.crest, s.crestOpacity * 0.32));
          botGrad.addColorStop(1, rgba(s.stops[1], 0));
          ctx.strokeStyle = botGrad;
          ctx.lineWidth = baseStroke * 0.85;
          ctx.stroke();
        }
      }

      ctx.globalCompositeOperation = "source-over";
    };

    const paint = (t: number) => {
      drawRibbonSet(auraCtx, auraW, auraH, t, "aura");
      drawRibbonSet(silkCtx, silkW, silkH, t, "silk");
    };

    const loop = (ts: number) => {
      if (!running) return;
      checkCounter += 1;
      if (checkCounter % 30 === 0 && isStill()) {
        stop();
        return;
      }
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      elapsed += dt;
      paint(elapsed);
      frame = window.requestAnimationFrame(loop);
    };

    const start = () => {
      if (frame || isStill()) return;
      running = true;
      lastTs = 0;
      frame = window.requestAnimationFrame(loop);
    };

    const stop = () => {
      running = false;
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
      lastTs = 0;
    };

    const onVisibility = () => (document.hidden ? stop() : start());
    const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const onMotionPref = () => (isStill() ? stop() : start());

    resize();
    // Seed at t=1.6s so the static reduced-motion frame mirrors the reference image's balanced sweep
    elapsed = 1.6;
    paint(elapsed);
    start();

    const resizeObserver = new ResizeObserver(() => {
      resize();
      paint(elapsed);
    });
    resizeObserver.observe(silkCanvas);

    document.addEventListener("visibilitychange", onVisibility);
    motionQuery?.addEventListener?.("change", onMotionPref);

    const themeWatcher = new MutationObserver(() => {
      paint(elapsed);
      if (isStill()) stop();
      else start();
    });
    themeWatcher.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    return () => {
      stop();
      resizeObserver.disconnect();
      themeWatcher.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      motionQuery?.removeEventListener?.("change", onMotionPref);
    };
  }, []);

  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {/* Soft luminous ambient glow behind the silk folds */}
      <canvas
        ref={auraRef}
        className="absolute inset-0 h-full w-full opacity-95"
        style={{ filter: "blur(26px) saturate(1.22)" }}
      />
      {/* Crisp multi-layered silk sheets and glowing ridge filaments */}
      <canvas
        ref={silkRef}
        className="absolute inset-0 h-full w-full opacity-95"
        style={{ filter: "blur(0.6px)" }}
      />
    </div>
  );
};

export default AuroraRibbons;
