import React, { useState, useEffect } from "react";
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  Settings2,
  MessageCircle,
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
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }
      if (e.code === "Space") {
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
    <div className="w-full bg-background/85 backdrop-blur-2xl border border-border rounded-2xl p-2.5 sm:p-3.5 lg:p-4 shadow-[0_10px_35px_rgba(0,0,0,0.5)] flex flex-col gap-2.5 sm:gap-3.5 transition-all min-w-0">
      {/* Top row: Quick thought bubble chat & floating emojis */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2 sm:gap-3 border-b border-border pb-2.5 sm:pb-3 min-w-0">
        {/* Chat input */}
        <form onSubmit={handleChatSubmit} className="flex-1 min-w-0 flex items-center gap-2">
          <div className="relative flex-1 min-w-0 flex items-center">
            <MessageCircle className="absolute left-3 w-4 h-4 text-muted-foreground pointer-events-none" />
            <Input
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Share a thought... (speech bubble)"
              className="bg-card/90 border-border text-foreground placeholder:text-muted-foreground text-xs h-9 pl-9 pr-3 rounded-xl focus-visible:ring-primary/30 focus-visible:border-border min-w-0"
            />
          </div>
          <Button
            type="submit"
            size="sm"
            variant="default"
            className="h-9 px-3 sm:px-4 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold rounded-xl gap-1.5 shadow-md shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </Button>
        </form>

        {/* Reaction Emojis Bar */}
        <div className="flex items-center justify-between md:justify-start gap-0.5 sm:gap-1 bg-card/90 px-1.5 sm:px-2 py-1 rounded-xl border border-border/80 shadow-inner overflow-x-auto max-w-full scrollbar-hide shrink-0">
          {EMOJI_OPTIONS.map(({ emoji, label }) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onSendReaction(emoji)}
              className="p-1 hover:scale-125 transition-transform active:scale-95 text-base hover:bg-muted rounded-lg shrink-0"
              title={`Express ${label} (${emoji})`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom row: Audio Device Selector + Main "Request Audio to Talk" Button + Ambiance */}
      <div className="flex flex-wrap items-center justify-center xl:justify-between gap-2.5 sm:gap-3 w-full min-w-0">
        {/* Left: Audio Device Selector */}
        <div className="flex items-center gap-2 min-w-0 flex-1 basis-[155px] max-w-[240px] xl:flex-initial xl:w-[210px]">
          <div className="flex items-center gap-2 bg-card/90 border border-border hover:border-border px-2.5 sm:px-3 py-1.5 rounded-xl text-xs text-muted-foreground w-full min-w-0 shadow-sm transition-colors">
            <Mic className="w-3.5 h-3.5 text-foreground shrink-0" />
            <select
              value={selectedAudioDeviceId}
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

        {/* Center: Main "Request to Talk" Button */}
        <div className="flex flex-col items-center justify-center shrink-0">
          <Button
            onClick={onToggleMic}
            size="lg"
            className={`h-10 sm:h-11 px-4 sm:px-6 rounded-full font-bold transition-all shadow-xl flex items-center gap-2 text-xs sm:text-sm shrink-0 ${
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
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground animate-in fade-in whitespace-nowrap mt-1.5">
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">Mic Level:</span>
              <div className="flex items-center gap-1">
                {[0, 1, 2, 3, 4].map((barIdx) => (
                  <div
                    key={barIdx}
                    className={`w-1.5 rounded-full transition-all duration-75 ${
                      barIdx < activeBars
                        ? barIdx === 4
                          ? "h-3.5 bg-warning shadow-[0_0_6px_hsl(var(--warning)/0.8)]"
                          : "h-3 bg-success shadow-[0_0_6px_hsl(var(--success)/0.8)]"
                        : "h-1.5 bg-muted"
                    }`}
                  />
                ))}
              </div>
              <span className={micLevel > 0.04 ? "text-success font-semibold" : "text-muted-foreground font-normal"}>
                {micLevel > 0.04 ? "Sound Detected" : "Speak to talk..."}
              </span>
            </div>
          )}
        </div>

        {/* Right: Ambient Radio Toggle, Profile Settings & Nearby Count */}
        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 min-w-0">
          {/* Zen Radio Ambiance Button */}
          <Button
            onClick={onToggleAmbient}
            variant="outline"
            size="sm"
            className={`h-9 px-2.5 sm:px-3 rounded-xl border text-xs gap-1.5 font-medium transition-all shrink-0 ${
              isAmbientPlaying
                ? "border-border bg-muted text-foreground"
                : "border-border bg-card/90 text-muted-foreground hover:text-foreground hover:border-border"
            }`}
            title="Toggle Meadow Zen Radio (Spatial Ambient Music)"
          >
            {isAmbientPlaying ? (
              <>
                <Volume2 className="w-3.5 h-3.5 text-foreground animate-pulse shrink-0" />
                <span className="whitespace-nowrap">Zen Radio On</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">Zen Radio Off</span>
              </>
            )}
          </Button>

          {/* Edit Alias / Avatar Profile */}
          <Button
            onClick={onOpenProfileSettings}
            variant="outline"
            size="sm"
            className="h-9 px-2.5 sm:px-3 rounded-xl border-border bg-card/90 text-muted-foreground hover:text-foreground hover:border-border text-xs gap-1.5 font-medium shrink-0"
            title="Change your alias or character sprite"
          >
            <Settings2 className="w-3.5 h-3.5 text-foreground shrink-0" />
            <span className="hidden xl:inline whitespace-nowrap">Customize Avatar</span>
            <span className="xl:hidden whitespace-nowrap">Avatar</span>
          </Button>

          {/* Nearby Count Badge */}
          <div className="px-2.5 py-1.5 rounded-xl bg-card/90 border border-border text-[11px] text-muted-foreground flex items-center gap-1.5 shadow-sm whitespace-nowrap shrink-0">
            <span className={`w-2 h-2 rounded-full shrink-0 ${nearbyCount > 0 ? "bg-success animate-pulse" : "bg-muted-foreground/40"}`} />
            <span className={`font-semibold ${nearbyCount > 0 ? "text-success" : "text-muted-foreground"}`}>{nearbyCount}</span>
            <span className="text-muted-foreground">in range</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SpatialAudioControls;
