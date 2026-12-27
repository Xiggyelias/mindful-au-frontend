import React, { useState, useEffect, useRef } from "react";
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  Settings2,
  MessageCircle,
  Smile,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface SpatialAudioControlsProps {
  isMicActive: boolean;
  onToggleMic: () => void;
  audioInputDevices: MediaDeviceInfo[];
  selectedAudioDeviceId: string;
  onSelectAudioDevice: (deviceId: string) => void;
  isAmbientPlaying: boolean;
  onToggleAmbient: () => void;
  onSendChatMessage: (text: string) => void;
  onSendReaction: (emoji: string) => void;
  onOpenProfileSettings: () => void;
  nearbyCount: number;
  totalParticipants: number;
  micLevel?: number;
}

export const SpatialAudioControls: React.FC<SpatialAudioControlsProps> = ({
  isMicActive,
  onToggleMic,
  audioInputDevices,
  selectedAudioDeviceId,
  onSelectAudioDevice,
  isAmbientPlaying,
  onToggleAmbient,
  onSendChatMessage,
  onSendReaction,
  onOpenProfileSettings,
  nearbyCount,
  totalParticipants,
  micLevel = 0,
}) => {
  const [chatText, setChatText] = useState("");
  const [showReactions, setShowReactions] = useState(false);
  const reactionsRef = useRef<HTMLDivElement>(null);

  // Close reaction popover on outside click or Escape
  useEffect(() => {
    if (!showReactions) return;
    const handlePointer = (e: MouseEvent) => {
      if (reactionsRef.current && !reactionsRef.current.contains(e.target as Node)) {
        setShowReactions(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowReactions(false);
    };
    window.addEventListener("mousedown", handlePointer);
    window.addEventListener("keydown", handleEsc);
    return () => {
      window.removeEventListener("mousedown", handlePointer);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [showReactions]);

  const EMOJI_OPTIONS = [
    { emoji: "💖", label: "Heart" },
    { emoji: "👋", label: "Wave" },
    { emoji: "😊", label: "Smile" },
    { emoji: "☕", label: "Tea" },
    { emoji: "🌿", label: "Leaf" },
    { emoji: "🧘", label: "Calm" },
    { emoji: "👂", label: "Listening" },
    { emoji: "✨", label: "Sparkles" },
  ];

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (chatText.trim() === "") return;
    onSendChatMessage(chatText.trim());
    setChatText("");
  };

  // Keyboard shortcut: Spacebar to toggle mic if not typing in text input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Space belongs to whatever control has focus. Taking it from a focused button meant
      // someone pressing "Leave" or "Chat" by keyboard opened their microphone instead.
      const focused = document.activeElement as HTMLElement | null;
      if (focused?.closest("input, textarea, select, button, a, [role='dialog'], [contenteditable='true']")) {
        return;
      }
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        onToggleMic();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onToggleMic]);

  // Compute 5-step VU meter activity bars from micLevel
  const clampedLevel = Math.min(1, Math.max(0, micLevel * 3.5));
  const activeBars = Math.round(clampedLevel * 5);

  return (
    <div className="w-full bg-background/85 backdrop-blur-2xl border border-border rounded-2xl p-2.5 sm:p-3 shadow-[0_10px_35px_rgba(0,0,0,0.4)] flex flex-col gap-2.5 transition-all min-w-0">
      {/* Top row: Quick speech-bubble input + collapsible reaction trigger */}
      <div className="flex items-center gap-2 border-b border-border/70 pb-2.5 min-w-0">
        <form onSubmit={handleChatSubmit} className="flex-1 min-w-0 flex items-center gap-2">
          <div className="relative flex-1 min-w-0 flex items-center">
            <MessageCircle className="absolute left-3 z-10 w-4 h-4 text-muted-foreground pointer-events-none" />
            <Input
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Share a thought..."
              aria-label="Share a thought"
              className="bg-card/90 border-border text-foreground placeholder:text-muted-foreground text-xs h-9 pl-9 pr-3 rounded-xl focus-visible:ring-primary/30 focus-visible:border-border min-w-0"
            />
          </div>
          <Button
            type="submit"
            aria-label="Send message"
            size="sm"
            variant="default"
            className="h-9 px-3 sm:px-4 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold rounded-xl gap-1.5 shadow-sm shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        </form>

        {/* Compact Reaction Popover Trigger */}
        <div ref={reactionsRef} className="relative shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowReactions((prev) => !prev)}
            className={`h-9 w-9 p-0 rounded-xl border transition-colors ${
              showReactions
                ? "bg-muted border-primary/40 text-foreground"
                : "bg-card/90 border-border text-muted-foreground hover:text-foreground"
            }`}
            title="Send a reaction"
            aria-label="Send a reaction"
          >
            <Smile className="w-4 h-4" />
          </Button>

          {showReactions && (
            <div className="absolute bottom-full right-0 mb-2 z-50 flex items-center gap-0.5 bg-card/95 backdrop-blur-xl px-2 py-1.5 rounded-2xl border border-border shadow-2xl animate-in fade-in slide-in-from-bottom-1">
              {EMOJI_OPTIONS.map(({ emoji, label }) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onSendReaction(emoji);
                    setShowReactions(false);
                  }}
                  className="p-1.5 hover:scale-125 transition-transform active:scale-95 text-base hover:bg-muted rounded-lg shrink-0"
                  title={`Express ${label} (${emoji})`}
                  aria-label={`Send ${label} reaction`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom row: Mic Device + Primary Talk Button + Zen Radio & Avatar */}
      <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2.5 w-full min-w-0">
        {/* Left: Audio Device Selector */}
        <div className="flex items-center gap-2 min-w-0 flex-1 basis-[150px] max-w-[230px] sm:flex-initial sm:w-[200px]">
          <div className="flex items-center gap-2 bg-card/90 border border-border px-2.5 py-1.5 rounded-xl text-xs text-muted-foreground w-full min-w-0 transition-colors">
            <Mic className="w-3.5 h-3.5 text-foreground shrink-0" />
            <select
              value={selectedAudioDeviceId}
              aria-label="Microphone"
              onChange={(e) => onSelectAudioDevice(e.target.value)}
              className="bg-transparent text-foreground border-none outline-none cursor-pointer truncate text-xs w-full min-w-0 font-medium"
            >
              {audioInputDevices.length > 0 ? (
                audioInputDevices.map((device, idx) => (
                  <option key={device.deviceId || idx} value={device.deviceId} className="bg-card text-foreground">
                    {device.label || `Microphone ${idx + 1}`}
                  </option>
                ))
              ) : (
                <option value="default" className="bg-card text-foreground">
                  Default Microphone
                </option>
              )}
            </select>
          </div>
        </div>

        {/* Center: Primary Talk Toggle */}
        <div className="flex flex-col items-center justify-center shrink-0">
          <Button
            onClick={onToggleMic}
            size="lg"
            className={`h-10 px-5 rounded-full font-bold transition-all shadow-lg flex items-center gap-2 text-xs sm:text-sm shrink-0 ${
              isMicActive
                ? "bg-destructive hover:bg-destructive/90 text-destructive-foreground ring-4 ring-destructive/25"
                : "bg-primary hover:bg-primary/90 text-primary-foreground shadow-md"
            }`}
          >
            {isMicActive ? (
              <>
                <Mic className="w-4 h-4 text-destructive-foreground shrink-0" />
                <span className="whitespace-nowrap">Microphone Active</span>
              </>
            ) : (
              <>
                <MicOff className="w-4 h-4 text-primary-foreground shrink-0" />
                <span className="whitespace-nowrap">Request to Talk</span>
              </>
            )}
          </Button>

          {/* Live Mic Level Audio Activity Bar (only visible when mic is active) */}
          {isMicActive && (
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground animate-in fade-in whitespace-nowrap mt-1">
              <div className="flex items-center gap-1">
                {[0, 1, 2, 3, 4].map((barIdx) => (
                  <div
                    key={barIdx}
                    className={`w-1.5 rounded-full transition-all duration-75 ${
                      barIdx < activeBars
                        ? barIdx === 4
                          ? "h-3 bg-warning"
                          : "h-2.5 bg-success"
                        : "h-1.5 bg-muted"
                    }`}
                  />
                ))}
              </div>
              <span className={micLevel > 0.04 ? "text-success font-medium" : "text-muted-foreground"}>
                {micLevel > 0.04 ? "Sound detected" : "Listening…"}
              </span>
            </div>
          )}
        </div>

        {/* Right: Quiet Ambient Radio & Avatar Controls */}
        <div className="flex items-center justify-end gap-2 shrink-0">
          <Button
            onClick={onToggleAmbient}
            variant="outline"
            size="sm"
            className={`h-9 px-2.5 sm:px-3 rounded-xl border text-xs gap-1.5 font-medium transition-all shrink-0 ${
              isAmbientPlaying
                ? "border-border bg-muted text-foreground"
                : "border-border bg-card/90 text-muted-foreground hover:text-foreground"
            }`}
            title="Toggle Zen Radio"
            aria-label="Zen Radio"
            aria-pressed={isAmbientPlaying}
          >
            {isAmbientPlaying ? (
              <>
                <Volume2 className="w-3.5 h-3.5 text-foreground animate-pulse shrink-0" />
                <span className="hidden md:inline whitespace-nowrap">Radio On</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline whitespace-nowrap">Radio</span>
              </>
            )}
          </Button>

          <Button
            onClick={onOpenProfileSettings}
            variant="outline"
            size="sm"
            className="h-9 px-2.5 sm:px-3 rounded-xl border-border bg-card/90 text-muted-foreground hover:text-foreground text-xs gap-1.5 font-medium shrink-0"
            title="Customize alias or avatar"
          >
            <Settings2 className="w-3.5 h-3.5 text-foreground shrink-0" />
            <span className="whitespace-nowrap">Avatar</span>
          </Button>
        </div>
      </div>
    </div>
  );
};

export default SpatialAudioControls;
