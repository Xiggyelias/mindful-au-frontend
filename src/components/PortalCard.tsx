import { cn } from "@/lib/utils";
import { LucideIcon } from "lucide-react";

interface PortalCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  color: "red" | "blue" | "purple";
  onClick: () => void;
  delay?: number;
}

export const PortalCard = ({
  title,
  description,
  icon: Icon,
  // Kept in the props so existing callers compile unchanged; the portals now share one
  // treatment, so nothing reads it. See the note below.
  color: _color,
  onClick,
  delay = 0,
}: PortalCardProps) => {
  /**
   * The four portals are peers: one door each, chosen by who you are, and any given person
   * only ever uses one of them. Tinting each a different hue (red / blue / blue / purple)
   * therefore carried no information — it made the set look like four unrelated products
   * and spent the brand colour on whichever card happened to come first.
   *
   * They now share one neutral treatment, and the AU red appears on hover and focus, where
   * it does mean something: "this is the one you are about to open". `color` stays in the
   * props so callers need not all change, but it no longer drives the palette.
   */

  return (
    <button
      onClick={onClick}
      className={cn(
        "group portal-card w-full text-left opacity-0 animate-slide-up border",
        "border-border/70 bg-card/40",
        "hover:border-primary/45 hover:bg-primary/[0.04]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
      )}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start gap-4">
        <div className="p-3 rounded-xl bg-muted text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary">
          <Icon className="h-6 w-6" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-display font-semibold text-lg text-foreground mb-1">
            {title}
          </h3>
          <p className="text-sm text-muted-foreground line-clamp-2">
            {description}
          </p>
        </div>
        <svg
          className="h-5 w-5 text-muted-foreground mt-1 transition-transform group-hover:translate-x-1"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 5l7 7-7 7"
          />
        </svg>
      </div>
    </button>
  );
};
