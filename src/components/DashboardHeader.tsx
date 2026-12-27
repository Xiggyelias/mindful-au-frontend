import { useState, useEffect } from "react";
import { formatDistanceToNow } from "date-fns";
import { Bell, CheckCheck, Loader2, Menu, Moon, ShieldX, Volume2, X } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "./ui/button";
import { ThemeToggle } from "./ThemeToggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { ScrollArea } from "./ui/scroll-area";
import { useNotifications } from "@/hooks/useNotifications";
import { useAuth } from "@/hooks/useAuth";
import { SessionManagerDialog } from "./SessionManagerDialog";
import { NotificationSoundSettingsPanel } from "./settings/NotificationSoundSettingsPanel";
import { primeNotificationAudioFromUserGesture } from "@/lib/sounds/notificationSoundManager";
import { CounselorClockOutModal } from "@/components/counselor/CounselorClockOutModal";

interface DashboardHeaderProps {
  title: string;
  onMenuClick?: () => void;
  className?: string;
}

export const DashboardHeader = ({ title, onMenuClick, className }: DashboardHeaderProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { signOut, role } = useAuth();
  const {
    notifications,
    unreadCount,
    isLoading,
    refreshNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  } = useNotifications();

  const [clockOutModalOpen, setClockOutModalOpen] = useState(false);
  const [clockedOutToday, setClockedOutToday] = useState(false);

  useEffect(() => {
    const checkClockStatus = () => {
      try {
        const todayKey = new Date().toISOString().split("T")[0];
        const record = localStorage.getItem(`counselor_shift_clockout_${todayKey}`);
        setClockedOutToday(Boolean(record));
      } catch {
        setClockedOutToday(false);
      }
    };
    checkClockStatus();
    window.addEventListener("counselor_clock_status_changed", checkClockStatus);
    return () => window.removeEventListener("counselor_clock_status_changed", checkClockStatus);
  }, []);

  const formatTimestamp = (dateString?: string) => {
    if (!dateString) return "";
    try {
      return formatDistanceToNow(new Date(dateString), { addSuffix: true });
    } catch {
      return "";
    }
  };

  const handleQuickExit = () => {
    if (typeof window === "undefined") {
      return;
    }

    try {
      window.sessionStorage.setItem("quick_exit_at", new Date().toISOString());
    } catch {
      // Ignore storage failures.
    }

    void signOut();

    const path = location.pathname.toLowerCase();
    const quickExitPath = path.startsWith("/admin")
      ? "/admin/login"
      : path.startsWith("/counselor")
      ? "/counselor/login"
      : path.startsWith("/peer")
      ? "/peer/login"
      : path.startsWith("/student")
      ? "/student/login"
      : "/";

    navigate(quickExitPath, { replace: true });
  };

  const resolveNotificationDestination = (notification: {
    title?: string;
    message?: string;
    type?: string;
    meta?: Record<string, unknown> | null;
  }): string | null => {
    const title = String(notification.title || "").toLowerCase();
    const message = String(notification.message || "").toLowerCase();
    const meta = notification.meta || {};

    const currentPath = location.pathname.toLowerCase();
    const basePath = currentPath.startsWith("/admin")
      ? "/admin"
      : currentPath.startsWith("/counselor")
      ? "/counselor"
      : currentPath.startsWith("/peer")
      ? "/peer"
      : "/student";

    const getChatPath = () => {
      if (basePath === "/counselor") return "/counselor/messages";
      if (basePath === "/peer") return "/peer/chats";
      if (basePath === "/admin") return "/admin/dashboard";
      return "/student/chat";
    };

    const emergencyRequestId = Number((meta as { emergency_request_id?: unknown }).emergency_request_id);
    if (Number.isFinite(emergencyRequestId) && emergencyRequestId > 0) {
      if (basePath === "/admin" || role === "admin") return `/admin/alerts?emergency=${emergencyRequestId}`;
      if (basePath === "/peer" || role === "peer_counselor") return "/peer/escalations";
      if (basePath === "/counselor" || role === "counselor") return `/counselor/alerts?emergency=${emergencyRequestId}`;
      return "/student/appointments";
    }

    const metaPath = String((meta as { path?: unknown }).path || "").trim();
    if (metaPath.startsWith("/")) {
      return metaPath;
    }

    const chatSessionId = Number((meta as { chat_session_id?: unknown }).chat_session_id);
    if (Number.isFinite(chatSessionId) && chatSessionId > 0) {
      return `${getChatPath()}?session=${chatSessionId}`;
    }

    const appointmentId = Number((meta as { appointment_id?: unknown }).appointment_id);
    const kind = String((meta as { kind?: unknown }).kind || "").trim();
    if (kind === "incoming_call") {
      return role === "counselor" ? "/counselor/video" : "/student/video-call";
    }
    if (Number.isFinite(appointmentId) && appointmentId > 0) {
      if (basePath === "/admin") return "/admin/alerts";
      if (basePath === "/peer") return "/peer/dashboard";
      return `${basePath}/appointments`;
    }

    const looksLikeEmergency =
      notification.type === "panic" ||
      title.includes("panic") ||
      title.includes("emergency") ||
      title.includes("escalation") ||
      title.includes("crisis") ||
      title.includes("alert") ||
      title.includes("risk") ||
      message.includes("panic") ||
      message.includes("emergency") ||
      message.includes("escalat") ||
      message.includes("crisis") ||
      message.includes("alert") ||
      message.includes("risk");

    if (looksLikeEmergency) {
      if (basePath === "/admin" || role === "admin") return "/admin/alerts";
      if (basePath === "/peer" || role === "peer_counselor") return "/peer/escalations";
      if (basePath === "/counselor" || role === "counselor") return "/counselor/alerts";
      return "/student/chat";
    }

    if (title.includes("session cancelled") || message.includes("session cancelled")) {
      if (basePath === "/admin") return "/admin/alerts";
      if (basePath === "/peer") return "/peer/dashboard";
      return `${basePath}/appointments`;
    }

    if (title.includes("call") || message.includes("call") || notification.type === "call") {
      if (basePath === "/student") return "/student/video-call";
      if (basePath === "/counselor") return "/counselor/video";
      if (basePath === "/peer") return "/peer/dashboard";
      if (basePath === "/admin") return "/admin/dashboard";
    }

    if (title.includes("voice note") || message.includes("voice note")) {
      return getChatPath();
    }

    if (title.includes("appointment")) {
      if (basePath === "/admin") return "/admin/alerts";
      if (basePath === "/peer") return "/peer/dashboard";
      return `${basePath}/appointments`;
    }

    const assessmentAssigned =
      (meta as { assessment_assigned?: unknown }).assessment_assigned === true ||
      title.includes("assessment") ||
      message.includes("assessment assigned") ||
      message.includes("wellness assessment");

    if (assessmentAssigned) {
      if (basePath === "/counselor") return "/counselor/students";
      if (basePath === "/peer") return "/peer/dashboard";
      if (basePath === "/admin") return "/admin/dashboard";
      return "/student/diagnostic-assessment";
    }

    if (title.includes("session") || title.includes("message")) {
      return getChatPath();
    }

    if (title.includes("wellness")) {
      if (basePath === "/admin") return "/admin/dashboard";
      if (basePath === "/peer") return "/peer/dashboard";
      return `${basePath}/wellness`;
    }

    return null;
  };

  return (
    <div className={`sticky top-0 z-30 flex flex-col w-full ${className ?? ""}`}>
      <header className="flex min-w-0 items-center justify-between gap-2 border-b border-border bg-background/90 px-3 py-3 backdrop-blur-lg sm:gap-4 sm:px-4 sm:py-3.5 lg:px-6 lg:py-4">
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 lg:hidden"
            onClick={onMenuClick}
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <h1 className="min-w-0 truncate text-lg font-display font-bold text-foreground sm:text-xl lg:text-2xl">
            {title}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2 lg:gap-3">
          {role === "counselor" && (
            <>
              <Button
                variant={clockedOutToday ? "secondary" : "outline"}
                size="sm"
                onClick={() => setClockOutModalOpen(true)}
                className="hidden sm:inline-flex rounded-xl border-primary/30 hover:border-primary/60 bg-primary/5 text-primary text-xs font-semibold gap-1.5 shadow-sm"
              >
                <Moon className="h-4 w-4" />
                <span>{clockedOutToday ? "Shift Complete" : "Clock Out"}</span>
              </Button>
              <Button
                variant={clockedOutToday ? "secondary" : "outline"}
                size="icon"
                onClick={() => setClockOutModalOpen(true)}
                className="h-9 w-9 sm:hidden rounded-xl border-primary/30 text-primary"
                title={clockedOutToday ? "Shift Complete" : "Clock Out"}
              >
                <Moon className="h-4 w-4" />
              </Button>
            </>
          )}
          {role !== "student" && !location.pathname.toLowerCase().startsWith("/student") && (
            <>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleQuickExit}
                className="hidden sm:inline-flex"
              >
                <ShieldX className="h-4 w-4 mr-2" />
                Quick Exit
              </Button>
              <Button
                variant="destructive"
                size="icon"
                onClick={handleQuickExit}
                className="h-9 w-9 sm:hidden"
                aria-label="Quick exit"
              >
                <ShieldX className="h-4 w-4" />
              </Button>
            </>
          )}
          <SessionManagerDialog />
          <ThemeToggle />
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9"
                aria-label="Sound settings"
                onClick={() => primeNotificationAudioFromUserGesture()}
              >
                <Volume2 className="h-5 w-5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-auto max-w-[min(100vw-2rem,20rem)]">
              <p className="text-sm font-semibold mb-1">Sound & alerts</p>
              <NotificationSoundSettingsPanel />
            </PopoverContent>
          </Popover>
          <DropdownMenu onOpenChange={(open) => {
            if (open) {
              void refreshNotifications();
            }
          }}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative h-9 w-9"
                aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[1.05rem] h-[1.05rem] px-1 rounded-full bg-primary text-[10px] font-semibold leading-none text-primary-foreground flex items-center justify-center">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[calc(100vw-1rem)] max-w-[22rem] p-0">
              <div className="flex items-center justify-between px-3 py-2 border-b border-border/50">
                <p className="text-sm font-semibold">Notifications</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs"
                  disabled={unreadCount === 0}
                  onClick={() => void markAllAsRead()}
                >
                  <CheckCheck className="h-3.5 w-3.5 mr-1" />
                  Mark all
                </Button>
              </div>

              {isLoading ? (
                <div className="py-8 text-center text-muted-foreground text-sm">
                  <Loader2 className="h-4 w-4 animate-spin mx-auto mb-2" />
                  Loading notifications...
                </div>
              ) : notifications.length === 0 ? (
                <div className="py-8 px-4 text-center text-muted-foreground text-sm">
                  No notifications yet
                </div>
              ) : (
                <ScrollArea className="h-[min(24rem,70vh)]">
                  <div className="py-1">
                    {notifications.map((notification) => (
                      <button
                        key={notification.id}
                        type="button"
                        className={`group w-full text-left px-3 py-2.5 hover:bg-secondary/60 transition-colors border-b last:border-b-0 border-border/30 ${
                          notification.read ? "opacity-80" : ""
                        }`}
                        onClick={() => {
                          void markAsRead(notification.id);
                          const destination = resolveNotificationDestination(notification);
                          if (destination) {
                            navigate(destination);
                          }
                        }}
                      >
                        <div className="flex items-start gap-2">
                          <span
                            className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                              notification.read ? "bg-muted-foreground/40" : "bg-primary"
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-semibold break-words whitespace-normal leading-snug pr-1">
                                {notification.title}
                              </p>
                              <span className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0 pt-0.5">
                                {formatTimestamp(notification.created_at)}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5 break-words whitespace-normal leading-relaxed">
                              {notification.message}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label="Delete notification"
                            className="shrink-0 opacity-60 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity p-1 rounded hover:bg-destructive/10 hover:text-destructive"
                            onClick={(e) => {
                              e.stopPropagation(); // prevent triggering the parent onClick
                              void deleteNotification(notification.id);
                            }}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      </button>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {role === "counselor" && (
        <CounselorClockOutModal
          open={clockOutModalOpen}
          onOpenChange={setClockOutModalOpen}
          onClockedOut={() => setClockedOutToday(true)}
        />
      )}
    </div>
  );
};
