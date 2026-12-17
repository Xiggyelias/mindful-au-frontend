import {
  Heart,
  Leaf,
  Loader2,
  RefreshCcw,
  Sparkles,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DailyTip } from "@/lib/api";

interface DailyTipCardProps {
  tip: DailyTip | null;
  isLoading?: boolean;
  error?: string | null;
  title?: string;
  actionLabel?: string;
  onAction?: () => void;
  onRefresh?: () => void;
  onToggleFavorite?: () => void;
  isSavingFavorite?: boolean;
  className?: string;
}

export const DailyTipCard = ({
  tip,
  isLoading = false,
  error = null,
  title = "Daily Wellness Tip",
  actionLabel,
  onAction,
  onRefresh,
  onToggleFavorite,
  isSavingFavorite = false,
  className,
}: DailyTipCardProps) => {
  return (
    <Card
      className={`overflow-hidden border border-border bg-card shadow-sm ${className ?? ""}`}
    >
      <CardHeader className="p-4 sm:px-5 sm:py-3.5 border-b border-border bg-muted/25">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2.5 text-base font-semibold text-foreground">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl tile-brand">
              <Leaf className="h-4 w-4" />
            </span>
            <span>{title}</span>
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            {tip?.category ? (
              <Badge className="whitespace-nowrap pill-neutral font-medium">
                {tip.category}
              </Badge>
            ) : null}
            {tip?.served_for_date ? (
              <span className="text-xs text-muted-foreground tabular-nums">
                {tip.served_for_date}
              </span>
            ) : null}
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-4 sm:px-5 sm:py-4 space-y-3">
        {isLoading ? (
          <div className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-6 text-center text-sm text-muted-foreground">
            <Loader2 className="mx-auto mb-2 h-4 w-4 animate-spin" />
            Loading today&apos;s wellness tip...
          </div>
        ) : tip ? (
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="text-sm sm:text-base font-semibold text-foreground">
                {tip.title}
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {tip.content}
              </p>
              {(tip.personalized || tip.mood) && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                  {tip.personalized ? (
                    <Badge variant="outline" className="gap-1 pill-neutral text-[11px]">
                      <Sparkles className="h-3 w-3" />
                      Personalized
                    </Badge>
                  ) : null}
                  {tip.mood ? (
                    <Badge variant="outline" className="capitalize pill-neutral text-[11px]">
                      Mood: {tip.mood}
                    </Badge>
                  ) : null}
                </div>
              )}
            </div>

            {(onRefresh || (tip && onToggleFavorite) || (actionLabel && onAction)) && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onRefresh ? (
                  <Button variant="outline" size="sm" onClick={onRefresh} disabled={isLoading}>
                    <RefreshCcw className="mr-1.5 h-3.5 w-3.5" />
                    Refresh
                  </Button>
                ) : null}
                {tip && onToggleFavorite ? (
                  <Button
                    variant={tip.is_favorite ? "secondary" : "outline"}
                    size="sm"
                    onClick={onToggleFavorite}
                    disabled={isSavingFavorite}
                  >
                    {isSavingFavorite ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Heart className={`mr-1.5 h-3.5 w-3.5 ${tip.is_favorite ? "fill-current text-destructive" : ""}`} />
                    )}
                    {tip.is_favorite ? "Saved" : "Save tip"}
                  </Button>
                ) : null}
                {actionLabel && onAction ? (
                  <Button size="sm" onClick={onAction}>{actionLabel}</Button>
                ) : null}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-5 text-sm text-muted-foreground">
            {error || "No active wellness tip is available right now."}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
