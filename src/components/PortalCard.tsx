import type { MouseEvent } from "react";
import { cn } from "@/lib/utils";
import { ArrowRight, LucideIcon } from "lucide-react";

interface PortalCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  color: "red" | "blue" | "purple";
  onClick: () => void;
  delay?: number;
}

const EMBERS = [
  { top: "14%", dx: "22px", dy: "-18px", delay: "0ms", size: "3px" },
  { top: "26%", dx: "30px", dy: "-6px", delay: "60ms", size: "2px" },
  { top: "38%", dx: "26px", dy: "10px", delay: "120ms", size: "3.5px" },
  { top: "52%", dx: "34px", dy: "-12px", delay: "40ms", size: "2px" },
  { top: "64%", dx: "24px", dy: "16px", delay: "160ms", size: "2.5px" },
  { top: "78%", dx: "30px", dy: "4px", delay: "100ms", size: "3px" },
  { top: "88%", dx: "20px", dy: "-10px", delay: "200ms", size: "2px" },
];

export const PortalCard = ({
  title,
  description,
  icon: Icon,
  color: _color,
  onClick,
  delay = 0,
}: PortalCardProps) => {
  const handleMouseMove = (event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty("--my", `${event.clientY - rect.top}px`);
  };

  return (
    <div
      className="h-full opacity-0 animate-slide-up"
      style={{ animationDelay: `${delay}ms` }}
    >
      <button
        type="button"
        onClick={onClick}
        onMouseMove={handleMouseMove}
        className={cn(
          "group/card relative h-full w-full overflow-hidden rounded-2xl border p-4 text-left backdrop-blur-xl sm:p-5",
          "border-border/55 bg-card/85 shadow-[0_10px_28px_-20px_rgba(120,24,42,0.16)]",
          "dark:border-white/[0.16] dark:bg-[#241317]/40 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_20px_48px_-22px_rgba(0,0,0,0.7)]",
          "transition-[transform,border-color,background-color,box-shadow] duration-300 ease-out",
          "hover:-translate-y-1.5 hover:border-primary/40 hover:bg-card/95 dark:hover:border-[#f28482]/50 dark:hover:bg-[#33171d]/50 dark:hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_22px_50px_-18px_rgba(220,76,88,0.42)]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        )}
      >
        {/* Subtle cursor-tracking specular glass glow */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover/card:opacity-100"
          style={{
            background:
              "radial-gradient(240px circle at var(--mx, 50%) var(--my, 20%), rgba(246,162,148,0.16), transparent 68%)",
          }}
        />

        {/* Diagonal frosted glass gleam sweeping across on hover */}
        <span aria-hidden className="portal-sheen pointer-events-none absolute inset-0" />

        {/* Warm bottom blush emerging on hover */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 translate-y-4 bg-gradient-to-t from-primary/[0.08] via-[#e86a70]/[0.05] to-transparent opacity-0 transition-all duration-500 group-hover/card:translate-y-0 group-hover/card:opacity-100"
        />

        {/* Delicate trailing-edge embers on hover */}
        <span aria-hidden className="portal-embers pointer-events-none absolute inset-y-0 right-0 w-10">
          {EMBERS.map((e, i) => (
            <span
              key={i}
              className="portal-ember"
              style={
                {
                  top: e.top,
                  width: e.size,
                  height: e.size,
                  animationDelay: e.delay,
                  "--ember-dx": e.dx,
                  "--ember-dy": e.dy,
                } as React.CSSProperties
              }
            />
          ))}
        </span>

        <div className="relative flex h-full flex-col">
          <span className="mb-3.5 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-primary/20 bg-primary/[0.08] text-primary transition-all duration-300 group-hover/card:scale-105 group-hover/card:border-primary/40 dark:border-[#f28482]/35 dark:bg-[#d94854]/22 dark:text-[#f8a5a5] dark:shadow-[0_0_22px_-6px_rgba(232,96,104,0.65)] dark:group-hover/card:border-[#f6a5a0]/55 dark:group-hover/card:bg-[#e0525c]/30">
            <Icon className="h-5 w-5" strokeWidth={1.7} />
          </span>

          <h3 className="font-display text-[1.0625rem] font-semibold leading-snug tracking-tight text-foreground dark:text-white">
            {title}
          </h3>

          <p className="mt-1.5 pb-3.5 text-[13px] leading-relaxed text-muted-foreground dark:text-white/70">
            {description}
          </p>

          <span className="mt-auto inline-flex w-fit items-center gap-2 rounded-full border border-border/70 bg-background/70 px-3.5 py-1.5 text-xs font-medium text-foreground transition-all duration-300 group-hover/card:border-transparent group-hover/card:bg-gradient-to-r group-hover/card:from-[#c93748] group-hover/card:to-[#9b1b30] group-hover/card:text-white dark:border-white/20 dark:bg-white/[0.10] dark:text-white/95 dark:group-hover/card:from-[#f0746e] dark:group-hover/card:to-[#dc3d48] dark:group-hover/card:shadow-[0_0_22px_-4px_rgba(240,104,104,0.75)]">
            Enter
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover/card:translate-x-0.5" />
          </span>
        </div>
      </button>
    </div>
  );
};
