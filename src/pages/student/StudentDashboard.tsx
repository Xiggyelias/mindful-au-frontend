import { panicReachedStaff, PANIC_NOT_DELIVERED } from "@/lib/panicAlert";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bot,
  LayoutDashboard,
  MessageSquare,
  Calendar,
  Video,
  History,
  Heart,
  AlertTriangle,
  Phone,
  Clock,
  Radio,
  X,
} from "lucide-react";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { DashboardHeader } from "@/components/DashboardHeader";
import { StatsCard } from "@/components/StatsCard";
import { DailyTipCard } from "@/components/DailyTipCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useDailyTip } from "@/hooks/useDailyTip";
import { api } from "@/lib/api";
import { getEmergencyLocation } from "@/lib/emergencyLocation";
import { resolveCounselorPhone } from "@/lib/runtimeConfig";
import { toast } from "sonner";
import { format } from "date-fns";

import { studentNavItems } from "@/config/studentNavItems";

const COUNSELOR_PHONE = resolveCounselorPhone() ?? "tel:+263774068265";

const navItems = studentNavItems;

const moodOptions = [
  { value: "great", label: "Great", display: "\u{1F60A} Great" },
  { value: "okay", label: "Okay", display: "\u{1F610} Okay" },
  { value: "low", label: "Low", display: "\u{1F614} Low" },
  { value: "stressed", label: "Stressed", display: "\u{1F62B} Stressed" },
  { value: "tired", label: "Tired", display: "\u{1F634} Tired" },
] as const;

type StudentMood = (typeof moodOptions)[number]["value"];

const MOOD_STREAK_KEY = "mindful:mood_streak_v1";
type MoodStreakData = { lastDate: string; streak: number };

function getMoodStreakData(): MoodStreakData {
  try {
    const raw = localStorage.getItem(MOOD_STREAK_KEY);
    if (!raw) return { lastDate: "", streak: 0 };
    return JSON.parse(raw) as MoodStreakData;
  } catch { return { lastDate: "", streak: 0 }; }
}

function todayIso(): string { return new Date().toISOString().slice(0, 10); }
function yesterdayIso(): string { return new Date(Date.now() - 86_400_000).toISOString().slice(0, 10); }

function readCurrentStreak(): number {
  const { lastDate, streak } = getMoodStreakData();
  return lastDate === todayIso() || lastDate === yesterdayIso() ? streak : 0;
}

function bumpStreak(): number {
  const today = todayIso();
  const { lastDate, streak } = getMoodStreakData();
  const next = lastDate === today ? streak : lastDate === yesterdayIso() ? streak + 1 : 1;
  try {
    localStorage.setItem(MOOD_STREAK_KEY, JSON.stringify({ lastDate: today, streak: next }));
  } catch {
    /* ignore */
  }
  return next;
}

function hoursUntilMidnight(): number {
  const now = new Date();
  const midnight = new Date(now); midnight.setHours(24, 0, 0, 0);
  return Math.max(1, Math.ceil((midnight.getTime() - now.getTime()) / 3_600_000));
}

const CELEBRATION_SPARKS = ["","","","","","",""];

const StudentDashboard = () => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isPanicLoading, setIsPanicLoading] = useState(false);
  const [stats, setStats] = useState({ sessions: 0, appointments: 0, wellness: null as number | null, chats: 0 });
  const [upcomingAppointments, setUpcomingAppointments] = useState<any[]>([]);
  const [diagnostics, setDiagnostics] = useState<any>(null);
  const [dailyMood, setDailyMood] = useState<StudentMood | null>(null);
  const [isRecordingMood, setIsRecordingMood] = useState(false);
  const [moodStreak, setMoodStreak] = useState(0);
  const [showCelebration, setShowCelebration] = useState(false);
  const [wellnessContext, setWellnessContext] = useState<{
    trend: 'improving' | 'stable' | 'worsening' | null;
    label: string | null;
  }>({ trend: null, label: null });
  const [statsError, setStatsError] = useState<string | null>(null);
  const [activeSpatialLounge, setActiveSpatialLounge] = useState<{
    active: boolean;
    session_id: number | null;
    peer_name: string | null;
    peer_avatar?: string;
    requested_at?: string | null;
  } | null>(null);
  const [dismissedLoungeId, setDismissedLoungeId] = useState<number | null>(null);
  const { user } = useAuth();
  const {
    tip: dailyTip,
    isLoading: tipLoading,
    error: tipError,
    refresh: refreshDailyTip,
    toggleFavorite,
    isSavingFavorite,
  } = useDailyTip();

  const handleDismissLoungeBanner = async () => {
    if (!activeSpatialLounge?.session_id) return;
    const sId = activeSpatialLounge.session_id;
    setDismissedLoungeId(sId);
    try {
      await api.cancelSessionSpatialLounge(sId);
    } catch {
      // Silently catch dismiss error
    }
    setActiveSpatialLounge(null);
    toast.success("Invitation declined. Your counselor has been told.");
  };

  const userName = user?.profile?.full_name || user?.email?.split('@')[0] || "Student";

  useEffect(() => { setMoodStreak(readCurrentStreak()); }, []);

  const openVideoCallRoom = (appointment: any) => {
    if (!appointment?.id) {
      navigate("/student/video-call");
      return;
    }

    const params = new URLSearchParams({
      appointment_id: String(appointment.id),
      autostart: "1",
    });

    if (appointment.counselor_id) {
      params.set("counselor_id", String(appointment.counselor_id));
    }

    navigate(`/student/video-call?${params.toString()}`);
  };

  useEffect(() => {
    let isMounted = true;

    const loadStats = async () => {
      if (!isMounted) return;
      
      try {
        setStatsError(null);
        
        const [sessions, appointments, summary, moodResponse, spatialLounge] = await Promise.all([
          api.getSessions({ lightweight: true }),
          api.getAppointments(),
          api.getStudentWellnessSummary().catch(() => null),
          api.getStudentMoodToday().catch(() => null),
          api.getStudentActiveSpatialLounge().catch(() => null),
        ]);

        if (!isMounted) return;

        setActiveSpatialLounge(spatialLounge || null);

        const sessionItems = Array.isArray(sessions)
          ? sessions
          : Array.isArray((sessions as any)?.data)
          ? (sessions as any).data
          : [];
        const appointmentItems = Array.isArray(appointments)
          ? appointments
          : Array.isArray((appointments as any)?.data)
          ? (appointments as any).data
          : [];
        
        // Fix: Validate scheduled_at before creating Date objects
        const upcomingApts = appointmentItems
          .filter((a: any) => a.scheduled_at && new Date(a.scheduled_at) > new Date())
          .slice(0, 3);
        
        const wellnessScore =
          typeof summary?.scores?.wellness_score === "number" ? summary.scores.wellness_score : null;

        setStats({
          sessions: sessionItems.length,
          appointments: appointmentItems.filter((a: any) => a.status === 'scheduled').length,
          wellness: wellnessScore,
          chats: Number(summary?.ml_insights?.feature_snapshot?.ai_chat_messages_30d ?? sessionItems.length),
        });
        setUpcomingAppointments(upcomingApts);
        setDiagnostics(summary?.latest_ai_diagnostic ?? summary?.latest_diagnostic ?? null);
        const trendRaw = summary?.ml_insights?.trend?.label ?? null;
        setWellnessContext({
          trend: trendRaw === 'improving' || trendRaw === 'worsening' || trendRaw === 'stable' ? trendRaw : null,
          label: typeof summary?.labels?.wellness === 'string' ? summary.labels.wellness : null,
        });
        if (moodResponse?.log?.mood) {
          setDailyMood(moodResponse.log.mood as StudentMood);
        } else {
          setDailyMood(null);
        }
      } catch (error) {
        if (!isMounted) return;
        const errorMessage = error instanceof Error ? error.message : "Failed to load dashboard statistics";
        setStatsError(errorMessage);
        if (import.meta.env.DEV) {
          console.error('Failed to load stats:', error);
        }
      }
    };
    
    if (user) loadStats();
    
    // Cleanup function to prevent state updates on unmounted component
    return () => {
      isMounted = false;
    };
  }, [user]);

  // Periodic poll for active spatial lounge invitation from peer counselor
  useEffect(() => {
    if (!user) return;
    const pollSpatial = async () => {
      try {
        const lounge = await api.getStudentActiveSpatialLounge();
        setActiveSpatialLounge(lounge);
      } catch {
        // Silently catch background poll error
      }
    };

    const interval = setInterval(pollSpatial, 15000);
    const handleFocus = () => void pollSpatial();
    window.addEventListener("focus", handleFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [user]);

  const handlePanicButton = async () => {
    if (!user?.id) {
      toast.error("Please log in to use this feature");
      return;
    }

    // Prevent multiple concurrent panic button clicks
    if (isPanicLoading) {
      return;
    }

    setIsPanicLoading(true);
    try {
      const location = await getEmergencyLocation();

      const response = await api.createPanicLog({ location });
      if (panicReachedStaff(response)) {
        toast.success("Emergency alert sent! A counselor will contact you shortly.");
      } else {
        toast.warning(PANIC_NOT_DELIVERED, { duration: 20_000 });
      }
    } catch (error: any) {
      if (import.meta.env.DEV) {
        console.error('Panic button error:', error);
      }
      toast.error(error.response?.data?.message || "Failed to send emergency alert. Please try again.");
    } finally {
      setIsPanicLoading(false);
    }
  };

  const handleCallNow = () => {
    window.location.href = COUNSELOR_PHONE;
    toast.info("Connecting to school counselor...");
  };

  const handleMoodSelection = async (mood: StudentMood) => {
    if (!user?.id) {
      toast.error("Please log in to record your mood.");
      return;
    }

    if (dailyMood) {
      const existing = moodOptions.find((item) => item.value === dailyMood)?.display ?? dailyMood;
      toast.info(`Today's mood is already locked: ${existing}.`);
      return;
    }

    try {
      setIsRecordingMood(true);
      const result = await api.recordStudentMood(mood);
      const recorded = (result?.log?.mood ?? mood) as StudentMood;
      setDailyMood(recorded);
      const newStreak = bumpStreak();
      setMoodStreak(newStreak);
      setShowCelebration(true);
      setTimeout(() => setShowCelebration(false), 1500);
      const recordedLabel = moodOptions.find((item) => item.value === recorded)?.label.toLowerCase() ?? recorded;
      toast.success(`Mood saved: ${recordedLabel}${newStreak > 1?`— ${newStreak} day streak!`:""}`);
    } catch (error: any) {
      const message = error?.response?.data?.message;
      if (typeof message === "string" && message.toLowerCase().includes("already recorded")) {
        // Always sync state from server to maintain single source of truth
        try {
          const today = await api.getStudentMoodToday().catch(() => null);
          if (today?.log?.mood) {
            setDailyMood(today.log.mood as StudentMood);
          }
        } catch (syncError) {
          if (import.meta.env.DEV) {
            console.error('Failed to sync mood state:', syncError);
          }
        }
        toast.info("Today's first mood is already recorded.");
      } else {
        toast.error(message || "Unable to save mood. Please try again.");
      }
    } finally {
      setIsRecordingMood(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <DashboardSidebar
        items={navItems}
        userType="student"
        userName={userName}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="lg:pl-72">
        <DashboardHeader
          title="Dashboard"
          onMenuClick={() => setSidebarOpen(true)}
        />

        <main className="p-4 lg:p-6 space-y-6">
          {/* Spatial Lounge Active Invitation Banner */}
          {activeSpatialLounge?.active &&
            activeSpatialLounge?.session_id &&
            dismissedLoungeId !== activeSpatialLounge.session_id && (
            <div className="rounded-3xl bg-card border border-border p-6 shadow-sm relative overflow-hidden animate-in fade-in slide-in-from-top-3">
              <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-15 pointer-events-none bg-[radial-gradient(circle_at_center,hsl(var(--primary)/0.5)_0,transparent_70%)]" />
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 relative z-10">
                <div className="flex items-start sm:items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl tile-brand flex items-center justify-center shrink-0">
                    <Radio className="w-6 h-6 animate-pulse" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold uppercase tracking-wider pill-brand px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-primary animate-ping" />
                        Heart-to-Heart Voice Meadow
                      </span>
                    </div>
                    <h3 className="text-xl font-display font-bold text-foreground mt-1">
                      {activeSpatialLounge.peer_name ||"Your Peer Counselor"} is waiting for you in the Meadow!
                    </h3>
                    <p className="text-sm text-muted-foreground mt-1 max-w-xl">
                      Step into the private 2D audio meadow. Walk close to your peer counselor to hear each other with spatial 3D audio, zen ambient sounds, and relaxing heart-to-heart voice conversation.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <Button
                    onClick={() =>
                      navigate(`/student/spatial-lounge?session_id=${activeSpatialLounge.session_id}`)
                    }
                    className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold px-6 h-11 rounded-2xl shadow-sm flex items-center gap-2"
                  >
                    <Radio className="w-4 h-4 animate-pulse" />
                    <span>Join Voice Meadow</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleDismissLoungeBanner}
                    className="text-muted-foreground hover:text-foreground hover:bg-accent rounded-2xl w-11 h-11 shrink-0 border border-border"
                    title="Decline invitation"
                    aria-label="Decline invitation"
                  >
                    <X className="w-5 h-5" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Welcome Section */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary/10 via-primary/5 to-background p-8 border border-primary/10">
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2">
                {(() => {
                  const now = new Date();
                  const greeting = now.getHours() < 12 ? 'morning' : now.getHours() < 18 ? 'afternoon' : 'evening';
                  return (
                    <h2 className="text-3xl font-display font-bold text-foreground">
                      Good {greeting}, {userName}!
                    </h2>
                  );
                })()}
                <p className="text-lg text-muted-foreground max-w-xl">
                  Take a deep breath. We're here to support your journey today. How are you feeling right now?
                </p>
                <div className="relative pt-4">
                  {/* Confetti burst on pick */}
                  {showCelebration && (
                    <div className="pointer-events-none absolute -top-2 left-0 flex gap-1 z-10" aria-hidden>
                      {CELEBRATION_SPARKS.map((spark, i) => (
                        <span
                          key={i}
                          className="text-lg animate-bounce"
                          style={{ animationDelay: `${i * 60}ms`, animationDuration: "500ms" }}
                        >
                          {spark}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Streak / nudge badge */}
                  <div className="mb-3">
                    {!dailyMood ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary animate-bounce">
                        {moodStreak > 0
                          ?`${moodStreak}-day streak — keep it going!`
                          :"Tap how you're feeling today"}
                      </span>
                    ) : (
                      <div className="flex items-center gap-2 flex-wrap">
                        {moodStreak > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-warning-surface dark:bg-warning/30 px-3 py-1 text-xs font-semibold text-warning dark:text-warning">
                             {moodStreak} day streak!
                          </span>
                        )}
                        <span className="text-xs text-muted-foreground">
                          Next check-in in {hoursUntilMidnight()}h
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Mood buttons */}
                  <div className="flex flex-wrap gap-2">
                    {moodOptions.map((moodOption, i) => (
                      <Button
                        key={moodOption.value}
                        variant="glass"
                        size="sm"
                        className={`rounded-full transition-all duration-500 animate-in slide-in-from-bottom-2 ${
                          dailyMood === moodOption.value
                            ? "scale-110 bg-primary/20 border-2 border-primary/40 ring-2 ring-primary/20"
                            : dailyMood
                            ? "opacity-40 scale-95 cursor-default"
                            : "bg-background/50 hover:bg-primary/20 hover:scale-105"
                        }`}
                        style={{ animationDelay: `${i * 55}ms` }}
                        onClick={() => handleMoodSelection(moodOption.value)}
                        disabled={Boolean(dailyMood) || isRecordingMood}
                      >
                        {moodOption.display}
                        {dailyMood === moodOption.value &&""}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="hidden md:block">
                <div className="h-32 w-32 rounded-full bg-primary/10 flex items-center justify-center animate-pulse">
                  <Heart className="h-16 w-16 text-primary fill-primary/20" />
                </div>
              </div>
            </div>
            {/* Decorative background elements */}
            <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-primary/5 blur-3xl" />
            <div className="absolute -left-10 -bottom-10 h-40 w-40 rounded-full bg-info/5 blur-3xl" />
          </div>

          {/* Featured Services / Quick Actions */}
          <div className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            <Card
              className="group cursor-pointer border-none bg-gradient-to-br from-primary/5 to-transparent hover:from-primary/10 glide-card tap-spring transition-all duration-300 rounded-3xl"
              onClick={() => navigate("/student/chat")}
            >
              <CardContent className="p-6 flex flex-col items-center text-center gap-4">
                <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center group-hover:scale-110 transition-transform duration-500">
                  <MessageSquare className="h-8 w-8 text-primary" />
                </div>
                <div>
                  <h3 className="font-bold text-lg mb-1">Talk to Someone</h3>
                  <p className="text-sm text-muted-foreground">Start a session with a professional counselor</p>
                </div>
              </CardContent>
            </Card>


            <Card
              className="group cursor-pointer border border-border bg-card hover:border-primary/40 glide-card tap-spring transition-all duration-300 rounded-3xl"
              onClick={() => navigate("/student/wellness")}
            >
              <CardContent className="p-6 flex flex-col items-center text-center gap-4">
                <div className="h-16 w-16 rounded-2xl bg-muted text-muted-foreground flex items-center justify-center transition-colors duration-300 group-hover:bg-primary/10 group-hover:text-primary">
                  <Heart className="h-8 w-8" />
                </div>
                <div>
                  <h3 className="font-bold text-lg mb-1">Self-Care</h3>
                  <p className="text-sm text-muted-foreground">Explore wellness tools and check your score</p>
                </div>
              </CardContent>
            </Card>

            <Card
              className="group cursor-pointer border-none bg-gradient-to-br from-warning/5 to-transparent hover:from-warning/10 glide-card tap-spring transition-all duration-300 rounded-3xl"
              onClick={() => navigate("/student/appointments")}
            >
              <CardContent className="p-6 flex flex-col items-center text-center gap-4">
                <div className="h-16 w-16 rounded-2xl bg-warning/10 flex items-center justify-center group-hover:scale-110 transition-transform duration-500">
                  <Calendar className="h-8 w-8 text-warning" />
                </div>
                <div>
                  <h3 className="font-bold text-lg mb-1">Book Session</h3>
                  <p className="text-sm text-muted-foreground">Schedule confidential 1-on-1 counseling</p>
                </div>
              </CardContent>
            </Card>

            <Card
              className="group cursor-pointer border border-border bg-card hover:border-primary/40 glide-card tap-spring transition-all duration-300 rounded-3xl"
              onClick={() => navigate("/student/ai-support")}
            >
              <CardContent className="p-6 flex flex-col items-center text-center gap-4">
                <div className="h-16 w-16 rounded-2xl bg-muted text-muted-foreground flex items-center justify-center transition-colors duration-300 group-hover:bg-primary/10 group-hover:text-primary">
                  <Bot className="h-8 w-8" />
                </div>
                <div>
                  <h3 className="font-bold text-lg mb-1">AI Assistant</h3>
                  <p className="text-sm text-muted-foreground">24/7 support for coping strategies and tips</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Stats - with error display and loading indicator */}
          {statsError && (
            <div className="bg-destructive/10 border border-destructive/30 rounded-2xl p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <AlertTriangle className="h-5 w-5 text-destructive" />
                <p className="text-destructive text-sm font-medium">{statsError}</p>
              </div>
              <Button 
                variant="ghost" 
                size="sm" 
                className="text-destructive hover:text-destructive/80"
                onClick={() => {
                  setStatsError(null);
                  // Trigger stats reload by simulating user change
                  if (user) {
                    const loadStats = async () => {
                      try {
                        setStatsError(null);
                        
                        const [sessions, appointments, summary, moodData] = await Promise.all([
                          api.getSessions({ lightweight: true }),
                          api.getAppointments(),
                          api.getStudentWellnessSummary().catch(() => null),
                          api.getStudentMoodToday().catch(() => null),
                        ]);

                        const sessionItems = Array.isArray(sessions)
                          ? sessions
                          : Array.isArray((sessions as any)?.data)
                          ? (sessions as any).data
                          : [];
                        const appointmentItems = Array.isArray(appointments)
                          ? appointments
                          : Array.isArray((appointments as any)?.data)
                          ? (appointments as any).data
                          : [];
                        
                        const upcomingApts = appointmentItems
                          .filter((a: any) => a.scheduled_at && new Date(a.scheduled_at) > new Date())
                          .slice(0, 3);
                        
                        const wellnessScore =
                          typeof summary?.scores?.wellness_score === "number" ? summary.scores.wellness_score : null;

                        setStats({
                          sessions: sessionItems.length,
                          appointments: appointmentItems.filter((a: any) => a.status === 'scheduled').length,
                          wellness: wellnessScore,
                          chats: Number(summary?.ml_insights?.feature_snapshot?.ai_chat_messages_30d ?? sessionItems.length),
                        });
                        setUpcomingAppointments(upcomingApts);
                        setDiagnostics(summary?.latest_ai_diagnostic ?? summary?.latest_diagnostic ?? null);
                        const retryTrendRaw = summary?.ml_insights?.trend?.label ?? null;
                        setWellnessContext({
                          trend: retryTrendRaw === 'improving' || retryTrendRaw === 'worsening' || retryTrendRaw === 'stable' ? retryTrendRaw : null,
                          label: typeof summary?.labels?.wellness === 'string' ? summary.labels.wellness : null,
                        });
                        if (moodData?.log?.mood) {
                          setDailyMood(moodData.log.mood as StudentMood);
                        } else {
                          setDailyMood(null);
                        }
                      } catch (error) {
                        const errorMessage = error instanceof Error ? error.message : "Failed to reload statistics";
                        setStatsError(errorMessage);
                      }
                    };
                    loadStats();
                  }
                }}
              >
                Retry
              </Button>
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StatsCard
              title="Sessions This Month"
              value={stats.sessions}
              change={`${stats.appointments} upcoming`}
              trend="neutral"
              icon={MessageSquare}
            />
            <StatsCard
              title="Wellness Score"
              value={stats.wellness !== null ? `${stats.wellness}%` : "--"}
              change={(() => {
                if (wellnessContext.trend === 'improving') return 'Improving';
                if (wellnessContext.trend === 'worsening') return 'Needs attention';
                if (wellnessContext.trend === 'stable') return 'Stable';
                if (wellnessContext.label) return wellnessContext.label;
                const mood = diagnostics?.mood;
                if (mood) return String(mood).charAt(0).toUpperCase() + String(mood).slice(1);
                return stats.wellness !== null ? '--' : 'No data yet';
              })()}
              trend={
                wellnessContext.trend === 'improving' ? 'up'
                : wellnessContext.trend === 'worsening' ? 'down'
                : stats.wellness !== null && stats.wellness >= 70 ? 'up'
                : 'neutral'
              }
              icon={Heart}
            />
            <StatsCard
              title="Upcoming Sessions"
              value={stats.appointments}
              change="Scheduled"
              trend="neutral"
              icon={Calendar}
            />
            <StatsCard
              title="AI Chats"
              value={stats.chats}
              change="Recent activity"
              trend="neutral"
              icon={Bot}
            />
          </div>

          <div className="grid gap-8 lg:grid-cols-2">
            {/* Upcoming Sessions */}
            <Card className="border-none shadow-xl shadow-primary/5 rounded-3xl overflow-hidden bg-background">
              <CardHeader className="bg-secondary/10 border-b border-border/50">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xl font-bold flex items-center gap-2">
                    <Calendar className="h-5 w-5 text-primary" />
                    Upcoming Sessions
                  </CardTitle>
                  <Button variant="ghost" size="sm" className="text-primary hover:text-primary/80" onClick={() => navigate("/student/appointments")}>
                    View all
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-6">
                <div className="space-y-4">
                  {upcomingAppointments.length === 0 ? (
                    <div className="text-center py-8 bg-secondary/20 rounded-2xl border-2 border-dashed border-border/50">
                      <p className="text-muted-foreground mb-4">No sessions scheduled yet</p>
                      <Button variant="outline" size="sm" onClick={() => navigate("/student/appointments")}>
                        Book your first session
                      </Button>
                    </div>
                  ) : (
                    upcomingAppointments.map((apt) => (
                      <div key={apt.id} className="group flex items-center gap-4 p-4 rounded-2xl bg-secondary/40 hover:bg-secondary/60 glide-hover tap-spring transition-all duration-300">
                        <div className="h-14 w-14 rounded-2xl bg-primary/10 flex flex-col items-center justify-center text-primary border border-primary/20">
                          {apt.scheduled_at ? (() => {
                            try {
                              const date = new Date(apt.scheduled_at);
                              if (isNaN(date.getTime())) throw new Error('Invalid date');
                              return (
                                <>
                                  <span className="text-xs font-bold uppercase">{format(date, "MMM")}</span>
                                  <span className="text-lg font-bold">{format(date, "d")}</span>
                                </>
                              );
                            } catch {
                              return (
                                <>
                                  <span className="text-xs font-bold uppercase">---</span>
                                  <span className="text-lg font-bold">--</span>
                                </>
                              );
                            }
                          })() : (
                            <>
                              <span className="text-xs font-bold uppercase">---</span>
                              <span className="text-lg font-bold">--</span>
                            </>
                          )}
                        </div>
                        <div className="flex-1">
                          <p className="font-bold text-foreground group-hover:text-primary transition-colors">
                            Session with {apt.counselor?.profile?.full_name || "Counselor"}
                          </p>
                          <p className="text-sm text-muted-foreground flex items-center gap-1">
                            <Clock className="h-3 w-3" /> 
                            {apt.scheduled_at ? (() => {
                              try {
                                const date = new Date(apt.scheduled_at);
                                if (isNaN(date.getTime())) throw new Error('Invalid date');
                                return format(date, "h:mm a");
                              } catch {
                                return "Time TBD";
                              }
                            })() : "Time TBD"}
                          </p>
                        </div>
                        <Button 
                          className="rounded-full px-6 bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20" 
                          size="sm" 
                          onClick={() => openVideoCallRoom(apt)}
                        >
                          Join
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Wellness Tips & Mood Analytics */}
            <DailyTipCard
              className="rounded-3xl shadow-xl shadow-primary/5"
              title="Your Wellness Corner"
              tip={dailyTip}
              isLoading={tipLoading}
              error={tipError}
              onRefresh={() => void refreshDailyTip()}
              onToggleFavorite={() => void toggleFavorite()}
              isSavingFavorite={isSavingFavorite}
            />
          </div>

          {/* Panic Button Section - Reimagined as Support Center */}
          <div className="mt-8 rounded-[2.5rem] bg-destructive/5 border-2 border-destructive/10 p-1">
            <div className="rounded-[2.25rem] bg-white dark:bg-card p-8 flex flex-col lg:flex-row items-center justify-between gap-8 shadow-inner">
              <div className="flex items-center gap-6">
                <div className="h-20 w-20 rounded-3xl bg-destructive/10 flex items-center justify-center shrink-0 shadow-lg shadow-destructive/5">
                  <AlertTriangle className="h-10 w-10 text-destructive animate-pulse" />
                </div>
                <div>
                  <h3 className="text-2xl font-bold text-foreground mb-2">
                    Are you feeling overwhelmed?
                  </h3>
                  <p className="text-muted-foreground text-lg max-w-lg">
                    It's okay to not be okay. If you're in immediate distress, our team and emergency resources are just a click away.
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-4 w-full lg:w-auto">
                <Button 
                  variant="outline" 
                  className="h-16 px-8 rounded-2xl gap-3 border-2 hover:bg-secondary/50 transition-all text-lg font-bold" 
                  onClick={handleCallNow}
                >
                  <Phone className="h-6 w-6 text-primary" />
                  Call Counselor
                </Button>
                <Button 
                  variant="destructive" 
                  className="h-16 px-8 rounded-2xl gap-3 shadow-xl shadow-destructive/20 hover:scale-105 transition-all text-lg font-bold"
                  onClick={handlePanicButton}
                  disabled={isPanicLoading}
                >
                  <AlertTriangle className="h-6 w-6" />
                  {isPanicLoading ? "Notifying..." : "I Need Help Now"}
                </Button>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default StudentDashboard;

