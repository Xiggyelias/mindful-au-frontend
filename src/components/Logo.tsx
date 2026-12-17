import auEmblemWhite from "@/assets/au-emblem-white.png";
import { cn } from "@/lib/utils";
import { resolveInstitutionName } from "@/lib/runtimeConfig";

const INSTITUTION_NAME = resolveInstitutionName();

interface LogoMarkProps {
  className?: string;
}

/** Official Africa University sunrise-and-acacia emblem on the AU maroon badge. */
export const LogoMark = ({ className }: LogoMarkProps) => (
  <span
    className={cn(
      "relative inline-flex shrink-0 items-center justify-center rounded-xl bg-gradient-primary p-[14%] shadow-[0_6px_18px_-6px_hsl(var(--primary)/0.65)] ring-1 ring-white/15",
      className
    )}
    aria-hidden
  >
    <img
      src={auEmblemWhite}
      alt=""
      className="block h-auto max-h-full w-full max-w-full object-contain"
      draggable={false}
    />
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
          <span className="truncate font-display text-sm font-bold tracking-tight text-foreground dark:text-white sm:whitespace-nowrap sm:text-[1.05rem]">
            AU COUNSELING
          </span>
          <span className="mt-1 hidden truncate text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground dark:text-white/60 sm:block sm:whitespace-nowrap">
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
