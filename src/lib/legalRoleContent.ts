import { GraduationCap, Shield, Stethoscope, Users, type LucideIcon } from "lucide-react";

export type ConsentRoleKey = "student" | "peer_counselor" | "counselor" | "admin";

export interface RoleConsentProfile {
  key: ConsentRoleKey;
  label: string;
  badgeText: string;
  title: string;
  updatedIntro: string;
  firstTimeIntro: string;
  highlightsTitle: string;
  highlights: string[];
  declineLead: string;
  icon: LucideIcon;
  ageHeading: string;
  ageDescription: string;
}

const PROFILES: Record<ConsentRoleKey, RoleConsentProfile> = {
  student: {
    key: "student",
    label: "Student",
    badgeText: "Confidential · Student Support",
    title: "Student Support Consent",
    updatedIntro:
      "We have updated the agreements covering your confidential student support, messaging, and wellness tools. Please review the changes and confirm to continue.",
    firstTimeIntro:
      "Before accessing counseling, peer support, or wellness tools, please review and agree to the student agreements below. You can open each one in full at any time.",
    highlightsTitle: "What this covers for students",
    highlights: [
      "Your conversations are confidential, with safety exceptions where there is immediate risk of harm.",
      "AI wellness tools are optional informational aids and never replace a qualified counselor.",
      "You can pause counseling, stop using the platform, or request data review through the Privacy Notice.",
    ],
    declineLead:
      "Mindful AU cannot provide student counseling, peer support, or messaging without your agreement, so you will be signed out of this and any other device.",
    icon: GraduationCap,
    ageHeading: "Your age",
    ageDescription:
      "If you are under 18, a parent or legal guardian must have agreed to your use of student support services.",
  },
  peer_counselor: {
    key: "peer_counselor",
    label: "Peer Counselor",
    badgeText: "Confidential · Peer Counselor",
    title: "Peer Counselor Agreement",
    updatedIntro:
      "We have updated the confidentiality, supervision, and escalation terms governing peer counselors. Please review the new versions and confirm to continue.",
    firstTimeIntro:
      "As a supervised peer supporter, please review and confirm these agreements before accessing assigned student conversations or the Heart-to-Heart Meadow.",
    highlightsTitle: "Your responsibilities as a peer counselor",
    highlights: [
      "Stay within peer-support scope — listen empathetically and never offer clinical diagnosis or therapy.",
      "Escalate urgent, high-risk, or crisis disclosures immediately to your supervising counselor.",
      "Protect student privacy strictly: no screenshots, no off-platform contact, and no unauthorized sharing.",
    ],
    declineLead:
      "Mindful AU cannot grant access to assigned peer support sessions or student chats without your agreement, so you will be signed out of this and any other device.",
    icon: Users,
    ageHeading: "Age confirmation",
    ageDescription:
      "Please confirm your age before serving as a peer counselor on the platform.",
  },
  counselor: {
    key: "counselor",
    label: "Counselor",
    badgeText: "Confidential · Clinical Counselor",
    title: "Clinical Counselor Agreement",
    updatedIntro:
      "We have updated the clinical confidentiality, documentation, and safeguarding terms for staff counselors. Please review the new versions and confirm to continue.",
    firstTimeIntro:
      "Before accessing clinical caseloads, student records, video rooms, or escalation alerts, please review and confirm the counselor agreements below.",
    highlightsTitle: "Your responsibilities as a counselor",
    highlights: [
      "Uphold professional confidentiality, safeguarding duties, and mandatory risk-reporting obligations.",
      "Maintain accurate session documentation and remember that record access is audited for student safety.",
      "Respond to escalated peer cases and emergency alerts in line with Africa University protocols.",
    ],
    declineLead:
      "Mindful AU cannot grant access to clinical records, appointments, or student sessions without your agreement, so you will be signed out of this and any other device.",
    icon: Stethoscope,
    ageHeading: "Age confirmation",
    ageDescription:
      "Please confirm your age attestation to finish updating your counselor account.",
  },
  admin: {
    key: "admin",
    label: "Administrator",
    badgeText: "Confidential · Administration",
    title: "Administrator Governance Terms",
    updatedIntro:
      "We have updated the platform governance, privacy, and oversight agreements for administrators. Please review the new versions and confirm to continue.",
    firstTimeIntro:
      "Please review and confirm these governance agreements before accessing administrative dashboards, user management, or system logs.",
    highlightsTitle: "Administrative safeguards",
    highlights: [
      "Use privileged access strictly for authorized university oversight, support, and account management.",
      "All administrative actions and sensitive record views are logged for accountability.",
      "Do not export, screenshot, or disclose confidential student or counselor information.",
    ],
    declineLead:
      "Mindful AU cannot grant administrative access without your agreement, so you will be signed out of this and any other device.",
    icon: Shield,
    ageHeading: "Age confirmation",
    ageDescription: "Please confirm your age attestation to complete your account.",
  },
};

export function resolveConsentRole(rawRole?: string | null): ConsentRoleKey {
  const normalized = String(rawRole ?? "").trim().toLowerCase();
  if (normalized === "peer_counselor" || normalized === "peer") return "peer_counselor";
  if (normalized === "counselor") return "counselor";
  if (normalized === "admin") return "admin";
  return "student";
}

export function getRoleConsentProfile(rawRole?: string | null): RoleConsentProfile {
  return PROFILES[resolveConsentRole(rawRole)];
}

export const ROLE_CONSENT_KEYS: ConsentRoleKey[] = [
  "student",
  "peer_counselor",
  "counselor",
];
