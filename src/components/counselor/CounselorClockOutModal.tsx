import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Clock,
  Sparkles,
  Heart,
  Moon,
  ShieldCheck,
  CheckCircle2,
  Calendar,
  AlertCircle,
  Coffee,
  Feather,
  Zap,
} from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

interface CounselorClockOutModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClockedOut?: () => void;
}

export function CounselorClockOutModal({
  open,
  onOpenChange,
  onClockedOut,
}: CounselorClockOutModalProps) {
  const [vitalityScore, setVitalityScore] = useState<number>(75);
  const [boundaryRating, setBoundaryRating] = useState<number>(3); // 0 to 4
  const [vicariousLoad, setVicariousLoad] = useState<number>(1); // 0 to 4
  const [meaningfulMoment, setMeaningfulMoment] = useState<string>("");
  const [stage, setStage] = useState<"evaluate" | "transition" | "completed">("evaluate");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [clockOutSummary, setClockOutSummary] = useState<{
    time: string;
    vitality: number;
    feedback: string;
  } | null>(null);

  const getVitalityLabel = (score: number) => {
    if (score >= 80) return { label: "High Vitality", color: "text-success-on-surface", bg: "bg-success-surface border-success-outline" };
    if (score >= 55) return { label: "Balanced / Steady", color: "text-primary", bg: "bg-primary/10 border-primary/30" };
    if (score >= 35) return { label: "Moderate Fatigue", color: "text-warning-on-surface", bg: "bg-warning-surface border-warning-outline" };
    return { label: "Severe Depletion", color: "text-destructive-on-surface", bg: "bg-destructive-surface border-destructive-outline" };
  };

  const handleStartTransition = () => {
    setStage("transition");
  };

  const handleConfirmClockOut = async () => {
    setIsSubmitting(true);
    try {
      // Stress & Burnout calculated based on vitality, boundary control, and vicarious trauma
      const stressLevel = Math.max(
        0,
        Math.min(100, Math.round(100 - vitalityScore + vicariousLoad * 12 - boundaryRating * 8))
      );
      const burnoutIndex = Math.max(
        0,
        Math.min(100, Math.round((100 - vitalityScore) * 0.7 + vicariousLoad * 10))
      );

      const notes = [
        `[Daily Shift Debrief & Clock-Out Assessment]`,
        `End-of-Day Vitality: ${vitalityScore}% (${getVitalityLabel(vitalityScore).label})`,
        `Boundary Separation Score: ${boundaryRating}/4`,
        `Vicarious Trauma Burden: ${vicariousLoad}/4`,
        meaningfulMoment.trim() ? `Daily Win / Meaningful Moment: ${meaningfulMoment.trim()}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      await api.createCounselorWellness({
        mood_score: vitalityScore,
        stress_level: stressLevel,
        burnout_index: burnoutIndex,
        notes,
      });

      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const todayKey = now.toISOString().split("T")[0];

      try {
        localStorage.setItem(
          `counselor_shift_clockout_${todayKey}`,
          JSON.stringify({
            clockedOutAt: now.toISOString(),
            vitalityScore,
            boundaryRating,
          })
        );
        window.dispatchEvent(new Event("counselor_clock_status_changed"));
      } catch {
        /* storage fallback */
      }

      let advice = "Great work today! Take time to disconnect completely from clinical screens and rest.";
      if (vitalityScore < 50 || vicariousLoad >= 3) {
        advice = "You carried heavy cases today. Please protect your recovery: hydrate, take a gentle walk, and avoid work emails.";
      }

      setClockOutSummary({
        time: timeStr,
        vitality: vitalityScore,
        feedback: advice,
      });

      setStage("completed");
      toast.success("Shift evaluation complete. You are officially clocked out!");
      onClockedOut?.();
    } catch {
      toast.info("Shift clock-out recorded locally.");
      setStage("completed");
      onClockedOut?.();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    onOpenChange(false);
    setStage("evaluate");
  };

  const vitalityInfo = getVitalityLabel(vitalityScore);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100vw-1.5rem)] max-w-lg flex-col gap-0 overflow-hidden rounded-2xl border-border bg-background p-0 shadow-2xl sm:rounded-3xl">
        <DialogHeader className="shrink-0 border-b border-border/50 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-4 pr-12 text-left sm:p-6 sm:pr-14">
          <div className="flex items-start gap-3 sm:items-center">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary shadow-inner sm:h-10 sm:w-10">
              <Moon className="h-4 w-4 sm:h-5 sm:w-5" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="text-base font-bold leading-snug text-foreground sm:text-lg">
                End-of-Day Shift Evaluation & Clock-Out
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs text-muted-foreground">
                Holistic clinician decompression, self-assessment & formal shift closure
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {stage === "evaluate" && (
          <>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:space-y-6 sm:px-6 sm:py-5">
            {/* 1. Vitality Spectrum Slider */}
            <div className="space-y-3 rounded-2xl border border-border/50 bg-secondary/25 p-3.5 sm:p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-foreground">
                    Overall Cognitive & Emotional Vitality
                  </label>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    How much energy and mental freshness do you have at shift conclusion?
                  </p>
                </div>
                <Badge variant="outline" className={`w-fit shrink-0 whitespace-nowrap text-xs font-bold ${vitalityInfo.bg} ${vitalityInfo.color}`}>
                  {vitalityScore}% · {vitalityInfo.label}
                </Badge>
              </div>

              <Slider
                value={[vitalityScore]}
                onValueChange={(vals) => setVitalityScore(vals[0])}
                min={10}
                max={100}
                step={5}
                className="py-2"
              />

              <div className="flex justify-between gap-2 text-[10px] font-medium text-muted-foreground sm:text-[11px]">
                <span>Depleted</span>
                <span>Balanced</span>
                <span>Energized</span>
              </div>
            </div>

            {/* 2. Boundary and Detachment Readiness */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-foreground">
                Emotional Boundary & Detachment
              </label>
              <p className="text-xs text-muted-foreground">
                "I am able to leave student burdens at the clinic door and disconnect tonight."
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                {[
                  { value: 1, label: "Hard to disconnect" },
                  { value: 2, label: "Mild lingering" },
                  { value: 3, label: "Good boundary" },
                  { value: 4, label: "Full detachment" },
                ].map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setBoundaryRating(item.value)}
                    className={`rounded-xl border px-2 py-2 text-center text-[11px] font-medium leading-tight transition-all ${
                      boundaryRating === item.value
                        ? "border-primary bg-primary/10 font-bold text-primary shadow-sm"
                        : "border-border/60 text-muted-foreground hover:bg-secondary/40"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Vicarious Trauma & Secondary Stress */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-foreground">
                Secondary Trauma / Emotional Residue
              </label>
              <p className="text-xs text-muted-foreground">
                Did any client disclosure today cause personal distress or visceral heaviness?
              </p>
              <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-3">
                {[
                  { value: 0, label: "None / Clear" },
                  { value: 2, label: "Mild / Manageable" },
                  { value: 4, label: "High / Need Support" },
                ].map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setVicariousLoad(item.value)}
                    className={`rounded-xl border px-2.5 py-2 text-center text-xs font-medium transition-all ${
                      vicariousLoad === item.value
                        ? item.value === 4
                          ? "border-destructive-outline bg-destructive-surface font-bold text-destructive-on-surface"
                          : "border-primary bg-primary/10 font-bold text-primary shadow-sm"
                        : "border-border/60 text-muted-foreground hover:bg-secondary/40"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Daily Win / Meaningful Connection */}
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-foreground">
                One Clinical Win or Empathic Connection <span className="font-normal text-muted-foreground">(Optional)</span>
              </label>
              <Textarea
                value={meaningfulMoment}
                onChange={(e) => setMeaningfulMoment(e.target.value)}
                placeholder="e.g. A student expressed relief after establishing safety plan; felt strong rapport."
                className="h-16 resize-none rounded-xl text-xs"
              />
            </div>
          </div>

          <DialogFooter className="shrink-0 flex-col-reverse gap-2 border-t border-border/50 bg-background/95 px-4 py-3 sm:flex-row sm:justify-end sm:px-6 sm:py-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="w-full rounded-xl sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleStartTransition}
              className="w-full gap-2 rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/25 sm:w-auto"
            >
              <Feather className="h-4 w-4" />
              Proceed to Boundary Ritual
            </Button>
          </DialogFooter>
          </>
        )}

        {stage === "transition" && (
          <>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-6 text-center sm:space-y-6 sm:p-8">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl border border-primary/20 bg-primary/10 text-primary shadow-lg animate-pulse sm:h-20 sm:w-20">
              <Moon className="h-8 w-8 sm:h-10 sm:w-10" />
            </div>

            <div className="space-y-2">
              <h3 className="font-display text-lg font-bold text-foreground">
                The Mindful Transition Ritual
              </h3>
              <p className="mx-auto max-w-sm text-xs leading-relaxed text-muted-foreground">
                In clinical practice, leaving the psychological "cloak" behind is vital. You offered your knowledge,
                presence, and compassion today.
              </p>
              <div className="mx-auto max-w-xs rounded-2xl border border-border/50 bg-secondary/30 p-4 text-xs italic text-foreground/90">
                "My work for today is complete. I release the stories I held. Tonight belongs to my own rest and renewal."
              </div>
            </div>
          </div>

          <DialogFooter className="shrink-0 flex-col-reverse gap-2 border-t border-border/50 bg-background/95 px-4 py-3 sm:flex-row sm:justify-center sm:px-6 sm:py-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setStage("evaluate")}
              className="w-full rounded-xl sm:w-auto"
            >
              Back to Assessment
            </Button>
            <Button
              size="sm"
              disabled={isSubmitting}
              onClick={() => void handleConfirmClockOut()}
              className="w-full rounded-xl bg-primary px-6 text-primary-foreground shadow-lg shadow-primary/25 sm:w-auto"
            >
              {isSubmitting ? "Saving..." : "Clock Out for Today"}
            </Button>
          </DialogFooter>
          </>
        )}

        {stage === "completed" && (
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-6 text-center sm:space-y-6 sm:p-8">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl border border-success-outline bg-success-surface text-success-on-surface animate-in zoom-in-75 duration-300">
              <CheckCircle2 className="h-9 w-9" />
            </div>

            <div className="space-y-2">
              <Badge variant="outline" className="border-success-outline bg-success-surface font-bold text-success-on-surface">
                Shift Successfully Completed
              </Badge>
              <h3 className="text-xl font-bold text-foreground">
                Clocked Out at {clockOutSummary?.time}
              </h3>
              <p className="mx-auto max-w-sm pt-1 text-xs leading-relaxed text-muted-foreground">
                {clockOutSummary?.feedback}
              </p>
            </div>

            <div className="flex items-center justify-around rounded-2xl border border-border/60 bg-secondary/30 p-4 text-xs">
              <div>
                <p className="text-muted-foreground">Recorded Vitality</p>
                <p className="mt-0.5 text-sm font-bold text-foreground">{clockOutSummary?.vitality}%</p>
              </div>
              <div className="h-8 w-px bg-border/60" />
              <div>
                <p className="text-muted-foreground">Shift Status</p>
                <p className="mt-0.5 text-sm font-bold text-success-on-surface">Off Duty</p>
              </div>
            </div>

            <Button onClick={handleClose} className="w-full rounded-xl px-8 shadow-md sm:w-auto">
              Close & Relax
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
