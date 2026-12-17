import { useEffect, useRef } from "react";

/**
 * The flowing light ribbons behind the landing page.
 *
 * Each ribbon is a horizontal band whose centre line is the sum of three sine waves of
 * different wavelengths. Summing waves that do not share a common period is what stops the
 * motion from looking like a loop: the crests never line up the same way twice, so the
 * ribbons read as drifting silk rather than as a GIF. Thickness is modulated along the
 * band as well, so each one narrows and swells instead of being a constant-width stripe.
 *
 * Two performance decisions worth keeping:
 *
 * 1. The canvas is rendered at a fraction of its display size and then blurred in CSS.
 *    The aurora is entirely soft-edged, so there is nothing for the extra resolution to
 *    buy, and at RENDER_SCALE the fill cost drops by roughly an order of magnitude. This
 *    matters — a lot of students open this page on low-end Android handsets.
 * 2. Blur happens once, on the element, via the compositor. Blurring per-path on the 2D
 *    context would redo a large convolution every frame.
 *
 * The loop never starts under `prefers-reduced-motion` or the app's low-bandwidth mode;
 * in those cases one static frame is painted so the page keeps its depth without moving.
 */

interface Ribbon {
  baseY: number;
  thickness: number;
  colour: [number, number, number];
  opacity: number;
  speed: number;
  amps: [number, number, number];
  freqs: [number, number, number];
  phases: [number, number, number];
}

const RENDER_SCALE = 0.32;

/** Sampled from the reference: deep crimson through to a warm gold, with a pink lift. */
const DARK_PALETTE: [number, number, number][] = [
  [150, 22, 44],
  [206, 48, 62],
  [232, 150, 62],
  [226, 104, 122],
  [120, 26, 52],
  [240, 186, 110],
];

/** Light mode needs the same shapes at a whisper — a bright aurora on white is a smear. */
const LIGHT_PALETTE: [number, number, number][] = [
  [196, 74, 92],
  [214, 120, 96],
  [232, 170, 120],
  [214, 130, 150],
  [182, 80, 100],
  [236, 196, 150],
];

export const AuroraRibbons = ({ className = "" }: { className?: string }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    // Read this on every check rather than once at mount. The low-bandwidth class is put
    // on <html> by a provider effect that can run after this one, so a value captured here
    // reported "animate" for a user who had explicitly asked the app not to.
    const still = () =>
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.classList.contains("low-bandwidth");

    let w = 0;
    let h = 0;
    let ribbons: Ribbon[] = [];
    let frame = 0;
    let running = true;
    let t = 0;

    const palette = () =>
      document.documentElement.classList.contains("dark") ? DARK_PALETTE : LIGHT_PALETTE;
    const globalAlpha = () =>
      document.documentElement.classList.contains("dark") ? 1 : 0.5;

    const build = () => {
      const colours = palette();
      ribbons = colours.map((colour, i) => {
        const n = colours.length;
        return {
          // Spread the bands down the field, then let the waves carry them well past it,
          // so the composition never settles into even stripes.
          baseY: h * (0.12 + (i / n) * 0.9),
          thickness: h * (0.1 + ((i * 37) % 11) / 90),
          colour,
          opacity: 0.34 + ((i * 53) % 7) / 15,
          speed: 0.00022 + ((i * 29) % 9) * 0.000055,
          amps: [h * 0.14, h * 0.07, h * 0.035],
          freqs: [1.1 + i * 0.17, 2.3 + i * 0.11, 4.1 + i * 0.23],
          phases: [i * 1.7, i * 0.9, i * 2.3],
        };
      });
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(1, Math.floor(rect.width * RENDER_SCALE));
      h = Math.max(1, Math.floor(rect.height * RENDER_SCALE));
      canvas.width = w;
      canvas.height = h;
      build();
    };

    const centre = (r: Ribbon, u: number, time: number) => {
      const [a1, a2, a3] = r.amps;
      const [f1, f2, f3] = r.freqs;
      const [p1, p2, p3] = r.phases;
      const s = time * r.speed;
      return (
        r.baseY +
        a1 * Math.sin(u * f1 * Math.PI * 2 + p1 + s * 1000) +
        a2 * Math.sin(u * f2 * Math.PI * 2 + p2 - s * 1600) +
        a3 * Math.sin(u * f3 * Math.PI * 2 + p3 + s * 2400)
      );
    };

    const paint = (time: number) => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      const alpha = globalAlpha();
      const STEPS = 26;

      for (const r of ribbons) {
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        const [cr, cg, cb] = r.colour;
        // Fade both ends so a ribbon enters and leaves the frame instead of being cut off
        // at the edge of the canvas.
        grad.addColorStop(0, `rgba(${cr},${cg},${cb},0)`);
        grad.addColorStop(0.22, `rgba(${cr},${cg},${cb},${(r.opacity * alpha).toFixed(3)})`);
        grad.addColorStop(0.6, `rgba(${cr},${cg},${cb},${(r.opacity * alpha * 0.85).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
        ctx.fillStyle = grad;

        const band = (scale: number) => {
          ctx.beginPath();
          for (let i = 0; i <= STEPS; i++) {
            const u = i / STEPS;
            const thick =
              r.thickness * scale * (0.35 + 0.65 * Math.abs(Math.sin(u * Math.PI * 1.3 + r.phases[0])));
            const y = centre(r, u, time) - thick / 2;
            if (i === 0) ctx.moveTo(u * w, y);
            else ctx.lineTo(u * w, y);
          }
          for (let i = STEPS; i >= 0; i--) {
            const u = i / STEPS;
            const thick =
              r.thickness * scale * (0.35 + 0.65 * Math.abs(Math.sin(u * Math.PI * 1.3 + r.phases[0])));
            ctx.lineTo(u * w, centre(r, u, time) + thick / 2);
          }
          ctx.closePath();
          ctx.fill();
        };

        band(1);

        // The filament: same path, a fifth of the width, lifted towards white so the
        // ribbon has a highlight instead of being uniformly lit.
        const core = ctx.createLinearGradient(0, 0, w, 0);
        const lift = (v: number) => Math.min(255, Math.round(v + (255 - v) * 0.42));
        const [lr, lg, lb] = [lift(cr), lift(cg), lift(cb)];
        core.addColorStop(0, `rgba(${lr},${lg},${lb},0)`);
        core.addColorStop(0.35, `rgba(${lr},${lg},${lb},${(r.opacity * alpha * 0.85).toFixed(3)})`);
        core.addColorStop(0.7, `rgba(${lr},${lg},${lb},${(r.opacity * alpha * 0.55).toFixed(3)})`);
        core.addColorStop(1, `rgba(${lr},${lg},${lb},0)`);
        ctx.fillStyle = core;
        band(0.2);
      }
      ctx.globalCompositeOperation = "source-over";
    };

    const loop = () => {
      if (!running) return;
      // Checked in the loop, not only at mount and on mutations: the low-bandwidth class
      // is applied by a provider effect that can land in the gap between start() and the
      // observer being attached, and a missed mutation there would leave the canvas
      // animating for exactly the users who asked it not to. Twice a second is enough to
      // stop promptly and costs nothing next to the fill.
      if (t % 30 === 0 && still()) {
        stop();
        return;
      }
      t += 1;
      paint(t);
      frame = window.requestAnimationFrame(loop);
    };

    const start = () => {
      if (frame || still()) return;
      running = true;
      frame = window.requestAnimationFrame(loop);
    };
    const stop = () => {
      running = false;
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const onMotionPref = () => (still() ? stop() : start());

    resize();
    paint(0);
    start();

    const observer = new ResizeObserver(() => {
      resize();
      paint(t);
    });
    observer.observe(canvas);
    document.addEventListener("visibilitychange", onVisibility);
    motionQuery?.addEventListener?.("change", onMotionPref);

    // The theme toggle only swaps a class, which fires no resize — rebuild so the ribbons
    // do not keep the other theme's palette.
    // The same class list carries both the theme and the low-bandwidth switch, so this
    // observer handles both: repaint in the new palette, and start or stop to match.
    const themeWatcher = new MutationObserver(() => {
      build();
      paint(t);
      if (still()) stop();
      else start();
    });
    themeWatcher.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    return () => {
      stop();
      observer.disconnect();
      themeWatcher.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      motionQuery?.removeEventListener?.("change", onMotionPref);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`pointer-events-none h-full w-full ${className}`}
      // Upscaling a low-resolution canvas is what produces the soft aurora edge; the blur
      // hides the sampling, and saturate compensates for what the blur washes out.
      style={{ filter: "blur(34px) saturate(1.3)" }}
    />
  );
};

export default AuroraRibbons;
