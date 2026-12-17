import { Link } from "react-router-dom";
import { Phone, UserRound } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { resolveInstitutionName } from "@/lib/runtimeConfig";

const INSTITUTION_NAME = resolveInstitutionName();

interface LandingNavProps {
  crisisTel: string;
  crisisLinkText: string;
  crisisAriaLabel: string;
  onSignIn: () => void;
}

/**
 * Every item goes somewhere that exists. A nav bar with a label for a page nobody built
 * teaches people within one click that the site is a mock-up, so "Resources" points at the
 * documents the footer already carries and "Confidentiality" at the privacy notice itself,
 * rather than at a section invented to justify the label.
 */
const LINKS: { label: string; href?: string; to?: string }[] = [
  { label: "Portals", href: "#portals" },
  { label: "Resources", href: "#resources" },
  { label: "Confidentiality", to: "/legal/privacy" },
  { label: "Support", href: "#support" },
];

const linkClass =
  "rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

export const LandingNav = ({
  crisisTel,
  crisisLinkText,
  crisisAriaLabel,
  onSignIn,
}: LandingNavProps) => {
  return (
    <header className="sticky top-3 z-50 px-3 sm:top-6 sm:px-6">
      <nav
        aria-label="Primary"
        className="mx-auto flex max-w-6xl items-center gap-3 rounded-2xl border border-border/60 bg-card/70 px-3 py-2.5 shadow-[0_8px_40px_-12px_rgba(0,0,0,0.6)] backdrop-blur-xl sm:px-5 sm:py-3"
      >
        {/* The landing wordmark is spelled out in full here rather than reusing the compact
            in-app Logo, which abbreviates to "AU" because it sits beside a page title. */}
        <Link to="/" className="flex min-w-0 shrink items-center gap-2.5 rounded-lg sm:gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary sm:h-10 sm:w-10 shadow-[0_0_22px_-6px_hsl(var(--primary)/0.9)]">
            <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 text-primary-foreground" stroke="currentColor" strokeWidth="1.6" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3.5 2.5 8.2 12 13l9.5-4.8L12 3.5Z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M5.5 10.4v4.3c0 .6.3 1.1.9 1.4 1.4.8 3.4 1.6 5.6 1.6s4.2-.8 5.6-1.6c.6-.3.9-.8.9-1.4v-4.3" />
            </svg>
          </span>
          <span className="flex min-w-0 flex-col leading-none">
            <span className="truncate font-display text-sm font-bold tracking-tight text-foreground sm:text-lg">
              AU COUNSELING
            </span>
            <span className="mt-1 hidden truncate text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground sm:block sm:text-[11px]">
              {INSTITUTION_NAME}
            </span>
          </span>
        </Link>

        <div className="hidden flex-1 items-center justify-center gap-1 lg:flex">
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

        <div className="ml-auto flex shrink-0 items-center gap-1.5 lg:ml-0 sm:gap-2">
          {/* The reference does not draw a theme switch, but the app has light and dark
              themes and dropping the control would strand anyone who prefers light. It sits
              with the other icon buttons so the right-hand cluster still reads as one group. */}
          <ThemeToggle />

          {/* The emergency number is the one thing here that someone might need in a hurry,
              so it stays reachable from the top of any scroll position. */}
          <a
            href={crisisTel}
            aria-label={crisisAriaLabel}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground shadow-[0_0_24px_-6px_hsl(var(--primary)/0.95)] transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-4"
          >
            <Phone className="h-4 w-4 shrink-0" aria-hidden />
            <span className="hidden sm:inline">Emergency: {crisisLinkText}</span>
            <span className="sm:hidden">{crisisLinkText}</span>
          </a>

          <button
            type="button"
            onClick={onSignIn}
            aria-label="Go to sign in"
            className="hidden h-10 w-10 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 sm:inline-flex"
          >
            <UserRound className="h-[18px] w-[18px]" />
          </button>
        </div>
      </nav>
    </header>
  );
};
