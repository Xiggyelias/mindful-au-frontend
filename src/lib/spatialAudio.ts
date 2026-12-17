/**
 * Spatial Audio Manager using Web Audio API
 * Provides 2D stereo panning and distance-based volume attenuation
 * for proximity voice in the Peer Counselor & Student Spatial Lounge.
 */

export type ChimeType = "mic-on" | "mic-off" | "join" | "leave" | "test";

/**
 * Proximity attenuation profile, expressed as fractions of the hearing radius.
 *
 * `FLOOR_GAIN` is deliberately non-zero: in a counselling meadow a partner must never
 * become completely inaudible, or someone in distress could be speaking into silence.
 * It is quiet enough that walking closer is clearly the thing that makes them audible.
 */
export const ATTENUATION = {
  /** Within this fraction of the radius the partner is at full conversational volume. */
  CLEAR_ZONE: 0.35,
  /** Gain at exactly the edge of the hearing radius. */
  EDGE_GAIN: 0.3,
  /** Gain once beyond FADE_OUT_MULTIPLIER x radius — a faint, always-present presence. */
  FLOOR_GAIN: 0.07,
  /** Distance (as a multiple of the radius) at which FLOOR_GAIN is reached. */
  FADE_OUT_MULTIPLIER: 2.5,
  /** Horizontal offset (as a multiple of the radius) that maps to full left/right pan. */
  PAN_SPAN: 1.2,
} as const;

/** Ambient "Zen Radio" tuning. */
const AMBIENT_RANGE_MULTIPLIER = 3.0;
const AMBIENT_MAX_GAIN = 0.45;
// Keep the <audio> element at unity when Web Audio is running so `ambientGain`
// is the single source of truth (multiplying 0.35 * 0.32 left spawn points nearly silent).
const AMBIENT_ELEMENT_BASE_VOLUME = 1.0;

export interface SpatialAudioTrackNode {
  sourceNode: MediaStreamAudioSourceNode | null;
  pannerNode: StereoPannerNode | null;
  gainNode: GainNode | null;
  stream: MediaStream;
  audioElement?: HTMLAudioElement;
  livekitDetach?: () => void;
  targetGain: number;
  targetPan: number;
  x: number;
  y: number;
}

export class SpatialAudioManager {
  private audioCtx: AudioContext | null = null;
  private trackNodes: Map<string, SpatialAudioTrackNode> = new Map();
  private maxDistance: number = 650; // Distance beyond which audio plays at minimum whisper floor
  private ambientAudioElement: HTMLAudioElement | null = null;
  private ambientSourceNode: MediaElementAudioSourceNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientPanner: StereoPannerNode | null = null;
  private isAmbientPlaying: boolean = false;
  private lastAmbientGain: number = 0;
  private lastAmbientPan: number = 0;
  private speakerPos: { x: number; y: number } = { x: 340, y: 220 };
  private sidetoneNode: { source: MediaStreamAudioSourceNode; gain: GainNode } | null = null;
  private gestureUnlockArmed = false;
  private gestureUnlockTeardown: (() => void) | null = null;
  private sidetoneAudioElement: HTMLAudioElement | null = null;
  private contextStateHandler: (() => void) | null = null;
  private playbackBlockedListener: ((blocked: boolean) => void) | null = null;
  private playbackBlocked = false;

  constructor(maxDistance: number = 650) {
    this.maxDistance = maxDistance;
  }

  public setPlaybackBlockedListener(listener: ((blocked: boolean) => void) | null): void {
    this.playbackBlockedListener = listener;
    if (listener) {
      listener(this.playbackBlocked);
    }
  }

  private setPlaybackBlocked(blocked: boolean): void {
    if (this.playbackBlocked !== blocked) {
      this.playbackBlocked = blocked;
      this.playbackBlockedListener?.(blocked);
    }
  }

  private isContextRunning(): boolean {
    return this.audioCtx?.state === "running";
  }

  /**
   * Keep raw <audio> element volumes in lockstep with AudioContext state so audio is
   * neither doubled (when the graph wakes up) nor silent (while the graph is suspended).
   */
  private syncElementVolumes(): void {
    const running = this.isContextRunning();

    this.trackNodes.forEach((node) => {
      const hasGraph = Boolean(node.sourceNode && node.gainNode && node.pannerNode);
      if (node.audioElement) {
        if (running && hasGraph) {
          node.audioElement.volume = 0.0001;
        } else {
          node.audioElement.volume = Math.max(0.05, Math.min(1, node.targetGain));
        }
      }
      if (running && node.gainNode && node.pannerNode && this.audioCtx) {
        const now = this.audioCtx.currentTime;
        node.gainNode.gain.setTargetAtTime(node.targetGain, now, 0.04);
        node.pannerNode.pan.setTargetAtTime(node.targetPan, now, 0.04);
      }
    });

    if (this.ambientAudioElement) {
      if (running && this.ambientGain && this.audioCtx) {
        const now = this.audioCtx.currentTime;
        this.ambientAudioElement.volume = AMBIENT_ELEMENT_BASE_VOLUME;
        const gainTarget = this.isAmbientPlaying ? this.lastAmbientGain : 0;
        this.ambientGain.gain.setTargetAtTime(gainTarget, now, 0.08);
        if (this.ambientPanner) {
          this.ambientPanner.pan.setTargetAtTime(this.lastAmbientPan, now, 0.08);
        }
      } else {
        this.ambientAudioElement.volume = this.isAmbientPlaying
          ? Math.max(0, Math.min(1, this.lastAmbientGain))
          : 0;
      }
    }
  }

  /**
   * Ensure AudioContext is initialized and running (must be triggered by user action)
   */
  public ensureContext(): AudioContext {
    if (!this.audioCtx) {
      const AudioCtxClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtxClass();
      this.contextStateHandler = () => {
        this.syncElementVolumes();
        if (this.isContextRunning()) {
          this.setPlaybackBlocked(false);
        } else if (this.trackNodes.size > 0 || this.isAmbientPlaying) {
          this.setPlaybackBlocked(true);
          this.armGestureUnlock();
        }
      };
      this.audioCtx.addEventListener("statechange", this.contextStateHandler);
    }
    const state = this.audioCtx.state as string;
    if (state === "suspended" || state === "interrupted") {
      void this.audioCtx.resume().catch(() => {
        /* Expected when no user gesture has happened yet; the unlock below handles it. */
      });
      this.armGestureUnlock();
    }
    return this.audioCtx;
  }

  /**
   * Resume the AudioContext and any paused remote/ambient media elements on user gesture.
   */
  public async resumeAll(): Promise<boolean> {
    const ctx = this.ensureContext();
    const state = ctx.state as string;
    if (state === "suspended" || state === "interrupted") {
      try {
        await ctx.resume();
      } catch {
        // Autoplay policy still blocking
      }
    }

    let anyElementBlocked = false;
    const playPromises: Promise<void>[] = [];

    this.trackNodes.forEach((node) => {
      if (node.audioElement) {
        playPromises.push(
          node.audioElement.play().catch(() => {
            anyElementBlocked = true;
          })
        );
      }
    });

    if (this.isAmbientPlaying && this.ambientAudioElement && this.ambientAudioElement.paused) {
      playPromises.push(
        this.ambientAudioElement.play().catch(() => {
          anyElementBlocked = true;
        })
      );
    }

    await Promise.all(playPromises);
    this.syncElementVolumes();

    const ok = ctx.state === "running" && !anyElementBlocked;
    this.setPlaybackBlocked(!ok && (this.trackNodes.size > 0 || this.isAmbientPlaying));
    if (!ok) {
      this.armGestureUnlock();
    }
    return ok;
  }

  /**
   * Resume the context on the next real user gesture.
   *
   * A partner's track is usually subscribed the moment the room connects, which can be
   * before the user has clicked anything. resume() rejects without a gesture, and nothing
   * used to retry — so the whole graph stayed suspended and the meadow was silent for the
   * rest of the session even after the user clicked around. Every audible path runs through
   * this context (the hidden <audio> elements are held at volume 0.0001 on purpose), so a
   * suspended context means total silence rather than merely missing spatialisation.
   */
  private armGestureUnlock(): void {
    if (this.gestureUnlockArmed || typeof window === "undefined") return;
    this.gestureUnlockArmed = true;

    const unlock = () => {
      void this.resumeAll().then((ok) => {
        if (ok) {
          teardown();
        }
      });
    };

    const events: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "touchstart"];
    const teardown = () => {
      events.forEach((e) => window.removeEventListener(e, unlock));
      document.removeEventListener("visibilitychange", onVisible);
      this.gestureUnlockArmed = false;
      this.gestureUnlockTeardown = null;
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") unlock();
    };

    events.forEach((e) => window.addEventListener(e, unlock, { passive: true }));
    document.addEventListener("visibilitychange", onVisible);
    this.gestureUnlockTeardown = teardown;
  }

  public getContext(): AudioContext | null {
    return this.audioCtx;
  }

  /**
   * Attach a remote audio stream for a specific participant.
   * Handles both WebRTC MediaStreamTrack and LiveKit RemoteAudioTrack,
   * binding an HTMLAudioElement to satisfy browser WebRTC decoding.
   */
  public attachTrack(
    id: string,
    mediaStreamTrack: MediaStreamTrack,
    targetX: number,
    targetY: number,
    myX: number,
    myY: number,
    livekitRemoteTrack?: {
      attach?: (el: HTMLMediaElement) => HTMLMediaElement;
      detach?: (el: HTMLMediaElement) => HTMLMediaElement;
    }
  ): void {
    const ctx = this.ensureContext();
    this.detachTrack(id);

    try {
      const stream = new MediaStream([mediaStreamTrack]);

      // Hidden HTMLAudioElement ensures browser WebRTC decoder pipeline pushes audio
      const audioElement = document.createElement("audio");
      audioElement.id = `spatial-remote-audio-${id}`;
      audioElement.autoplay = true;
      audioElement.setAttribute("playsinline", "");
      (audioElement as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
      // Keep muted = false and volume tiny (0.0001) when the Web Audio graph is running so
      // Chromium's WebRTC decoder actively decodes frames without silencing the graph.
      audioElement.muted = false;
      audioElement.volume = ctx.state === "running" ? 0.0001 : 0.8;
      audioElement.style.display = "none";

      let livekitDetach: (() => void) | undefined;
      if (livekitRemoteTrack && typeof livekitRemoteTrack.attach === "function") {
        livekitRemoteTrack.attach(audioElement);
        if (typeof livekitRemoteTrack.detach === "function") {
          livekitDetach = () => {
            try {
              livekitRemoteTrack.detach?.(audioElement);
            } catch {
              // Track may already be detached
            }
          };
        }
      } else {
        audioElement.srcObject = stream;
      }

      document.body.appendChild(audioElement);
      void audioElement.play().catch(() => {
        // Element play was blocked by autoplay policy — retry on the next gesture even if
        // AudioContext itself was already running.
        this.setPlaybackBlocked(true);
        this.armGestureUnlock();
      });

      // Build the Web Audio source from whatever stream actually ended up on the element.
      // LiveKit's attach() may swap in its own MediaStream, so reading element.srcObject
      // guarantees the panner sees the decoded stream.
      const graphStream =
        audioElement.srcObject instanceof MediaStream &&
        audioElement.srcObject.getAudioTracks().length > 0
          ? audioElement.srcObject
          : stream;

      let sourceNode: MediaStreamAudioSourceNode | null = null;
      let pannerNode: StereoPannerNode | null = null;
      let gainNode: GainNode | null = null;

      if (graphStream.getAudioTracks().length > 0) {
        try {
          sourceNode = ctx.createMediaStreamSource(graphStream);
          pannerNode = ctx.createStereoPanner();
          gainNode = ctx.createGain();
          sourceNode.connect(pannerNode);
          pannerNode.connect(gainNode);
          gainNode.connect(ctx.destination);
        } catch (graphErr) {
          console.warn("[SpatialAudio] Web Audio graph unavailable, falling back to element volume:", graphErr);
          sourceNode = null;
          pannerNode = null;
          gainNode = null;
        }
      }

      const dx = targetX - myX;
      const dy = targetY - myY;
      const distance = Math.hypot(dx, dy);

      this.trackNodes.set(id, {
        sourceNode,
        pannerNode,
        gainNode,
        stream: graphStream,
        audioElement,
        livekitDetach,
        targetGain: this.gainForDistance(distance),
        targetPan: this.panForOffset(dx, distance),
        x: targetX,
        y: targetY,
      });

      this.updateParticipantPosition(id, targetX, targetY, myX, myY);
      if (ctx.state !== "running") {
        this.setPlaybackBlocked(true);
        this.armGestureUnlock();
      }
    } catch (err) {
      console.warn("[SpatialAudio] Could not attach audio track:", err);
    }
  }

  /**
   * Convert a separation distance (in meadow units) into a playback gain.
   *
   * Exposed so the UI can label a partner with the same number the audio graph is using,
   * instead of asserting a flat "in range (100%)".
   */
  public gainForDistance(distance: number): number {
    const r = this.maxDistance;
    const clear = r * ATTENUATION.CLEAR_ZONE;

    if (distance <= clear) {
      return 1;
    }

    if (distance <= r) {
      // Cosine ease from full volume at the clear zone to EDGE_GAIN at the radius.
      const t = (distance - clear) / Math.max(1, r - clear);
      const eased = (1 + Math.cos(Math.PI * t)) / 2; // 1 -> 0
      return ATTENUATION.EDGE_GAIN + (1 - ATTENUATION.EDGE_GAIN) * eased;
    }

    const fadeEnd = r * ATTENUATION.FADE_OUT_MULTIPLIER;
    if (distance >= fadeEnd) {
      return ATTENUATION.FLOOR_GAIN;
    }

    // Beyond the radius: keep tapering towards the audibility floor rather than
    // snapping to it, so crossing the boundary is never a hard cliff.
    const t = (distance - r) / Math.max(1, fadeEnd - r);
    const eased = (1 + Math.cos(Math.PI * t)) / 2; // 1 -> 0
    return ATTENUATION.FLOOR_GAIN + (ATTENUATION.EDGE_GAIN - ATTENUATION.FLOOR_GAIN) * eased;
  }

  /** Stereo pan for a horizontal offset, damped at very close range. */
  public panForOffset(dx: number, distance: number): number {
    const span = this.maxDistance * ATTENUATION.PAN_SPAN;
    const raw = Math.max(-1, Math.min(1, dx / span));
    // Someone standing on top of you should read as centred, not hard-panned.
    const closeness = Math.min(1, distance / (this.maxDistance * ATTENUATION.CLEAR_ZONE));
    return raw * closeness;
  }

  public getMaxDistance(): number {
    return this.maxDistance;
  }

  /**
   * Update relative 2D positions and smoothly recalculate volume & stereo pan.
   *
   * Returns the live distance/gain so callers can drive the proximity HUD from the same
   * numbers the audio graph is using.
   */
  public updateParticipantPosition(
    id: string,
    targetX: number,
    targetY: number,
    myX: number,
    myY: number
  ): { distance: number; inRange: boolean; volume: number } {
    const node = this.trackNodes.get(id);
    const dx = targetX - myX;
    const dy = targetY - myY;
    const distance = Math.hypot(dx, dy);
    const inRange = distance <= this.maxDistance;
    const targetGain = this.gainForDistance(distance);

    if (!node || !this.audioCtx) {
      return { distance, inRange, volume: targetGain };
    }

    node.x = targetX;
    node.y = targetY;

    const targetPan = this.panForOffset(dx, distance);
    node.targetGain = targetGain;
    node.targetPan = targetPan;

    const hasGraph = Boolean(node.sourceNode && node.gainNode && node.pannerNode);
    const running = this.audioCtx.state === "running";

    if (hasGraph && node.gainNode && node.pannerNode) {
      const now = this.audioCtx.currentTime;
      node.gainNode.gain.setTargetAtTime(targetGain, now, 0.04);
      node.pannerNode.pan.setTargetAtTime(targetPan, now, 0.04);
    }

    // Fail-safe direct audio playback: if Web Audio is suspended or unavailable,
    // output the spatial volume directly on the HTMLAudioElement so audio is never silent.
    if (node.audioElement) {
      if (running && hasGraph) {
        node.audioElement.volume = 0.0001;
      } else {
        node.audioElement.volume = Math.max(0.05, Math.min(1, targetGain));
      }
    }

    return { distance, inRange, volume: targetGain };
  }

  /**
   * Remove and clean up nodes and audio element for a participant
   */
  public detachTrack(id: string): void {
    const node = this.trackNodes.get(id);
    if (!node) return;

    try {
      node.gainNode?.disconnect();
      node.pannerNode?.disconnect();
      node.sourceNode?.disconnect();
      node.livekitDetach?.();
      if (node.audioElement) {
        node.audioElement.pause();
        node.audioElement.srcObject = null;
        node.audioElement.remove();
      }
    } catch {
      // Ignore cleanup error if already disconnected
    }
    this.trackNodes.delete(id);
  }

  /**
   * Enable local microphone sidetone / loopback so user hears their own voice back live
   */
  public enableSidetone(stream: MediaStream, volume: number = 0.8): void {
    this.disableSidetone();
    const ctx = this.ensureContext();

    // 1. Web Audio graph loopback
    try {
      const source = ctx.createMediaStreamSource(stream);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      source.connect(gain);
      gain.connect(ctx.destination);
      this.sidetoneNode = { source, gain };
    } catch (err) {
      console.warn("[SpatialAudio] Web Audio sidetone failed:", err);
    }

    // 2. Direct hardware HTMLAudioElement loopback (bypasses browser AEC ducking so voice is 100% audible)
    try {
      let loopback = document.getElementById("spatial-mic-loopback") as HTMLAudioElement | null;
      if (!loopback) {
        loopback = document.createElement("audio");
        loopback.id = "spatial-mic-loopback";
        loopback.autoplay = true;
        (loopback as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
        document.body.appendChild(loopback);
      }
      loopback.srcObject = stream;
      loopback.volume = Math.max(0.1, Math.min(1.0, volume));
      loopback.muted = false;
      void loopback.play().catch((err) => {
        console.warn("[SpatialAudio] Direct loopback play error:", err);
      });
      this.sidetoneAudioElement = loopback;
    } catch (err) {
      console.warn("[SpatialAudio] HTMLAudioElement loopback failed:", err);
    }
  }

  public disableSidetone(): void {
    if (this.sidetoneNode) {
      try {
        this.sidetoneNode.gain.disconnect();
        this.sidetoneNode.source.disconnect();
      } catch {
        // Ignored
      }
      this.sidetoneNode = null;
    }
    if (this.sidetoneAudioElement) {
      try {
        this.sidetoneAudioElement.pause();
        this.sidetoneAudioElement.srcObject = null;
        this.sidetoneAudioElement.remove();
      } catch {
        // Ignored
      }
      this.sidetoneAudioElement = null;
    }
  }

  public isSidetoneActive(): boolean {
    return this.sidetoneNode !== null || this.sidetoneAudioElement !== null;
  }

  /**
   * Play an audible acoustic confirmation chime (mic on/off, partner join/leave, test tone)
   */
  public playChime(type: ChimeType): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (type === "mic-on") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      osc.frequency.setValueAtTime(783.99, now + 0.16);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.36);
    } else if (type === "mic-off") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(783.99, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      osc.frequency.setValueAtTime(523.25, now + 0.16);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.31);
    } else if (type === "join") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.1);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.start(now);
      osc.stop(now + 0.41);
    } else if (type === "leave") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(392, now + 0.12);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.start(now);
      osc.stop(now + 0.39);
    } else {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554.37, now + 0.12);
      osc.frequency.setValueAtTime(659.25, now + 0.24);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.start(now);
      osc.stop(now + 0.56);
    }

    osc.connect(gain);
    gain.connect(ctx.destination);
  }

  /**
   * Create a real-time microphone volume analyser for voice activity detection
   */
  public createMicLevelAnalyser(stream: MediaStream): {
    analyser: AnalyserNode;
    getVolume: () => number;
    cleanup: () => void;
  } {
    const ctx = this.ensureContext();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.4;
    source.connect(analyser);

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    const getVolume = () => {
      analyser.getByteFrequencyData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i];
      }
      const avg = sum / dataArray.length;
      return Math.min(1, avg / 128); // Returns normalized 0 to 1
    };

    const cleanup = () => {
      try {
        source.disconnect();
        analyser.disconnect();
      } catch {
        // Ignored
      }
    };

    return { analyser, getVolume, cleanup };
  }

  /**
   * Initialize or retrieve the Zen Meadow stock beat audio element and Web Audio nodes.
   * Plays a cozy, relaxing royalty-free lofi chill beat instead of synthetic oscillators.
   */
  private ensureAmbientNodes(): void {
    if (this.ambientAudioElement && this.ambientGain && this.ambientPanner) {
      return;
    }

    const ctx = this.ensureContext();

    if (!this.ambientAudioElement) {
      const audio = document.createElement("audio");
      audio.id = "spatial-zen-radio-stock-beat";
      audio.src = "/assets/sounds/zen-lofi-beat.mp3";
      audio.loop = true;
      audio.preload = "auto";
      audio.crossOrigin = "anonymous";
      audio.volume = AMBIENT_ELEMENT_BASE_VOLUME;

      audio.onerror = (e) => {
        console.warn("[SpatialAudio] Zen radio beat loading error:", e);
      };

      document.body.appendChild(audio);
      this.ambientAudioElement = audio;
    }

    if (!this.ambientSourceNode) {
      try {
        const source = ctx.createMediaElementSource(this.ambientAudioElement);
        const panner = ctx.createStereoPanner();
        const gain = ctx.createGain();

        gain.gain.setValueAtTime(0.001, ctx.currentTime);
        source.connect(panner);
        panner.connect(gain);
        gain.connect(ctx.destination);

        this.ambientSourceNode = source;
        this.ambientPanner = panner;
        this.ambientGain = gain;
      } catch (err) {
        console.warn("[SpatialAudio] Web Audio media element source error:", err);
      }
    }
  }

  /**
   * Start tranquil ambient stock beat for the meadow speaker.
   * ONLY plays when explicitly called (turned on by user).
   */
  public startAmbientSpeaker(myX: number, myY: number, speakerPos?: { x: number; y: number }): void {
    if (speakerPos) {
      this.speakerPos = speakerPos;
    }

    try {
      this.ensureAmbientNodes();
      this.isAmbientPlaying = true;

      if (this.ambientAudioElement) {
        this.ambientAudioElement.currentTime = this.ambientAudioElement.currentTime || 0;
        this.updateAmbientPosition(myX, myY);
        void this.ambientAudioElement.play().catch((err) => {
          console.warn("[SpatialAudio] Zen radio playback error:", err);
          this.setPlaybackBlocked(true);
          this.armGestureUnlock();
        });
      }
    } catch (err) {
      console.warn("[SpatialAudio] Zen radio start failed:", err);
    }
  }

  /**
   * Move the gramophone. The meadow renders it from the same coordinates, so audio and
   * artwork cannot drift apart.
   */
  public setSpeakerPosition(pos: { x: number; y: number }): void {
    this.speakerPos = { ...pos };
  }

  public getSpeakerPosition(): { x: number; y: number } {
    return { ...this.speakerPos };
  }

  public updateAmbientPosition(myX: number, myY: number): void {
    const dx = this.speakerPos.x - myX;
    const dy = this.speakerPos.y - myY;
    const distance = Math.hypot(dx, dy);

    // The radio carries further than a voice does, but still fades out: walking away from
    // the gramophone is how you turn it down.
    const audibleRange = this.maxDistance * AMBIENT_RANGE_MULTIPLIER;

    let targetGain = 0;
    let targetPan = 0;

    if (distance <= audibleRange) {
      const fraction = Math.max(0, 1 - distance / audibleRange);
      targetGain = Math.pow(fraction, 1.3) * AMBIENT_MAX_GAIN;
      targetPan = Math.max(-1, Math.min(1, dx / (audibleRange * 0.7)));
    }

    this.lastAmbientGain = targetGain;
    this.lastAmbientPan = targetPan;

    if (this.ambientGain && this.audioCtx && this.audioCtx.state === "running") {
      const now = this.audioCtx.currentTime;
      this.ambientGain.gain.setTargetAtTime(this.isAmbientPlaying ? targetGain : 0, now, 0.08);
      if (this.ambientPanner) {
        this.ambientPanner.pan.setTargetAtTime(targetPan, now, 0.08);
      }
      if (this.ambientAudioElement && this.ambientAudioElement.volume !== AMBIENT_ELEMENT_BASE_VOLUME) {
        this.ambientAudioElement.volume = AMBIENT_ELEMENT_BASE_VOLUME;
      }
    } else if (this.ambientAudioElement) {
      // Fallback volume on direct audio element if Web Audio context is suspended
      this.ambientAudioElement.volume = this.isAmbientPlaying
        ? Math.max(0, Math.min(1, targetGain))
        : 0;
    }
  }

  public stopAmbientSpeaker(): void {
    this.isAmbientPlaying = false;
    if (this.ambientGain && this.audioCtx) {
      try {
        this.ambientGain.gain.setTargetAtTime(0, this.audioCtx.currentTime, 0.05);
      } catch {
        // Ignored
      }
    }
    if (this.ambientAudioElement) {
      try {
        this.ambientAudioElement.pause();
      } catch {
        // Ignored
      }
    }
  }

  public toggleAmbientSpeaker(myX: number, myY: number): boolean {
    if (this.isAmbientPlaying) {
      this.stopAmbientSpeaker();
      return false;
    } else {
      this.startAmbientSpeaker(myX, myY);
      return true;
    }
  }

  public isAmbientActive(): boolean {
    return this.isAmbientPlaying;
  }

  public cleanup(): void {
    this.gestureUnlockTeardown?.();
    this.playbackBlockedListener = null;
    this.stopAmbientSpeaker();
    if (this.ambientAudioElement) {
      try {
        this.ambientAudioElement.pause();
        this.ambientAudioElement.remove();
      } catch {
        // Ignored
      }
      this.ambientAudioElement = null;
      this.ambientSourceNode = null;
      this.ambientGain = null;
      this.ambientPanner = null;
    }
    this.disableSidetone();
    for (const [id] of this.trackNodes) {
      this.detachTrack(id);
    }
    if (this.audioCtx) {
      if (this.contextStateHandler) {
        this.audioCtx.removeEventListener("statechange", this.contextStateHandler);
        this.contextStateHandler = null;
      }
      if (this.audioCtx.state !== "closed") {
        void this.audioCtx.close();
      }
      this.audioCtx = null;
    }
  }
}
