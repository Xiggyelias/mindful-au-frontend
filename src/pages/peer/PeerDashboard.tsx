import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Bell,
  Clock3,
  MessageSquare,
  Radio,
  Shield,
  UserCheck2,
  XCircle,
} from "lucide-react";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { DashboardHeader } from "@/components/DashboardHeader";
import { StatsCard } from "@/components/StatsCard";
import { DailyTipCard } from "@/components/DailyTipCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { formatDistanceToNow } from "date-fns";
import { useAuth } from "@/hooks/useAuth";
import { useDailyTip } from "@/hooks/useDailyTip";
import { api, getApiErrorMessage } from "@/lib/api";
import { toast } from "sonner";
import { peerCounselorNavItems } from "@/config/counselorNavItems";

type PeerDashboardResponse = {
  availability: boolean;
  stats: {
    active_chats: number;
    chat_history_count: number;
    escalated_cases: number;
    urgent_flags: number;
  };
  recent_sessions: Array<{
    id: number;
    student_label: string;
    status: string;
    session_type: string;
    spatial_lounge_active?: boolean;
    updated_at: string;
  }>;
  active_spatial_lounge?: {
    session_id: number;
    student_name: string;
    requested_at?: string | null;
  } | null;
};

const PeerDashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const userName = user?.profile?.full_name || user?.email?.split("@")[0] || "Peer Counselor";

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingAvailability, setSavingAvailability] = useState(false);
  const [data, setData] = useState<PeerDashboardResponse | null>(null);
  const [cancellingLoungeId, setCancellingLoungeId] = useState<number | null>(null);
  const {
    tip: dailyTip,
    isLoading: tipLoading,
    error: tipError,
    toggleFavorite,
    isSavingFavorite,
  } = useDailyTip();

  const abortRef = useRef<AbortController | null>(null);

  const loadDashboard = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const next = await api.getPeerDashboard();
      if (!abortRef.current?.signal.aborted) {
        setData(next);
      }
    } catch (error: unknown) {
      if (!abortRef.current?.signal.aborted && !silent) {
        toast.error(getApiErrorMessage(error, "Failed to load peer dashboard"));
      }
    } finally {
      if (!abortRef.current?.signal.aborted && !silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!user?.id) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    void loadDashboard(false);

    // Poll periodically to keep spatial lounge & active session status accurate
    const pollInterval = setInterval(() => {
      void loadDashboard(true);
    }, 15000);

    const handleFocus = () => {
      void loadDashboard(true);
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      controller.abort();
      clearInterval(pollInterval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [user?.id]);

  const handleCancelLounge = async (sessionId: number) => {
    try {
      setCancellingLoungeId(sessionId);
      await api.cancelSessionSpatialLounge(sessionId);
      toast.success("Meadow invitation cancelled. It has been removed from the student's dashboard.");
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          active_spatial_lounge:
            prev.active_spatial_lounge?.session_id === sessionId ? null : prev.active_spatial_lounge,
          recent_sessions: prev.recent_sessions.map((s) =>
            s.id === sessionId ? { ...s, spatial_lounge_active: false } : s
          ),
        };
      });
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to cancel spatial lounge invitation"));
    } finally {
      setCancellingLoungeId(null);
    }
  };

  const handleAvailabilityToggle = async (available: boolean) => {
    try {
      // Optimistic update
      setData((prev) => (prev ? { ...prev, availability: available } : prev));
      setSavingAvailability(true);
      
      const result = await api.updatePeerAvailability(available);
      
      // Confirm update with server response
      const serverAvailability = result?.available ?? result?.availability ?? available;
      setData((prev) => (prev ? { ...prev, availability: Boolean(serverAvailability) } : prev));
      toast.success(`Availability set to ${available ? "online" : "offline"}`);
    } catch (error: unknown) {
      // Restore previous state on error
      setData((prev) => (prev ? { ...prev, availability: !available } : prev));
      toast.error(getApiErrorMessage(error, "Failed to update availability"));
    } finally {
      setSavingAvailability(false);
    }
  };

  const stats = useMemo(() => {
    const base = data?.stats;
    return [
      { title: "Active Chats", value: base?.active_chats ?? 0, icon: MessageSquare },
      { title: "Escalated Cases", value: base?.escalated_cases ?? 0, icon: AlertTriangle },
      { title: "Urgent Flags", value: base?.urgent_flags ?? 0, icon: Bell },
      { title: "Chat History", value: base?.chat_history_count ?? 0, icon: Clock3 },
    ];
  }, [data?.stats]);

  return (
    <div className="min-h-screen bg-background">
      <DashboardSidebar
        items={peerCounselorNavItems}
        userType="peer"
        userName={userName}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="lg:pl-72 pl-0">
        <DashboardHeader title="Peer Support Dashboard" onMenuClick={() => setSidebarOpen(true)} />

        <main className="p-4 lg:p-6 space-y-5">
          {/* Header + Availability */}
          <Card variant="glass" className="border-border relative z-10">
            <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-xl sm:text-2xl font-display font-bold text-foreground">
                  First-line Support Center
                </h2>
                <p className="text-sm text-muted-foreground mt-0.5">
                  You support anonymized students only. Escalate any urgent or high-risk concern immediately.
                </p>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-border px-3.5 py-2.5 bg-card whitespace-nowrap shrink-0 self-start sm:self-auto">
                <UserCheck2 className="h-4 w-4 text-primary shrink-0" />
                <div className="text-sm">
                  <p className="font-medium text-foreground leading-tight">Availability</p>
                  <p className="text-xs text-muted-foreground leading-tight mt-0.5">
                    {loading ? "Loading..." : data?.availability ? "Online for assignments" : "Offline"}
                  </p>
                </div>
                <Switch
                  checked={Boolean(data?.availability)}
                  onCheckedChange={handleAvailabilityToggle}
                  disabled={loading || savingAvailability}
                  aria-label="Toggle availability status"
                  className="shrink-0"
                />
              </div>
            </CardContent>
          </Card>

          {/* Key metrics immediately below header */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {stats.map((item) => (
              <StatsCard key={item.title} title={item.title} value={item.value} icon={item.icon} />
            ))}
          </div>

          {/* Primary workspace: Assigned Chats + Safety Rules */}
          <div className="grid gap-5 lg:grid-cols-3">
            <Card variant="glass" className="lg:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
                <CardTitle className="text-lg">Assigned Chats</CardTitle>
                <Button size="sm" variant="outline" onClick={() => navigate("/peer/chats")}>
                  Open Active Chats
                </Button>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {loading ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-16 rounded-xl bg-secondary/30 skeleton-shimmer" />
                    ))}
                  </div>
                ) : !data?.recent_sessions?.length ? (
                  <div className="text-center py-8 rounded-xl border border-dashed border-border bg-muted/20">
                    <p className="text-sm text-muted-foreground">No assigned chats yet.</p>
                  </div>
                ) : (
                  data.recent_sessions.map((row) => (
                    <div
                      key={row.id}
                      className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5 hover:bg-muted/40 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => navigate(`/peer/chats?session=${row.id}`)}
                        className="flex-1 text-left min-w-0"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-medium text-foreground truncate">{row.student_label}</p>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full capitalize font-medium ${
                              row.status === "active"
                                ? "pill-success"
                                : row.status === "pending"
                                ? "pill-warning"
                                : "pill-neutral"
                            }`}
                          >
                            {row.status}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Last activity:{" "}
                          {row.updated_at
                            ? formatDistanceToNow(new Date(row.updated_at), { addSuffix: true })
                            : "--"}
                        </p>
                      </button>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        {row.spatial_lounge_active && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleCancelLounge(row.id)}
                            disabled={cancellingLoungeId === row.id}
                            className="text-destructive hover:text-destructive hover:bg-destructive/10 text-xs h-8 px-2.5 rounded-lg font-medium gap-1"
                            title="Cancel invitation so it does not appear on student dashboard"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{cancellingLoungeId === row.id ? "…" : "Cancel Invite"}</span>
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => navigate(`/peer/spatial-lounge?session_id=${row.id}`)}
                          className={`text-xs h-8 px-3 rounded-lg font-medium gap-1.5 ${
                            row.spatial_lounge_active
                              ? "border-primary/30 bg-primary/10 text-primary hover:bg-primary/15"
                              : "border-border bg-card text-foreground hover:bg-muted"
                          }`}
                          title="Open 2D Proximity Audio Meadow with this student"
                        >
                          <Radio className="w-3.5 h-3.5" />
                          <span>{row.spatial_lounge_active ? "Resume Meadow" : "Spatial Meadow"}</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => navigate(`/peer/chats?session=${row.id}`)}
                          className="text-xs h-8 px-2.5 text-muted-foreground hover:text-foreground"
                        >
                          Chat
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card variant="glass">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Shield className="h-4 w-4 text-primary" />
                  Safety Rules
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-muted-foreground">
                <ul className="space-y-1.5">
                  <li>Do not attempt to identify students.</li>
                  <li>Use chat support only for low-risk cases.</li>
                  <li>Escalate immediately for urgent concerns.</li>
                </ul>
                <div className="pt-1 space-y-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => navigate("/peer/ethics")}
                  >
                    Open Ethics Guidelines
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full flex items-center justify-between"
                    onClick={() => navigate("/peer/escalations")}
                  >
                    <span>View Escalation Trail</span>
                    {Boolean(data?.stats?.escalated_cases) && (
                      <span className="pill-warning text-[11px] px-2 py-0.5 rounded-full font-medium">
                        {data?.stats?.escalated_cases}
                      </span>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Compact Spatial Lounge launcher */}
          <Card className="border-border bg-card shadow-sm">
            <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl tile-brand">
                  <Radio className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-display font-bold text-foreground">
                      Spatial Audio Lounge
                    </h3>
                    {data?.active_spatial_lounge && (
                      <span className="pill-warning text-[11px] font-medium px-2 py-0.5 rounded-full">
                        Waiting: {data.active_spatial_lounge.student_name}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    {data?.active_spatial_lounge
                      ? "An invitation is active on your student's dashboard."
                      : "Start a private 1-on-1 proximity voice session with an assigned student."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {data?.active_spatial_lounge && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleCancelLounge(data.active_spatial_lounge!.session_id)}
                    disabled={cancellingLoungeId === data.active_spatial_lounge.session_id}
                    className="border-destructive/30 text-destructive hover:text-destructive hover:bg-destructive/10 h-9 px-3 rounded-xl gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>
                      {cancellingLoungeId === data.active_spatial_lounge.session_id
                        ? "Cancelling..."
                        : "Cancel Invite"}
                    </span>
                  </Button>
                )}
                <Button
                  size="sm"
                  onClick={() =>
                    navigate(
                      data?.active_spatial_lounge
                        ? `/peer/spatial-lounge?session_id=${data.active_spatial_lounge.session_id}`
                        : "/peer/spatial-lounge"
                    )
                  }
                  className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-4 h-9 rounded-xl gap-1.5"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>{data?.active_spatial_lounge ? "Resume Lounge" : "Enter Spatial Lounge"}</span>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Compact Wellness Corner (no duplicate Ethics button) */}
          <DailyTipCard
            tip={dailyTip}
            isLoading={tipLoading}
            error={tipError}
            title="Your Wellness Corner"
            onToggleFavorite={() => void toggleFavorite()}
            isSavingFavorite={isSavingFavorite}
          />
        </main>
      </div>
    </div>
  );
};

export default PeerDashboard;

