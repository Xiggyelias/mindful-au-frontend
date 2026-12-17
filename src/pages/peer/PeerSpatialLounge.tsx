import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Radio,
  Users,
  MessageSquare,
  Maximize2,
  Minimize2,
  ArrowLeft,
  Volume2,
  Heart,
  Shield,
  Loader2,
  Send,
  RefreshCw,
  Sparkles,
  UserCheck,
  Headphones,
  X,
  XCircle,
  Menu,
  VolumeX,
} from "lucide-react";
import { DashboardSidebar } from "@/components/DashboardSidebar";
import { DashboardHeader } from "@/components/DashboardHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { api, getApiErrorMessage } from "@/lib/api";
import { toast } from "sonner";
import { peerCounselorNavItems } from "@/config/counselorNavItems";
import { studentNavItems } from "@/config/studentNavItems";
import { SpatialMeadow } from "@/components/peer/SpatialMeadow";
import { SpatialAudioControls } from "@/components/peer/SpatialAudioControls";
import { PeerProfileAliasModal } from "@/components/peer/PeerProfileAliasModal";
import { PeerStudentLinkerModal, AssignedStudentItem } from "@/components/peer/PeerStudentLinkerModal";
import { SpatialAudioManager } from "@/lib/spatialAudio";
import { MEADOW_SPEAKER_POS, SPATIAL_HEARING_RADIUS } from "@/lib/spatialWorld";
import { AvatarStyle, FloatingReaction, LoungeChatMessage, LoungeParticipant } from "@/types/spatialLounge";
import { Room, RoomEvent, RemoteTrack, Track, LocalTrackPublication } from "livekit-client";
import { supabase } from "@/integrations/supabase/client";
import { getWebRtcIceServers } from "@/lib/videoCall";

// Re-exported for existing import sites; the value itself lives in @/lib/spatialWorld so the
// renderer and the audio graph cannot drift apart.
export { SPATIAL_HEARING_RADIUS };

/** Position broadcasts are coalesced to this interval (key-repeat fires far faster). */
const MOVE_BROADCAST_INTERVAL_MS = 60;
/** Presence track() updates are throttled so walking never floods Supabase Presence. */
const PRESENCE_TRACK_INTERVAL_MS = 1000;
/** Preserve a participant seen via broadcast even if presence hasn't propagated yet. */
const BROADCAST_GRACE_MS = 12_000;

/** Strip the role prefix LiveKit identities carry, so legacy ids still resolve. */
const canonicalId = (value: string | number | null | undefined): string =>
  String(value ?? "").replace(/^(peer_counselor|counselor|student|admin)-/, "");

const makeEventId = (prefix: string): string =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const PeerSpatialLounge = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get("session_id");
  // `user` carries a `roles[]` array, never a flat `role` — reading `user.role` here always
  // produced `undefined`, so every client in the lounge believed it was a student: assigned
  // students were never fetched, both peers were "polite" in WebRTC negotiation (so offer
  // glare was never resolved), and the counselor's lounge invitation was never cancelled on
  // exit. `role` from useAuth() is the resolved, approved role.
  const { user, role: authRole } = useAuth();

  const isPeerCounselor = authRole === "peer_counselor";
  const authUserId = canonicalId(user?.id);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showChatHistory, setShowChatHistory] = useState(false);
  const [isLoadingSession, setIsLoadingSession] = useState(Boolean(sessionId));
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false);

  // Assigned students linking state (Peer Counselor)
  const [assignedStudents, setAssignedStudents] = useState<AssignedStudentItem[]>([]);
  const [isLoadingAssigned, setIsLoadingAssigned] = useState(false);
  const [showLinkerModal, setShowLinkerModal] = useState(false);
  const [isSendingInvite, setIsSendingInvite] = useState(false);
  const [isCancellingInvite, setIsCancellingInvite] = useState(false);

  // Audio & LiveKit State
  const [isMicActive, setIsMicActive] = useState(false);
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState<string>("default");
  const [isAmbientPlaying, setIsAmbientPlaying] = useState(false);
  const [livekitConnected, setLivekitConnected] = useState(false);

  // Real-time microphone audio level
  const [micLevel, setMicLevel] = useState<number>(0);
  const micAnalyserAnimationRef = useRef<number | null>(null);
  const micAnalyserCleanupRef = useRef<(() => void) | null>(null);

  // WebRTC direct peer connection fallback ref
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const supabaseChannelRef = useRef<any>(null);
  const iceCandidateQueueRef = useRef<RTCIceCandidateInit[]>([]);
  const pendingDirectNegotiationRef = useRef<boolean>(false);

  const audioManagerRef = useRef<SpatialAudioManager | null>(null);
  const livekitRoomRef = useRef<Room | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  /** Audio publication currently on the LiveKit room, so unmuting never double-publishes. */
  const livekitAudioPubRef = useRef<LocalTrackPublication | null>(null);
  /** Last time a move was pushed onto the wire, plus any trailing move still owed. */
  const lastMoveSentAtRef = useRef(0);
  const lastPresenceTrackAtRef = useRef(0);
  const pendingMoveRef = useRef<{ x: number; y: number } | null>(null);
  const moveFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const presenceFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const participantUpdatedAtRef = useRef<Map<string, number>>(new Map());
  const participantLastSeenAtRef = useRef<Map<string, number>>(new Map());
  const seenEventIdsRef = useRef<Set<string>>(new Set());

  // Local user state
  const defaultName =
    user?.profile?.full_name ||
    (user?.email ? user.email.split("@")[0] : isPeerCounselor ? "Peer Counselor" : "Student");

  const [localParticipant, setLocalParticipant] = useState<LoungeParticipant>({
    // Replaced by the server's canonical lounge identity as soon as the token arrives.
    id: canonicalId(user?.id) || "guest",
    name: defaultName,
    role: isPeerCounselor ? "peer_counselor" : "student",
    avatar: isPeerCounselor ? "dino-blue" : "dino-green",
    x: isPeerCounselor ? 400 : 600,
    y: 320,
    isTalking: false,
    isMuted: true,
    isLocal: true,
  });

  const localParticipantRef = useRef(localParticipant);
  useEffect(() => {
    localParticipantRef.current = localParticipant;
  }, [localParticipant]);

  // Keep role/id aligned as soon as auth hydrates asynchronously.
  useEffect(() => {
    if (!authUserId && !authRole) return;
    setLocalParticipant((prev) => {
      const nextId = prev.id === "guest" && authUserId ? authUserId : prev.id;
      const nextRole =
        authRole && prev.role !== authRole ? authRole : prev.role;
      if (nextId === prev.id && nextRole === prev.role) return prev;
      const next = { ...prev, id: nextId, role: nextRole };
      localParticipantRef.current = next;
      return next;
    });
  }, [authUserId, authRole]);

  const isMicActiveRef = useRef(isMicActive);
  useEffect(() => {
    isMicActiveRef.current = isMicActive;
  }, [isMicActive]);

  const makingOfferRef = useRef<boolean>(false);
  const isSettingRemoteAnswerPendingRef = useRef<boolean>(false);

  // Assigned Partner State - strictly 1-on-1, NO dummy mock bots
  const [partnerInfo, setPartnerInfo] = useState<{
    /** Canonical lounge identity (same id LiveKit and presence use), not the raw user id. */
    id: string;
    name: string;
    role: string;
    avatar: string;
  } | null>(null);
  const partnerInfoRef = useRef(partnerInfo);
  useEffect(() => {
    partnerInfoRef.current = partnerInfo;
  }, [partnerInfo]);

  const [participants, setParticipants] = useState<LoungeParticipant[]>([]);
  const participantsRef = useRef(participants);
  useEffect(() => {
    participantsRef.current = participants;
  }, [participants]);

  /**
   * Live status of the Supabase Realtime channel.
   *
   * `channel.send()` and `channel.track()` quietly do nothing until the channel is
   * SUBSCRIBED, and both were fire-and-forget. If the subscription errored or timed out,
   * every position and voice-activity update was dropped with no sign of it: your partner
   * never saw you move or speak, and nothing in the UI said why.
   */
  const supabaseStatusRef = useRef<string>("INIT");
  /** Latch so a dead transport warns once, not on every voice-activity flip. */
  const loggedDeadTransportRef = useRef(false);

  const remoteSenderIdRef = useRef<string | null>(null);
  const lastLeaveToastTimeRef = useRef<Record<string, number>>({});
  const lastJoinToastTimeRef = useRef<Record<string, number>>({});

  const rememberEventId = useCallback((eventId: string | undefined | null): boolean => {
    if (!eventId) return true;
    const seen = seenEventIdsRef.current;
    if (seen.has(eventId)) return false;
    seen.add(eventId);
    if (seen.size > 200) {
      const oldest = seen.values().next().value;
      if (oldest) seen.delete(oldest);
    }
    return true;
  }, []);

  /**
   * Merge a remote participant into state under its canonical id.
   *
   * Every transport (LiveKit room events, LiveKit data channel, Supabase broadcast and
   * Supabase presence) funnels through here, so one person can only ever occupy one avatar
   * and one audio node no matter how many of those transports report them. Undefined fields
   * never overwrite a value already known — a bare "they joined" event must not reset a
   * partner who has already walked somewhere.
   */
  const upsertRemoteParticipant = useCallback(
    (rawId: string, patch: Partial<LoungeParticipant> & { ts?: number } = {}) => {
      const id = canonicalId(rawId);
      if (!id || id === localParticipantRef.current.id) return;

      participantLastSeenAtRef.current.set(id, Date.now());
      if (typeof patch.ts === "number") {
        const lastTs = participantUpdatedAtRef.current.get(id) ?? 0;
        if (patch.ts < lastTs) {
          return;
        }
        participantUpdatedAtRef.current.set(id, patch.ts);
      }

      remoteSenderIdRef.current = id;

      setParticipants((prev) => {
        const idx = prev.findIndex((p) => p.id === id);
        const { ts: _ts, ...rest } = patch;
        const defined = Object.fromEntries(
          Object.entries(rest).filter(([, v]) => v !== undefined)
        ) as Partial<LoungeParticipant>;

        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...defined, id, isLocal: false };
          return next;
        }

        const fallbackRole =
          localParticipantRef.current.role === "peer_counselor" ? "student" : "peer_counselor";
        return [
          ...prev,
          {
            name: partnerInfoRef.current?.name || (fallbackRole === "student" ? "Student" : "Peer Counselor"),
            role: fallbackRole,
            avatar: (fallbackRole === "student" ? "dino-green" : "dino-blue") as AvatarStyle,
            x: fallbackRole === "student" ? 600 : 400,
            y: 320,
            isTalking: false,
            isMuted: true,
            ...defined,
            // `id` is set last: a payload may legitimately carry a raw (un-normalised) id and
            // must never override the canonical one we keyed everything else under.
            id,
            isLocal: false,
          } as LoungeParticipant,
        ];
      });
    },
    []
  );

  const [chatMessages, setChatMessages] = useState<LoungeChatMessage[]>([]);
  const conversationMessages = chatMessages.filter((m) => m.senderId !== "system");

  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);

  // Cancel active meadow invitation so it disappears from student dashboard
  const handleCancelInvite = useCallback(async () => {
    if (!sessionId) return;
    try {
      setIsCancellingInvite(true);
      await api.cancelSessionSpatialLounge(sessionId);
      toast.success(
        `Meadow invitation cancelled for ${partnerInfo?.name ||"student"}. The banner has been removed from their dashboard.`
      );
      navigate("/peer/dashboard");
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to cancel invitation"));
    } finally {
      setIsCancellingInvite(false);
    }
  }, [sessionId, partnerInfo?.name, navigate]);

  // Navigation back to chat
  const handleBackToChat = useCallback(() => {
    // Notify peer immediately that we are leaving so our avatar vanishes on their screen
    if (supabaseChannelRef.current) {
      try {
        void supabaseChannelRef.current.send({
          type: "broadcast",
          event: "spatial-leave",
          payload: {
            id: localParticipantRef.current.id,
            name: localParticipantRef.current.name,
          },
        });
        void supabaseChannelRef.current.untrack();
      } catch (err) {
        console.warn("Error sending spatial-leave:", err);
      }
    }

    if (livekitRoomRef.current) {
      try {
        void livekitRoomRef.current.disconnect();
      } catch (err) {
        console.warn("LiveKit disconnect error:", err);
      }
    }

    if (isPeerCounselor && sessionId) {
      void api.cancelSessionSpatialLounge(sessionId).catch(() => {});
    }

    if (isPeerCounselor) {
      navigate(sessionId ? `/peer/chats?session_id=${sessionId}` : "/peer/chats");
    } else {
      navigate(sessionId ? `/student/chat?session_id=${sessionId}` : "/student/chat");
    }
  }, [isPeerCounselor, navigate, sessionId]);

  // Native Fullscreen toggle with fallback
  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
        setIsFullscreen(true);
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        }
        setIsFullscreen(false);
      }
    } catch (err) {
      console.warn("Fullscreen toggle fallback:", err);
      setIsFullscreen((prev) => !prev);
    }
  }, []);

  // Sync state if user exits via ESC key or browser F11
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
    };
  }, []);

  // Keyboard shortcut: Press 'F' to toggle fullscreen when not typing
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        void handleToggleFullscreen();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleToggleFullscreen]);

  // Fetch assigned students for the peer counselor
  const fetchAssignedStudents = useCallback(
    async (autoLinkIfSingle = false) => {
      if (!isPeerCounselor) return;
      try {
        setIsLoadingAssigned(true);
        const students = await api.getPeerAssignedStudents();
        setAssignedStudents(students);

        // Auto-link if exactly 1 assigned student and no sessionId currently selected
        if (autoLinkIfSingle && !sessionId && students.length === 1) {
          const single = students[0];
          toast.success(`Auto-linked with assigned student ${single.student_name}`);
          void api.requestSessionSpatialLounge(single.session_id).catch(() => {});
          navigate(`/peer/spatial-lounge?session_id=${single.session_id}`, { replace: true });
        } else if (autoLinkIfSingle && !sessionId && students.length > 1) {
          // If multiple students and none selected, open linker modal for choice
          setShowLinkerModal(true);
        }
      } catch (err) {
        console.warn("Failed to fetch assigned students:", err);
      } finally {
        setIsLoadingAssigned(false);
      }
    },
    [isPeerCounselor, sessionId, navigate]
  );

  // Link / Switch to an assigned student
  const handleSelectStudent = async (student: AssignedStudentItem) => {
    try {
      toast.loading(`Linking with ${student.student_name}...`, { id: "link-student" });
      await api.requestSessionSpatialLounge(student.session_id);
      toast.success(`Linked with ${student.student_name}! Meadow invitation sent.`, { id: "link-student" });
      navigate(`/peer/spatial-lounge?session_id=${student.session_id}`);
      void fetchAssignedStudents(false);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to link with student"), { id: "link-student" });
    }
  };

  // Resend meadow invitation ping to student
  const handleResendInvite = async () => {
    if (!sessionId) return;
    try {
      setIsSendingInvite(true);
      await api.requestSessionSpatialLounge(sessionId);
      toast.success(
        `Invitation ping re-sent to ${partnerInfo?.name ||"student"}! They'll see it on their dashboard.`
      );
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to send invitation ping"));
    } finally {
      setIsSendingInvite(false);
    }
  };

  // Load assigned students on mount for peer counselor
  useEffect(() => {
    if (isPeerCounselor) {
      void fetchAssignedStudents(true);
    }
  }, [isPeerCounselor]);

  // Initialize Spatial Audio Manager & enumerate devices
  useEffect(() => {
    const manager = new SpatialAudioManager(SPATIAL_HEARING_RADIUS);
    // Keep the gramophone's audio position identical to where the meadow draws it.
    manager.setSpeakerPosition(MEADOW_SPEAKER_POS);
    manager.setPlaybackBlockedListener((blocked) => {
      setAudioPlaybackBlocked(blocked);
    });
    audioManagerRef.current = manager;

    // Unlock browser audio context and LiveKit audio playback on user gestures
    const unlockAudio = () => {
      void manager.resumeAll();
      if (livekitRoomRef.current && !livekitRoomRef.current.canPlaybackAudio) {
        void livekitRoomRef.current.startAudio().catch(() => {});
      }
    };
    window.addEventListener("pointerdown", unlockAudio, { passive: true });
    window.addEventListener("keydown", unlockAudio, { passive: true });

    // Enumerate microphones
    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          const audioInputs = devices.filter((d) => d.kind === "audioinput");
          setAudioInputDevices(audioInputs);
          if (audioInputs[0]?.deviceId) {
            setSelectedAudioDeviceId((curr) =>
              curr === "default" ? audioInputs[0].deviceId : curr
            );
          }
        })
        .catch((err) => console.warn("Failed to enumerate devices:", err));
    }

    return () => {
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      if (micAnalyserAnimationRef.current) {
        cancelAnimationFrame(micAnalyserAnimationRef.current);
        micAnalyserAnimationRef.current = null;
      }
      micAnalyserCleanupRef.current?.();
      micAnalyserCleanupRef.current = null;
      manager.cleanup();
      if (livekitRoomRef.current) {
        void livekitRoomRef.current.disconnect();
        livekitRoomRef.current = null;
      }
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
        peerConnectionRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleEnableAudio = useCallback(async () => {
    const ok = (await audioManagerRef.current?.resumeAll()) ?? false;
    if (livekitRoomRef.current) {
      try {
        await livekitRoomRef.current.startAudio();
      } catch {
        // Still blocked or no LiveKit room
      }
    }
    if (ok || (livekitRoomRef.current?.canPlaybackAudio ?? false)) {
      setAudioPlaybackBlocked(false);
    }
  }, []);

  const stopMicAnalyser = useCallback(() => {
    if (micAnalyserAnimationRef.current) {
      cancelAnimationFrame(micAnalyserAnimationRef.current);
      micAnalyserAnimationRef.current = null;
    }
    micAnalyserCleanupRef.current?.();
    micAnalyserCleanupRef.current = null;
  }, []);

  const refreshAudioDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = devices.filter((d) => d.kind === "audioinput");
      setAudioInputDevices(audioInputs);
    } catch (err) {
      console.warn("Failed to enumerate devices:", err);
    }
  }, []);

  const getMicrophoneStream = useCallback(async (deviceId: string): Promise<MediaStream> => {
    if (deviceId && deviceId !== "default") {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: { deviceId: { exact: deviceId } },
          video: false,
        });
      } catch (err: any) {
        if (err?.name === "OverconstrainedError" || err?.name === "NotFoundError") {
          return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        }
        throw err;
      }
    }
    return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  }, []);



  // Connect to LiveKit / Session Spatial Lounge Token
  useEffect(() => {
    let isCancelled = false;

    const connectSessionLounge = async () => {
      if (sessionId && !authUserId) return;
      try {
        setIsLoadingSession(true);

        // Disconnect previous livekit room when switching sessions
        if (livekitRoomRef.current) {
          void livekitRoomRef.current.disconnect();
          livekitRoomRef.current = null;
          livekitAudioPubRef.current = null;
          setLivekitConnected(false);
        }

        let res: any = null;

        let savedProfile: { name?: string; avatar?: AvatarStyle } | null = null;
        const profileStorageKey = `spatial-profile:${sessionId ?? "public"}:${authUserId || "anon"}`;
        try {
          const rawSaved = sessionStorage.getItem(profileStorageKey);
          if (rawSaved) savedProfile = JSON.parse(rawSaved);
        } catch {
          savedProfile = null;
        }

        if (sessionId) {
          // Session-bound 1-on-1 private lounge
          res = await api.getSessionSpatialLoungeToken(sessionId, {
            avatar: savedProfile?.avatar || localParticipantRef.current.avatar,
            explicit_avatar: Boolean(savedProfile?.avatar),
          });
        } else if (isPeerCounselor) {
          // Generic lounge for peer counselor if no session specified
          res = await api.getSpatialLoungeToken({
            name: savedProfile?.name || localParticipantRef.current.name,
            avatar: savedProfile?.avatar || localParticipantRef.current.avatar,
          });
        }

        if (isCancelled) return;

        if (res?.user) {
          const verifiedUser = {
            // `identity` is the id the LiveKit room will use. Presence, broadcast moves and
            // the audio-node keys must all agree with it or spatial attenuation silently
            // stops working (position updates arrive under an id that has no audio node).
            id: canonicalId(res.user.identity ?? res.user.id),
            name: savedProfile?.name || res.user.name || localParticipantRef.current.name,
            role: res.user.role || localParticipantRef.current.role,
            avatar: (savedProfile?.avatar || (res.user.avatar as AvatarStyle) || localParticipantRef.current.avatar) as AvatarStyle,
            x: res.user.initial_x ?? localParticipantRef.current.x,
            y: res.user.initial_y ?? localParticipantRef.current.y,
          };
          const mergedLocal: LoungeParticipant = {
            ...localParticipantRef.current,
            ...verifiedUser,
          };
          // Update the ref synchronously so immediately emitted presence/signal payloads
          // already carry the server-verified identity and role.
          localParticipantRef.current = mergedLocal;
          setLocalParticipant(mergedLocal);

          // Re-track presence under the server's canonical identity once subscribed.
          if (supabaseChannelRef.current && supabaseStatusRef.current === "SUBSCRIBED") {
            const presencePayload = {
              ...verifiedUser,
              isTalking: mergedLocal.isTalking,
              isMuted: !isMicActiveRef.current,
              ts: Date.now(),
            };
            lastPresenceTrackAtRef.current = Date.now();
            void supabaseChannelRef.current.track(presencePayload);
            void supabaseChannelRef.current.send({
              type: "broadcast",
              event: "spatial-join",
              payload: presencePayload,
            });
          }
        }

        if (res?.assigned_partner) {
          const partnerId = canonicalId(res.assigned_partner.identity ?? res.assigned_partner.id);
          setPartnerInfo({
            ...res.assigned_partner,
            id: partnerId,
          });
          const partnerAvatar = (res.assigned_partner.avatar || (isPeerCounselor ? "dino-green" : "dino-blue")) as AvatarStyle;

          // Seed the partner into the participant list from the server's record.
          //
          // Without this the partner only ever entered through a presence/broadcast event,
          // whose creation branch guesses the avatar from the role (dino-green/dino-blue).
          // Anyone who had chosen a different avatar therefore appeared to their partner as
          // the wrong creature while seeing themselves as the right one — the two screens
          // disagreed about who was who. The server knows the real avatar, so use it, and
          // let later move payloads correct the position.
          if (partnerId) {
            upsertRemoteParticipant(partnerId, {
              name: res.assigned_partner.name,
              role: res.assigned_partner.role || (isPeerCounselor ? "student" : "peer_counselor"),
              avatar: partnerAvatar,
            });
          }

          setChatMessages((prev) => [
            ...prev,
            {
              id: `msg-partner-${Date.now()}`,
              senderId: "system",
              senderName: "Heart-to-Heart Meadow",
              avatar: partnerAvatar,
              text: `Paired with ${res.assigned_partner.name}. Waiting for them to enter the meadow...`,
              timestamp: "Just now",
            },
          ]);
        } else if (!sessionId) {
          // If standalone and no partner, start clean
          setPartnerInfo(null);
          setParticipants([]);
        }

        if (res?.mode === "livekit" && res?.token && res?.url) {
          const room = new Room({
            adaptiveStream: true,
            dynacast: true,
          });

          livekitRoomRef.current = room;

          room.on(RoomEvent.Connected, () => {
            if (isCancelled) return;
            // LiveKit SFU is authoritative once connected — tear down any fallback P2P
            // connection so both transports never fight over the same audio element.
            if (peerConnectionRef.current) {
              peerConnectionRef.current.close();
              peerConnectionRef.current = null;
              iceCandidateQueueRef.current = [];
            }
            setLivekitConnected(true);
            if (!room.canPlaybackAudio) {
              setAudioPlaybackBlocked(true);
            }
            toast.success("Connected to Heart-to-Heart Spatial Audio Meadow!");

            // Populate any existing remote participants already in the room
            if (room.remoteParticipants && room.remoteParticipants.size > 0) {
              room.remoteParticipants.forEach((p) => {
                upsertRemoteParticipant(canonicalId(p.identity), { name: p.name || undefined });
              });
            }

            // If user already turned on their mic before LiveKit finished connecting,
            // publish the track onto the LiveKit room now.
            const activeTrack = localStreamRef.current?.getAudioTracks()[0];
            if (isMicActiveRef.current && activeTrack && activeTrack.readyState === "live" && !livekitAudioPubRef.current) {
              void room.localParticipant
                .publishTrack(activeTrack, { source: Track.Source.Microphone })
                .then((pub) => {
                  livekitAudioPubRef.current = pub ?? null;
                })
                .catch((err) => console.warn("Failed to publish existing mic to LiveKit:", err));
            }
          });

          room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
            setAudioPlaybackBlocked(!room.canPlaybackAudio);
          });

          room.on(RoomEvent.Disconnected, () => {
            setLivekitConnected(false);
            livekitAudioPubRef.current = null;
          });

          room.on(RoomEvent.TrackMuted, (publication, participant) => {
            if (publication.kind !== Track.Kind.Audio || participant.isLocal) return;
            upsertRemoteParticipant(canonicalId(participant.identity), {
              isMuted: true,
              isTalking: false,
            });
          });

          room.on(RoomEvent.TrackUnmuted, (publication, participant) => {
            if (publication.kind !== Track.Kind.Audio || participant.isLocal) return;
            upsertRemoteParticipant(canonicalId(participant.identity), {
              isMuted: false,
            });
          });

          room.on(RoomEvent.ParticipantConnected, (p) => {
            const pid = canonicalId(p.identity);
            upsertRemoteParticipant(pid, { name: p.name || undefined });
            const now = Date.now();
            if (now - (lastJoinToastTimeRef.current[pid] || 0) > 4000) {
              lastJoinToastTimeRef.current[pid] = now;
              toast.success(`${p.name ||"Your partner"} entered the Meadow!`, {
                id: `join-${pid}`,
              });
            }
          });

          room.on(RoomEvent.ParticipantDisconnected, (p) => {
            const pid = canonicalId(p.identity);
            setParticipants((prev) => prev.filter((part) => part.id !== pid));
            audioManagerRef.current?.detachTrack(pid);
            const now = Date.now();
            if (now - (lastLeaveToastTimeRef.current[pid] || 0) > 4000) {
              lastLeaveToastTimeRef.current[pid] = now;
              toast.info(`${p.name || "Partner"} left the Meadow.`, { id: `leave-${pid}` });
            }
          });

          // Handle incoming audio tracks
          room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, _publication, participant) => {
            if (track.kind !== Track.Kind.Audio) return;
            const mediaStreamTrack = track.mediaStreamTrack;
            if (!mediaStreamTrack || !audioManagerRef.current) return;

            // Read live state from refs: this callback outlives the effect closure, so the
            // snapshot it captured would pin every partner to their spawn coordinates.
            const pid = canonicalId(participant.identity);
            const me = localParticipantRef.current;
            const found = participantsRef.current.find((p) => p.id === pid);
            const targetX = found?.x ?? (isPeerCounselor ? 600 : 400);
            const targetY = found?.y ?? 320;

            audioManagerRef.current.attachTrack(
              pid,
              mediaStreamTrack,
              targetX,
              targetY,
              me.x,
              me.y,
              track as unknown as {
                attach?: (el: HTMLMediaElement) => HTMLMediaElement;
                detach?: (el: HTMLMediaElement) => HTMLMediaElement;
              }
            );
            if (!room.canPlaybackAudio) {
              setAudioPlaybackBlocked(true);
            }
          });

          room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack, _publication, participant) => {
            if (track.kind === Track.Kind.Audio) {
              audioManagerRef.current?.detachTrack(canonicalId(participant.identity));
            }
          });

          // Handle DataChannel messages (movement, chat, reactions)
          room.on(RoomEvent.DataReceived, (payload: Uint8Array, participant) => {
            try {
              const text = new TextDecoder().decode(payload);
              const data = JSON.parse(text);

              const pid = canonicalId(participant.identity);

              if (data.type === "move") {
                if (typeof data.x !== "number" || typeof data.y !== "number") return;
                upsertRemoteParticipant(pid, {
                  name: data.name || participant.name || undefined,
                  role: data.role,
                  avatar: data.avatar,
                  x: data.x,
                  y: data.y,
                  isTalking: Boolean(data.isTalking ?? data.talking),
                  isMuted: Boolean(data.isMuted ?? !(data.isTalking ?? data.talking)),
                  ts: typeof data.ts === "number" ? data.ts : undefined,
                });

                const me = localParticipantRef.current;
                audioManagerRef.current?.updateParticipantPosition(pid, data.x, data.y, me.x, me.y);
              } else if (data.type === "chat") {
                handlersRef.current.handleReceiveChatMessage(pid, data.name, data.text, data.msgId);
              } else if (data.type === "reaction") {
                handlersRef.current.handleReceiveReaction(pid, data.emoji, data.rxId);
              }
            } catch (err) {
              console.warn("Failed to parse data message:", err);
            }
          });

          try {
            await room.connect(res.url, res.token);
          } catch (connectErr) {
            console.warn("LiveKit room connect failed, falling back to direct WebRTC:", connectErr);
            void room.disconnect().catch(() => {});
            if (livekitRoomRef.current === room) {
              livekitRoomRef.current = null;
            }
            livekitAudioPubRef.current = null;
            setLivekitConnected(false);
            toast.info("Heart-to-Heart Meadow ready (Direct WebRTC audio mode).");
            handlersRef.current.ensureDirectOffer("fallback");
          }
        } else {
          // Direct WebRTC proximity lounge mode active
          toast.info("Heart-to-Heart Meadow ready (Direct WebRTC audio mode).");
        }
      } catch (err: unknown) {
        console.warn("LiveKit lounge connection fallback:", err);
        toast.info("Heart-to-Heart Meadow ready (Direct WebRTC audio mode).");
      } finally {
        if (!isCancelled) {
          setIsLoadingSession(false);
        }
      }
    };

    void connectSessionLounge();

    return () => {
      isCancelled = true;
    };
  }, [sessionId, authUserId, isPeerCounselor, upsertRemoteParticipant]);

  // -------------------------------------------------------------------------
  // Direct WebRTC Peer-to-Peer Audio Transport (guaranteed fallback)
  // -------------------------------------------------------------------------
  const sendSignal = useCallback((event: string, payload: any) => {
    if (supabaseChannelRef.current && supabaseStatusRef.current === "SUBSCRIBED") {
      void supabaseChannelRef.current.send({
        type: "broadcast",
        event,
        payload,
      });
      return true;
    }
    return false;
  }, []);

  /**
   * Deterministic politeness check for Perfect Negotiation.
   * Uses the live server-verified role (not the stale mount-time closure),
   * falling back to lexical identity order if roles ever match.
   */
  const isPolitePeer = useCallback((remoteId?: string | null) => {
    const myRole = localParticipantRef.current.role;
    if (myRole === "peer_counselor") return false;
    if (myRole === "student") return true;
    if (remoteId) return localParticipantRef.current.id < canonicalId(remoteId);
    return true;
  }, []);

  const resetPeerConnection = useCallback(() => {
    if (peerConnectionRef.current) {
      try {
        peerConnectionRef.current.close();
      } catch {
        // Ignored
      }
      peerConnectionRef.current = null;
    }
    iceCandidateQueueRef.current = [];
    makingOfferRef.current = false;
    isSettingRemoteAnswerPendingRef.current = false;
  }, []);

  const sendDirectOffer = useCallback(
    async (pc: RTCPeerConnection, opts?: RTCOfferOptions) => {
      if (pc.signalingState === "closed") return;
      if (livekitRoomRef.current?.state === "connected") return;
      if (supabaseStatusRef.current !== "SUBSCRIBED") {
        pendingDirectNegotiationRef.current = true;
        return;
      }
      try {
        makingOfferRef.current = true;
        const offer = await pc.createOffer({ offerToReceiveAudio: true, ...opts });
        if (pc.signalingState !== "stable" && pc.signalingState !== "have-local-offer") return;
        await pc.setLocalDescription(offer);
        const sent = sendSignal("spatial-offer", {
          sdp: pc.localDescription ?? offer,
          senderId: localParticipantRef.current.id,
        });
        if (!sent) {
          pendingDirectNegotiationRef.current = true;
        } else {
          pendingDirectNegotiationRef.current = false;
        }
      } catch (err) {
        console.warn("[SpatialRTC] Negotiation error:", err);
      } finally {
        makingOfferRef.current = false;
      }
    },
    [sendSignal]
  );

  const getOrCreatePeerConnection = useCallback(() => {
    if (
      peerConnectionRef.current &&
      peerConnectionRef.current.signalingState !== "closed"
    ) {
      return peerConnectionRef.current;
    }

    // Clear stale queued ICE candidates whenever spinning up a fresh peer connection.
    iceCandidateQueueRef.current = [];
    makingOfferRef.current = false;
    isSettingRemoteAnswerPendingRef.current = false;

    const pc = new RTCPeerConnection({
      iceServers: getWebRtcIceServers(),
      iceCandidatePoolSize: 4,
    });
    peerConnectionRef.current = pc;

    // Attach local audio track if already active
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        if (track.readyState === "live") {
          pc.addTrack(track, localStreamRef.current!);
        }
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendSignal("spatial-ice", {
          candidate: event.candidate.toJSON(),
          senderId: localParticipantRef.current.id,
        });
      }
    };

    pc.ontrack = (event) => {
      if (livekitRoomRef.current?.state === "connected") return;
      const audioTrack = event.track;
      if (audioTrack && audioTrack.kind === "audio" && audioManagerRef.current) {
        const currentPartner = partnerInfoRef.current;
        const currentParticipants = participantsRef.current;
        const remoteId = canonicalId(
          remoteSenderIdRef.current ||
            currentPartner?.id ||
            currentParticipants[0]?.id ||
            "partner"
        );
        const found = currentParticipants.find((p) => p.id === remoteId) || currentParticipants[0];
        const fallbackRole =
          localParticipantRef.current.role === "peer_counselor" ? "student" : "peer_counselor";
        const targetX = found?.x ?? (fallbackRole === "student" ? 600 : 400);
        const targetY = found?.y ?? 320;

        audioManagerRef.current.attachTrack(
          remoteId,
          audioTrack,
          targetX,
          targetY,
          localParticipantRef.current.x,
          localParticipantRef.current.y
        );
        audioManagerRef.current.playChime("join");
        toast.success("Partner audio connected in 3D! Move closer to hear more loudly.", {
          id: "partner-audio-connected",
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        setLivekitConnected(true);
      } else if (pc.connectionState === "failed") {
        if (isPolitePeer(remoteSenderIdRef.current)) {
          sendSignal("spatial-renegotiate", { senderId: localParticipantRef.current.id });
        } else {
          void sendDirectOffer(pc, { iceRestart: true });
        }
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") {
        setLivekitConnected(true);
      } else if (pc.iceConnectionState === "failed" && !isPolitePeer(remoteSenderIdRef.current)) {
        void sendDirectOffer(pc, { iceRestart: true });
      }
    };

    // Standard W3C Perfect Negotiation
    pc.onnegotiationneeded = () => {
      if (livekitRoomRef.current?.state === "connected") return;
      if (makingOfferRef.current) return;
      void sendDirectOffer(pc);
    };

    return pc;
  }, [isPolitePeer, sendDirectOffer, sendSignal]);

  /**
   * Ensure direct WebRTC offers are re-sent when a peer joins after we already turned on
   * our mic (otherwise our earlier offer vanished into an unsubscribed broadcast channel).
   */
  const ensureDirectOffer = useCallback(
    async (reason: "join" | "subscribed" | "fallback" | "renegotiate") => {
      if (livekitRoomRef.current?.state === "connected") return;
      if (supabaseStatusRef.current !== "SUBSCRIBED") {
        pendingDirectNegotiationRef.current = true;
        return;
      }

      const existingPc = peerConnectionRef.current;
      const alreadyConnected =
        existingPc &&
        existingPc.signalingState !== "closed" &&
        (existingPc.connectionState === "connected" ||
          existingPc.iceConnectionState === "connected" ||
          existingPc.iceConnectionState === "completed");
      if (alreadyConnected && reason !== "renegotiate") return;

      const hasLocalLiveTrack = Boolean(
        localStreamRef.current?.getAudioTracks().some((t) => t.readyState === "live")
      );
      const shouldInitiate =
        hasLocalLiveTrack ||
        reason === "renegotiate" ||
        !isPolitePeer(remoteSenderIdRef.current) ||
        Boolean(pendingDirectNegotiationRef.current);

      if (!shouldInitiate) return;

      const pc = getOrCreatePeerConnection();

      if (pc.signalingState === "have-local-offer") {
        // When a brand-new peer joins or asks to renegotiate, roll back the unanswered
        // offer and send a fresh one with iceRestart so fresh ICE candidates reach them.
        if (reason === "join" || reason === "renegotiate" || reason === "fallback") {
          try {
            await pc.setLocalDescription({ type: "rollback" });
          } catch {
            // Fall through and resend existing localDescription below
          }
          if (pc.signalingState === "stable") {
            await sendDirectOffer(pc, { iceRestart: true });
            return;
          }
        }
        if (pc.localDescription) {
          sendSignal("spatial-offer", {
            sdp: pc.localDescription,
            senderId: localParticipantRef.current.id,
          });
          pendingDirectNegotiationRef.current = false;
        }
        return;
      }

      if (pc.signalingState === "stable") {
        await sendDirectOffer(pc, reason === "renegotiate" ? { iceRestart: true } : undefined);
      }
    },
    [getOrCreatePeerConnection, isPolitePeer, sendDirectOffer, sendSignal]
  );

  const handleRemoteOffer = useCallback(
    async (payload: any) => {
      if (livekitRoomRef.current?.state === "connected") return;
      const senderId = canonicalId(payload?.senderId);
      if (!payload?.sdp || !senderId || senderId === localParticipantRef.current.id) return;
      remoteSenderIdRef.current = senderId;
      try {
        const pc = getOrCreatePeerConnection();
        const readyForOffer =
          !makingOfferRef.current &&
          (pc.signalingState === "stable" || isSettingRemoteAnswerPendingRef.current);
        const offerCollision = !readyForOffer;

        if (offerCollision) {
          if (!isPolitePeer(senderId)) {
            // Broadcast signaling can drop our earlier offer if the partner hadn't joined
            // yet — re-send our pending offer instead of silently deadlocking forever.
            if (
              pc.signalingState === "have-local-offer" &&
              pc.localDescription &&
              pc.connectionState !== "connected"
            ) {
              sendSignal("spatial-offer", {
                sdp: pc.localDescription,
                senderId: localParticipantRef.current.id,
              });
            }
            return;
          }
          await Promise.all([
            pc.setLocalDescription({ type: "rollback" }),
            pc.setRemoteDescription(new RTCSessionDescription(payload.sdp)),
          ]);
        } else {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        }

        while (iceCandidateQueueRef.current.length > 0) {
          const cand = iceCandidateQueueRef.current.shift();
          if (cand) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
        }

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        sendSignal("spatial-answer", {
          sdp: pc.localDescription ?? answer,
          senderId: localParticipantRef.current.id,
        });
      } catch (err) {
        console.warn("[SpatialRTC] Remote offer error:", err);
      }
    },
    [getOrCreatePeerConnection, isPolitePeer, sendSignal]
  );

  const handleRemoteAnswer = useCallback(
    async (payload: any) => {
      if (livekitRoomRef.current?.state === "connected") return;
      const senderId = canonicalId(payload?.senderId);
      if (!payload?.sdp || !senderId || senderId === localParticipantRef.current.id) return;
      remoteSenderIdRef.current = senderId;
      try {
        const pc = peerConnectionRef.current;
        if (!pc || pc.signalingState !== "have-local-offer") return;
        isSettingRemoteAnswerPendingRef.current = true;
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        isSettingRemoteAnswerPendingRef.current = false;

        while (iceCandidateQueueRef.current.length > 0) {
          const cand = iceCandidateQueueRef.current.shift();
          if (cand) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
        }
      } catch (err) {
        isSettingRemoteAnswerPendingRef.current = false;
        console.warn("[SpatialRTC] Remote answer error:", err);
      }
    },
    []
  );

  const handleRemoteIce = useCallback(
    async (payload: any) => {
      if (livekitRoomRef.current?.state === "connected") return;
      const senderId = canonicalId(payload?.senderId);
      if (!payload?.candidate || !senderId || senderId === localParticipantRef.current.id) return;
      remoteSenderIdRef.current = senderId;
      try {
        const pc = peerConnectionRef.current;
        if (pc && pc.remoteDescription && pc.remoteDescription.type) {
          await pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
        } else if (iceCandidateQueueRef.current.length < 100) {
          iceCandidateQueueRef.current.push(payload.candidate);
        }
      } catch (err) {
        console.warn("[SpatialRTC] ICE candidate error:", err);
      }
    },
    []
  );

  // Chat receive handler (deduplicated across Supabase + LiveKit transports)
  const handleReceiveChatMessage = useCallback(
    (rawSenderId: string, senderName: string, text: string, msgId?: string) => {
      const senderId = canonicalId(rawSenderId);
      if (!text || senderId === localParticipantRef.current.id) return;
      if (!rememberEventId(msgId)) return;

      const sender = participantsRef.current.find((p) => p.id === senderId);
      const avatar = (sender?.avatar || "dino-green") as AvatarStyle;

      setChatMessages((prev) => [
        ...prev,
        {
          id: msgId || makeEventId("msg"),
          senderId,
          senderName: senderName || sender?.name || "Partner",
          avatar,
          text,
          timestamp: "Just now",
        },
      ]);

      setParticipants((prev) =>
        prev.map((p) => (p.id === senderId ? { ...p, speechText: text } : p))
      );

      setTimeout(() => {
        setParticipants((prev) =>
          prev.map((p) => (p.id === senderId && p.speechText === text ? { ...p, speechText: undefined } : p))
        );
      }, 6000);
    },
    [rememberEventId]
  );

  // Reaction receive handler (deduplicated and side-effect free updater)
  const handleReceiveReaction = useCallback(
    (rawSenderId: string, emoji: string, rxId?: string) => {
      const senderId = canonicalId(rawSenderId);
      if (!emoji || senderId === localParticipantRef.current.id) return;
      if (!rememberEventId(rxId)) return;

      const sender = participantsRef.current.find((p) => p.id === senderId);
      const rxX = sender?.x ?? 500;
      const rxY = sender?.y ?? 300;
      const id = rxId || makeEventId("rx");

      const newReaction: FloatingReaction = {
        id,
        emoji,
        x: rxX,
        y: rxY - 30,
        createdAt: Date.now(),
      };

      setFloatingReactions((curr) => [...curr, newReaction]);
      setTimeout(() => {
        setFloatingReactions((curr) => curr.filter((r) => r.id !== id));
      }, 2500);
    },
    [rememberEventId]
  );

  /** Canonical ids of everyone currently connected to the LiveKit room. */
  const livekitIdentities = useCallback((): string[] => {
    const room = livekitRoomRef.current;
    if (!room || room.state !== "connected") return [];
    return Array.from(room.remoteParticipants.values()).map((p) => canonicalId(p.identity));
  }, []);

  const isIdentityInLivekitRoom = useCallback(
    (id: string) => livekitIdentities().includes(canonicalId(id)),
    [livekitIdentities]
  );

  /**
   * The wire format for "where I am and whether I'm speaking".
   *
   * `isTalking` is voice activity (from the mic analyser), NOT "the mic is unmuted" — the
   * two were conflated before, so simply walking around with an open mic lit you up as
   * talking on your partner's screen. `isMuted` carries the mic state separately.
   */
  const buildMovePayload = useCallback(
    (override?: Partial<Pick<LoungeParticipant, "x" | "y" | "isTalking">>) => {
      const me = localParticipantRef.current;
      return {
        id: me.id,
        x: override?.x ?? me.x,
        y: override?.y ?? me.y,
        name: me.name,
        role: me.role,
        avatar: me.avatar,
        isTalking: override?.isTalking ?? me.isTalking,
        isMuted: !isMicActiveRef.current,
        ts: Date.now(),
      };
    },
    []
  );

  // Stable handlers ref so the Supabase Realtime channel never re-subscribes or drops
  const handlersRef = useRef({
    handleRemoteOffer,
    handleRemoteAnswer,
    handleRemoteIce,
    handleReceiveChatMessage,
    handleReceiveReaction,
    ensureDirectOffer,
    resetPeerConnection,
  });
  useEffect(() => {
    handlersRef.current = {
      handleRemoteOffer,
      handleRemoteAnswer,
      handleRemoteIce,
      handleReceiveChatMessage,
      handleReceiveReaction,
      ensureDirectOffer,
      resetPeerConnection,
    };
  });

  // Supabase Realtime broadcast & presence channel subscription - stable throughout the session
  useEffect(() => {
    // Wait until authenticated user id resolves so presence is never keyed under "guest".
    if (sessionId && !authUserId) return;

    const channelKey = sessionId ? `spatial-lounge-${sessionId}` : `spatial-lounge-public`;
    const channel = supabase.channel(channelKey, {
      config: {
        broadcast: { self: false },
        presence: { key: localParticipantRef.current.id },
      },
    });
    supabaseChannelRef.current = channel;
    supabaseStatusRef.current = "JOINING";

    // Broadcast departure so partner immediately sees avatar vanish.
    // Note: intentionally do NOT cancel the session invitation here — StrictMode remounts
    // and F5 refreshes both fire cleanup/beforeunload, which wiped active student banners.
    const broadcastLeave = () => {
      if (supabaseStatusRef.current !== "SUBSCRIBED") return;
      try {
        void channel.send({
          type: "broadcast",
          event: "spatial-leave",
          payload: {
            id: localParticipantRef.current.id,
            name: localParticipantRef.current.name,
          },
        });
        void channel.untrack();
      } catch (err) {
        console.warn("Error broadcasting leave:", err);
      }
    };

    channel
      .on("broadcast", { event: "spatial-join" }, ({ payload }) => {
        const pid = canonicalId(payload?.id);
        if (!pid || pid === localParticipantRef.current.id) return;
        upsertRemoteParticipant(pid, payload);

        const now = Date.now();
        if (now - (lastJoinToastTimeRef.current[pid] || 0) > 4000) {
          lastJoinToastTimeRef.current[pid] = now;
          audioManagerRef.current?.playChime("join");
          toast.success(`${payload.name || "Partner"} entered the Meadow!`, {
            id: `join-${pid}`,
          });
        }

        // Reply back with our current position so newcomer sees us immediately
        if (supabaseStatusRef.current === "SUBSCRIBED") {
          void channel.send({
            type: "broadcast",
            event: "spatial-move",
            payload: buildMovePayload(),
          });
        }

        // Re-negotiate direct WebRTC if LiveKit isn't connected so an offer sent before
        // the partner joined can never leave audio stuck silent.
        void handlersRef.current.ensureDirectOffer("join");
      })
      .on("broadcast", { event: "spatial-leave" }, ({ payload }) => {
        const pid = canonicalId(payload?.id);
        if (!pid || pid === localParticipantRef.current.id) return;
        if (isIdentityInLivekitRoom(pid)) return;
        participantLastSeenAtRef.current.delete(pid);
        participantUpdatedAtRef.current.delete(pid);
        setParticipants((prev) => prev.filter((p) => p.id !== pid));
        audioManagerRef.current?.detachTrack(pid);
        if (livekitRoomRef.current?.state !== "connected") {
          handlersRef.current.resetPeerConnection();
        }
        const now = Date.now();
        if (now - (lastLeaveToastTimeRef.current[pid] || 0) > 4000) {
          lastLeaveToastTimeRef.current[pid] = now;
          audioManagerRef.current?.playChime("leave");
          toast.info(`${payload.name || "Partner"} left the Meadow.`, {
            id: `leave-${pid}`,
          });
        }
      })
      .on("broadcast", { event: "spatial-move" }, ({ payload }) => {
        const pid = canonicalId(payload?.id);
        if (!pid || pid === localParticipantRef.current.id) return;
        upsertRemoteParticipant(pid, payload);

        if (typeof payload.x === "number" && typeof payload.y === "number") {
          const me = localParticipantRef.current;
          audioManagerRef.current?.updateParticipantPosition(pid, payload.x, payload.y, me.x, me.y);
        }
      })
      .on("presence", { event: "join" }, ({ key, newPresences }) => {
        if (!Array.isArray(newPresences)) return;

        newPresences.forEach((p: any) => {
          const pid = canonicalId(p.id || key || p.key);
          if (!pid || pid === localParticipantRef.current.id) return;

          upsertRemoteParticipant(pid, {
            name: p.name,
            role: p.role,
            avatar: p.avatar,
            x: typeof p.x === "number" ? p.x : undefined,
            y: typeof p.y === "number" ? p.y : undefined,
            isTalking: typeof p.isTalking === "boolean" ? p.isTalking : undefined,
            isMuted: typeof p.isMuted === "boolean" ? p.isMuted : undefined,
            ts: typeof p.ts === "number" ? p.ts : undefined,
          });

          const now = Date.now();
          if (now - (lastJoinToastTimeRef.current[pid] || 0) > 4000) {
            lastJoinToastTimeRef.current[pid] = now;
            audioManagerRef.current?.playChime("join");
            toast.success(
              `${p.name || partnerInfoRef.current?.name || "Partner"} entered the Meadow!`,
              { id: `join-${pid}` }
            );
          }

          // Reply back with our current position immediately so newcomer sees us
          if (supabaseStatusRef.current === "SUBSCRIBED") {
            void channel.send({
              type: "broadcast",
              event: "spatial-move",
              payload: buildMovePayload(),
            });
          }

          void handlersRef.current.ensureDirectOffer("join");
        });
      })
      .on("presence", { event: "leave" }, ({ key, leftPresences }) => {
        const leftId = canonicalId(key || (leftPresences && leftPresences[0]?.id));
        if (!leftId || leftId === localParticipantRef.current.id) return;

        // A presence drop is not authoritative while the same person is still in the
        // LiveKit room — Realtime and LiveKit reconnect independently.
        if (isIdentityInLivekitRoom(leftId)) return;

        participantLastSeenAtRef.current.delete(leftId);
        participantUpdatedAtRef.current.delete(leftId);
        setParticipants((prev) => prev.filter((p) => p.id !== leftId));
        audioManagerRef.current?.detachTrack(leftId);
        if (livekitRoomRef.current?.state !== "connected") {
          handlersRef.current.resetPeerConnection();
        }
        const now = Date.now();
        if (now - (lastLeaveToastTimeRef.current[leftId] || 0) > 4000) {
          lastLeaveToastTimeRef.current[leftId] = now;
          toast.info("Partner is no longer in the Meadow.", { id: `leave-${leftId}` });
        }
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<any>();
        const myId = localParticipantRef.current.id;
        const now = Date.now();
        const presenceById = new Map<string, any>();

        Object.entries(state).forEach(([key, presences]) => {
          if (!Array.isArray(presences)) return;
          presences.forEach((p: any) => {
            const pid = canonicalId(p.id || key);
            if (!pid || pid === myId) return;
            const prev = presenceById.get(pid);
            if (!prev || (typeof p.ts === "number" && p.ts >= (prev.ts ?? 0))) {
              presenceById.set(pid, p);
            }
          });
        });

        // Presence is only ONE transport; also keep anyone in LiveKit or seen via a
        // recent broadcast so a delayed/throttled track() never detaches live audio.
        const liveIds = new Set<string>([
          ...presenceById.keys(),
          ...livekitIdentities(),
        ]);
        participantLastSeenAtRef.current.forEach((seenAt, pid) => {
          if (now - seenAt < BROADCAST_GRACE_MS) {
            liveIds.add(pid);
          }
        });

        setParticipants((prev) => {
          const map = new Map<string, LoungeParticipant>();

          prev.forEach((p) => {
            if (liveIds.has(p.id)) {
              map.set(p.id, p);
            } else {
              audioManagerRef.current?.detachTrack(p.id);
            }
          });

          presenceById.forEach((p, pid) => {
            const existing = map.get(pid);
            const presenceTs = typeof p.ts === "number" ? p.ts : 0;
            const lastBroadcastTs = participantUpdatedAtRef.current.get(pid) ?? 0;
            const usePresenceFields = !existing || presenceTs > lastBroadcastTs;
            const fallbackRole =
              localParticipantRef.current.role === "peer_counselor" ? "student" : "peer_counselor";

            if (usePresenceFields && presenceTs > 0) {
              participantUpdatedAtRef.current.set(pid, presenceTs);
            }
            participantLastSeenAtRef.current.set(pid, now);

            const merged: LoungeParticipant = usePresenceFields
              ? {
                  id: pid,
                  name:
                    p.name ||
                    existing?.name ||
                    partnerInfoRef.current?.name ||
                    (fallbackRole === "student" ? "Student" : "Peer Counselor"),
                  role: p.role || existing?.role || fallbackRole,
                  avatar: (p.avatar ||
                    existing?.avatar ||
                    (fallbackRole === "student" ? "dino-green" : "dino-blue")) as AvatarStyle,
                  x: typeof p.x === "number" ? p.x : existing?.x ?? (fallbackRole === "student" ? 600 : 400),
                  y: typeof p.y === "number" ? p.y : existing?.y ?? 320,
                  isTalking:
                    typeof p.isTalking === "boolean" ? p.isTalking : Boolean(existing?.isTalking),
                  isMuted: typeof p.isMuted === "boolean" ? p.isMuted : existing?.isMuted ?? true,
                  speechText: existing?.speechText,
                  isLocal: false,
                }
              : existing!;

            map.set(pid, merged);

            if (!existing) {
              remoteSenderIdRef.current = pid;
              if (now - (lastJoinToastTimeRef.current[pid] || 0) > 4000) {
                lastJoinToastTimeRef.current[pid] = now;
                toast.success(`${merged.name} entered the Meadow!`, { id: `join-${pid}` });
              }
            }
          });

          // Re-seat the audio graph against our own position after reconciling.
          const me = localParticipantRef.current;
          map.forEach((p) => {
            audioManagerRef.current?.updateParticipantPosition(p.id, p.x, p.y, me.x, me.y);
          });

          return Array.from(map.values());
        });
      })
      .on("broadcast", { event: "spatial-offer" }, ({ payload }) => {
        if (payload?.senderId) remoteSenderIdRef.current = canonicalId(payload.senderId);
        void handlersRef.current.handleRemoteOffer(payload);
      })
      .on("broadcast", { event: "spatial-answer" }, ({ payload }) => {
        if (payload?.senderId) remoteSenderIdRef.current = canonicalId(payload.senderId);
        void handlersRef.current.handleRemoteAnswer(payload);
      })
      .on("broadcast", { event: "spatial-ice" }, ({ payload }) => {
        if (payload?.senderId) remoteSenderIdRef.current = canonicalId(payload.senderId);
        void handlersRef.current.handleRemoteIce(payload);
      })
      .on("broadcast", { event: "spatial-renegotiate" }, ({ payload }) => {
        if (canonicalId(payload?.senderId) === localParticipantRef.current.id) return;
        void handlersRef.current.ensureDirectOffer("renegotiate");
      })
      .on("broadcast", { event: "spatial-chat" }, ({ payload }) => {
        if (canonicalId(payload?.senderId) === localParticipantRef.current.id) return;
        handlersRef.current.handleReceiveChatMessage(
          payload.senderId,
          payload.senderName,
          payload.text,
          payload.msgId
        );
      })
      .on("broadcast", { event: "spatial-reaction" }, ({ payload }) => {
        if (canonicalId(payload?.senderId) === localParticipantRef.current.id) return;
        handlersRef.current.handleReceiveReaction(payload.senderId, payload.emoji, payload.rxId);
      })
      .subscribe((status) => {
        supabaseStatusRef.current = status;

        if (status === "SUBSCRIBED") {
          loggedDeadTransportRef.current = false;
          const joinPayload = buildMovePayload();
          lastPresenceTrackAtRef.current = Date.now();
          void channel.track(joinPayload);
          void channel.send({
            type: "broadcast",
            event: "spatial-join",
            payload: joinPayload,
          });
          if (pendingDirectNegotiationRef.current) {
            void handlersRef.current.ensureDirectOffer("subscribed");
          }
          return;
        }

        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn("[Meadow] Presence channel status:", status);
        }
      });

    // Window navigation & close handlers
    window.addEventListener("beforeunload", broadcastLeave);
    window.addEventListener("pagehide", broadcastLeave);

    return () => {
      window.removeEventListener("beforeunload", broadcastLeave);
      window.removeEventListener("pagehide", broadcastLeave);
      broadcastLeave();
      void supabase.removeChannel(channel);
      supabaseChannelRef.current = null;
      supabaseStatusRef.current = "CLOSED";
    };
  }, [sessionId, authUserId, buildMovePayload, isIdentityInLivekitRoom, livekitIdentities, upsertRemoteParticipant]);

  /** Push the current position/voice state onto both transports. */
  const publishPresenceState = useCallback(
    (
      override?: Partial<Pick<LoungeParticipant, "x" | "y" | "isTalking">>,
      options?: { forceTrack?: boolean }
    ) => {
      const payload = buildMovePayload(override);
      let delivered = false;

      if (supabaseChannelRef.current && supabaseStatusRef.current === "SUBSCRIBED") {
        delivered = true;
        void supabaseChannelRef.current.send({
          type: "broadcast",
          event: "spatial-move",
          payload,
        });

        // Keep presence state synced without hammering track() on every 60ms walk step.
        const now = Date.now();
        const shouldTrackNow =
          options?.forceTrack ||
          (override && "isTalking" in override) ||
          now - lastPresenceTrackAtRef.current >= PRESENCE_TRACK_INTERVAL_MS;

        if (shouldTrackNow) {
          lastPresenceTrackAtRef.current = now;
          if (presenceFlushTimerRef.current !== null) {
            clearTimeout(presenceFlushTimerRef.current);
            presenceFlushTimerRef.current = null;
          }
          void supabaseChannelRef.current.track(payload);
        } else if (presenceFlushTimerRef.current === null) {
          presenceFlushTimerRef.current = setTimeout(() => {
            presenceFlushTimerRef.current = null;
            if (supabaseChannelRef.current && supabaseStatusRef.current === "SUBSCRIBED") {
              lastPresenceTrackAtRef.current = Date.now();
              void supabaseChannelRef.current.track(buildMovePayload());
            }
          }, PRESENCE_TRACK_INTERVAL_MS);
        }
      }

      if (livekitRoomRef.current?.state === "connected") {
        try {
          livekitRoomRef.current.localParticipant.publishData(
            new TextEncoder().encode(JSON.stringify({ type: "move", ...payload })),
            { reliable: true }
          );
          delivered = true;
        } catch (err) {
          console.warn("[Meadow] LiveKit publish failed:", err);
        }
      }

      // Voice activity is the one update the partner notices immediately. If it could not
      // be sent at all, say so once rather than leaving them talking into a void.
      if (!delivered && override && "isTalking" in override) {
        if (!loggedDeadTransportRef.current) {
          loggedDeadTransportRef.current = true;
          console.warn(
            "[Meadow] No live transport: presence channel is",
            supabaseStatusRef.current,
            "and LiveKit is",
            livekitRoomRef.current?.state ?? "absent"
          );
          toast.error("Your partner can't see you right now — reconnecting the meadow link.", {
            id: "meadow-transport-down",
          });
        }
      } else if (delivered) {
        loggedDeadTransportRef.current = false;
      }
    },
    [buildMovePayload]
  );

  const publishPresenceStateRef = useRef(publishPresenceState);
  useEffect(() => {
    publishPresenceStateRef.current = publishPresenceState;
  }, [publishPresenceState]);

  // Broadcast local movements to Supabase and LiveKit.
  //
  // Local audio and rendering update on every frame, but the wire is coalesced: held
  // arrow keys fire key-repeat events far faster than 60ms, and an unthrottled
  // publishData/send per event floods the data channel and the Realtime socket. A trailing
  // flush guarantees the final resting position is always delivered.
  const handleLocalMove = useCallback(
    (newX: number, newY: number) => {
      setLocalParticipant((prev) => ({ ...prev, x: newX, y: newY }));
      // Keep the ref hot so audio math and outgoing payloads never lag a frame behind.
      localParticipantRef.current = { ...localParticipantRef.current, x: newX, y: newY };

      // Update spatial audio nodes for all remote participants
      if (audioManagerRef.current) {
        audioManagerRef.current.updateAmbientPosition(newX, newY);
        participantsRef.current.forEach((peer) => {
          audioManagerRef.current?.updateParticipantPosition(peer.id, peer.x, peer.y, newX, newY);
        });
      }

      const now = Date.now();
      const elapsed = now - lastMoveSentAtRef.current;

      if (elapsed >= MOVE_BROADCAST_INTERVAL_MS) {
        lastMoveSentAtRef.current = now;
        pendingMoveRef.current = null;
        publishPresenceStateRef.current({ x: newX, y: newY });
        return;
      }

      pendingMoveRef.current = { x: newX, y: newY };
      if (moveFlushTimerRef.current === null) {
        moveFlushTimerRef.current = setTimeout(() => {
          moveFlushTimerRef.current = null;
          const pending = pendingMoveRef.current;
          pendingMoveRef.current = null;
          if (pending) {
            lastMoveSentAtRef.current = Date.now();
            publishPresenceStateRef.current(pending);
          }
        }, MOVE_BROADCAST_INTERVAL_MS - elapsed);
      }
    },
    []
  );

  // Flush/clear timers on unmount so no stale callbacks fire after leaving.
  useEffect(
    () => () => {
      if (moveFlushTimerRef.current !== null) {
        clearTimeout(moveFlushTimerRef.current);
        moveFlushTimerRef.current = null;
      }
      if (presenceFlushTimerRef.current !== null) {
        clearTimeout(presenceFlushTimerRef.current);
        presenceFlushTimerRef.current = null;
      }
    },
    []
  );

  const startMicAnalyser = useCallback(
    (stream: MediaStream) => {
      stopMicAnalyser();
      const manager = audioManagerRef.current;
      if (!manager) return;

      const { getVolume, cleanup } = manager.createMicLevelAnalyser(stream);
      micAnalyserCleanupRef.current = cleanup;
      let speakingHoldUntil = 0;
      let currentSpeakingState = false;
      let lastMeterUpdateAt = 0;

      const volumeLoop = () => {
        const vol = getVolume();
        const now = Date.now();

        // Throttle visual meter state updates to ~16fps (every 60ms) to prevent re-render thrashing
        if (now - lastMeterUpdateAt > 60) {
          setMicLevel(vol);
          lastMeterUpdateAt = now;
        }

        // Hysteresis + Speech Hangover VAD:
        // When voice volume crosses audible threshold, hold the active speaking state for 450ms
        // to naturally bridge inter-syllable pauses and prevent jitter/glitching.
        if (vol > 0.035) {
          speakingHoldUntil = now + 450;
        }

        const isSpeaking = now < speakingHoldUntil;

        if (isSpeaking !== currentSpeakingState) {
          currentSpeakingState = isSpeaking;
          localParticipantRef.current = {
            ...localParticipantRef.current,
            isTalking: isSpeaking,
          };
          setLocalParticipant((prev) =>
            prev.isTalking === isSpeaking ? prev : { ...prev, isTalking: isSpeaking }
          );
          // Voice-activity flips go out on both transports.
          publishPresenceStateRef.current({ isTalking: isSpeaking });
        }

        micAnalyserAnimationRef.current = requestAnimationFrame(volumeLoop);
      };
      micAnalyserAnimationRef.current = requestAnimationFrame(volumeLoop);
    },
    [stopMicAnalyser]
  );

  // Toggle Microphone / Request Audio to Talk
  const handleToggleMic = async () => {
    void audioManagerRef.current?.resumeAll();
    if (livekitRoomRef.current && !livekitRoomRef.current.canPlaybackAudio) {
      void livekitRoomRef.current.startAudio().catch(() => {});
    }

    if (isMicActive) {
      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((track) => (track.enabled = false));
      }
      // Also mute at the LiveKit publication level, so the SFU stops forwarding instead of
      // relaying a silent stream to every subscriber.
      if (livekitAudioPubRef.current) {
        try {
          void livekitAudioPubRef.current.mute();
        } catch (err) {
          console.warn("LiveKit mute error:", err);
        }
      }
      stopMicAnalyser();

      setMicLevel(0);
      setIsMicActive(false);
      isMicActiveRef.current = false;
      audioManagerRef.current?.playChime("mic-off");
      localParticipantRef.current = {
        ...localParticipantRef.current,
        isTalking: false,
        isMuted: true,
      };
      setLocalParticipant((prev) => ({ ...prev, isTalking: false, isMuted: true }));
      publishPresenceState({ isTalking: false }, { forceTrack: true });
      toast.info("Microphone muted.");
    } else {
      try {
        let stream = localStreamRef.current;
        if (!stream || stream.getAudioTracks().length === 0 || stream.getAudioTracks()[0].readyState === "ended") {
          stream = await getMicrophoneStream(selectedAudioDeviceId);
          localStreamRef.current = stream;
          void refreshAudioDevices();
        } else {
          stream.getAudioTracks().forEach((track) => (track.enabled = true));
        }

        const audioTrack = stream.getAudioTracks()[0];
        const useLivekit = livekitRoomRef.current?.state === "connected";

        if (useLivekit && livekitRoomRef.current && audioTrack) {
          // LiveKit SFU path — do not also run direct WebRTC (prevents echo & race).
          const existingPub = livekitAudioPubRef.current;
          if (existingPub?.track) {
            try {
              await (existingPub.track as unknown as {
                replaceTrack: (t: MediaStreamTrack) => Promise<void>;
              }).replaceTrack(audioTrack);
              await existingPub.unmute();
            } catch (err) {
              console.warn("LiveKit track replace failed, republishing:", err);
              try {
                await livekitRoomRef.current.localParticipant.unpublishTrack(
                  existingPub.track as never
                );
              } catch {
                // Already gone.
              }
              livekitAudioPubRef.current =
                (await livekitRoomRef.current.localParticipant.publishTrack(audioTrack, {
                  source: Track.Source.Microphone,
                })) ?? null;
            }
          } else {
            livekitAudioPubRef.current =
              (await livekitRoomRef.current.localParticipant.publishTrack(audioTrack, {
                source: Track.Source.Microphone,
              })) ?? null;
          }
        } else if (audioTrack) {
          // Direct WebRTC P2P path
          const pc = getOrCreatePeerConnection();
          const audioTransceiver = pc
            .getTransceivers()
            .find((t) => t.receiver.track?.kind === "audio" || t.sender.track?.kind === "audio");
          if (audioTransceiver) {
            if (audioTransceiver.sender.track !== audioTrack) {
              await audioTransceiver.sender.replaceTrack(audioTrack);
            }
            if (audioTransceiver.direction === "recvonly") {
              audioTransceiver.direction = "sendrecv";
            }
          } else {
            pc.addTrack(audioTrack, stream);
          }
          if (pc.connectionState !== "connected" && pc.signalingState === "stable") {
            await sendDirectOffer(pc);
          }
        }

        // Audible confirmation chime
        audioManagerRef.current?.playChime("mic-on");

        // Real-time microphone audio level meter & voice activity animation
        startMicAnalyser(stream);

        setIsMicActive(true);
        isMicActiveRef.current = true;
        localParticipantRef.current = {
          ...localParticipantRef.current,
          isTalking: false,
          isMuted: false,
        };
        setLocalParticipant((prev) => ({ ...prev, isTalking: false, isMuted: false }));
        publishPresenceState({ isTalking: false }, { forceTrack: true });

        toast.success("Audio active! Walk near your partner in the meadow to hear each other in 3D.");
      } catch (err: unknown) {
        console.warn("Microphone activation failed:", err);
        toast.error("Microphone permission needed to speak in the lounge.");
      }
    }
  };

  // Switch microphone input device
  const handleSelectAudioDevice = async (deviceId: string) => {
    setSelectedAudioDeviceId(deviceId);
    if (isMicActive) {
      try {
        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach((t) => t.stop());
        }
        const newStream = await getMicrophoneStream(deviceId);
        localStreamRef.current = newStream;
        const newTrack = newStream.getAudioTracks()[0];

        if (livekitRoomRef.current?.state === "connected" && newTrack) {
          const existingPub = livekitAudioPubRef.current;
          if (existingPub?.track) {
            await (existingPub.track as unknown as {
              replaceTrack: (t: MediaStreamTrack) => Promise<void>;
            }).replaceTrack(newTrack);
          } else {
            livekitAudioPubRef.current =
              (await livekitRoomRef.current.localParticipant.publishTrack(newTrack, {
                source: Track.Source.Microphone,
              })) ?? null;
          }
        } else if (peerConnectionRef.current && newTrack) {
          const audioTransceiver = peerConnectionRef.current
            .getTransceivers()
            .find((t) => t.receiver.track?.kind === "audio" || t.sender.track?.kind === "audio");
          if (audioTransceiver) {
            await audioTransceiver.sender.replaceTrack(newTrack);
          }
        }

        // Re-bind mic level analyser to the new stream so VU meter & speaking state keep working
        startMicAnalyser(newStream);
        void refreshAudioDevices();
        toast.success("Microphone updated!");
      } catch (err) {
        console.warn("Failed to switch audio input device:", err);
        toast.error("Could not switch microphone device.");
      }
    }
  };

  // Toggle Ambient Radio
  const handleToggleAmbient = () => {
    const manager = audioManagerRef.current;
    if (!manager) return;
    manager.ensureContext();
    const me = localParticipantRef.current;
    const active = manager.toggleAmbientSpeaker(me.x, me.y);
    setIsAmbientPlaying(active);
    toast(active ? "Zen Meadow Radio turned on" : "Zen Meadow Radio turned off");
  };

  /**
   * Volume the audio graph is applying at a given separation, so the meadow's proximity
   * label reports the real figure rather than asserting a flat 100%.
   */
  const proximityGain = useCallback(
    (distance: number) => audioManagerRef.current?.gainForDistance(distance) ?? 0,
    []
  );

  // Send Chat message
  const handleSendChatMessage = useCallback((text: string) => {
    const currentLocal = localParticipantRef.current;
    const msgId = makeEventId("msg");
    const newMessage: LoungeChatMessage = {
      id: msgId,
      senderId: currentLocal.id,
      senderName: currentLocal.name,
      avatar: currentLocal.avatar,
      text,
      timestamp: "Just now",
      isLocal: true,
    };

    setChatMessages((prev) => [...prev, newMessage]);
    setLocalParticipant((prev) => ({
      ...prev,
      speechText: text,
      speechExpiry: Date.now() + 6000,
    }));

    setTimeout(() => {
      setLocalParticipant((prev) => (prev.speechText === text ? { ...prev, speechText: undefined } : prev));
    }, 6000);

    if (supabaseChannelRef.current && supabaseStatusRef.current === "SUBSCRIBED") {
      void supabaseChannelRef.current.send({
        type: "broadcast",
        event: "spatial-chat",
        payload: {
          msgId,
          senderId: currentLocal.id,
          senderName: currentLocal.name,
          text,
        },
      });
    }

    if (livekitRoomRef.current?.state === "connected") {
      try {
        const payload = JSON.stringify({
          type: "chat",
          msgId,
          text,
          name: currentLocal.name,
        });
        void livekitRoomRef.current.localParticipant.publishData(
          new TextEncoder().encode(payload),
          { reliable: true }
        );
      } catch (err) {
        console.warn("Publish chat error:", err);
      }
    }
  }, []);

  // Send Floating Reaction
  const handleSendReaction = useCallback((emoji: string) => {
    const currentLocal = localParticipantRef.current;
    const rxId = makeEventId("rx");
    const newReaction: FloatingReaction = {
      id: rxId,
      emoji,
      x: currentLocal.x + (Math.random() * 40 - 20),
      y: currentLocal.y - 30,
      createdAt: Date.now(),
    };

    setFloatingReactions((prev) => [...prev, newReaction]);
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== rxId));
    }, 2500);

    if (supabaseChannelRef.current && supabaseStatusRef.current === "SUBSCRIBED") {
      void supabaseChannelRef.current.send({
        type: "broadcast",
        event: "spatial-reaction",
        payload: {
          rxId,
          senderId: currentLocal.id,
          emoji,
        },
      });
    }

    if (livekitRoomRef.current?.state === "connected") {
      try {
        const payload = JSON.stringify({
          type: "reaction",
          rxId,
          emoji,
        });
        void livekitRoomRef.current.localParticipant.publishData(
          new TextEncoder().encode(payload),
          { reliable: false }
        );
      } catch (err) {
        console.warn("Publish reaction error:", err);
      }
    }
  }, []);

  // Profile alias & avatar customization — persist locally, sync to backend cache, and broadcast.
  const handleSaveProfile = (newName: string, newAvatar: AvatarStyle) => {
    const next: LoungeParticipant = {
      ...localParticipantRef.current,
      name: newName,
      avatar: newAvatar,
    };
    localParticipantRef.current = next;
    setLocalParticipant(next);

    const profileStorageKey = `spatial-profile:${sessionId ?? "public"}:${authUserId || "anon"}`;
    try {
      sessionStorage.setItem(profileStorageKey, JSON.stringify({ name: newName, avatar: newAvatar }));
    } catch {
      // Storage unavailable
    }

    if (sessionId) {
      void api
        .getSessionSpatialLoungeToken(sessionId, { avatar: newAvatar, explicit_avatar: true })
        .catch(() => {});
    }

    publishPresenceState(undefined, { forceTrack: true });
    toast.success(`Appearance updated as ${newName}!`);
  };

  // Calculate nearby participants within hearing circle
  const nearbyPeers = useMemo(() => {
    return participants.filter((p) => {
      const d = Math.hypot(p.x - localParticipant.x, p.y - localParticipant.y);
      return d <= SPATIAL_HEARING_RADIUS;
    });
  }, [participants, localParticipant.x, localParticipant.y]);
  const renderChatDrawer = () => (
    <div className="fixed top-16 sm:top-[4.5rem] right-3 sm:right-6 z-50 w-[calc(100vw-1.5rem)] sm:w-96 max-h-[70dvh] bg-black/75 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.7)] p-4 flex flex-col gap-3 animate-in fade-in slide-in-from-right-4 duration-200">
      <div className="flex items-center justify-between border-b border-border pb-2.5">
        <h3 className="text-sm font-bold flex items-center gap-2 text-white/90">
          <MessageSquare className="w-4 h-4 text-white/90" />
          <span>Meadow Chat Logs</span>
          {conversationMessages.length > 0 && (
            <span className="text-[10px] pill-brand px-1.5 py-0.5 rounded-full font-semibold">
              {conversationMessages.length}
            </span>
          )}
        </h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowChatHistory(false)}
          className="h-7 w-7 p-0 rounded-lg text-white/60 hover:text-white hover:bg-white/10"
          title="Close Chat Logs"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* Chat message history list */}
      <div className="max-h-72 overflow-y-auto space-y-2 pr-1 text-xs">
        {chatMessages.length === 0 ? (
          <div className="py-8 text-center text-white/60 text-xs">
            No conversation messages yet. Type in the bar below to talk!
          </div>
        ) : (
          chatMessages.map((msg) => (
            <div
              key={msg.id}
              className={`p-2.5 rounded-xl flex items-start gap-2.5 ${
                msg.senderId === "system"
                  ? "bg-card/60 border border-border text-muted-foreground text-[11px]"
                  : msg.isLocal
                  ? "bg-primary text-primary-foreground ml-4 shadow-sm"
                  : "bg-card/90 border border-border text-foreground mr-4 shadow-sm"
              }`}
            >
              <div className="w-6 h-6 rounded-full bg-muted border border-border flex items-center justify-center font-bold text-[11px] shrink-0 text-foreground">
                {msg.senderName.charAt(0)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold text-white/90 truncate text-[11px]">{msg.senderName}</span>
                  <span className="text-[10px] text-white/60 shrink-0">{msg.timestamp}</span>
                </div>
                <p className="mt-0.5 text-xs break-words">{msg.text}</p>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Quick thought chat input inside drawer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const formEl = e.currentTarget;
          const inputEl = formEl.elements.namedItem("drawerChatInput") as HTMLInputElement;
          if (inputEl?.value.trim()) {
            handleSendChatMessage(inputEl.value.trim());
            inputEl.value = "";
          }
        }}
        className="flex items-center gap-2 pt-2 border-t border-border"
      >
        <input
          name="drawerChatInput"
          placeholder="Type a thought..."
          className="flex-1 bg-card/90 border border-border focus:border-border rounded-xl px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground outline-none"
        />
        <Button
          type="submit"
          size="sm"
          className="h-8 px-3 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs gap-1 font-semibold"
        >
          <Send className="w-3 h-3" />
          <span>Send</span>
        </Button>
      </form>
    </div>
  );

  // Dedicated Fullscreen Layout: 100vw x 100dvh Edge-to-Edge Gaming / Lounge Experience
  if (isFullscreen) {
    return (
      <div className="fixed inset-0 z-50 w-screen h-[100dvh] bg-background flex flex-col overflow-hidden select-none">
        {/* Floating Top HUD */}
        <div className="absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 z-40 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          {/* Left: Meadow Title, Partner Badge & Hearing Aura Status */}
          <div className="pointer-events-auto flex items-center gap-2 min-w-0 max-w-full">
            <div className="flex items-center gap-2 bg-black/60 backdrop-blur-xl border border-white/15 px-3 py-1.5 rounded-full text-xs text-white/90 shadow-xl min-w-0 max-w-full">
              <div className="w-6 h-6 rounded-full tile-brand flex items-center justify-center shrink-0">
                <Heart className="w-3.5 h-3.5 fill-primary/25" />
              </div>
              <span className="font-bold truncate">Heart-to-Heart Meadow</span>
              {partnerInfo ? (
                <span className="hidden md:inline-flex items-center gap-1 text-white/90 border-l border-white/20 pl-2 min-w-0">
                  <span className="shrink-0">Paired with</span>
                  <strong className="text-white/90 truncate max-w-[140px]">{partnerInfo.name}</strong>
                </span>
              ) : sessionId ? (
                <span className="hidden lg:inline text-white/60 border-l border-white/20 pl-2 text-[11px] shrink-0">
                  Private 1-on-1 Session
                </span>
              ) : null}
            </div>

            {/* Hearing Aura Proximity Badge */}
            <div className="hidden sm:flex items-center gap-2 bg-black/60 backdrop-blur-xl border border-white/15 px-3 py-1.5 rounded-full text-xs text-white/90 shadow-xl shrink-0">
              <span className="relative flex h-2 w-2">
                <span className={`animate-pulse absolute inline-flex h-full w-full rounded-full opacity-75 ${nearbyPeers.length > 0 ? "bg-success" : "bg-warning"}`} />
                <span className={`relative inline-flex rounded-full h-2 w-2 ${nearbyPeers.length > 0 ? "bg-success" : "bg-warning"}`} />
              </span>
              <span className={`font-semibold flex items-center gap-1.5 whitespace-nowrap ${nearbyPeers.length > 0 ? "text-success" : "text-white/60"}`}>
                {nearbyPeers.length > 0 ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-white/90" />
                    <span>Within Hearing Aura</span>
                  </>
                ) : (
                  <>
                    <Headphones className="w-3.5 h-3.5 text-white/60" />
                    <span>Walk Closer to Hear</span>
                  </>
                )}
              </span>
            </div>
          </div>

          {/* Right: Quick Actions */}
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
            {audioPlaybackBlocked && (
              <Button
                onClick={() => void handleEnableAudio()}
                size="sm"
                className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs gap-1.5 rounded-full font-semibold h-8 px-3 shadow-xl animate-pulse"
              >
                <VolumeX className="w-3.5 h-3.5" />
                <span>Enable Audio</span>
              </Button>
            )}

            {isPeerCounselor && (
              <Button
                onClick={() => setShowLinkerModal(true)}
                variant="outline"
                size="sm"
                className="bg-black/60 backdrop-blur-xl border-white/15 text-white/90 hover:text-white hover:bg-primary/90 text-xs gap-1.5 rounded-full font-medium h-8 px-2.5 sm:px-3 shadow-xl max-w-[160px]"
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate hidden sm:inline">{partnerInfo ? `Switch (${partnerInfo.name})` : "Link Student"}</span>
              </Button>
            )}

            <Button
              onClick={() => setShowChatHistory(!showChatHistory)}
              variant="outline"
              size="sm"
              className={`backdrop-blur-xl rounded-full text-xs gap-1.5 font-medium shadow-xl h-8 px-2.5 sm:px-3 transition-all ${
                showChatHistory
                  ? "bg-primary/20 border-primary/40 text-white"
                  : "bg-black/60 border-white/15 text-white/80 hover:text-white"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Chat</span>
              {conversationMessages.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold">
                  {conversationMessages.length}
                </span>
              )}
            </Button>

            <Button
              onClick={handleToggleFullscreen}
              variant="outline"
              size="sm"
              className="bg-black/60 backdrop-blur-xl border-white/15 text-white/90 hover:bg-primary/90 hover:text-white text-xs gap-1.5 rounded-full font-semibold h-8 px-2.5 sm:px-3 shadow-xl"
              title="Exit Fullscreen (Esc)"
            >
              <Minimize2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Exit Fullscreen</span>
            </Button>
          </div>
        </div>

        {/* Fullscreen Meadow Viewport */}
        <div className="relative w-full h-full flex-1 min-h-0 flex items-center justify-center overflow-hidden pb-48 sm:pb-40 lg:pb-32 pt-14 sm:pt-16 px-2 sm:px-6">
          {/* Waiting for partner prompt overlay */}
          {sessionId && partnerInfo && participants.length === 0 && (
            <div className="absolute top-14 sm:top-16 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] max-w-lg pointer-events-auto">
              <div className="bg-black/75 backdrop-blur-md border border-white/15 rounded-2xl p-3 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-white/90">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl tile-brand flex items-center justify-center shrink-0">
                    <Loader2 className="w-4 h-4 animate-spin text-white/90" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white/90 truncate">
                      Waiting for <span className="text-white/90 font-bold">{partnerInfo.name}</span> to enter...
                    </p>
                    <p className="text-[11px] text-white/60 truncate">
                      An invite is active. You can re-ping them anytime.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {isPeerCounselor && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleResendInvite}
                        disabled={isSendingInvite}
                        className="h-7 text-[11px] px-2.5 bg-muted border-border text-foreground hover:bg-primary/90 hover:text-foreground rounded-lg font-medium gap-1"
                      >
                        {isSendingInvite ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Send className="w-3 h-3" />
                        )}
                        <span>Ping Student</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleCancelInvite}
                        disabled={isCancellingInvite}
                        className="h-7 text-[11px] px-2.5 bg-destructive-surface border-destructive/40 text-destructive hover:bg-destructive/60 hover:text-foreground rounded-lg font-medium gap-1"
                        title="Cancel this invitation so it does not appear on the student's dashboard"
                      >
                        {isCancellingInvite ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <XCircle className="w-3 h-3 text-destructive" />
                        )}
                        <span>Cancel Wait</span>
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          <SpatialMeadow
            participants={participants}
            localParticipant={localParticipant}
            onMove={handleLocalMove}
            maxHearableDistance={SPATIAL_HEARING_RADIUS}
            speakerPos={MEADOW_SPEAKER_POS}
            proximityGain={proximityGain}
            isSpeakerPlaying={isAmbientPlaying}
            onToggleSpeaker={handleToggleAmbient}
            floatingReactions={floatingReactions}
            isFullscreen={true}
          />


        </div>

        {/* Floating Bottom Audio Controls Dock */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[95%] max-w-4xl z-30 pointer-events-auto">
          <SpatialAudioControls
            isMicActive={isMicActive}
            onToggleMic={handleToggleMic}
            audioInputDevices={audioInputDevices}
            selectedAudioDeviceId={selectedAudioDeviceId}
            onSelectAudioDevice={handleSelectAudioDevice}
            isAmbientPlaying={isAmbientPlaying}
            onToggleAmbient={handleToggleAmbient}
            onSendChatMessage={handleSendChatMessage}
            onSendReaction={handleSendReaction}
            onOpenProfileSettings={() => setShowProfileModal(true)}
            nearbyCount={nearbyPeers.length}
            totalParticipants={participants.length + 1}
            micLevel={micLevel}
          />
        </div>

        {/* Floating Glassmorphic Meadow Chat Drawer */}
        {showChatHistory && renderChatDrawer()}

        {/* Modals */}
        <PeerProfileAliasModal
          isOpen={showProfileModal}
          onClose={() => setShowProfileModal(false)}
          currentName={localParticipant.name}
          currentAvatar={localParticipant.avatar}
          onSave={handleSaveProfile}
        />
        {isPeerCounselor && (
          <PeerStudentLinkerModal
            isOpen={showLinkerModal}
            onClose={() => setShowLinkerModal(false)}
            assignedStudents={assignedStudents}
            currentSessionId={sessionId}
            isLoading={isLoadingAssigned}
            onSelectStudent={handleSelectStudent}
            onRefresh={() => void fetchAssignedStudents(false)}
          />
        )}
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-background text-foreground ${isFullscreen ? "p-0" : ""}`}>
      {/* Sidebar, with the navigation that matches the viewer's own portal. Students reach
          this page too (via the meadow invitation), so they must not be handed the peer
          counselor's menu. */}
      {!isFullscreen && (
        <DashboardSidebar
          items={isPeerCounselor ? peerCounselorNavItems : studentNavItems}
          userType={isPeerCounselor ? "peer" : "student"}
          userName={localParticipant.name}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content Area */}
      {/* The sidebar above renders for BOTH roles, so the gutter that makes room for it
          must not be conditional on the role. It used to be peer-counselor only, which
          left the student's meadow underneath a 288px fixed sidebar: the page title was
          clipped to "...rt Meadow" and the canvas ran off the right edge. */}
      <div className={isFullscreen ? "w-full" : "lg:pl-72 pl-0 min-w-0 overflow-x-clip"}>
        <header className="sticky top-0 z-40 flex h-14 sm:h-16 shrink-0 items-center justify-between gap-2 border-b border-border bg-background/95 px-2.5 sm:px-4 backdrop-blur-md overflow-hidden">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleBackToChat}
              className="text-muted-foreground hover:text-foreground hover:bg-card gap-1.5 text-xs font-semibold px-2 sm:px-3 shrink-0"
              title="Back to Chat"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline whitespace-nowrap">Back to Chat</span>
            </Button>
            <div className="h-4 w-px bg-muted hidden md:block shrink-0" />
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="w-7 h-7 rounded-lg tile-brand flex items-center justify-center shrink-0">
                <Heart className="w-4 h-4 fill-primary/25" />
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-xs sm:text-sm font-bold text-foreground flex items-center gap-1.5 min-w-0">
                  <span className="truncate">Heart-to-Heart Meadow</span>
                  {sessionId && (
                    <span className="text-[10px] font-medium pill-neutral px-2 py-0.5 rounded-full hidden xl:inline shrink-0 whitespace-nowrap">
                      Private 1-on-1
                    </span>
                  )}
                  {isLoadingSession && (
                    <span className="flex items-center gap-1.5 text-[11px] font-normal text-muted-foreground shrink-0">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span className="hidden xl:inline">Connecting…</span>
                    </span>
                  )}
                </h1>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isPeerCounselor && (
              <Button
                onClick={() => setShowLinkerModal(true)}
                variant="outline"
                size="sm"
                className="text-xs gap-1.5 rounded-xl font-medium px-2 sm:px-3 max-w-[140px] sm:max-w-[190px] xl:max-w-[230px]"
                title={partnerInfo ? `Linked: ${partnerInfo.name}` : "Link Student"}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline truncate">
                  {partnerInfo ? `Linked: ${partnerInfo.name}` : "Link Student"}
                </span>
              </Button>
            )}

            {/* Meadow Chat Button */}
            <Button
              onClick={() => setShowChatHistory(!showChatHistory)}
              variant="outline"
              size="sm"
              className={`transition-all rounded-xl text-xs gap-1.5 font-medium shadow-sm px-2 sm:px-3 shrink-0 ${
                showChatHistory
                  ? "bg-primary/10 border-primary/30 text-primary font-semibold"
                  : "bg-card/90 border-border text-muted-foreground hover:text-foreground hover:border-border"
              }`}
              title="Toggle Meadow Chat conversation history"
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline whitespace-nowrap">Meadow Chat</span>
              {conversationMessages.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold">
                  {conversationMessages.length}
                </span>
              )}
            </Button>

            {/* Full Screen Toggle Button */}
            <Button
              onClick={handleToggleFullscreen}
              variant="outline"
              size="sm"
              className={`transition-all rounded-xl text-xs gap-1.5 font-medium shadow-sm px-2 sm:px-3 shrink-0 ${
                isFullscreen
                  ? "bg-primary border-border text-primary-foreground font-semibold"
                  : "bg-card/90 border-border text-muted-foreground hover:text-foreground hover:border-border"
              }`}
              title={isFullscreen ? "Exit Fullscreen (or press Esc)" : "Enter Fullscreen"}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline whitespace-nowrap">Exit Fullscreen</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline whitespace-nowrap">Full Screen</span>
                </>
              )}
            </Button>
          </div>
        </header>

        <main className={`p-2.5 sm:p-3 lg:p-5 space-y-3 sm:space-y-4 max-w-7xl mx-auto w-full min-w-0 ${isFullscreen ? "h-[100dvh] flex flex-col justify-between" : ""}`}>
          {/* The session banner that used to sit here has gone.
              It repeated the header's title, the header's "Private 1-on-1" chip and the
              header's Link Student button, then explained the feature to someone already
              standing in it. This screen is a place to talk; the meadow should be the
              first thing on it. The one piece of state worth keeping — whether the lounge
              is still connecting — moved into the header. */}

          {/* Main Spatial Audio Meadow Canvas */}
          <div className="relative min-w-0">
            {/* Waiting for partner prompt overlay */}
            {sessionId && partnerInfo && participants.length === 0 && (
              <div className="absolute top-12 sm:top-14 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] max-w-lg pointer-events-auto">
                <div className="bg-black/75 backdrop-blur-md border border-white/15 rounded-2xl p-3 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-white/90 animate-in fade-in slide-in-from-top-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl tile-brand flex items-center justify-center shrink-0">
                      <Loader2 className="w-4 h-4 animate-spin text-white/90" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white/90 truncate">
                        Waiting for <span className="text-white/90 font-bold">{partnerInfo.name}</span> to enter...
                      </p>
                      <p className="text-[11px] text-white/60 truncate">
                        An invite is active. You can re-ping them anytime.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {isPeerCounselor && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={handleResendInvite}
                          disabled={isSendingInvite}
                          className="h-7 text-[11px] px-2.5 bg-muted border-border text-foreground hover:bg-primary/90 hover:text-foreground rounded-lg font-medium gap-1"
                        >
                          {isSendingInvite ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Send className="w-3 h-3" />
                          )}
                          <span>Ping Student</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={handleCancelInvite}
                          disabled={isCancellingInvite}
                          className="h-7 text-[11px] px-2.5 bg-destructive-surface border-destructive/40 text-destructive hover:bg-destructive/60 hover:text-foreground rounded-lg font-medium gap-1"
                          title="Cancel this invitation so it does not appear on the student's dashboard"
                        >
                          {isCancellingInvite ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <XCircle className="w-3 h-3 text-destructive" />
                          )}
                          <span>Cancel Wait</span>
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setShowLinkerModal(true)}
                      className="h-7 text-[11px] px-2 text-white/60 hover:text-white"
                    >
                      Switch
                    </Button>
                  </div>
                </div>
              </div>
            )}

            <SpatialMeadow
              participants={participants}
              localParticipant={localParticipant}
              onMove={handleLocalMove}
              maxHearableDistance={SPATIAL_HEARING_RADIUS}
              speakerPos={MEADOW_SPEAKER_POS}
              proximityGain={proximityGain}
              isSpeakerPlaying={isAmbientPlaying}
              onToggleSpeaker={handleToggleAmbient}
              floatingReactions={floatingReactions}
              isFullscreen={false}
            />

            {/* In-meadow floating stats bar */}
            <div className="absolute top-2.5 left-2.5 sm:top-3.5 sm:left-3.5 z-20 flex flex-wrap items-center gap-2 max-w-[calc(100%-1.5rem)] sm:max-w-[calc(100%-12rem)]">
              <div className="pointer-events-none bg-black/65 backdrop-blur-xl border border-white/15 px-2.5 py-1 sm:px-3.5 sm:py-1.5 rounded-2xl text-[10px] sm:text-xs text-white/85 flex items-center gap-1.5 sm:gap-2.5 shadow-2xl max-w-full min-w-0">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className={`animate-pulse absolute inline-flex h-full w-full rounded-full opacity-75 ${nearbyPeers.length > 0 ? "bg-success" : "bg-warning"}`} />
                  <span className={`relative inline-flex rounded-full h-2 w-2 ${nearbyPeers.length > 0 ? "bg-success" : "bg-warning"}`} />
                </span>
                <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-white/90 shrink-0" />
                <span className="font-medium text-white/90 truncate">
                  {partnerInfo ? (
                    participants.length > 0 ? (
                      <span>Partner in Meadow</span>
                    ) : (
                      <span className="text-warning">Waiting for partner...</span>
                    )
                  ) : (
                    <span>Private Session</span>
                  )}
                </span>
                <span className="text-white/60 shrink-0 hidden sm:inline">|</span>
                <span className={`font-semibold hidden sm:flex items-center gap-1.5 shrink-0 whitespace-nowrap ${nearbyPeers.length > 0 ? "text-success" : "text-white/60"}`}>
                  {nearbyPeers.length > 0 ? (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-white/90" />
                      <span>Within Hearing Aura</span>
                    </>
                  ) : (
                    <>
                      <Headphones className="w-3.5 h-3.5 text-white/60" />
                      <span>Walk Closer to Hear</span>
                    </>
                  )}
                </span>
              </div>

              {audioPlaybackBlocked && (
                <Button
                  onClick={() => void handleEnableAudio()}
                  size="sm"
                  className="pointer-events-auto h-7 px-3 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-[11px] font-semibold gap-1.5 shadow-xl animate-pulse"
                >
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Tap to Enable Audio</span>
                </Button>
              )}
            </div>
          </div>

          {/* Bottom Controls Bar */}
          <SpatialAudioControls
            isMicActive={isMicActive}
            onToggleMic={handleToggleMic}
            audioInputDevices={audioInputDevices}
            selectedAudioDeviceId={selectedAudioDeviceId}
            onSelectAudioDevice={handleSelectAudioDevice}
            isAmbientPlaying={isAmbientPlaying}
            onToggleAmbient={handleToggleAmbient}
            onSendChatMessage={handleSendChatMessage}
            onSendReaction={handleSendReaction}
            onOpenProfileSettings={() => setShowProfileModal(true)}
            nearbyCount={nearbyPeers.length}
            totalParticipants={participants.length + 1}
            micLevel={micLevel}
          />

          {/* Floating Glassmorphic Meadow Chat Drawer */}
          {showChatHistory && renderChatDrawer()}
        </main>
      </div>

      {/* Avatar & Display Name Modal */}
      <PeerProfileAliasModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        currentName={localParticipant.name}
        currentAvatar={localParticipant.avatar}
        onSave={handleSaveProfile}
      />

      {/* Assigned Student Linker Modal for Peer Counselor */}
      {isPeerCounselor && (
        <PeerStudentLinkerModal
          isOpen={showLinkerModal}
          onClose={() => setShowLinkerModal(false)}
          assignedStudents={assignedStudents}
          currentSessionId={sessionId}
          isLoading={isLoadingAssigned}
          onSelectStudent={handleSelectStudent}
          onRefresh={() => void fetchAssignedStudents(false)}
        />
      )}
    </div>
  );
};

export default PeerSpatialLounge;
