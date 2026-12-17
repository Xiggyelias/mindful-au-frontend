import type { ChatMessage } from "@/hooks/useEncryptedChat";

export const normalizeChatRole = (role?: string | null) => {
  const value = String(role || "").trim();
  if (value === "peer_counselor" || value === "counselor" || value === "student" || value === "admin") {
    return value;
  }
  return "student";
};

export const chatRoleLabel = (role?: string | null) => {
  switch (normalizeChatRole(role)) {
    case "peer_counselor":
      return "Peer Counselor";
    case "counselor":
      return "Counselor";
    case "admin":
      return "Admin";
    default:
      return "Student";
  }
};

export const chatRoleBadgeClass = (role?: string | null) => {
  switch (normalizeChatRole(role)) {
    case "peer_counselor":
      return "border-info-outline bg-info-surface text-info";
    case "counselor":
      return "border-success-outline bg-success-surface text-success";
    case "admin":
      return "border-border bg-muted text-foreground";
    default:
      return "border-border bg-muted text-foreground";
  }
};

export const chatAvatarClass = (role?: string | null) => {
  switch (normalizeChatRole(role)) {
    case "peer_counselor":
      return "bg-info text-info-foreground";
    case "counselor":
      return "bg-success text-success-foreground";
    case "admin":
      return "bg-muted text-foreground border border-border";
    default:
      return "bg-primary text-primary-foreground";
  }
};

export const chatSenderDisplayName = (message: ChatMessage, fallback = "Participant") => {
  // There used to be a third fallback to `message.sender.name`. No message payload carries a
  // `sender` relation, and a User has `profile.full_name` rather than `name`, so that branch
  // could never produce a name. The backend fills sender_name_snapshot on save, so these two
  // fields are the real sources.
  const name = String(
    message.sender_display_name || message.sender_name_snapshot || fallback
  ).trim();

  return name || fallback;
};

export const chatInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "??";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
};
