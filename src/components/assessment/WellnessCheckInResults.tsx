import { AlertCircle, Calendar, CheckCircle, CloudSun, Heart, HeartHandshake, LayoutDashboard, LifeBuoy, RotateCcw, Smile, TrendingUp, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type CheckInResult = {
  id: number;
  total_score: number;
  risk_level: string;
  category_scores: Record<string, number>;
  ai_recommendations: {
    primary: string;
    actions: string[];
    category_alerts?: Record<string, string>;
    counselor_summary?: string;
    focus_areas?: string[];
    risk_flags?: string[];
    assessment_mode?: string;
  };
  created_at: string;
};

const RISK_STYLES: Record<string, { label: string; icon: LucideIcon; ring: string; bg: string }> = {
  low: { label: "You're doing okay", icon: Smile, ring: "text-success", bg: "from-success-surface to-card border-success-outline" },
  medium: { label: "Some bumps — that's normal", icon: CloudSun, ring: "text-warning", bg: "from-warning-surface to-card border-warning-outline" },
  high: { label: "A lot on your plate", icon: HeartHandshake, ring: "text-warning", bg: "from-warning-surface to-card border-warning-outline" },
  critical: { label: "You deserve support now", icon: LifeBuoy, ring: "text-destructive", bg: "from-destructive-surface to-card border-destructive-outline" },
};

function riskStyle(level: string) {
  return RISK_STYLES[level] ?? RISK_STYLES.medium;
}

export function WellnessCheckInResults({
  result,
  history,
  trends,
  isHistoryLoading,
  onDashboard,
  onWellness,
  onAppointments,
  onRetake,
}: {
  result: CheckInResult;
  history: CheckInResult[];
  trends: { date: string; score: number; risk_level: string }[];
  isHistoryLoading: boolean;
  onDashboard: () => void;
  onWellness: () => void;
  onAppointments: () => void;
  onRetake?: () => void;
}) {
  const style = riskStyle(result.risk_level);
  const trendPoints = trends.slice(-7);

  return (
    <div className="mx-auto max-w-lg space-y-6 animate-fade-in">
      <div
        className={cn(
          "overflow-hidden rounded-[2rem] border bg-gradient-to-b p-6 shadow-lg sm:p-8",
          style.bg
        )}
      >
        <div className="text-center">
          <span className={cn("mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-card shadow-sm", style.ring)} aria-hidden>
            <style.icon className="h-8 w-8" />
          </span>
          <h2 className="mt-4 font-sans text-2xl font-bold text-foreground">Thanks for checking in</h2>
          <p className="mt-2 text-muted-foreground">{style.label}</p>
        </div>

        <div className="mt-8 rounded-2xl border border-border bg-card p-5 text-center shadow-sm">
          <p className="text-sm font-medium text-muted-foreground">Your snapshot</p>
          <p className={cn("mt-1 text-4xl font-bold tabular-nums", style.ring)}>{result.total_score}%</p>
          <p className="mt-1 text-sm capitalize text-muted-foreground">{result.risk_level} concern level</p>
        </div>

        <div className="mt-6 space-y-3">
          <p className="text-sm font-semibold text-foreground">What stood out</p>
          {Object.entries(result.category_scores).map(([category, score]) => {
            const pct = Math.min(100, Math.max(0, Number(score) || 0));
            return (
              <div key={category} className="rounded-xl bg-muted/50 px-3 py-2.5">
                <div className="mb-1.5 flex justify-between text-sm">
                  <span className="capitalize text-muted-foreground">{category.replace(/_/g, " ")}</span>
                  <span className="font-semibold text-foreground">{score}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-info to-muted transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 space-y-3 rounded-2xl border border-border/60 bg-muted/40 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Heart className="h-4 w-4 text-destructive" />
            For you right now
          </p>
          {result.ai_recommendations.primary && (
            <p className="text-sm leading-relaxed text-muted-foreground">{result.ai_recommendations.primary}</p>
          )}
          <ul className="space-y-2">
            {(result.ai_recommendations.actions ?? []).map((action, index) => (
              <li key={index} className="flex items-start gap-2 text-sm text-muted-foreground">
                <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>{action}</span>
              </li>
            ))}
          </ul>
        </div>

        {result.ai_recommendations.risk_flags && result.ai_recommendations.risk_flags.length > 0 && (
          <div className="mt-4 rounded-2xl border border-destructive-outline bg-destructive/90 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-destructive">
              <AlertCircle className="h-4 w-4" />
              Worth a closer look
            </p>
            <ul className="mt-2 space-y-1 text-sm text-destructive/90">
              {result.ai_recommendations.risk_flags.map((flag) => (
                <li key={flag}>• {flag}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-8 flex flex-col gap-3">
          <Button
            type="button"
            onClick={onDashboard}
            className="h-14 rounded-2xl bg-gradient-to-r from-info to-muted text-base font-semibold"
          >
            <LayoutDashboard className="mr-2 h-5 w-5" />
            Go to dashboard
          </Button>
          {onRetake && (
            <Button
              type="button"
              variant="secondary"
              onClick={onRetake}
              className="h-12 rounded-2xl font-medium"
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Take another check-in / Switch mode
            </Button>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Button type="button" variant="outline" onClick={onWellness} className="h-12 rounded-2xl">
              Wellness
            </Button>
            <Button type="button" variant="outline" onClick={onAppointments} className="h-12 rounded-2xl">
              <Calendar className="mr-1 h-4 w-4" />
              Book support
            </Button>
          </div>
        </div>
      </div>

      {history.length > 0 && (
        <div className="rounded-[1.75rem] border border-border/60 bg-card/90 p-5 shadow-sm">
          <p className="flex items-center gap-2 font-semibold text-foreground">
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
            Your past check-ins
          </p>
          {isHistoryLoading ? (
            <p className="mt-3 text-sm text-muted-foreground">Loading…</p>
          ) : (
            <div className="mt-3 space-y-2">
              {history.slice(0, 5).map((item) => {
                const rs = riskStyle(item.risk_level);
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl bg-secondary/30 px-3 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {new Date(item.created_at).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        })}
                      </p>
                      <p className="text-xs text-muted-foreground">{rs.label}</p>
                    </div>
                    <span className={cn("text-sm font-bold", rs.ring)}>{item.total_score}%</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {trendPoints.length > 0 && (
        <div className="rounded-[1.75rem] border border-border/60 bg-card/90 p-5 shadow-sm">
          <p className="font-semibold text-foreground">Recent trend</p>
          <div className="mt-3 space-y-2">
            {trendPoints.map((trend) => (
              <div key={trend.date} className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">
                  {new Date(trend.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                </span>
                <span className={cn("font-semibold", riskStyle(trend.risk_level).ring)}>{trend.score}%</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
