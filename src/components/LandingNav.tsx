import { Link } from "react-router-dom";
import { Phone, UserRound } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

interface LandingNavProps {
  crisisTel: string;
  crisisLinkText: string;
  crisisAriaLabel: string;
  onSignIn: () => void;
}

const LINKS: { label: string; href?: string; to?: string }[] = [
  { label: "Portals", href: "#portals" },
  { label: "Resources", href: "#resources" },
  { label: "Confidentiality", to: "/legal/privacy" },
  { label: "Support", href: "#support" },
];

const linkClass =
  "rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground dark:text-white/75 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

export const LandingNav = ({
  crisisTel,
  crisisLinkText,
  crisisAriaLabel,
  onSignIn,
}: LandingNavProps) => {
  return (
    <header className="sticky top-3 z-50 px-3 sm:top-4 sm:px-6">
      <nav
        aria-label="Primary"
        className="mx-auto flex max-w-6xl items-center gap-4 rounded-2xl border border-border/60 bg-card/75 px-3.5 py-2.5 shadow-[0_12px_40px_-16px_rgba(0,0,0,0.22)] backdrop-blur-2xl dark:border-white/[0.14] dark:bg-[#231216]/55 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_12px_40px_-16px_rgba(0,0,0,0.72)] sm:px-5"
      >
        <Link
          to="/"
          className="flex min-w-0 shrink items-center rounded-lg sm:shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          <Logo variant="full" size="md" />
        </Link>

        <div className="hidden min-w-0 flex-1 items-center justify-center gap-2 lg:flex">
          {LINKS.map((l) =>
            l.to ? (
              <Link key={l.label} to={l.to} className={linkClass}>
                {l.label}
              </Link>
            ) : (
              <a key={l.label} href={l.href} className={linkClass}>
                {l.label}
              </a>
            )
          )}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2 lg:ml-0">
          <div className="text-muted-foreground dark:text-white/70 [&_button]:h-9 [&_button]:w-9 [&_button]:rounded-full [&_button:hover]:bg-accent/50 dark:[&_button:hover]:bg-white/10 dark:[&_button:hover]:text-white">
            <ThemeToggle />
          </div>

          <a
            href={crisisTel}
            aria-label={crisisAriaLabel}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-full bg-gradient-to-r from-[#f0746e] via-[#ea565c] to-[#dc3d48] px-3.5 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(220,61,72,0.55)] transition-[transform,filter,box-shadow] duration-200 hover:-translate-y-px hover:brightness-110 hover:shadow-[0_10px_28px_-6px_rgba(220,61,72,0.65)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f28482] focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-4"
          >
            <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="hidden sm:inline">Emergency: {crisisLinkText}</span>
            <span className="sm:hidden">{crisisLinkText}</span>
          </a>

          <button
            type="button"
            onClick={onSignIn}
            aria-label="Go to sign in"
            className="hidden h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground dark:text-white/75 dark:hover:bg-white/10 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 sm:inline-flex"
          >
            <UserRound className="h-[18px] w-[18px]" />
          </button>
        </div>
      </nav>
    </header>
  );
};
