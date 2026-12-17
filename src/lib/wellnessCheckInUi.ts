import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  Brain,
  Cloud,
  Heart,
  Home,
  Moon,
  Shield,
  Sparkles,
  Sun,
  Users,
  Waves,
} from "lucide-react";

const CATEGORY_META: Record<string, { icon: LucideIcon; tint: string }> = {
  school: { icon: BookOpen, tint: "from-accent/80 to-accent/40" },
  academic: { icon: BookOpen, tint: "from-accent/80 to-accent/40" },
  mood: { icon: Cloud, tint: "from-accent/80 to-accent/40" },
  anxiety: { icon: Waves, tint: "from-accent/80 to-accent/40" },
  sleep: { icon: Moon, tint: "from-accent/80 to-accent/40" },
  social: { icon: Users, tint: "from-accent/80 to-accent/40" },
  campus_life: { icon: Home, tint: "from-accent/80 to-accent/40" },
  identity: { icon: Sparkles, tint: "from-accent/80 to-accent/40" },
  coping: { icon: Shield, tint: "from-accent/80 to-accent/40" },
  physical: { icon: Sun, tint: "from-accent/80 to-accent/40" },
  safety: { icon: Heart, tint: "from-destructive/15 to-accent/40" },
  general: { icon: Brain, tint: "from-accent/80 to-accent/40" },
};

export function categoryMeta(category: string) {
  return CATEGORY_META[category] ?? CATEGORY_META.general;
}

/** Short, warm section labels for the check-in (not "assessment"). */
export function friendlySectionTitle(title?: string, category?: string): string {
  if (title?.trim()) {
    return title;
  }
  const map: Record<string, string> = {
    school: "School & studying",
    academic: "Academic life",
    mood: "How you've been feeling",
    anxiety: "Worry & stress",
    sleep: "Rest & energy",
    social: "People & connection",
    campus_life: "Campus life",
    identity: "Confidence & direction",
    coping: "Support & coping",
    physical: "Body & energy",
  };
  return map[category ?? ""] ?? "A quick moment";
}
