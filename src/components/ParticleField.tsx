import { useEffect, useRef } from "react";

/**
 * A slow drift of motes behind the landing hero.
 *
 * The brief for this page is a counselling service, so the motion has to read as calm
 * rather than as a product launch: nothing here moves faster than a dust mote in sunlight,
 * nothing flashes, and nothing competes with the four portal cards, which are the only
 * things on the page anyone came to click.
 *
 * It is drawn on one canvas rather than as DOM nodes because ~50 animated elements with
 * blur would thrash layout on the low-end Android hardware a lot of students use. The loop
 * also stops entirely when the tab is hidden, when the user has asked for reduced motion,
 * and in the app's own low-bandwidth mode — in those cases nothing is ever scheduled, so
 * the component costs one empty canvas element.
 */

interface Mote {
  x: number;
  y: number;
  radius: number;
  drift: number;
  speed: number;
  phase: number;
  opacity: number;
}

const MOTE_COUNT = 46;

export const ParticleField = ({ className = "" }: { className?: string }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const lowBandwidth = document.documentElement.classList.contains("low-bandwidth");
    if (reduced || lowBandwidth) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let motes: Mote[] = [];
    let frame = 0;
    let running = true;

    // Read the brand hue from the stylesheet rather than hardcoding it, so the motes follow
    // the theme and any future rebrand instead of quietly drifting out of step. The brand
    // red is deliberately dark (38% lightness), which is right for a button on white and
    // invisible as a speck on near-black — so keep the hue and move the lightness to suit
    // the background the motes are actually drifting over.
    const readBrand = () => {
      const raw = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim();
      const [h = "351", sat = "70%"] = raw.split(/\s+/);
      const dark = document.documentElement.classList.contains("dark");
      return `${h} ${sat} ${dark ? "68%" : "46%"}`;
    };
    let brand = readBrand();

    const seed = () => {
      motes = Array.from({ length: MOTE_COUNT }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 0.6 + Math.random() * 1.9,
        drift: (Math.random() - 0.5) * 0.14,
        speed: 0.08 + Math.random() * 0.22,
        phase: Math.random() * Math.PI * 2,
        opacity: 0.18 + Math.random() * 0.45,
      }));
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      brand = readBrand();
      seed();
    };

    const draw = () => {
      if (!running) return;
      ctx.clearRect(0, 0, width, height);

      for (const m of motes) {
        // Rise, with a slight sway, and wrap back to the bottom once off the top.
        m.y -= m.speed;
        m.phase += 0.0065;
        m.x += m.drift + Math.sin(m.phase) * 0.22;

        if (m.y < -8) {
          m.y = height + 8;
          m.x = Math.random() * width;
        }
        if (m.x < -8) m.x = width + 8;
        if (m.x > width + 8) m.x = -8;

        // Fade each mote in and out over its own cycle so the field never looks like a
        // fixed constellation of dots.
        const flicker = 0.55 + Math.sin(m.phase * 1.7) * 0.45;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
        ctx.fillStyle = `hsl(${brand} / ${(m.opacity * flicker).toFixed(3)})`;
        ctx.fill();
      }

      frame = window.requestAnimationFrame(draw);
    };

    const start = () => {
      if (frame) return;
      running = true;
      frame = window.requestAnimationFrame(draw);
    };
    const stop = () => {
      running = false;
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
    };

    const onVisibility = () => (document.hidden ? stop() : start());

    resize();
    start();

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    document.addEventListener("visibilitychange", onVisibility);

    // The theme toggle swaps a class on <html>, which fires no resize, so the motes would
    // keep the previous theme's lightness until the next layout change.
    const themeWatcher = new MutationObserver(() => {
      brand = readBrand();
    });
    themeWatcher.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    return () => {
      stop();
      observer.disconnect();
      themeWatcher.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className={`pointer-events-none ${className}`} />;
};

export default ParticleField;
