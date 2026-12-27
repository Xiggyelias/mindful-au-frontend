import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FloatingReaction, LoungeParticipant } from "@/types/spatialLounge";
import {
  MEADOW_SPEAKER_POS,
  SPATIAL_HEARING_RADIUS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  clampToWorld,
} from "@/lib/spatialWorld";
import { MeadowAvatar } from "./meadow/MeadowAvatar";
import { MeadowScenery } from "./meadow/MeadowScenery";
import "./meadow/meadow.css";

interface SpatialMeadowProps {
  participants: LoungeParticipant[];
  localParticipant: LoungeParticipant;
  onMove: (x: number, y: number) => void;
  maxHearableDistance?: number;
  speakerPos?: { x: number; y: number };
  isSpeakerPlaying?: boolean;
  onToggleSpeaker?: () => void;
  floatingReactions?: FloatingReaction[];
  isFullscreen?: boolean;
  /**
   * Live gain the audio graph applies at a given distance (0..1). Supplied by the lounge so
   * the proximity label reports the real volume instead of a hardcoded "100%".
   */
  proximityGain?: (distance: number) => number;
}

type Point = { x: number; y: number };

const pctX = (x: number) => `${(x / WORLD_WIDTH) * 100}%`;
const pctY = (y: number) => `${(y / WORLD_HEIGHT) * 100}%`;

/** World units per second at which a character crosses the garden. */
const WALK_SPEED = 620;

/**
 * Where each person is drawn, as opposed to where they are.
 *
 * A move arrives as a new coordinate, which on a click can be most of the garden away. The
 * audio uses that coordinate at once; the drawing walks there. Avatars, the hearing ring and
 * the ribbon all read from this one source, so they can never drift apart on the way.
 */
const useWalkingPositions = (people: LoungeParticipant[]) => {
  const drawn = useRef(new Map<string, Point>());
  const targets = useRef(new Map<string, Point>());
  const frame = useRef<number | null>(null);
  const [, redraw] = useState(0);

  targets.current = new Map(people.map((p) => [p.id, { x: p.x, y: p.y }]));
  for (const [id, target] of targets.current) {
    if (!drawn.current.has(id)) drawn.current.set(id, target);
  }
  for (const id of drawn.current.keys()) {
    if (!targets.current.has(id)) drawn.current.delete(id);
  }

  const key = people.map((p) => `${p.id}:${p.x}:${p.y}`).join("|");

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      drawn.current = new Map(targets.current);
      redraw((v) => v + 1);
      return;
    }
    if (frame.current !== null) return;

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
      last = now;
      let moving = false;
      for (const [id, target] of targets.current) {
        const at = drawn.current.get(id) ?? target;
        const dx = target.x - at.x;
        const dy = target.y - at.y;
        const left = Math.hypot(dx, dy);
        if (left < 0.6) {
          drawn.current.set(id, target);
          continue;
        }
        moving = true;
        // Constant stride with a soft landing over the last few steps.
        const step = Math.min(left, WALK_SPEED * dt, Math.max(left * Math.min(1, dt * 9), 40 * dt));
        drawn.current.set(id, { x: at.x + (dx / left) * step, y: at.y + (dy / left) * step });
      }
      redraw((v) => v + 1);
      frame.current = moving ? requestAnimationFrame(tick) : null;
    };
    frame.current = requestAnimationFrame(tick);
  }, [key]);

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    },
    []
  );

  return (p: LoungeParticipant) => {
    const at = drawn.current.get(p.id) ?? { x: p.x, y: p.y };
    return { ...at, walking: Math.hypot(p.x - at.x, p.y - at.y) > 3 };
  };
};

/**
 * Whether this device should skip the drifting petals and other decoration.
 *
 * Nothing in the browser says "this phone is slow", so the garden watches its own first
 * moments. Below a comfortable frame rate the ornament stops, and what is left is what
 * matters: people walking, speaking, and how far they can hear.
 */
const useCalmScene = () => {
  const [calm, setCalm] = useState(false);

  useEffect(() => {
    let frame = 0;
    let count = 0;
    let from = 0;
    const measure = (now: number) => {
      if (!from) from = now;
      count += 1;
      if (now - from < 1500) {
        frame = requestAnimationFrame(measure);
      } else if (document.visibilityState === "visible" && (count * 1000) / (now - from) < 40) {
        setCalm(true);
      }
    };
    // Let the page finish loading first, or every device looks slow.
    const wait = window.setTimeout(() => {
      frame = requestAnimationFrame(measure);
    }, 2500);
    return () => {
      window.clearTimeout(wait);
      cancelAnimationFrame(frame);
    };
  }, []);

  return calm;
};

/**
 * Shift a label sideways as its owner nears an edge. At the left edge it hangs mostly to
 * the right, at the right edge mostly to the left, so nothing is ever cut off.
 */
const edgeShift = (x: number) => `translateX(-${Math.round((x / WORLD_WIDTH) * 100)}%)`;

interface PersonProps {
  person: LoungeParticipant;
  at: Point & { walking: boolean };
  isLocal: boolean;
  inRange: boolean;
}

const Person: React.FC<PersonProps> = ({ person, at, isLocal, inRange }) => {
  const talking = person.isTalking;
  // Your own name sits above you and your partner's below them, so the two never cover
  // each other when you stand together. Near the top edge there is no room above.
  const nameAbove = isLocal && at.y > 150;

  const name = (
    <div
      className={`absolute left-1/2 w-max max-w-[180px] sm:max-w-[260px] ${nameAbove ? "bottom-full mb-1" : "top-full mt-1"}`}
      style={{ transform: edgeShift(at.x) }}
    >
      {/* Speaking is the only thing worth interrupting the scene for, so it is the only
          bright state, and it looks the same for both people: a cream glow always means
          "this person is talking, right now". */}
      <div
        className={`flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none transition-colors duration-300 sm:px-3 sm:text-xs ${
          talking
            ? "border-white bg-[#fffaf0] text-[#5b1f2d] shadow-[0_0_22px_rgba(255,240,205,0.85)]"
            : inRange || isLocal
              ? "border-white/30 bg-[#1b1a26]/85 text-white shadow-lg"
              : "border-white/20 bg-[#1b1a26]/75 text-white shadow-md"
        }`}
      >
        <span className="relative flex h-1.5 w-1.5 shrink-0">
          {talking && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#c22f4d] opacity-70" />}
          <span
            className={`relative inline-flex h-1.5 w-1.5 rounded-full ${
              talking ? "bg-[#c22f4d]" : isLocal ? "bg-[#ff9db0]" : inRange ? "bg-emerald-400" : "bg-white/50"
            }`}
          />
        </span>
        {isLocal && (
          <span className="shrink-0 rounded-full bg-primary px-1.5 py-[3px] text-[10px] font-bold leading-none text-primary-foreground">You</span>
        )}
        <span className="truncate py-px">{person.name}</span>
        {!isLocal && (
          <span className={`shrink-0 text-[10px] font-medium ${talking ? "text-[#5b1f2d]/80" : "text-white/75"}`}>
            {person.role === "peer_counselor" ? "Counselor" : "Student"}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div
      className={`pointer-events-none absolute ${isLocal ? "z-30" : "z-20"}`}
      style={{ left: pctX(at.x), top: pctY(at.y) }}
    >
      {/* The character stands exactly on its coordinate: that point is the centre of the
          hearing ring, and it is what the audio measures from. */}
      <div className="absolute -translate-x-1/2 -translate-y-1/2">
        <div className="mdw-sprite relative">
          <div className="absolute bottom-[1%] left-1/2 h-[15%] w-[62%] -translate-x-1/2 rounded-full bg-black/30 blur-[2px]" />
          {talking && (
            <div className="absolute -inset-[18%] rounded-full bg-[radial-gradient(circle,rgba(255,244,214,0.75)_0%,rgba(255,214,150,0.3)_50%,transparent_72%)]" />
          )}
          <div className={at.walking ? "mdw-walk h-full" : "mdw-idle h-full"}>
            <MeadowAvatar avatar={person.avatar} isTalking={talking} className="relative h-full w-full" />
          </div>
          {name}
          {person.reactionEmoji && (
            <div className="absolute -right-3 -top-4 z-40 animate-bounce text-2xl drop-shadow-md sm:text-3xl">{person.reactionEmoji}</div>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * What someone just said. Kept in its own layer above everyone, because words must never end
 * up behind the other person's name.
 */
const SpeechBubble: React.FC<{ text: string; at: Point; isLocal: boolean }> = ({ text, at, isLocal }) => {
  const above = at.y > 150;
  return (
    <div className="pointer-events-none absolute z-[35]" style={{ left: pctX(at.x), top: pctY(at.y) }}>
      <div className="absolute -translate-x-1/2 -translate-y-1/2">
        <div className="mdw-sprite relative">
          <div
            className={`absolute left-1/2 w-max max-w-[210px] sm:max-w-[260px] ${above ? (isLocal ? "bottom-full mb-9" : "bottom-full mb-2") : "top-full mt-9"}`}
            style={{ transform: edgeShift(at.x) }}
          >
            <p className="line-clamp-4 break-words rounded-2xl border border-black/5 bg-white px-3 py-1.5 text-xs font-medium leading-snug text-[#2b2438] shadow-xl duration-200 animate-in fade-in zoom-in-95">
              {text}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

/** Drawn in a 200-unit box whose edge is exactly the edge of hearing. */
const HearingCircle = memo<{ active: boolean }>(({ active }) => (
  <>
    <div className={`mdw-aura absolute inset-0 rounded-full transition-opacity duration-500 ${active ? "opacity-100" : "opacity-70"}`} />
    <div className="mdw-aura mdw-breathe absolute inset-[24%] rounded-full" />
    <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="-100 -100 200 200" fill="none">
      <defs>
        <linearGradient id="mdwAuraLine" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--mdw-aura-gold)" />
          <stop offset="0.5" stopColor="var(--mdw-aura-line)" />
          <stop offset="1" stopColor="var(--mdw-aura-rose)" />
        </linearGradient>
      </defs>
      {/* The true edge of hearing never moves or pulses; only its ornament does. */}
      <circle r="100" stroke="var(--mdw-aura-line)" strokeWidth="5.500" opacity={active ? 0.34 : 0.18} />
      <circle r="100" stroke="url(#mdwAuraLine)" strokeWidth={active ? 1.8 : 1.3} />
    </svg>
    <svg className="mdw-spin absolute inset-0 h-full w-full" viewBox="-100 -100 200 200">
      {Array.from({ length: 24 }, (_, i) => (
        <path
          key={i}
          d="M0-98C3.200-94.500 3.200-90.800 0-87.500-3.200-90.800-3.200-94.500 0-98Z"
          transform={`rotate(${i * 15})`}
          fill={i % 2 ? "var(--mdw-aura-gold)" : "var(--mdw-aura-rose)"}
          opacity={active ? 0.8 : 0.45}
        />
      ))}
    </svg>
    {/* Inside this ring you are heard at full volume */}
    <svg className="mdw-spin-back absolute inset-0 h-full w-full" viewBox="-100 -100 200 200" fill="none">
      <circle r="35" stroke="var(--mdw-aura-line)" strokeOpacity="0.85" strokeWidth="1.100" strokeDasharray="0.1 5.400" strokeLinecap="round" />
    </svg>
  </>
));
HearingCircle.displayName = "HearingCircle";

const SpeakingWaves: React.FC = () => (
  <>
    {[0, 0.8, 1.6].map((delay) => (
      <div key={delay} className="mdw-wave absolute inset-0 rounded-full border-2 border-[color:var(--mdw-aura-gold)]" style={{ animationDelay: `${delay}s` }} />
    ))}
  </>
);

/** The Zen Radio: a small wooden set on a stone, glowing while it plays. */
const ZenRadio: React.FC<{ playing: boolean }> = ({ playing }) => (
  <svg className="h-auto w-full overflow-visible" viewBox="0 0 90 84" fill="none" aria-hidden>
    <defs>
      <linearGradient id="mdwWood" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#d9935c" />
        <stop offset="0.55" stopColor="#a65f38" />
        <stop offset="1" stopColor="#713a24" />
      </linearGradient>
      <radialGradient id="mdwRadioGlow">
        <stop offset="0" stopColor="#ffdf9a" stopOpacity="0.85" />
        <stop offset="1" stopColor="#ffdf9a" stopOpacity="0" />
      </radialGradient>
    </defs>
    {playing && (
      <>
        <circle className="mdw-breathe mdw-origin" cx="45" cy="46" r="62" fill="url(#mdwRadioGlow)" />
        {[0, 2.3, 4.600].map((d) => (
          <circle key={d} className="mdw-ring mdw-origin" style={{ animationDelay: `${d}s` }} cx="45" cy="46" r="68" stroke="#ffe9bd" strokeWidth="1.500" />
        ))}
      </>
    )}
    <ellipse cx="45" cy="72" rx="37" ry="10" fill="var(--mdw-shade)" opacity="0.3" />
    <ellipse cx="45" cy="68" rx="36" ry="10" fill="var(--mdw-stone-3)" />
    <ellipse cx="45" cy="65.500" rx="36" ry="9.500" fill="var(--mdw-stone-1)" />
    <path d="M27 24C27 9 63 9 63 24" stroke="#e7b877" strokeWidth="3" strokeLinecap="round" />
    <rect x="13" y="22" width="64" height="43" rx="13" fill="url(#mdwWood)" />
    <rect x="17" y="26" width="56" height="35" rx="10" fill="#f8ead0" />
    <circle cx="35" cy="43.500" r="13.500" fill="#5b3324" />
    <circle cx="35" cy="43.500" r="11" fill={playing ? "#f2b75c" : "#8a5a41"} />
    {[4, 7.500].map((r) => (
      <circle key={r} cx="35" cy="43.500" r={r} stroke="#5b3324" strokeWidth="1.300" opacity="0.7" />
    ))}
    <circle cx="35" cy="43.500" r="1.800" fill="#5b3324" />
    <rect x="53" y="32" width="15" height="8" rx="3" fill={playing ? "#ffd98d" : "#c9b596"} />
    <path d={playing ? "M63 33v6" : "M57 33v6"} stroke="#c22f4d" strokeWidth="1.600" strokeLinecap="round" />
    <circle cx="56.500" cy="50" r="3.600" fill="#a65f38" />
    <circle cx="65.500" cy="50" r="3.600" fill="#a65f38" />
  </svg>
);

export const SpatialMeadow: React.FC<SpatialMeadowProps> = ({
  participants,
  localParticipant,
  onMove,
  maxHearableDistance = SPATIAL_HEARING_RADIUS,
  speakerPos = MEADOW_SPEAKER_POS,
  isSpeakerPlaying = false,
  onToggleSpeaker,
  floatingReactions = [],
  isFullscreen = false,
  proximityGain,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const calm = useCalmScene();
  const [footstep, setFootstep] = useState<(Point & { key: number }) | null>(null);
  const [hasMoved, setHasMoved] = useState(false);
  const localPosRef = useRef({ x: localParticipant.x, y: localParticipant.y });
  const onMoveRef = useRef(onMove);

  useEffect(() => {
    localPosRef.current = { x: localParticipant.x, y: localParticipant.y };
  }, [localParticipant.x, localParticipant.y]);

  useEffect(() => {
    onMoveRef.current = onMove;
  }, [onMove]);

  // Handle keyboard movement (WASD or Arrow keys) without re-binding per frame
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const focused = document.activeElement as HTMLElement | null;
      if (focused?.closest("input, textarea, select, [role='dialog'], [role='menu'], [contenteditable='true']")) return;

      const step = e.shiftKey ? 32 : 18;
      let { x, y } = localPosRef.current;

      switch (e.key.toLowerCase()) {
        case "arrowup":
        case "w":
          y -= step;
          break;
        case "arrowdown":
        case "s":
          y += step;
          break;
        case "arrowleft":
        case "a":
          x -= step;
          break;
        case "arrowright":
        case "d":
          x += step;
          break;
        default:
          return;
      }

      e.preventDefault();
      const clamped = clampToWorld(x, y);
      localPosRef.current = clamped;
      setHasMoved(true);
      onMoveRef.current(clamped.x, clamped.y);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleMeadowClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const target = clampToWorld(
      ((e.clientX - rect.left) / rect.width) * WORLD_WIDTH,
      ((e.clientY - rect.top) / rect.height) * WORLD_HEIGHT
    );
    localPosRef.current = target;
    // Mark where they will actually stop, which near an edge is not where they tapped.
    setFootstep({ ...target, key: Date.now() });
    setHasMoved(true);
    onMoveRef.current(target.x, target.y);
  }, []);

  const peers = useMemo(
    () =>
      participants
        .filter((p) => p.id !== localParticipant.id)
        .map((peer) => {
          const distance = Math.hypot(peer.x - localParticipant.x, peer.y - localParticipant.y);
          return { peer, distance, inRange: distance <= maxHearableDistance };
        }),
    [participants, localParticipant.id, localParticipant.x, localParticipant.y, maxHearableDistance]
  );
  const nearest = peers.filter((p) => p.inRange).sort((a, b) => a.distance - b.distance)[0];
  const isPartnerInRange = Boolean(nearest);
  const nearestGain = !nearest
    ? 0
    : proximityGain
      ? proximityGain(nearest.distance)
      : Math.max(0, 1 - nearest.distance / maxHearableDistance);

  const positionOf = useWalkingPositions([localParticipant, ...peers.map((p) => p.peer)]);
  const me = positionOf(localParticipant);
  const R = maxHearableDistance;

  return (
    <div
      className={`mdw ${calm ? "mdw-calm" : ""} relative flex h-full w-full select-none items-center justify-center overflow-hidden ${
        isFullscreen ? "px-2 pb-44 pt-16 sm:px-6 sm:pb-40" : "max-h-full rounded-3xl border border-border/60 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.45)]"
      }`}
    >
      <div
        ref={containerRef}
        data-testid="spatial-meadow"
        onClick={handleMeadowClick}
        style={{
          aspectRatio: `${WORLD_WIDTH} / ${WORLD_HEIGHT}`,
          maxWidth: `min(100%, calc((100dvh - ${isFullscreen ? 14 : 13}rem - var(--overhead-banner-height, 0px)) * ${WORLD_WIDTH} / ${WORLD_HEIGHT}))`,
          maxHeight: "100%",
        }}
        className="mdw-canvas relative m-auto w-full cursor-pointer"
      >
        <MeadowScenery />

        {/* The hearing circle. Each turning or pulsing part is its own element so the browser
            can move it without redrawing anything. */}
        <div
          data-testid="hearing-circle"
          data-x={Math.round(me.x)}
          data-y={Math.round(me.y)}
          className="pointer-events-none absolute z-10 aspect-square"
          style={{ left: pctX(me.x), top: pctY(me.y), width: `${(R * 2 * 100) / WORLD_WIDTH}%`, transform: "translate(-50%, -50%)" }}
          aria-hidden
        >
          <HearingCircle active={isPartnerInRange} />
          {localParticipant.isTalking && <SpeakingWaves />}
        </div>

        {peers.map(({ peer, inRange }) => {
          const at = positionOf(peer);
          return (
            <div
              key={`halo-${peer.id}`}
              className="pointer-events-none absolute z-10 aspect-square w-[17%] -translate-x-1/2 -translate-y-1/2"
              style={{ left: pctX(at.x), top: pctY(at.y) }}
              aria-hidden
            >
              <div className={`mdw-halo absolute inset-[26%] rounded-full ${inRange ? "opacity-100" : "opacity-60"}`} />
              {peer.isTalking && <SpeakingWaves />}
            </div>
          );
        })}

        {/* The ribbon to whoever is inside the circle */}
        {isPartnerInRange && (
          <svg className="pointer-events-none absolute inset-0 z-10 h-full w-full" viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`} aria-hidden>
            {peers
              .filter((p) => p.inRange)
              .map(({ peer }) => {
                const at = positionOf(peer);
                const dx = at.x - me.x;
                const dy = at.y - me.y;
                const span = Math.hypot(dx, dy) || 1;
                // A gentle arc rather than a ruler line, always bowing upwards.
                const bow = Math.min(34, span * 0.24) * (dx >= 0 ? 1 : -1);
                const arc = `M${me.x} ${me.y}Q${me.x + dx / 2 + (dy / span) * bow} ${me.y + dy / 2 - (dx / span) * bow} ${at.x} ${at.y}`;
                return (
                  <g key={peer.id} fill="none" strokeLinecap="round">
                    <path d={arc} stroke="var(--mdw-aura-gold)" strokeOpacity="0.28" strokeWidth="13" />
                    <path d={arc} stroke="var(--mdw-aura-rose)" strokeOpacity="0.8" strokeWidth="3.500" />
                    <path className="mdw-flow" d={arc} stroke="#fffaf0" strokeWidth="4" strokeDasharray="0.1 15.9" />
                  </g>
                );
              })}
          </svg>
        )}

        {/* How loudly you hear each other, worn on the ring itself. Between the two of you it
            would be covered by the characters it describes. */}
        {nearest && (
          <div
            data-testid="proximity-volume"
            className="pointer-events-none absolute z-[16] w-max"
            style={{ left: pctX(me.x), top: pctY(me.y + (me.y > WORLD_HEIGHT - R - 24 ? -R : R)), transform: `${edgeShift(me.x)} translateY(-50%)` }}
          >
            <span className="flex items-center gap-1.5 rounded-full border border-white/35 bg-[#1b1a26]/85 px-2.5 py-1 text-[11px] font-semibold leading-none text-[#fff4dc] shadow-lg">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {`In range \u00B7 ${Math.round(nearestGain * 100)}% volume`}
            </span>
          </div>
        )}

        {/* Zen Radio, drawn where it is heard from */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSpeaker?.();
          }}
          style={{ left: pctX(speakerPos.x), top: pctY(speakerPos.y) }}
          className="group absolute z-[15] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label={isSpeakerPlaying ? "Turn Zen Radio off" : "Turn Zen Radio on"}
          aria-pressed={isSpeakerPlaying}
          title={isSpeakerPlaying ? "Zen Radio is playing. Click to stop" : "Click to play Zen Radio"}
        >
          <span className="mdw-radio block transition-transform duration-300 group-hover:scale-105 group-active:scale-95">
            <ZenRadio playing={isSpeakerPlaying} />
          </span>
          <span className="mt-0.5 hidden items-center gap-1.5 rounded-full border border-white/25 bg-[#1b1a26]/80 px-2 py-1 text-[10px] font-medium leading-none text-white shadow-md sm:flex sm:text-[11px]">
            {isSpeakerPlaying && (
              <span className="flex h-2 items-end gap-[2px]" aria-hidden>
                {[0, 0.25, 0.5].map((d) => (
                  <span key={d} className="mdw-eq h-full w-[2px] rounded-full bg-[#ffd38a]" style={{ animationDelay: `${d}s` }} />
                ))}
              </span>
            )}
            Zen Radio
          </span>
        </button>

        {footstep && (
          <div
            key={footstep.key}
            style={{ left: pctX(footstep.x), top: pctY(footstep.y) }}
            className="mdw-step-ripple pointer-events-none absolute z-[12] h-11 w-11 rounded-full border-2 border-white bg-white/35"
            onAnimationEnd={() => setFootstep(null)}
          />
        )}

        {peers.map(({ peer, inRange }) => (
          <Person key={peer.id} person={peer} at={positionOf(peer)} isLocal={false} inRange={inRange} />
        ))}
        <Person person={localParticipant} at={me} isLocal inRange />

        {[...peers.map((p) => p.peer), localParticipant].map(
          (p) =>
            p.speechText && (
              <SpeechBubble key={`said-${p.id}`} text={p.speechText} at={positionOf(p)} isLocal={p.id === localParticipant.id} />
            )
        )}

        {floatingReactions.map((fr) => (
          <div
            key={fr.id}
            style={{ left: pctX(fr.x), top: pctY(fr.y) }}
            className="pointer-events-none absolute z-40 animate-float-fade text-4xl drop-shadow-md"
          >
            {fr.emoji}
          </div>
        ))}
      </div>

      {/* Movement hint, gone after the first step */}
      <div
        className={`pointer-events-none absolute left-2.5 z-30 flex items-center rounded-full border border-white/20 bg-[#1b1a26]/70 px-3 py-1.5 text-[11px] leading-none text-white transition-opacity duration-500 sm:left-3.5 ${isFullscreen ? "bottom-44 sm:bottom-40" : "bottom-2.5 sm:bottom-3.5"} ${
          hasMoved ? "opacity-0" : "opacity-100"
        }`}
      >
        <span className="sm:hidden">Tap to walk</span>
        <span className="hidden sm:inline">Click anywhere to walk, or use the arrow keys</span>
      </div>
    </div>
  );
};

export default SpatialMeadow;
