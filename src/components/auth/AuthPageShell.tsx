import type { MouseEvent, ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Lock } from "lucide-react";
import { AuroraRibbons } from "@/components/AuroraRibbons";
import { ParticleField } from "@/components/ParticleField";
import { ThemeToggle } from "@/components/ThemeToggle";
import { resolveInstitutionName } from "@/lib/runtimeConfig";
import { cn } from "@/lib/utils";

const INSTITUTION_NAME = resolveInstitutionName();

export const authIconTileClass =
  "mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary shadow-[0_0_20px_-6px_hsl(var(--primary)/0.45)] dark:border-[#f28482]/35 dark:bg-[#d94854]/22 dark:text-[#f8a5a5] dark:shadow-[0_0_24px_-6px_rgba(232,96,104,0.65)]";

export const authWarningIconTileClass =
  "mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-warning-outline bg-warning-surface text-warning-on-surface shadow-[0_0_20px_-6px_hsl(var(--warning)/0.35)]";

export const authInfoIconTileClass =
  "mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-info-outline bg-info-surface text-info-on-surface shadow-[0_0_20px_-6px_hsl(var(--info)/0.35)]";

export const authInputClass =
  "h-11 rounded-xl border-border/80 bg-background/70 text-foreground placeholder:text-muted-foreground/70 focus-visible:border-primary/60 focus-visible:ring-primary/30 dark:border-white/[0.16] dark:bg-white/[0.06] dark:text-white dark:placeholder:text-white/40 dark:focus-visible:border-[#f28482]/60 dark:focus-visible:ring-[#f28482]/35";

export const authLabelClass =
  "text-xs font-medium uppercase tracking-[0.08em] text-foreground/85 dark:text-white/80";

export const authCtaClass =
  "h-11 w-full rounded-full border-0 bg-gradient-to-r from-[#f0746e] via-[#ea565c] to-[#dc3d48] px-5 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(220,61,72,0.55)] transition-[transform,filter,box-shadow] duration-200 hover:-translate-y-px hover:brightness-110 hover:shadow-[0_10px_28px_-6px_rgba(220,61,72,0.65)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f28482] focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-55 disabled:shadow-none disabled:hover:translate-y-0 disabled:hover:brightness-100";

export const authSecondaryBtnClass =
  "h-10 w-full rounded-full border border-border/70 bg-background/50 text-sm font-medium text-foreground transition-colors hover:bg-muted dark:border-white/20 dark:bg-white/[0.07] dark:text-white/90 dark:hover:bg-white/[0.12]";

export const authLinkClass =
  "inline-block -my-2 py-2 font-medium text-primary underline-offset-4 transition-colors hover:underline dark:text-[#f6a5a0] dark:hover:text-[#ffd2cc]";

export const authMutedLinkClass =
  "inline-block -my-2 py-2 font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline dark:text-white/75 dark:hover:text-white";

interface AuthGlassCardProps {
  children: ReactNode;
  className?: string;
}

export const AuthGlassCard = ({ children, className }: AuthGlassCardProps) => {
  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty("--my", `${event.clientY - rect.top}px`);
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      className={cn(
        "group/card relative w-full max-w-md overflow-hidden rounded-3xl border p-6 backdrop-blur-2xl sm:p-8",
        "border-border/60 bg-card/80 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.22)]",
        "dark:border-white/[0.16] dark:bg-[#241317]/48 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_26px_60px_-24px_rgba(0,0,0,0.78)]",
        "opacity-0 animate-slide-up",
        className
      )}
    >
      {/* Subtle cursor-tracking specular glass sheen */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover/card:opacity-100"
        style={{
          background:
            "radial-gradient(280px circle at var(--mx, 50%) var(--my, 18%), rgba(246,162,148,0.12), transparent 68%)",
        }}
      />
      <div className="relative">{children}</div>
    </div>
  );
};

interface AuthPageShellProps {
  children: ReactNode;
  backTo?: string;
  backLabel?: string;
  onBack?: () => void;
  headerAction?: ReactNode;
  headerMaxWidthClass?: string;
  badgeText?: string;
  legalRole?: string;
  showHeader?: boolean;
  showFooter?: boolean;
}

export const AuthPageShell = ({
  children,
  backTo = "/",
  backLabel = "Back",
  onBack,
  headerAction,
  headerMaxWidthClass = "max-w-5xl",
  badgeText,
  legalRole,
  showHeader = true,
  showFooter = true,
}: AuthPageShellProps) => {
  const navigate = useNavigate();

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-background dark:bg-[#0e0508]">
      {/* Burgundy-obsidian atmospheric backdrop matching the landing page */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          className="absolute inset-0 hidden dark:block"
          style={{
            background:
              "radial-gradient(ellipse 68% 58% at 86% 18%, rgba(102, 22, 38, 0.72) 0%, rgba(56, 12, 22, 0.28) 45%, transparent 76%), radial-gradient(ellipse 58% 50% at 14% 72%, rgba(88, 22, 36, 0.56) 0%, transparent 72%), linear-gradient(155deg, #0d0508 0%, #15070c 52%, #1d0910 100%)",
          }}
        />

        <AuroraRibbons />

        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 52% 40% at 50% 48%, hsl(var(--background) / 0.34) 0%, hsl(var(--background) / 0.1) 62%, transparent 100%)",
          }}
        />

        <div
          className="absolute inset-0 opacity-[0.025]"
          style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
          }}
        />
      </div>

      <div className="relative z-10 flex min-h-[100dvh] flex-col">
        {showHeader && (
          <header className="sticky top-3 z-50 px-3 sm:top-5 sm:px-6">
            <nav
              aria-label="Auth navigation"
              className={cn(
                "mx-auto flex items-center gap-3 rounded-2xl border border-border/60 bg-card/75 px-3.5 py-2.5 shadow-[0_12px_40px_-16px_rgba(0,0,0,0.22)] backdrop-blur-2xl dark:border-white/[0.14] dark:bg-[#231216]/55 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_12px_40px_-16px_rgba(0,0,0,0.72)] sm:px-5",
                headerMaxWidthClass
              )}
            >
              <Link
                to="/"
                className="flex min-w-0 shrink items-center gap-2.5 rounded-lg sm:gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
              >
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#e04856] to-[#9b1b30] shadow-[0_0_24px_-6px_rgba(232,84,96,0.85)] sm:h-10 sm:w-10">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    className="h-5 w-5 text-white"
                    stroke="currentColor"
                    strokeWidth="1.65"
                    aria-hidden
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 3.5 2.5 8.2 12 13l9.5-4.8L12 3.5Z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M5.5 10.4v4.3c0 .6.3 1.1.9 1.4 1.4.8 3.4 1.6 5.6 1.6s4.2-.8 5.6-1.6c.6-.3.9-.8.9-1.4v-4.3"
                    />
                  </svg>
                </span>
                <span className="flex min-w-0 flex-col leading-none">
                  <span className="truncate font-display text-sm font-bold tracking-tight text-foreground dark:text-white sm:text-[1.05rem]">
                    AU COUNSELING
                  </span>
                  <span className="mt-1 hidden truncate text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground dark:text-white/60 sm:block">
                    {INSTITUTION_NAME}
                  </span>
                </span>
              </Link>

              <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
                <div className="text-muted-foreground dark:text-white/70 [&_button]:h-9 [&_button]:w-9 [&_button]:rounded-full [&_button:hover]:bg-accent/50 dark:[&_button:hover]:bg-white/10 dark:[&_button:hover]:text-white">
                  <ThemeToggle />
                </div>

                {headerAction ?? (
                  <button
                    type="button"
                    onClick={() => (onBack ? onBack() : navigate(backTo))}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-border/70 bg-background/50 px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-muted dark:border-white/20 dark:bg-white/[0.08] dark:text-white/90 dark:hover:bg-white/[0.14] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span>{backLabel}</span>
                  </button>
                )}
              </div>
            </nav>
          </header>
        )}

        <main className="relative flex flex-1 flex-col items-center justify-center px-4 py-8 sm:py-10">
          <ParticleField className="absolute left-1/2 top-1/2 h-[380px] w-full max-w-2xl -translate-x-1/2 -translate-y-1/2 opacity-55" />

          {badgeText && (
            <div className="relative z-10 mb-5">
              <span className="landing-badge-breathe inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-xs font-medium text-foreground opacity-0 animate-fade-in backdrop-blur-md dark:border-[#f28482]/40 dark:bg-[#a62d3c]/25 dark:text-white/95 dark:shadow-[0_0_24px_-6px_rgba(236,92,102,0.6)]">
                <Lock className="h-3 w-3 opacity-85" aria-hidden />
                {badgeText}
              </span>
            </div>
          )}

          <div className="relative z-10 flex w-full justify-center">{children}</div>
        </main>

        {showFooter && (
          <footer className="px-4 pb-6 pt-1 text-center">
            <nav
              className="mb-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs"
              aria-label="Legal"
            >
              {[
                { to: "/legal/terms", label: "Terms of Use" },
                { to: "/legal/privacy", label: "Privacy Notice" },
                { to: "/legal/consent", label: "Informed Consent" },
                { to: "/legal/ai", label: "AI & Automated Processing" },
              ].map((item, index) => (
                <span key={item.to} className="flex items-center gap-3">
                  {index > 0 && (
                    <span aria-hidden className="text-muted-foreground/40 dark:text-white/30">
                      ·
                    </span>
                  )}
                  <Link
                    to={legalRole ? `${item.to}?role=${legalRole}` : item.to}
                    className="text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline dark:text-white/65 dark:hover:text-white"
                  >
                    {item.label}
                  </Link>
                </span>
              ))}
            </nav>
            <p className="text-xs text-muted-foreground dark:text-white/60">
              © {new Date().getFullYear()} {INSTITUTION_NAME}. All rights reserved.
            </p>
          </footer>
        )}
      </div>
    </div>
  );
};
