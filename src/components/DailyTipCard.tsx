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
      className={`overflow-hidden border border-border bg-card shadow-lg ${className ?? ""}`}
    >
      <CardHeader className="space-y-4 border-b border-border bg-muted/30 backdrop-blur-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <CardTitle className="flex items-center gap-2 text-lg text-foreground">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl tile-brand">
                <Leaf className="h-5 w-5" />
              </span>
              {title}
            </CardTitle>
            <p className="max-w-xl text-sm leading-6 text-muted-foreground">
              Small, supportive guidance for today. Wellness tips are short by design so they stay easy to use even on busy or low-bandwidth days.
            </p>
          </div>
          {tip?.category ? (
            <Badge className="whitespace-nowrap pill-neutral">
              {tip.category}
            </Badge>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-4 p-5">
        {isLoading ? (
          <div className="rounded-3xl border border-dashed border-border bg-muted/20 px-4 py-8 text-center text-sm text-muted-foreground">
            <Loader2 className="mx-auto mb-2 h-4 w-4 animate-spin" />
            Loading today&apos;s wellness tip...
          </div>
        ) : tip ? (
          <>
            <div className="rounded-[1.75rem] border border-border bg-background/60 p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-base font-semibold text-foreground">
                    {tip.title}
                  </p>
                  <p className="mt-3 text-sm leading-7 text-foreground">
                    {tip.content}
                  </p>
                </div>
                {tip.is_favorite ? (
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
                    <Heart className="h-4 w-4 fill-current" />
                  </span>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {tip.personalized ? (
                <Badge variant="outline" className="gap-1 pill-neutral">
                  <Sparkles className="h-3 w-3" />
                  Personalized for today
                </Badge>
              ) : null}
              {tip.mood ? (
                <Badge variant="outline" className="capitalize pill-neutral">
                  Mood: {tip.mood}
                </Badge>
              ) : null}
              {tip.served_for_date ? (
                <Badge variant="outline" className="border-border/70 bg-white/60 text-muted-foreground">
                  {tip.served_for_date}
                </Badge>
              ) : null}
            </div>
          </>
        ) : (
          <div className="rounded-3xl border border-dashed border-border bg-muted/20 px-4 py-8 text-sm text-muted-foreground">
            {error || "No active wellness tip is available right now."}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {onRefresh ? (
            <Button variant="outline" onClick={onRefresh} disabled={isLoading}>
              <RefreshCcw className="mr-2 h-4 w-4" />
              Refresh
            </Button>
          ) : null}
          {tip && onToggleFavorite ? (
            <Button
              variant={tip.is_favorite ? "secondary" : "outline"}
              onClick={onToggleFavorite}
              disabled={isSavingFavorite}
            >
              {isSavingFavorite ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Heart className={`mr-2 h-4 w-4 ${tip.is_favorite ? "fill-current" : ""}`} />
              )}
              {tip.is_favorite ? "Saved" : "Save tip"}
            </Button>
          ) : null}
          {actionLabel && onAction ? (
            <Button onClick={onAction}>{actionLabel}</Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
};
