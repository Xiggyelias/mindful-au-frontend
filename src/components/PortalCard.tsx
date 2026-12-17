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

/** Motes that scatter off the card's edge on hover. Fixed offsets, so the effect is
 *  identical on every render and on every machine — a random scatter per mount made the
 *  four cards look like four different components. */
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
  // Kept in the props so existing callers compile unchanged; the portals share one
  // treatment, so nothing reads it. See the note below.
  color: _color,
  onClick,
  delay = 0,
}: PortalCardProps) => {
  /**
   * The four portals are peers: one door each, chosen by who you are, and any given person
   * only ever uses one of them. Tinting each a different hue carried no information — it
   * made the set look like four unrelated products and spent the brand colour on whichever
   * card happened to come first. They share one treatment, and the AU red appears on hover
   * and focus, where it does mean "this is the one you are about to open".
   *
   * The layout is vertical because the old one was not: icon, text and arrow sat in a
   * single row, so at four-across each card gave its text barely half its width. Every
   * title wrapped to three lines, every description was clipped mid-word ("Students and
   * sta..."), and the arrow collided with the heading. Stacking them gives the copy the
   * full card width, and the arrow its own row at the foot where nothing can run into it.
   */

  return (
    // The entrance animation and the hover lift are on two different elements on purpose.
    // slide-up runs with fill-mode: forwards, so its final transform keeps winning over any
    // transform the button sets on hover — the card would change colour but never actually
    // rise. The wrapper owns the entrance, the button owns the hover.
    <div
      className="h-full opacity-0 animate-slide-up"
      style={{ animationDelay: `${delay}ms` }}
    >
    <button
      onClick={onClick}
      className={cn(
        "group/card relative h-full w-full overflow-hidden rounded-2xl border text-left",
        "border-border/60 bg-card/80 p-5 backdrop-blur-2xl sm:p-6",
        "transition-[transform,border-color,background-color,box-shadow] duration-300 ease-out",
        "hover:-translate-y-1.5 hover:border-primary/50 hover:bg-primary/[0.04] hover:shadow-lg",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      )}
    >
      {/* A brand wash that rises from the foot of the card on hover. Kept under 6% so it
          reads as warmth rather than as a second background colour. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 translate-y-4 bg-gradient-to-t from-primary/[0.07] to-transparent opacity-0 transition-all duration-500 group-hover/card:translate-y-0 group-hover/card:opacity-100"
      />

      {/* Disintegration: the trailing edge sheds a few motes as the card lifts. */}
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
        <span className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary shadow-[0_0_18px_-6px_hsl(var(--primary)/0.55)] transition-all duration-300 group-hover/card:border-primary/45 group-hover/card:bg-primary/15 group-hover/card:shadow-[0_0_26px_-6px_hsl(var(--primary)/0.75)]">
          <Icon className="h-6 w-6" />
        </span>

        <h3 className="font-display text-lg font-semibold leading-snug text-foreground">
          {title}
        </h3>

        {/* No line-clamp. These sentences are short enough to show in full, and a portal
            whose description stops at "System admini..." tells a first-time visitor
            nothing about whether it is the door they want. */}
        <p className="mt-2 pb-5 text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>

        {/* mt-auto pins this to the foot, so the four cards' action rows line up even
            though their descriptions differ in length. */}
        <span className="mt-auto inline-flex w-fit items-center gap-2 rounded-full border border-border/70 bg-background/40 px-3.5 py-1.5 pt-1.5 text-sm font-medium text-foreground transition-colors duration-300 group-hover/card:border-primary/50 group-hover/card:bg-primary group-hover/card:text-primary-foreground">
          Enter
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover/card:translate-x-0.5" />
        </span>
      </div>
    </button>
    </div>
  );
};
