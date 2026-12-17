/**
 * Notification audio modeled after polished messengers (WhatsApp / Discord):
 * — Short alerts: gentle dual-tone “glass ping”, smooth AD-style envelopes (no clicks)
 * — Call ringtones: looping assets with fade-in / fade-out via Web Audio gain
 * — Focus-aware ducking for non-critical cues when the tab is in the background
 * — HTML5 Audio only as fallback when Web Audio is unavailable
 */

const STORAGE_KEY = "mindful_au_notification_sounds_v1";

const RING_FADE_IN_SEC = 0.06;
const RING_FADE_OUT_SEC = 0.16;
/** When tab is hidden, message & reminder playback is scaled by this (calls & emergency stay full). */
const BACKGROUND_DUCK = 0.68;

export type MessageVariant = "standard" | "soft";

export type NotificationSoundSettings = {
  masterMuted: boolean;
  masterVolume: number;
  messageEnabled: boolean;
  callRingtoneEnabled: boolean;
  reminderEnabled: boolean;
  emergencyEnabled: boolean;
  messageVariant: MessageVariant;
};

const defaultSettings: NotificationSoundSettings = {
  masterMuted: false,
  masterVolume: 0.85,
  messageEnabled: true,
  callRingtoneEnabled: true,
  reminderEnabled: true,
  emergencyEnabled: true,
  messageVariant: "standard",
};

const SOUND_URLS = {
  message: "/assets/sounds/message.mp3",
  audioCall: "/assets/sounds/audio-call.mp3",
  videoCall: "/assets/sounds/video-call.mp3",
  reminder: "/assets/sounds/reminder.mp3",
  emergency: "/assets/sounds/emergency.mp3",
} as const;

function loadSettings(): NotificationSoundSettings {
  if (typeof window === "undefined") {
    return { ...defaultSettings };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { ...defaultSettings };
    }
    const parsed = JSON.parse(raw) as Partial<NotificationSoundSettings>;
    const merged = { ...defaultSettings, ...parsed };
    if (typeof merged.masterVolume !== "number" || Number.isNaN(merged.masterVolume)) {
      merged.masterVolume = defaultSettings.masterVolume;
    }
    merged.masterVolume = Math.min(1, Math.max(0, merged.masterVolume));
    if (merged.messageVariant !== "standard" && merged.messageVariant !== "soft") {
      merged.messageVariant = "standard";
    }
    return merged;
  } catch {
    return { ...defaultSettings };
  }
}

let settingsCache: NotificationSoundSettings = loadSettings();

const listeners = new Set<() => void>();

function emitSettings() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

function persistSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settingsCache));
  } catch {
    /* ignore */
  }
  emitSettings();
}

export function subscribeNotificationSoundSettings(cb: () => void): () => void {
  listeners.add(cb);

  // Return void, not Set.delete()'s boolean: this unsubscribe is used directly as a React
  // effect cleanup, and an effect that returns a non-function value is a type error.
  return () => {
    listeners.delete(cb);
  };
}

export function getNotificationSoundSettings(): NotificationSoundSettings {
  return { ...settingsCache };
}

export function setNotificationSoundSettings(patch: Partial<NotificationSoundSettings>) {
  settingsCache = { ...settingsCache, ...patch };
  if (typeof settingsCache.masterVolume !== "number" || Number.isNaN(settingsCache.masterVolume)) {
    settingsCache.masterVolume = defaultSettings.masterVolume;
  }
  settingsCache.masterVolume = Math.min(1, Math.max(0, settingsCache.masterVolume));
  if (settingsCache.messageVariant !== "standard" && settingsCache.messageVariant !== "soft") {
    settingsCache.messageVariant = "standard";
  }
  persistSettings();
}

let resumedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      return null;
    }
    if (!resumedCtx) {
      resumedCtx = new Ctor();
    }
    void resumedCtx.resume().catch(() => undefined);
    return resumedCtx;
  } catch {
    return null;
  }
}

function isDocumentHidden(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  return document.visibilityState === "hidden";
}

function duckForShortCue(peak: number): number {
  if (!isDocumentHidden()) {
    return peak;
  }
  return peak * BACKGROUND_DUCK;
}

/** Smooth gain envelope: linear attack, exponential decay (Discord / modern UI style). */
function envelopeGain(
  gain: GainNode,
  ctx: AudioContext,
  startTime: number,
  peak: number,
  attackSec: number,
  holdSec: number,
  decaySec: number
) {
  const t = startTime;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(peak, t + attackSec);
  const holdEnd = t + attackSec + holdSec;
  gain.gain.setValueAtTime(peak, holdEnd);
  const floor = Math.max(0.0001, peak * 0.001);
  gain.gain.exponentialRampToValueAtTime(floor, holdEnd + decaySec);
}

/**
 * WhatsApp-inspired message ping: two close sine tones, short and non-intrusive.
 */
function playMessageSynthesized(variant: MessageVariant, peakGain: number): boolean {
  const ctx = getAudioContext();
  if (!ctx || ctx.state === "suspended") {
    return false;
  }
  void ctx.resume().catch(() => undefined);

  const soft = variant === "soft";
  const rootHz = soft ? 740 : 830;
  const upperHz = soft ? 990 : 1180;
  const peak = duckForShortCue(peakGain) * (soft ? 0.82 : 1);

  const t0 = ctx.currentTime;
  const osc1 = ctx.createOscillator();
  const g1 = ctx.createGain();
  osc1.type = "sine";
  osc1.frequency.setValueAtTime(rootHz, t0);
  osc1.connect(g1);
  g1.connect(ctx.destination);
  envelopeGain(g1, ctx, t0, peak * 0.55, 0.008, 0.02, 0.075);

  const t2 = t0 + 0.045;
  const osc2 = ctx.createOscillator();
  const g2 = ctx.createGain();
  osc2.type = "sine";
  osc2.frequency.setValueAtTime(upperHz, t2);
  osc2.connect(g2);
  g2.connect(ctx.destination);
  envelopeGain(g2, ctx, t2, peak * 0.48, 0.01, 0.028, 0.09);

  osc1.start(t0);
  osc1.stop(t0 + 0.22);
  osc2.start(t2);
  osc2.stop(t2 + 0.22);
  return true;
}

/** Gentle session reminder: warm two-note chime, lower than ringtone priority. */
function playReminderSynthesized(peakGain: number): boolean {
  const ctx = getAudioContext();
  if (!ctx || ctx.state === "suspended") {
    return false;
  }
  void ctx.resume().catch(() => undefined);

  const peak = duckForShortCue(peakGain);
  const t0 = ctx.currentTime;

  const a1 = ctx.createOscillator();
  const g1 = ctx.createGain();
  a1.type = "sine";
  a1.frequency.setValueAtTime(587.33, t0);
  a1.connect(g1);
  g1.connect(ctx.destination);
  envelopeGain(g1, ctx, t0, peak * 0.42, 0.012, 0.06, 0.12);

  const t1 = t0 + 0.07;
  const a2 = ctx.createOscillator();
  const g2 = ctx.createGain();
  a2.type = "sine";
  a2.frequency.setValueAtTime(783.99, t1);
  a2.connect(g2);
  g2.connect(ctx.destination);
  envelopeGain(g2, ctx, t1, peak * 0.36, 0.014, 0.08, 0.14);

  a1.start(t0);
  a1.stop(t0 + 0.35);
  a2.start(t1);
  a2.stop(t1 + 0.35);
  return true;
}

/** Emergency: urgent but controlled (sine fundamentals, not harsh square clicks). */
function playEmergencyPulse(ctx: AudioContext, start: number, peak: number) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(880, start);
  o.frequency.exponentialRampToValueAtTime(620, start + 0.11);
  o.connect(g);
  g.connect(ctx.destination);
  envelopeGain(g, ctx, start, peak, 0.004, 0.02, 0.1);
  o.start(start);
  o.stop(start + 0.2);
}

function playEmergencySynthesized(peakGain: number): boolean {
  const ctx = getAudioContext();
  if (!ctx || ctx.state === "suspended") {
    return false;
  }
  void ctx.resume().catch(() => undefined);

  const peak = peakGain;
  const t0 = ctx.currentTime;
  playEmergencyPulse(ctx, t0, peak * 0.52);
  playEmergencyPulse(ctx, t0 + 0.19, peak * 0.44);
  playEmergencyPulse(ctx, t0 + 0.4, peak * 0.38);
  return true;
}

/** Fallback ring pulse — soft overlapping tones (Discord call-adjacent simplicity). */
function playCallPulseFallback(kind: "audio" | "video") {
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }
  void ctx.resume().catch(() => undefined);

  const peak = kind === "video" ? 0.11 : 0.078;
  const t0 = ctx.currentTime;
  const freqs = kind === "video" ? [740, 988, 740] : [659, 880, 659];
  const offsets = [0, 0.18, 0.42];
  const lens = kind === "video" ? [0.14, 0.16, 0.18] : [0.12, 0.13, 0.14];

  offsets.forEach((off, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(freqs[i], t0 + off);
    o.connect(g);
    g.connect(ctx.destination);
    envelopeGain(g, ctx, t0 + off, peak, 0.015, 0.04, lens[i]);
    o.start(t0 + off);
    o.stop(t0 + off + 0.3);
  });
}

/* --- Ringtone: HTML element + Web Audio gain (smooth in / out) --- */

const audioCallPlayer = typeof Audio !== "undefined" ? new Audio() : (null as unknown as HTMLAudioElement);
const videoCallPlayer = typeof Audio !== "undefined" ? new Audio() : (null as unknown as HTMLAudioElement);
const messagePlayer = typeof Audio !== "undefined" ? new Audio() : (null as unknown as HTMLAudioElement);
const reminderPlayer = typeof Audio !== "undefined" ? new Audio() : (null as unknown as HTMLAudioElement);
const emergencyPlayer = typeof Audio !== "undefined" ? new Audio() : (null as unknown as HTMLAudioElement);

let ringtoneWarmed = false;

/** Preload call assets + resume AudioContext so the first ring is not delayed. */
export function warmCallRingtone(): void {
  if (ringtoneWarmed || typeof window === "undefined") {
    return;
  }
  ringtoneWarmed = true;
  void getAudioContext()?.resume().catch(() => undefined);
  audioCallPlayer.preload = "auto";
  videoCallPlayer.preload = "auto";
  if (!audioCallPlayer.src) {
    audioCallPlayer.src = SOUND_URLS.audioCall;
  }
  if (!videoCallPlayer.src) {
    videoCallPlayer.src = SOUND_URLS.videoCall;
  }
  void audioCallPlayer.load();
  void videoCallPlayer.load();

  if (messagePlayer) {
    messagePlayer.preload = "auto";
    if (!messagePlayer.src) messagePlayer.src = SOUND_URLS.message;
    void messagePlayer.load();
  }
  if (reminderPlayer) {
    reminderPlayer.preload = "auto";
    if (!reminderPlayer.src) reminderPlayer.src = SOUND_URLS.reminder;
    void reminderPlayer.load();
  }
  if (emergencyPlayer) {
    emergencyPlayer.preload = "auto";
    if (!emergencyPlayer.src) emergencyPlayer.src = SOUND_URLS.emergency;
    void emergencyPlayer.load();
  }
}

const ringGainByEl = new WeakMap<HTMLAudioElement, GainNode>();
let ringStopTimer: number | null = null;

function clearRingStopTimer() {
  if (ringStopTimer !== null) {
    window.clearTimeout(ringStopTimer);
    ringStopTimer = null;
  }
}

function ensureRingGain(el: HTMLAudioElement): GainNode | null {
  const ctx = getAudioContext();
  if (!ctx || ctx.state === "suspended") {
    return null;
  }
  const gain = ringGainByEl.get(el);
  if (gain) {
    return gain;
  }
  try {
    const g = ctx.createGain();
    g.gain.value = 0;
    const src = ctx.createMediaElementSource(el);
    src.connect(g);
    g.connect(ctx.destination);
    el.volume = 1;
    ringGainByEl.set(el, g);
    return g;
  } catch {
    return null;
  }
}

let activeRingKind: "audio" | "video" | null = null;
let fallbackRingTimer: number | null = null;

function stopFallbackRing() {
  if (fallbackRingTimer !== null) {
    window.clearInterval(fallbackRingTimer);
    fallbackRingTimer = null;
  }
}

function startFallbackRing(kind: "audio" | "video") {
  stopFallbackRing();
  activeRingKind = kind;
  const intervalMs = kind === "video" ? 2100 : 2600;
  playCallPulseFallback(kind);
  fallbackRingTimer = window.setInterval(() => {
    playCallPulseFallback(kind);
  }, intervalMs);
}

function fadeOutRingElement(el: HTMLAudioElement) {
  const ctx = getAudioContext();
  const gain = ringGainByEl.get(el);
  if (gain && ctx) {
    const t = ctx.currentTime;
    const now = Math.max(0.0001, gain.gain.value);
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(now, t);
    gain.gain.linearRampToValueAtTime(0, t + RING_FADE_OUT_SEC);
    window.setTimeout(() => {
      el.pause();
      el.currentTime = 0;
    }, RING_FADE_OUT_SEC * 1000 + 30);
  } else {
    el.volume = 0;
    el.pause();
    el.currentTime = 0;
  }
}

let html5RingRampTimer: number | null = null;

function clearHtml5RingRamp() {
  if (html5RingRampTimer !== null) {
    window.clearInterval(html5RingRampTimer);
    html5RingRampTimer = null;
  }
}

/**
 * Who currently wants the ring playing. The incoming-call overlay exists in two places at
 * once — the global ring host and the call page itself — and the ringtone is a single
 * shared element. Without refcounting, whichever owner unmounts first silences the ring
 * for the other one, which is how a receiver ends up with a visible call and no sound.
 */
const ringOwners = new Set<string>();

export type CallRingtoneOwner = "incoming-banner" | "call-page";

/** Maximum time a ringtone is permitted to play continuously (WhatsApp-style hard cutoff). */
const MAX_RING_SOUND_DURATION_MS = 35_500;
let ringDurationWatchdogTimer: number | null = null;

const clearRingWatchdog = () => {
  if (ringDurationWatchdogTimer !== null) {
    window.clearTimeout(ringDurationWatchdogTimer);
    ringDurationWatchdogTimer = null;
  }
};

/**
 * Unconditionally and immediately silence all call ringtones, clear all owners, and reset audio elements.
 */
export function forceStopCallRingtone() {
  ringOwners.clear();
  clearRingWatchdog();
  stopFallbackRing();
  clearRingStopTimer();
  clearHtml5RingRamp();

  try {
    audioCallPlayer.pause();
    audioCallPlayer.currentTime = 0;
    videoCallPlayer.pause();
    videoCallPlayer.currentTime = 0;
  } catch {
    /* ignore */
  }

  const ctx = getAudioContext();
  if (ctx) {
    const t = ctx.currentTime;
    const gAudio = ringGainByEl.get(audioCallPlayer);
    if (gAudio) {
      gAudio.gain.cancelScheduledValues(t);
      gAudio.gain.setValueAtTime(0, t);
    }
    const gVideo = ringGainByEl.get(videoCallPlayer);
    if (gVideo) {
      gVideo.gain.cancelScheduledValues(t);
      gVideo.gain.setValueAtTime(0, t);
    }
  }

  activeRingKind = null;
}

/**
 * Stop the ring for one owner. The sound only actually stops once no owner wants it.
 * Called without an owner it force-stops for everyone (teardown / answer / global mute paths).
 */
export function stopCallRingtone(owner?: CallRingtoneOwner) {
  if (owner) {
    ringOwners.delete(owner);
    if (ringOwners.size > 0) {
      return;
    }
  }
  forceStopCallRingtone();
}

function ringEffectiveVolume(kind: "audio" | "video"): number {
  const s = settingsCache;
  if (s.masterMuted || !s.callRingtoneEnabled) {
    return 0;
  }
  const base = s.masterVolume;
  return kind === "video" ? Math.min(1, base * 1.02) : base * 0.94;
}

/**
 * Looping ringtone. One at a time; crossfade handled by fading the inactive element out first.
 */
export function startCallRingtone(kind: "audio" | "video", owner: CallRingtoneOwner = "incoming-banner") {
  ringOwners.add(owner);

  const vol = ringEffectiveVolume(kind);
  if (vol <= 0) {
    return;
  }

  void getAudioContext()?.resume().catch(() => undefined);
  clearRingStopTimer();
  clearHtml5RingRamp();
  clearRingWatchdog();

  // WhatsApp-style auto-cutoff: ringtone ceases automatically after 35 seconds
  ringDurationWatchdogTimer = window.setTimeout(() => {
    stopCallRingtone();
  }, MAX_RING_SOUND_DURATION_MS);

  const el = kind === "video" ? videoCallPlayer : audioCallPlayer;
  const other = kind === "video" ? audioCallPlayer : videoCallPlayer;

  const gain = ensureRingGain(el);
  const ctx = getAudioContext();
  const playingHtml5 = !el.paused && Boolean(gain && ctx && gain.gain.value > 0.02);

  if (activeRingKind === kind && playingHtml5 && fallbackRingTimer === null) {
    return;
  }
  if (activeRingKind === kind && fallbackRingTimer !== null) {
    return;
  }

  fadeOutRingElement(other);
  stopFallbackRing();

  activeRingKind = kind;
  el.loop = true;
  // Only reassign src when necessary — overwriting a preloaded src causes the
  // browser to discard the buffered audio and reload from the network.
  const targetSrc = kind === "video" ? SOUND_URLS.videoCall : SOUND_URLS.audioCall;
  if (!el.src || !el.src.endsWith(targetSrc)) {
    el.src = targetSrc;
  }

  if (gain && ctx) {
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(0, t);
    void el.play().then(() => {
      const c = getAudioContext();
      const g = ringGainByEl.get(el);
      if (!c || !g) {
        return;
      }
      const t2 = c.currentTime;
      g.gain.cancelScheduledValues(t2);
      g.gain.setValueAtTime(0, t2);
      g.gain.linearRampToValueAtTime(vol, t2 + RING_FADE_IN_SEC);
    }).catch(() => {
      startFallbackRing(kind);
    });
  } else {
    el.volume = 0;
    void el
      .play()
      .then(() => {
        const steps = 12;
        const dt = (RING_FADE_IN_SEC * 1000) / steps;
        let i = 0;
        clearHtml5RingRamp();
        html5RingRampTimer = window.setInterval(() => {
          i += 1;
          el.volume = vol * (i / steps);
          if (i >= steps) {
            clearHtml5RingRamp();
          }
        }, dt);
      })
      .catch(() => {
        startFallbackRing(kind);
      });
  }
}

let lastMessageAt = 0;
let lastMessageBatchKey: string | null = null;
/** Batch rapid messages like WhatsApp (one tactile ping per burst). */
const MESSAGE_DEBOUNCE_MS = 720;

function messageEffectiveVolume(): number {
  const s = settingsCache;
  if (s.masterMuted || !s.messageEnabled) {
    return 0;
  }
  const variantMul = s.messageVariant === "soft" ? 0.75 : 1;
  return s.masterVolume * 0.38 * variantMul;
}

function playMessageMp3Fallback(peakedVolume: number) {
  if (!messagePlayer) return;
  const target = duckForShortCue(peakedVolume);
  messagePlayer.volume = target;
  if (settingsCache.messageVariant === "soft") {
    messagePlayer.playbackRate = 0.96;
  } else {
    messagePlayer.playbackRate = 1.0;
  }
  if (!messagePlayer.src) {
    messagePlayer.src = SOUND_URLS.message;
  }
  void messagePlayer.play().catch(() => undefined);
}

/**
 * New chat batch only (caller should skip bootstrap / refresh replay).
 */
export function playMessageNotificationSound(options?: { batchKey?: string }) {
  const vol = messageEffectiveVolume();
  if (vol <= 0) {
    return;
  }

  const now = Date.now();
  const batchKey = options?.batchKey ?? null;
  if (batchKey && batchKey === lastMessageBatchKey && now - lastMessageAt < MESSAGE_DEBOUNCE_MS) {
    return;
  }
  if (now - lastMessageAt < MESSAGE_DEBOUNCE_MS && !batchKey) {
    return;
  }
  lastMessageAt = now;
  lastMessageBatchKey = batchKey;

  if (!playMessageSynthesized(settingsCache.messageVariant, vol)) {
    playMessageMp3Fallback(vol);
  }
}

function reminderEffectiveVolume(): number {
  const s = settingsCache;
  if (s.masterMuted || !s.reminderEnabled) {
    return 0;
  }
  return s.masterVolume * 0.34;
}

export function playSessionReminderSound() {
  const vol = reminderEffectiveVolume();
  if (vol <= 0) {
    return;
  }
  if (!playReminderSynthesized(vol)) {
    if (!reminderPlayer) return;
    reminderPlayer.volume = duckForShortCue(vol);
    if (!reminderPlayer.src) {
      reminderPlayer.src = SOUND_URLS.reminder;
    }
    void reminderPlayer.play().catch(() => undefined);
  }
}

function emergencyEffectiveVolume(): number {
  const s = settingsCache;
  if (s.masterMuted || !s.emergencyEnabled) {
    return 0;
  }
  return Math.min(1, s.masterVolume);
}

export function playEmergencyAlertSound() {
  const vol = emergencyEffectiveVolume();
  if (vol <= 0) {
    return;
  }
  stopCallRingtone();

  if (!playEmergencySynthesized(vol)) {
    if (!emergencyPlayer) return;
    emergencyPlayer.volume = vol;
    if (!emergencyPlayer.src) {
      emergencyPlayer.src = SOUND_URLS.emergency;
    }
    void emergencyPlayer.play().catch(() => undefined);
  }
}

export function primeNotificationAudioFromUserGesture() {
  const ctx = getAudioContext();
  void ctx?.resume().catch(() => undefined);

  const primeEl = (el: HTMLAudioElement | null, url: string) => {
    if (!el) return;
    try {
      if (!el.src) {
        el.src = url;
      }
      el.volume = 0;
      void el
        .play()
        .then(() => {
          el.pause();
          el.currentTime = 0;
        })
        .catch(() => undefined);
    } catch {
      /* ignore */
    }
  };
  primeEl(messagePlayer, SOUND_URLS.message);
  primeEl(audioCallPlayer, SOUND_URLS.audioCall);
  primeEl(videoCallPlayer, SOUND_URLS.videoCall);
  primeEl(reminderPlayer, SOUND_URLS.reminder);
  primeEl(emergencyPlayer, SOUND_URLS.emergency);
}

if (typeof document !== "undefined") {
  const prime = () => {
    primeNotificationAudioFromUserGesture();
  };
  const interactionEvents = ["click", "keydown", "touchstart", "mousedown", "pointerdown"];
  interactionEvents.forEach((evt) => {
    document.addEventListener(evt, prime, { once: true, passive: true });
  });
}
