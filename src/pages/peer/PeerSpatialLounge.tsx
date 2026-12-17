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

/** Strip the role prefix LiveKit identities carry, so legacy ids still resolve. */
const canonicalId = (value: string | number | null | undefined): string =>
  String(value ?? "").replace(/^(peer_counselor|counselor|student|admin)-/, "");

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

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showChatHistory, setShowChatHistory] = useState(false);
  const [isLoadingSession, setIsLoadingSession] = useState(Boolean(sessionId));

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

  // WebRTC direct peer connection fallback ref
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const supabaseChannelRef = useRef<any>(null);
  const iceCandidateQueueRef = useRef<RTCIceCandidateInit[]>([]);

  const audioManagerRef = useRef<SpatialAudioManager | null>(null);
  const livekitRoomRef = useRef<Room | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  /** Audio publication currently on the LiveKit room, so unmuting never double-publishes. */
  const livekitAudioPubRef = useRef<LocalTrackPublication | null>(null);
  /** Last time a move was pushed onto the wire, plus any trailing move still owed. */
  const lastMoveSentAtRef = useRef(0);
  const pendingMoveRef = useRef<{ x: number; y: number } | null>(null);
  const moveFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    (rawId: string, patch: Partial<LoungeParticipant> = {}) => {
      const id = canonicalId(rawId);
      if (!id || id === localParticipantRef.current.id) return;

      remoteSenderIdRef.current = id;

      setParticipants((prev) => {
        const idx = prev.findIndex((p) => p.id === id);
        const defined = Object.fromEntries(
          Object.entries(patch).filter(([, v]) => v !== undefined)
        ) as Partial<LoungeParticipant>;

        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...defined, id, isLocal: false };
          return next;
        }

        const fallbackRole = isPeerCounselor ? "student" : "peer_counselor";
        return [
          ...prev,
          {
            name: partnerInfoRef.current?.name || (isPeerCounselor ? "Student" : "Peer Counselor"),
            role: fallbackRole,
            avatar: (isPeerCounselor ? "dino-green" : "dino-blue") as AvatarStyle,
            x: isPeerCounselor ? 600 : 400,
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
    [isPeerCounselor]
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
    audioManagerRef.current = manager;

    // Unlock browser audio context on any user interaction
    const unlockAudio = () => {
      manager.ensureContext();
    };
    window.addEventListener("click", unlockAudio, { once: true });
    window.addEventListener("keydown", unlockAudio, { once: true });

    // Enumerate microphones
    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          const audioInputs = devices.filter((d) => d.kind === "audioinput");
          setAudioInputDevices(audioInputs);
          if (audioInputs[0]?.deviceId) {
            setSelectedAudioDeviceId(audioInputs[0].deviceId);
          }
        })
        .catch((err) => console.warn("Failed to enumerate devices:", err));
    }

    return () => {
      window.removeEventListener("click", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      manager.cleanup();
      if (micAnalyserAnimationRef.current) {
        cancelAnimationFrame(micAnalyserAnimationRef.current);
        micAnalyserAnimationRef.current = null;
      }
      if (livekitRoomRef.current) {
        livekitRoomRef.current.disconnect();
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



  // Connect to LiveKit / Session Spatial Lounge Token
  useEffect(() => {
    let isCancelled = false;

    const connectSessionLounge = async () => {
      try {
        setIsLoadingSession(true);

        // Disconnect previous livekit room when switching sessions
        if (livekitRoomRef.current) {
          livekitRoomRef.current.disconnect();
          livekitRoomRef.current = null;
        }

        let res: any = null;

        if (sessionId) {
          // Session-bound 1-on-1 private lounge
          res = await api.getSessionSpatialLoungeToken(sessionId, {
            avatar: localParticipant.avatar,
          });
        } else if (isPeerCounselor) {
          // Generic lounge for peer counselor if no session specified
          res = await api.getSpatialLoungeToken({
            name: localParticipant.name,
            avatar: localParticipant.avatar,
          });
        }

        if (isCancelled) return;

        if (res?.user) {
          const verifiedUser = {
            // `identity` is the id the LiveKit room will use. Presence, broadcast moves and
            // the audio-node keys must all agree with it or spatial attenuation silently
            // stops working (position updates arrive under an id that has no audio node).
            id: canonicalId(res.user.identity ?? res.user.id),
            name: res.user.name || localParticipantRef.current.name,
            role: res.user.role || localParticipantRef.current.role,
            avatar: (res.user.avatar as AvatarStyle) || localParticipantRef.current.avatar,
            x: res.user.initial_x ?? localParticipantRef.current.x,
            y: res.user.initial_y ?? localParticipantRef.current.y,
          };
          setLocalParticipant((prev) => ({
            ...prev,
            ...verifiedUser,
          }));

          // Re-track presence under the server's canonical identity, so the presence key and
          // the LiveKit identity line up for both sides.
          if (supabaseChannelRef.current) {
            const presencePayload = {
              ...verifiedUser,
              isTalking: false,
              isMuted: !isMicActiveRef.current,
            };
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
            setLivekitConnected(true);
            toast.success("Connected to Heart-to-Heart Spatial Audio Meadow!");

            // Populate any existing remote participants already in the room
            if (room.remoteParticipants && room.remoteParticipants.size > 0) {
              room.remoteParticipants.forEach((p) => {
                upsertRemoteParticipant(canonicalId(p.identity), { name: p.name || undefined });
              });
            }
          });

          room.on(RoomEvent.Disconnected, () => {
            setLivekitConnected(false);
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
              track as unknown as { attach?: (el: HTMLMediaElement) => HTMLMediaElement }
            );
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
                });

                const me = localParticipantRef.current;
                audioManagerRef.current?.updateParticipantPosition(pid, data.x, data.y, me.x, me.y);
              } else if (data.type === "chat") {
                handlersRef.current.handleReceiveChatMessage(pid, data.name, data.text);
              } else if (data.type === "reaction") {
                handlersRef.current.handleReceiveReaction(pid, data.emoji);
              }
            } catch (err) {
              console.warn("Failed to parse data message:", err);
            }
          });

          await room.connect(res.url, res.token);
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
  }, [sessionId, isPeerCounselor, upsertRemoteParticipant]);

  // -------------------------------------------------------------------------
  // Direct WebRTC Peer-to-Peer Audio Transport (guaranteed fallback)
  // -------------------------------------------------------------------------
  const sendSignal = useCallback((event: string, payload: any) => {
    if (supabaseChannelRef.current) {
      void supabaseChannelRef.current.send({
        type: "broadcast",
        event,
        payload,
      });
    }
  }, []);

  const isPolite = !isPeerCounselor; // Peer counselor is impolite, student is polite

  const getOrCreatePeerConnection = useCallback(() => {
    if (
      peerConnectionRef.current &&
      peerConnectionRef.current.signalingState !== "closed"
    ) {
      return peerConnectionRef.current;
    }

    const pc = new RTCPeerConnection({
      iceServers: getWebRtcIceServers(),
      iceCandidatePoolSize: 4,
    });
    peerConnectionRef.current = pc;

    // Attach local audio track if already active
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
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
      const audioTrack = event.track;
      if (audioTrack && audioTrack.kind === "audio" && audioManagerRef.current) {
        const currentPartner = partnerInfoRef.current;
        const currentParticipants = participantsRef.current;
        const remoteId =
          remoteSenderIdRef.current ||
          (currentPartner ? String(currentPartner.id) : currentParticipants[0]?.id || "partner");
        const found = currentParticipants.find((p) => p.id === remoteId) || currentParticipants[0];
        const targetX = found?.x ?? (isPeerCounselor ? 600 : 400);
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
      }
    };

    // Standard W3C Perfect Negotiation
    pc.onnegotiationneeded = async () => {
      try {
        makingOfferRef.current = true;
        const offer = await pc.createOffer({ offerToReceiveAudio: true });
        if (pc.signalingState !== "stable") return;
        await pc.setLocalDescription(offer);
        sendSignal("spatial-offer", {
          sdp: offer,
          senderId: localParticipantRef.current.id,
        });
      } catch (err) {
        console.warn("[SpatialRTC] Negotiation needed error:", err);
      } finally {
        makingOfferRef.current = false;
      }
    };

    return pc;
  }, [isPeerCounselor, sendSignal]);

  const handleRemoteOffer = useCallback(
    async (payload: any) => {
      if (!payload?.sdp || payload.senderId === localParticipantRef.current.id) return;
      if (payload.senderId) remoteSenderIdRef.current = payload.senderId;
      try {
        const pc = getOrCreatePeerConnection();
        const readyForOffer =
          !makingOfferRef.current &&
          (pc.signalingState === "stable" || isSettingRemoteAnswerPendingRef.current);
        const offerCollision = !readyForOffer;

        if (offerCollision) {
          if (!isPolite) {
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
          sdp: answer,
          senderId: localParticipantRef.current.id,
        });
      } catch (err) {
        console.warn("[SpatialRTC] Remote offer error:", err);
      }
    },
    [getOrCreatePeerConnection, isPolite, sendSignal]
  );

  const handleRemoteAnswer = useCallback(
    async (payload: any) => {
      if (!payload?.sdp || payload.senderId === localParticipantRef.current.id) return;
      if (payload.senderId) remoteSenderIdRef.current = payload.senderId;
      try {
        const pc = getOrCreatePeerConnection();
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
    [getOrCreatePeerConnection]
  );

  const handleRemoteIce = useCallback(
    async (payload: any) => {
      if (!payload?.candidate || payload.senderId === localParticipantRef.current.id) return;
      if (payload.senderId) remoteSenderIdRef.current = payload.senderId;
      try {
        const pc = peerConnectionRef.current;
        if (pc && pc.remoteDescription && pc.remoteDescription.type) {
          await pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
        } else {
          iceCandidateQueueRef.current.push(payload.candidate);
        }
      } catch (err) {
        console.warn("[SpatialRTC] ICE candidate error:", err);
      }
    },
    []
  );

  // Chat receive handler
  const handleReceiveChatMessage = useCallback((senderId: string, senderName: string, text: string) => {
    setChatMessages((prev) => [
      ...prev,
      {
        id: `msg-${Date.now()}-${Math.random()}`,
        senderId,
        senderName,
        avatar: "dino-green",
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
  }, []);

  // Reaction receive handler
  const handleReceiveReaction = useCallback((senderId: string, emoji: string) => {
    setParticipants((prev) => {
      const sender = prev.find((p) => p.id === senderId);
      const rxX = sender?.x ?? 500;
      const rxY = sender?.y ?? 300;

      const newReaction: FloatingReaction = {
        id: `rx-${Date.now()}-${Math.random()}`,
        emoji,
        x: rxX,
        y: rxY - 30,
        createdAt: Date.now(),
      };

      setFloatingReactions((curr) => [...curr, newReaction]);
      setTimeout(() => {
        setFloatingReactions((curr) => curr.filter((r) => r.id !== newReaction.id));
      }, 2500);

      return prev;
    });
  }, []);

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
  });
  useEffect(() => {
    handlersRef.current = {
      handleRemoteOffer,
      handleRemoteAnswer,
      handleRemoteIce,
      handleReceiveChatMessage,
      handleReceiveReaction,
    };
  });

  // Supabase Realtime broadcast & presence channel subscription - stable throughout the session
  useEffect(() => {
    const channelKey = sessionId ? `spatial-lounge-${sessionId}` : `spatial-lounge-public`;
    const channel = supabase.channel(channelKey, {
      config: {
        broadcast: { self: false },
        presence: { key: localParticipantRef.current.id },
      },
    });
    supabaseChannelRef.current = channel;

    // Broadcast departure so partner immediately sees avatar vanish and clear lingering invite
    const broadcastLeave = () => {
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

      if (isPeerCounselor && sessionId) {
        try {
          const token = localStorage.getItem("auth_token") || localStorage.getItem("token");
          fetch(`/api/sessions/${sessionId}/spatial-lounge/cancel`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            keepalive: true,
          }).catch(() => {});
        } catch {
          // ignore
        }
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
          toast.success(`${payload.name ||"Partner"} entered the Meadow!`, {
            id: `join-${pid}`,
          });
        }

        // Reply back with our current position so newcomer sees us immediately
        void channel.send({
          type: "broadcast",
          event: "spatial-move",
          payload: buildMovePayload(),
        });
      })
      .on("broadcast", { event: "spatial-leave" }, ({ payload }) => {
        const pid = canonicalId(payload?.id);
        if (!pid || pid === localParticipantRef.current.id) return;
        setParticipants((prev) => prev.filter((p) => p.id !== pid));
        audioManagerRef.current?.detachTrack(pid);
        const now = Date.now();
        if (now - (lastLeaveToastTimeRef.current[pid] || 0) > 4000) {
          lastLeaveToastTimeRef.current[pid] = now;
          audioManagerRef.current?.playChime("leave");
          toast.info(`${payload.name ||"Partner"} left the Meadow.`, {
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
          });

          const now = Date.now();
          if (now - (lastJoinToastTimeRef.current[pid] || 0) > 4000) {
            lastJoinToastTimeRef.current[pid] = now;
            audioManagerRef.current?.playChime("join");
            toast.success(
              `${p.name || partnerInfoRef.current?.name ||"Partner"} entered the Meadow!`,
              { id: `join-${pid}` }
            );
          }

          // Reply back with our current position immediately so newcomer sees us
          void channel.send({
            type: "broadcast",
            event: "spatial-move",
            payload: buildMovePayload(),
          });
        });
      })
      .on("presence", { event: "leave" }, ({ key, leftPresences }) => {
        const leftId = canonicalId(key || (leftPresences && leftPresences[0]?.id));
        if (!leftId || leftId === localParticipantRef.current.id) return;

        // A presence drop is not authoritative while the same person is still in the
        // LiveKit room — Realtime and LiveKit reconnect independently.
        if (isIdentityInLivekitRoom(leftId)) return;

        setParticipants((prev) => prev.filter((p) => p.id !== leftId));
        audioManagerRef.current?.detachTrack(leftId);
        const now = Date.now();
        if (now - (lastLeaveToastTimeRef.current[leftId] || 0) > 4000) {
          lastLeaveToastTimeRef.current[leftId] = now;
          toast.info("Partner is no longer in the Meadow.", { id: `leave-${leftId}` });
        }
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<any>();
        const myId = localParticipantRef.current.id;
        const presenceById = new Map<string, any>();

        Object.entries(state).forEach(([key, presences]) => {
          if (!Array.isArray(presences)) return;
          presences.forEach((p: any) => {
            const pid = canonicalId(p.id || key);
            if (!pid || pid === myId) return;
            if (!presenceById.has(pid)) {
              presenceById.set(pid, p);
            }
          });
        });

        // Presence is only ONE of the two transports. Anyone currently in the LiveKit room
        // is still present even if Realtime has not seen them, so the union of both decides
        // who stays — reconciling against presence alone used to drop LiveKit participants
        // and detach their audio on every sync tick.
        const liveIds = new Set<string>([
          ...presenceById.keys(),
          ...livekitIdentities(),
        ]);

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
            const merged: LoungeParticipant = {
              id: pid,
              name:
                p.name ||
                existing?.name ||
                partnerInfoRef.current?.name ||
                (isPeerCounselor ? "Student" : "Peer Counselor"),
              role: p.role || existing?.role || (isPeerCounselor ? "student" : "peer_counselor"),
              avatar: (p.avatar ||
                existing?.avatar ||
                (isPeerCounselor ? "dino-green" : "dino-blue")) as AvatarStyle,
              x: typeof p.x === "number" ? p.x : existing?.x ?? (isPeerCounselor ? 600 : 400),
              y: typeof p.y === "number" ? p.y : existing?.y ?? 320,
              isTalking:
                typeof p.isTalking === "boolean" ? p.isTalking : Boolean(existing?.isTalking),
              isMuted: typeof p.isMuted === "boolean" ? p.isMuted : existing?.isMuted ?? true,
              speechText: existing?.speechText,
              isLocal: false,
            };
            map.set(pid, merged);

            if (!existing) {
              remoteSenderIdRef.current = pid;
              const now = Date.now();
              if (now - (lastJoinToastTimeRef.current[pid] || 0) > 4000) {
                lastJoinToastTimeRef.current[pid] = now;
                toast.success(`${merged.name} entered the Meadow!`, { id:`join-${pid}`});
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
        if (payload?.senderId) remoteSenderIdRef.current = payload.senderId;
        void handlersRef.current.handleRemoteOffer(payload);
      })
      .on("broadcast", { event: "spatial-answer" }, ({ payload }) => {
        if (payload?.senderId) remoteSenderIdRef.current = payload.senderId;
        void handlersRef.current.handleRemoteAnswer(payload);
      })
      .on("broadcast", { event: "spatial-ice" }, ({ payload }) => {
        if (payload?.senderId) remoteSenderIdRef.current = payload.senderId;
        void handlersRef.current.handleRemoteIce(payload);
      })
      .on("broadcast", { event: "spatial-chat" }, ({ payload }) => {
        if (payload?.senderId === localParticipantRef.current.id) return;
        handlersRef.current.handleReceiveChatMessage(payload.senderId, payload.senderName, payload.text);
      })
      .on("broadcast", { event: "spatial-reaction" }, ({ payload }) => {
        if (payload?.senderId === localParticipantRef.current.id) return;
        handlersRef.current.handleReceiveReaction(payload.senderId, payload.emoji);
      })
      .subscribe((status) => {
        supabaseStatusRef.current = status;

        if (status === "SUBSCRIBED") {
          loggedDeadTransportRef.current = false;
          void channel.track(buildMovePayload());
          void channel.send({
            type: "broadcast",
            event: "spatial-join",
            payload: buildMovePayload(),
          });
          return;
        }

        // CHANNEL_ERROR / TIMED_OUT / CLOSED used to be swallowed here, which is what made
        // "my partner can't see me move or speak" so hard to diagnose from the outside.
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
      if (isPeerCounselor && sessionId) {
        void api.cancelSessionSpatialLounge(sessionId).catch(() => {});
      }
      void supabase.removeChannel(channel);
      supabaseChannelRef.current = null;
    };
  }, [sessionId]);

  /** Push the current position/voice state onto both transports. */
  const publishPresenceState = useCallback(
    (override?: Partial<Pick<LoungeParticipant, "x" | "y" | "isTalking">>) => {
      const payload = buildMovePayload(override);
      let delivered = false;

      if (supabaseChannelRef.current && supabaseStatusRef.current === "SUBSCRIBED") {
        delivered = true;
        void supabaseChannelRef.current.send({
          type: "broadcast",
          event: "spatial-move",
          payload,
        });
        // Keep presence state current too, so a partner joining later reads the right
        // position from presenceState() instead of our spawn point.
        void supabaseChannelRef.current.track(payload);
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

  // Flush any owed move on unmount so a partner never sees us frozen mid-step.
  useEffect(
    () => () => {
      if (moveFlushTimerRef.current !== null) {
        clearTimeout(moveFlushTimerRef.current);
        moveFlushTimerRef.current = null;
      }
    },
    []
  );

  // Toggle Microphone / Request Audio to Talk
  const handleToggleMic = async () => {
    audioManagerRef.current?.ensureContext();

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
      if (micAnalyserAnimationRef.current) {
        cancelAnimationFrame(micAnalyserAnimationRef.current);
        micAnalyserAnimationRef.current = null;
      }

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
      publishPresenceState({ isTalking: false });
      toast.info("Microphone muted.");
    } else {
      try {
        let stream = localStreamRef.current;
        if (!stream || stream.getAudioTracks().length === 0 || stream.getAudioTracks()[0].readyState === "ended") {
          const constraints: MediaStreamConstraints = {
            audio: selectedAudioDeviceId === "default" ? true : { deviceId: { exact: selectedAudioDeviceId } },
            video: false,
          };
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          localStreamRef.current = stream;
        } else {
          stream.getAudioTracks().forEach((track) => (track.enabled = true));
        }

        const audioTrack = stream.getAudioTracks()[0];

        // 1. Hook up to direct WebRTC peer connection
        const pc = getOrCreatePeerConnection();
        const senders = pc.getSenders();
        const audioSender = senders.find((s) => s.track?.kind === "audio");
        if (audioSender && audioTrack) {
          await audioSender.replaceTrack(audioTrack);
        } else if (audioTrack) {
          pc.addTrack(audioTrack, stream);
        }

        // 2. Hook up to LiveKit if connected. Re-publishing on every unmute stacks a new
        // audio publication per toggle, so reuse the existing one where possible.
        if (livekitRoomRef.current?.state === "connected" && audioTrack) {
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
                (await livekitRoomRef.current.localParticipant.publishTrack(audioTrack)) ?? null;
            }
          } else {
            livekitAudioPubRef.current =
              (await livekitRoomRef.current.localParticipant.publishTrack(audioTrack)) ?? null;
          }
        }

        // 3. Audible confirmation chime
        audioManagerRef.current?.playChime("mic-on");

        // 4. Real-time microphone audio level meter & voice activity animation
        if (audioManagerRef.current) {
          const { getVolume } = audioManagerRef.current.createMicLevelAnalyser(stream);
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
              // Voice-activity flips go out on both transports, not just the Supabase
              // signalling channel — a LiveKit-only partner never saw the talking ring.
              publishPresenceStateRef.current({ isTalking: isSpeaking });
            }

            micAnalyserAnimationRef.current = requestAnimationFrame(volumeLoop);
          };
          micAnalyserAnimationRef.current = requestAnimationFrame(volumeLoop);
        }

        setIsMicActive(true);
        isMicActiveRef.current = true;
        localParticipantRef.current = {
          ...localParticipantRef.current,
          isTalking: false,
          isMuted: false,
        };
        setLocalParticipant((prev) => ({ ...prev, isTalking: false, isMuted: false }));
        publishPresenceState({ isTalking: false });

        toast.success("Audio active! Walk near your partner in the meadow to hear each other in 3D.");
      } catch (err: unknown) {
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
        const constraints: MediaStreamConstraints = {
          audio: deviceId === "default" ? true : { deviceId: { exact: deviceId } },
          video: false,
        };
        const newStream = await navigator.mediaDevices.getUserMedia(constraints);
        localStreamRef.current = newStream;
        const newTrack = newStream.getAudioTracks()[0];

        if (peerConnectionRef.current && newTrack) {
          const senders = peerConnectionRef.current.getSenders();
          const audioSender = senders.find((s) => s.track?.kind === "audio");
          if (audioSender) {
            await audioSender.replaceTrack(newTrack);
          }
        }
        if (livekitRoomRef.current?.state === "connected" && newTrack) {
          const existingPub = livekitAudioPubRef.current;
          if (existingPub?.track) {
            await (existingPub.track as unknown as {
              replaceTrack: (t: MediaStreamTrack) => Promise<void>;
            }).replaceTrack(newTrack);
          } else {
            livekitAudioPubRef.current =
              (await livekitRoomRef.current.localParticipant.publishTrack(newTrack)) ?? null;
          }
        }

        toast.success("Microphone updated!");
      } catch (err) {
        console.warn("Failed to switch audio input device:", err);
      }
    }
  };

  // Toggle Ambient Radio
  const handleToggleAmbient = () => {
    const manager = audioManagerRef.current;
    if (!manager) return;
    const me = localParticipantRef.current;
    const active = manager.toggleAmbientSpeaker(me.x, me.y);
    setIsAmbientPlaying(active);
    toast(active?"Zen Meadow Radio turned on":"Zen Meadow Radio turned off");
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
    const newMessage: LoungeChatMessage = {
      id: `msg-${Date.now()}`,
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

    if (supabaseChannelRef.current) {
      void supabaseChannelRef.current.send({
        type: "broadcast",
        event: "spatial-chat",
        payload: {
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
    const newReaction: FloatingReaction = {
      id: `rx-${Date.now()}-${Math.random()}`,
      emoji,
      x: currentLocal.x + (Math.random() * 40 - 20),
      y: currentLocal.y - 30,
      createdAt: Date.now(),
    };

    setFloatingReactions((prev) => [...prev, newReaction]);
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== newReaction.id));
    }, 2500);

    if (supabaseChannelRef.current) {
      void supabaseChannelRef.current.send({
        type: "broadcast",
        event: "spatial-reaction",
        payload: {
          senderId: currentLocal.id,
          emoji,
        },
      });
    }

    if (livekitRoomRef.current?.state === "connected") {
      try {
        const payload = JSON.stringify({
          type: "reaction",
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

  // Profile alias & avatar customization
  const handleSaveProfile = (newName: string, newAvatar: AvatarStyle) => {
    setLocalParticipant((prev) => ({
      ...prev,
      name: newName,
      avatar: newAvatar,
    }));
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
    <div className="fixed top-18 right-4 sm:right-6 z-50 w-80 sm:w-96 max-w-[calc(100vw-2rem)] bg-background/95 backdrop-blur-2xl border border-success/30 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.7)] p-4 flex flex-col gap-3 animate-in fade-in slide-in-from-right-4 duration-200">
      <div className="flex items-center justify-between border-b border-success/20 pb-2.5">
        <h3 className="text-sm font-bold flex items-center gap-2 text-white">
          <MessageSquare className="w-4 h-4 text-success" />
          <span>Meadow Chat Logs</span>
          {conversationMessages.length > 0 && (
            <span className="text-[10px] bg-success/20 text-success px-1.5 py-0.5 rounded-full border border-success/30 font-semibold">
              {conversationMessages.length}
            </span>
          )}
        </h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowChatHistory(false)}
          className="h-7 w-7 p-0 rounded-lg text-muted-foreground hover:text-white hover:bg-white/10"
          title="Close Chat Logs"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* Chat message history list */}
      <div className="max-h-72 overflow-y-auto space-y-2 pr-1 text-xs">
        {chatMessages.length === 0 ? (
          <div className="py-8 text-center text-muted-foreground text-xs">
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
                  ? "bg-success/70 border border-success/40 text-success ml-4 shadow-sm"
                  : "bg-card/90 border border-border text-foreground mr-4 shadow-sm"
              }`}
            >
              <div className="w-6 h-6 rounded-full bg-muted border border-border flex items-center justify-center font-bold text-[11px] shrink-0 text-success">
                {msg.senderName.charAt(0)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold text-white truncate text-[11px]">{msg.senderName}</span>
                  <span className="text-[10px] text-muted-foreground shrink-0">{msg.timestamp}</span>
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
        className="flex items-center gap-2 pt-2 border-t border-success/20"
      >
        <input
          name="drawerChatInput"
          placeholder="Type a thought..."
          className="flex-1 bg-card/90 border border-border focus:border-success/50 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-muted-foreground outline-none"
        />
        <Button
          type="submit"
          size="sm"
          className="h-8 px-3 bg-success hover:bg-success text-white rounded-xl text-xs gap-1 font-semibold"
        >
          <Send className="w-3 h-3" />
          <span>Send</span>
        </Button>
      </form>
    </div>
  );

  // Dedicated Fullscreen Layout: 100vw x 100vh Edge-to-Edge Gaming / Lounge Experience
  if (isFullscreen) {
    return (
      <div className="fixed inset-0 z-50 w-screen h-screen bg-background flex flex-col overflow-hidden select-none">
        {/* Floating Top HUD */}
        <div className="absolute top-4 left-4 right-4 z-40 flex items-center justify-between pointer-events-none">
          {/* Left: Meadow Title, Partner Badge & Hearing Aura Status */}
          <div className="pointer-events-auto flex items-center gap-2">
            <div className="flex items-center gap-2 bg-background/85 backdrop-blur-xl border border-success/30 px-3.5 py-1.5 rounded-full text-xs text-white shadow-xl">
              <div className="w-6 h-6 rounded-full bg-success/20 border border-success/40 flex items-center justify-center text-success">
                <Heart className="w-3.5 h-3.5 fill-success/30" />
              </div>
              <span className="font-bold">Heart-to-Heart Meadow</span>
              {partnerInfo ? (
                <span className="text-success border-l border-border pl-2">
                  Paired with <strong className="text-white">{partnerInfo.name}</strong>
                </span>
              ) : sessionId ? (
                <span className="text-success/80 border-l border-border pl-2 text-[11px]">
                  Private 1-on-1 Session
                </span>
              ) : null}
            </div>

            {/* Hearing Aura Proximity Badge */}
            <div className="hidden sm:flex items-center gap-2 bg-background/85 backdrop-blur-xl border border-success/30 px-3.5 py-1.5 rounded-full text-xs text-white shadow-xl">
              <span className="relative flex h-2 w-2">
                <span className={`animate-pulse absolute inline-flex h-full w-full rounded-full opacity-75 ${nearbyPeers.length > 0 ? "bg-success" : "bg-warning"}`} />
                <span className={`relative inline-flex rounded-full h-2 w-2 ${nearbyPeers.length > 0 ? "bg-success" : "bg-warning"}`} />
              </span>
              <span className={`font-semibold flex items-center gap-1.5 ${nearbyPeers.length > 0 ? "text-success" : "text-muted-foreground"}`}>
                {nearbyPeers.length > 0 ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-success" />
                    <span>Within Hearing Aura</span>
                  </>
                ) : (
                  <>
                    <Headphones className="w-3.5 h-3.5 text-muted-foreground" />
                    <span>Walk Closer to Hear</span>
                  </>
                )}
              </span>
            </div>
          </div>

          {/* Right: Quick Actions */}
          <div className="pointer-events-auto flex items-center gap-2">
            {isPeerCounselor && (
              <Button
                onClick={() => setShowLinkerModal(true)}
                variant="outline"
                size="sm"
                className="bg-background/85 backdrop-blur-xl border-success/30 text-success hover:text-white hover:bg-success/60 text-xs gap-1.5 rounded-full font-medium h-8 px-3 shadow-xl"
              >
                <Users className="w-3.5 h-3.5 text-success" />
                <span>{partnerInfo ? `Switch (${partnerInfo.name})` : "Link Student"}</span>
              </Button>
            )}

            <Button
              onClick={() => setShowChatHistory(!showChatHistory)}
              variant="outline"
              size="sm"
              className={`backdrop-blur-xl rounded-full text-xs gap-1.5 font-medium shadow-xl h-8 px-3 transition-all ${
                showChatHistory
                  ? "bg-success/25 border-success-outline text-success"
                  : "bg-background/85 border-border text-muted-foreground hover:text-white"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 text-success" />
              <span>Chat</span>
              {conversationMessages.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-success/30 text-success text-[10px] font-bold">
                  {conversationMessages.length}
                </span>
              )}
            </Button>

            <Button
              onClick={handleToggleFullscreen}
              variant="outline"
              size="sm"
              className="bg-success-surface backdrop-blur-xl border-success/50 text-success hover:bg-success/80 hover:text-white text-xs gap-1.5 rounded-full font-semibold h-8 px-3 shadow-xl"
              title="Exit Fullscreen (Esc)"
            >
              <Minimize2 className="w-3.5 h-3.5 text-success" />
              <span>Exit Fullscreen</span>
            </Button>
          </div>
        </div>

        {/* Fullscreen Meadow Viewport */}
        <div className="relative w-full h-full flex-1 min-h-0 flex items-center justify-center overflow-hidden pb-36 pt-14 px-3 sm:px-6">
          {/* Waiting for partner prompt overlay */}
          {sessionId && partnerInfo && participants.length === 0 && (
            <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 w-full max-w-lg px-4 pointer-events-auto">
              <div className="bg-background/95 backdrop-blur-md border border-success/50 rounded-2xl p-3.5 shadow-2xl flex items-center justify-between gap-3 text-foreground">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-success/20 border border-success/40 flex items-center justify-center text-success shrink-0">
                    <Loader2 className="w-4 h-4 animate-spin text-success" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      Waiting for <span className="text-success font-bold">{partnerInfo.name}</span> to enter...
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      An invite is active. You can re-ping them anytime.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isPeerCounselor && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleResendInvite}
                        disabled={isSendingInvite}
                        className="h-7 text-[11px] px-2.5 bg-success-surface border-success/40 text-success hover:bg-success/60 hover:text-white rounded-lg font-medium gap-1"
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
                        className="h-7 text-[11px] px-2.5 bg-destructive-surface border-destructive/40 text-destructive hover:bg-destructive/60 hover:text-white rounded-lg font-medium gap-1"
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
      <div className={isFullscreen ? "w-full" : "lg:pl-72 pl-0"}>
        <header className="sticky top-0 z-40 flex h-14 sm:h-16 shrink-0 items-center justify-between border-b border-white/10 bg-background/90 px-3 sm:px-4 backdrop-blur-md">
          <div className="flex items-center gap-2 sm:gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleBackToChat}
              className="text-muted-foreground hover:text-white hover:bg-card gap-1.5 text-xs font-semibold"
            >
              <ArrowLeft className="w-4 h-4 text-success" />
              <span className="hidden sm:inline">Back to Chat</span>
            </Button>
            <div className="h-4 w-px bg-muted hidden sm:block" />
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-success/20 border border-success/30 flex items-center justify-center text-success">
                <Heart className="w-4 h-4 fill-success/30" />
              </div>
              <div>
                <h1 className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5">
                  <span>Heart-to-Heart Meadow</span>
                  {sessionId && (
                    <span className="text-[10px] font-medium bg-success/20 text-success border border-success/30 px-2 py-0.5 rounded-full hidden md:inline">
                      Private 1-on-1
                    </span>
                  )}
                </h1>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isPeerCounselor && (
              <Button
                onClick={() => setShowLinkerModal(true)}
                variant="outline"
                size="sm"
                className="bg-success-surface border-success/30 text-success hover:text-white hover:bg-success/60 text-xs gap-1.5 rounded-xl font-medium"
              >
                <Users className="w-3.5 h-3.5 text-success" />
                <span className="hidden sm:inline">
                  {partnerInfo ? `Linked: ${partnerInfo.name}` : "Link Student"}
                </span>
                <span className="text-[10px] bg-success/20 text-success px-1.5 py-0.5 rounded-full border border-success/30">
                  Switch
                </span>
              </Button>
            )}

            {/* Meadow Chat Button */}
            <Button
              onClick={() => setShowChatHistory(!showChatHistory)}
              variant="outline"
              size="sm"
              className={`transition-all rounded-xl text-xs gap-1.5 font-medium shadow-sm ${
                showChatHistory
                  ? "bg-success/20 border-success/60 text-success font-semibold shadow-[0_0_12px_rgba(52,211,153,0.25)]"
                  : "bg-card/90 border-border text-muted-foreground hover:text-white hover:border-border"
              }`}
              title="Toggle Meadow Chat conversation history"
            >
              <MessageSquare className="w-3.5 h-3.5 text-success" />
              <span>Meadow Chat</span>
              {conversationMessages.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-success/25 text-success text-[10px] font-bold border border-success/40">
                  {conversationMessages.length}
                </span>
              )}
            </Button>

            {/* Full Screen Toggle Button */}
            <Button
              onClick={handleToggleFullscreen}
              variant="outline"
              size="sm"
              className={`transition-all rounded-xl text-xs gap-1.5 font-medium shadow-sm ${
                isFullscreen
                  ? "bg-success/60 border-success/50 text-success font-semibold"
                  : "bg-card/90 border-border text-muted-foreground hover:text-white hover:border-border"
              }`}
              title={isFullscreen ? "Exit Fullscreen (or press Esc)" : "Enter Fullscreen"}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5 text-success" />
                  <span className="hidden sm:inline">Exit Fullscreen</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5 text-success" />
                  <span className="hidden sm:inline">Full Screen</span>
                </>
              )}
            </Button>
          </div>
        </header>

        <main className={`p-3 lg:p-5 space-y-4 max-w-7xl mx-auto ${isFullscreen ? "h-screen flex flex-col justify-between" : ""}`}>
          {/* Top Session Partner Banner */}
          {!isFullscreen && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-success/60 to-muted border border-success/20 rounded-2xl p-4 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-success/20 border border-success/40 flex items-center justify-center text-success shrink-0">
                  <Radio className="w-5 h-5 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-bold text-white">
                      {partnerInfo ? (
                        <>Paired with <span className="text-success font-extrabold">{partnerInfo.name}</span></>
                      ) : (
                        "Heart-to-Heart Meadow"
                      )}
                    </h2>
                    <span className="text-[10px] font-semibold bg-success/20 text-success border border-success/40 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Shield className="w-2.5 h-2.5" />
                      Strictly Confidential 1-on-1
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {partnerInfo
                      ? "Walk your avatar closer using WASD or Arrow Keys to hear each other in spatial 3D audio."
                      : "Private proximity audio space. Link an assigned student to invite them into the meadow."}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isLoadingSession && (
                  <div className="flex items-center gap-2 text-xs text-success mr-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Connecting private lounge...</span>
                  </div>
                )}

                {isPeerCounselor && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowLinkerModal(true)}
                    className="bg-success-surface border-success/30 text-success hover:text-white hover:bg-success/50 text-xs rounded-xl gap-1.5"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>{partnerInfo ? "Switch Student" : "Link Assigned Student"}</span>
                  </Button>
                )}
              </div>
            </div>
          )}



          {/* Main Spatial Audio Meadow Canvas */}
          <div className="relative">
            {/* Waiting for partner prompt overlay */}
            {sessionId && partnerInfo && participants.length === 0 && (
              <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 w-full max-w-lg px-4 pointer-events-auto">
                <div className="bg-background/95 backdrop-blur-md border border-success/50 rounded-2xl p-3.5 shadow-2xl flex items-center justify-between gap-3 text-foreground animate-in fade-in slide-in-from-top-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-success/20 border border-success/40 flex items-center justify-center text-success shrink-0">
                      <Loader2 className="w-4 h-4 animate-spin text-success" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">
                        Waiting for <span className="text-success font-bold">{partnerInfo.name}</span> to enter...
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        An invite is active. You can re-ping them anytime.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isPeerCounselor && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={handleResendInvite}
                          disabled={isSendingInvite}
                          className="h-7 text-[11px] px-2.5 bg-success-surface border-success/40 text-success hover:bg-success/60 hover:text-white rounded-lg font-medium gap-1"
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
                          className="h-7 text-[11px] px-2.5 bg-destructive-surface border-destructive/40 text-destructive hover:bg-destructive/60 hover:text-white rounded-lg font-medium gap-1"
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
                      className="h-7 text-[11px] px-2 text-muted-foreground hover:text-white"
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
            <div className="absolute top-4 left-4 z-20 flex items-center gap-2 pointer-events-none">
              <div className="bg-black/60 backdrop-blur-xl border border-white/15 px-3.5 py-1.5 rounded-2xl text-xs text-white/85 flex items-center gap-2.5 shadow-2xl">
                <span className="relative flex h-2 w-2">
                  <span className={`animate-pulse absolute inline-flex h-full w-full rounded-full opacity-75 ${nearbyPeers.length > 0 ? "bg-success" : "bg-warning"}`} />
                  <span className={`relative inline-flex rounded-full h-2 w-2 ${nearbyPeers.length > 0 ? "bg-success" : "bg-warning"}`} />
                </span>
                <Users className="w-3.5 h-3.5 text-success" />
                <span className="font-medium text-foreground">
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
                <span className="text-muted-foreground">|</span>
                <span className={`font-semibold flex items-center gap-1.5 ${nearbyPeers.length > 0 ? "text-success" : "text-muted-foreground"}`}>
                  {nearbyPeers.length > 0 ? (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-success" />
                      <span>Within Hearing Aura</span>
                    </>
                  ) : (
                    <>
                      <Headphones className="w-3.5 h-3.5 text-muted-foreground" />
                      <span>Walk Closer to Hear</span>
                    </>
                  )}
                </span>
              </div>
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
