import { cn } from "@/lib/utils";
import { resolveInstitutionName } from "@/lib/runtimeConfig";

const INSTITUTION_NAME = resolveInstitutionName();

interface LogoMarkProps {
  className?: string;
}

/** Canonical Africa University counseling icon mark — matches favicon.svg and pwa-icon.svg. */
export const LogoMark = ({ className }: LogoMarkProps) => (
  <span
    className={cn(
      "relative inline-flex shrink-0 items-center justify-center rounded-xl bg-gradient-primary p-[20%] shadow-[0_6px_18px_-6px_hsl(var(--primary)/0.65)] ring-1 ring-white/15",
      className
    )}
    aria-hidden
  >
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="h-full w-full text-primary-foreground"
      stroke="currentColor"
      strokeWidth="1.75"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4.26 10.147a60.438 60.438 0 0 0-.491 6.347A48.62 48.62 0 0 1 12 20.904a48.62 48.62 0 0 1 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.636 50.636 0 0 0-2.658-.813A59.906 59.906 0 0 1 12 3.493a59.903 59.903 0 0 1 10.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.717 50.717 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342M6.75 15a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm0 0v-3.675A55.378 55.378 0 0 1 12 8.443m-7.007 11.55A5.981 5.981 0 0 0 6.75 15.75v-1.5"
      />
    </svg>
  </span>
);

interface LogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  variant?: "compact" | "full";
}

export const Logo = ({ className, size = "md", variant = "compact" }: LogoProps) => {
  const sizes = {
    sm: "h-9 w-9",
    md: "h-10 w-10",
    lg: "h-12 w-12",
  };

  if (variant === "full") {
    return (
      <div className={cn("flex min-w-0 items-center gap-2.5 sm:gap-3", className)}>
        <LogoMark className={sizes[size]} />
        <span className="flex min-w-0 flex-col leading-none">
          <span className="truncate font-display text-sm font-bold tracking-tight text-foreground dark:text-white sm:text-[1.05rem]">
            AU COUNSELING
          </span>
          <span className="mt-1 hidden truncate text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground dark:text-white/60 sm:block">
            {INSTITUTION_NAME}
          </span>
        </span>
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark className={sizes[size]} />
      <div className="flex flex-col leading-none">
        <span className="font-display text-sm font-bold tracking-tight text-foreground sm:text-base">
          {size === "lg" ? INSTITUTION_NAME : "AU"}
        </span>
        <span className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          Counseling
        </span>
      </div>
    </div>
  );
};
