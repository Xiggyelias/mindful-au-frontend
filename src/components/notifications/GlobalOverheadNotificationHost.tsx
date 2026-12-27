import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { 
  AlertTriangle, 
  Bell, 
  Calendar,
  CheckCheck, 
  ChevronLeft, 
  ChevronRight, 
  MessageSquare,
  PhoneCall, 
  ShieldAlert, 
  Video, 
  X 
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useNotifications, AppNotification } from "@/hooks/useNotifications";
import { useAuth } from "@/hooks/useAuth";
import { 
  playEmergencyAlertSound, 
  playMessageNotificationSound 
} from "@/lib/sounds/notificationSoundManager";
import { cn } from "@/lib/utils";

/**
 * Resolves the destination URL for a given notification based on role and path.
 */
export function resolveNotificationRoute(
  notification: AppNotification,
  role?: string | null,
  currentPath = ""
): string | null {
  const title = String(notification.title || "").toLowerCase();
  const message = String(notification.message || "").toLowerCase();
  const meta = notification.meta || {};

  const cleanPath = currentPath.toLowerCase();
  const basePath = cleanPath.startsWith("/admin")
    ? "/admin"
    : cleanPath.startsWith("/counselor")
    ? "/counselor"
    : cleanPath.startsWith("/peer")
    ? "/peer"
    : "/student";

  const getChatPath = () => {
    if (basePath === "/counselor") return "/counselor/messages";
    if (basePath === "/peer") return "/peer/chats";
    if (basePath === "/admin") return "/admin/dashboard";
    return "/student/chat";
  };

  const emergencyRequestId = Number(meta.emergency_request_id);
  if (Number.isFinite(emergencyRequestId) && emergencyRequestId > 0) {
    if (basePath === "/admin" || role === "admin") return `/admin/alerts?emergency=${emergencyRequestId}`;
    if (basePath === "/peer" || role === "peer_counselor") return "/peer/escalations";
    if (basePath === "/counselor" || role === "counselor") return `/counselor/alerts?emergency=${emergencyRequestId}`;
    return "/student/appointments";
  }

  const metaPath = String(meta.path || "").trim();
  if (metaPath.startsWith("/")) {
    return metaPath;
  }

  const chatSessionId = Number(meta.chat_session_id);
  if (Number.isFinite(chatSessionId) && chatSessionId > 0) {
    return `${getChatPath()}?session=${chatSessionId}`;
  }

  const appointmentId = Number(meta.appointment_id);
  const kind = String(meta.kind || "").trim();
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
    return "/student/appointments";
  }

  if (title.includes("session cancelled") || message.includes("session cancelled")) {
    if (basePath === "/admin") return "/admin/alerts";
    if (basePath === "/peer") return "/peer/dashboard";
    return `${basePath}/appointments`;
  }

  if (kind === "call_update" || title.includes("call") || message.includes("call")) {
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

  if (
    meta.assessment_assigned === true ||
    title.includes("assessment") ||
    message.includes("assessment assigned") ||
    message.includes("wellness assessment")
  ) {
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
}

/**
 * Global Overhead Notification Host.
 * Mounted at the application root so notifications are visible across EVERY page.
 * Displays high-priority emergency alerts, call alerts, and incoming notifications
 * directly overhead with sound, haptics, and one-click actions.
 */
export function GlobalOverheadNotificationHost() {
  const { user, role, legalConsent } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { notifications, markAsRead, markAllAsRead } = useNotifications();

  const [activeIndex, setActiveIndex] = useState(0);
  const [dismissedLocallyIds, setDismissedLocallyIds] = useState<Set<number>>(new Set());
  const soundPlayedIdsRef = useRef<Set<number>>(new Set());

  // Do NOT render on public or unauthenticated pages (Landing page, login, register, OAuth
  // callbacks) or on the public legal documents.
  const isPublicPage =
    location.pathname === "/" ||
    location.pathname.startsWith("/oauth") ||
    location.pathname.startsWith("/legal") ||
    location.pathname.includes("/login") ||
    location.pathname.includes("/register");

  /**
   * A blocking screen owns the viewport.
   *
   * While the legal consent gate is up the user has not agreed to anything yet, and the gate
   * is the only thing they are meant to act on — dropping a wellness tip over its header is
   * both wrong-headed and, since the banner is fixed to the top, it covers the sign-out
   * control. Suppress until they are through.
   */
  const isBlockedByConsentGate = Boolean(legalConsent?.required);

  // Helper to categorize alerts accurately
  const getAlertCategory = (alert: AppNotification) => {
    const text = (alert.title + " " + alert.message).toLowerCase();
    const metaKind = String(alert.meta?.kind || "").toLowerCase();

    const isEmergency =
      alert.type === "panic" ||
      /panic|emergency|crisis|escalat|critical/i.test(text);

    const isCallInvite =
      (metaKind === "incoming_call" || /incoming (call|video|audio)|calling you|video call starting/i.test(text)) &&
      !/completed|cancelled|ended|missed/i.test(text);

    const isAppointmentCompleted =
      /appointment completed|session completed/i.test(text);

    const isAppointment =
      /appointment|booking/i.test(text);

    const isMessage =
      Boolean(alert.meta?.chat_session_id || alert.meta?.chat_message_id) ||
      /message|chat|voice note/i.test(text);

    return {
      isEmergency,
      isCallInvite,
      isAppointmentCompleted,
      isAppointment,
      isMessage,
    };
  };

  // Filter notifications for overhead display:
  // - High-priority (panic/emergency/fresh incoming call invites) are shown while unread.
  // - Routine chat messages are NEVER shown overhead (handled live by ChatIncomingNotificationHost).
  // - Incoming call invites MUST be fresh (within 60s) and deduplicated per appointment.
  // - Standard notices (appointments, diagnostics, etc.) are shown only if fresh (within last 48 hours).
  const activeAlerts = useMemo(() => {
    if (!user?.id || isPublicPage || isBlockedByConsentGate) return [];
    const now = Date.now();
    const cutoff = now - 48 * 60 * 60 * 1000;
    const CALL_RING_TTL_MS = 60_000;

    const currentSearchParams = new URLSearchParams(location.search);
    const currentPageAppointmentId = Number(currentSearchParams.get("appointment_id"));
    const isOnCallPage = location.pathname.includes("/video") || location.pathname.includes("/call");

    const seenCallAptIds = new Set<number>();

    return notifications.filter((n) => {
      if (n.read || dismissedLocallyIds.has(n.id)) return false;
      const cat = getAlertCategory(n);
      const createdAtMs = n.created_at ? new Date(n.created_at).getTime() : 0;

      if (cat.isCallInvite) {
        // A call invite older than 60 seconds is expired and must never show as an active ring banner
        if (createdAtMs > 0 && now - createdAtMs > CALL_RING_TTL_MS) {
          return false;
        }

        const aptId = Number(n.meta?.appointment_id);
        // Do not display overhead incoming banner if user is already inside this exact appointment's room
        if (isOnCallPage && Number.isFinite(aptId) && aptId > 0 && aptId === currentPageAppointmentId) {
          return false;
        }

        // Deduplicate: only show one incoming invite per appointment to prevent duplicate/overlapping banners
        if (Number.isFinite(aptId) && aptId > 0) {
          if (seenCallAptIds.has(aptId)) return false;
          seenCallAptIds.add(aptId);
        }
        return true;
      }

      if (cat.isEmergency) return true;

      // Chat messages are handled exclusively with live toasts by ChatIncomingNotificationHost;
      // they must never hijack or clutter the global overhead banner.
      if (cat.isMessage) return false;

      return createdAtMs >= cutoff;
    }).slice(0, 5);
  }, [
    notifications,
    user?.id,
    isPublicPage,
    isBlockedByConsentGate,
    dismissedLocallyIds,
    location.pathname,
    location.search,
  ]);

  // Sort: Emergency & Panic first, then call alerts, then other notices
  const sortedAlerts = useMemo(() => {
    return [...activeAlerts].sort((a, b) => {
      const catA = getAlertCategory(a);
      const catB = getAlertCategory(b);

      if (catA.isEmergency && !catB.isEmergency) return -1;
      if (!catA.isEmergency && catB.isEmergency) return 1;

      if (catA.isCallInvite && !catB.isCallInvite) return -1;
      if (!catA.isCallInvite && catB.isCallInvite) return 1;

      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });
  }, [activeAlerts]);

  const bannerRef = useRef<HTMLElement | null>(null);

  const isVisible =
    Boolean(user?.id) && !isPublicPage && !isBlockedByConsentGate && sortedAlerts.length > 0;

  /**
   * Publish the banner's state and measured height to the document element.
   *
   * The banner is `position: fixed`, so without this it simply sits on top of whatever the
   * page has at the top of the viewport — on a dashboard that is the sticky header, whose
   * logo and sign-out control it hides. `--overhead-banner-height` lets the stylesheet make
   * real room for it and park sticky headers underneath (see index.css). The height is
   * measured rather than hard-coded because the banner wraps to two lines on narrow screens.
   */
  useEffect(() => {
    const root = document.documentElement;

    if (!isVisible) {
      delete root.dataset.overheadActive;
      root.style.removeProperty("--overhead-banner-height");

      return;
    }

    root.dataset.overheadActive = "true";

    const node = bannerRef.current;
    if (!node) return;

    const applyHeight = () => {
      root.style.setProperty("--overhead-banner-height", `${Math.ceil(node.getBoundingClientRect().height)}px`);
    };

    applyHeight();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", applyHeight);

      return () => window.removeEventListener("resize", applyHeight);
    }

    const observer = new ResizeObserver(applyHeight);
    observer.observe(node);

    return () => observer.disconnect();
  }, [isVisible, activeIndex, sortedAlerts.length]);

  // Clear the reservation on unmount so a stale offset cannot outlive the banner.
  useEffect(
    () => () => {
      delete document.documentElement.dataset.overheadActive;
      document.documentElement.style.removeProperty("--overhead-banner-height");
    },
    []
  );

  // Keep active index in bounds
  useEffect(() => {
    if (activeIndex >= sortedAlerts.length && sortedAlerts.length > 0) {
      setActiveIndex(sortedAlerts.length - 1);
    }
  }, [sortedAlerts.length, activeIndex]);

  // Sound triggers for new high-priority alerts
  useEffect(() => {
    if (sortedAlerts.length === 0) return;

    for (const alert of sortedAlerts) {
      if (!soundPlayedIdsRef.current.has(alert.id)) {
        soundPlayedIdsRef.current.add(alert.id);

        const cat = getAlertCategory(alert);
        if (cat.isEmergency) {
          playEmergencyAlertSound();
          if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
            try {
              navigator.vibrate([200, 100, 200, 100, 200]);
            } catch {
              // ignore
            }
          }
        } else if (cat.isCallInvite) {
          playMessageNotificationSound();
        }
      }
    }
  }, [sortedAlerts]);

  if (!user?.id || isPublicPage || isBlockedByConsentGate || sortedAlerts.length === 0) {
    return null;
  }

  const currentAlert = sortedAlerts[activeIndex] || sortedAlerts[0];
  const destination = resolveNotificationRoute(currentAlert, role, location.pathname);
  const cat = getAlertCategory(currentAlert);

  const handleDismiss = (id: number) => {
    setDismissedLocallyIds((prev) => new Set(prev).add(id));
    void markAsRead(id);
  };

  const handleActionClick = (alert: AppNotification) => {
    void markAsRead(alert.id);
    setDismissedLocallyIds((prev) => new Set(prev).add(alert.id));
    if (destination) {
      navigate(destination);
    }
  };

  const handleDismissAll = () => {
    setDismissedLocallyIds(new Set(sortedAlerts.map((n) => n.id)));
    void markAllAsRead();
  };

  return (
    <aside
      ref={bannerRef}
      role="region"
      aria-label="Overhead notifications"
      className={cn(
        "fixed top-0 inset-x-0 z-[120] w-full shadow-2xl transition-all duration-300 animate-in slide-in-from-top-4",
        // Colour is reserved for things that are actually urgent. An everyday notice —
        // a wellness tip, a new message — used to arrive as a blue gradient bar with
        // hardcoded white text, which made it the loudest element on every page (and
        // unreadable in light mode), and put a third colour system above a red-branded
        // app. Routine notices are now a neutral surface; only an emergency, a call
        // invite or a completed appointment earn a colour, and then they get a solid one.
        cat.isEmergency
          ? "bg-destructive text-destructive-foreground border-b-2 border-destructive/60"
          : cat.isCallInvite
          ? "bg-warning text-warning-foreground border-b border-warning/60"
          : cat.isAppointmentCompleted
          ? "bg-success text-success-foreground border-b border-success/60"
          : "bg-card text-foreground border-b border-border"
      )}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-3 py-2 sm:px-6 sm:py-2.5">
        {/* Left: Indicator, Tag, Title & Message */}
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
          {/* Beacon */}
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            {cat.isEmergency ? (
              <>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-current" />
              </>
            ) : cat.isCallInvite ? (
              <>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-warning opacity-90" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-warning" />
              </>
            ) : (
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" />
            )}
          </span>

          {/* Icon + Badge */}
          <div className="flex shrink-0 items-center gap-1.5">
            {cat.isEmergency ? (
              <ShieldAlert className="h-4 w-4 shrink-0 animate-pulse" />
            ) : cat.isCallInvite ? (
              <Video className="h-4 w-4 shrink-0 animate-bounce" />
            ) : cat.isAppointmentCompleted || cat.isAppointment ? (
              <Calendar className="h-4 w-4 shrink-0" />
            ) : cat.isMessage ? (
              <MessageSquare className="h-4 w-4 shrink-0 text-primary" />
            ) : (
              <Bell className="h-4 w-4 shrink-0 text-primary" />
            )}

            <Badge
              variant="outline"
              className={cn(
                "border-current/30 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5",
                cat.isEmergency
                  ? "border-white/50 bg-black/15 text-current"
                  : cat.isCallInvite
                  ? "bg-warning-surface text-warning"
                  : cat.isAppointmentCompleted
                  ? "bg-success-surface text-success border-success/30"
                  : cat.isAppointment
                  ? "bg-info-surface text-info border-info/30"
                  : "bg-info-surface text-info"
              )}
            >
              {cat.isEmergency
                ? "Emergency Alert"
                : cat.isCallInvite
                ? "Incoming Call"
                : cat.isAppointmentCompleted
                ? "Appointment Completed"
                : cat.isAppointment
                ? "Appointment"
                : cat.isMessage
                ? "Message"
                : "Notice"}
            </Badge>
          </div>

          {/* Text preview */}
          <div className="min-w-0 flex-1 truncate text-xs sm:text-sm">
            <span className="font-bold mr-1.5">{currentAlert.title}:</span>
            <span className="font-normal opacity-95">{currentAlert.message}</span>
          </div>

          {/* Pager if multiple alerts */}
          {sortedAlerts.length > 1 && (
            <div className="hidden items-center gap-1 sm:flex shrink-0 text-[11px] font-semibold bg-black/25 px-2 py-0.5 rounded-full">
              <span>
                {activeIndex + 1} of {sortedAlerts.length}
              </span>
              <button
                type="button"
                className="hover:opacity-80 p-0.5"
                onClick={() =>
                  setActiveIndex((prev) =>
                    prev > 0 ? prev - 1 : sortedAlerts.length - 1
                  )
                }
                title="Previous alert"
                aria-label="Previous alert"
              >
                <ChevronLeft className="h-3 w-3" />
              </button>
              <button
                type="button"
                className="hover:opacity-80 p-0.5"
                onClick={() =>
                  setActiveIndex((prev) =>
                    prev < sortedAlerts.length - 1 ? prev + 1 : 0
                  )
                }
                title="Next alert"
                aria-label="Next alert"
              >
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        {/* Right: Actions */}
        <div className="flex shrink-0 items-center gap-2">
          {destination && (
            <Button
              type="button"
              size="sm"
              className={cn(
                "h-7 px-3 text-xs font-bold shadow-md transition-all rounded-full",
                cat.isEmergency
                  ? "bg-destructive-foreground text-destructive-fill hover:bg-destructive-foreground/90"
                  : cat.isCallInvite
                  ? "bg-warning-foreground text-warning-fill hover:bg-warning-foreground/90"
                  : cat.isAppointmentCompleted
                  ? "bg-success-foreground text-success hover:bg-success-foreground/90"
                  : "bg-primary text-primary-foreground hover:bg-primary/90"
              )}
              onClick={() => handleActionClick(currentAlert)}
            >
              {cat.isEmergency
                ? "Respond Now"
                : cat.isCallInvite
                ? "Join Call"
                : cat.isAppointmentCompleted
                ? "View Summary"
                : cat.isAppointment
                ? "View Schedule"
                : "Open"}
            </Button>
          )}

          {sortedAlerts.length > 1 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px] hover:bg-black/10 hover:text-current rounded-full hidden md:inline-flex"
              onClick={handleDismissAll}
            >
              <CheckCheck className="mr-1 h-3 w-3" />
              Dismiss All
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 opacity-90 hover:bg-current/15 hover:opacity-100 rounded-full"
            onClick={() => handleDismiss(currentAlert.id)}
            title="Dismiss alert"
            aria-label="Dismiss alert"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </aside>
  );
}
