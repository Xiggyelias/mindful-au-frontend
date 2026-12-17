/** The four agreements the platform publishes, in presentation order. */
export const LEGAL_DOCUMENT_TYPES = [
  "terms",
  "privacy",
  "counseling_consent",
  "ai_processing",
] as const;

export type LegalDocumentType = (typeof LEGAL_DOCUMENT_TYPES)[number];

export type LegalAgeAttestation = "adult" | "minor_with_guardian_consent";

export interface LegalDocument {
  type: string;
  version: string;
  title: string;
  summary: string | null;
  effective_at: string | null;
  requires_acceptance: boolean;
  applies_to_roles: string[] | null;
  body?: string;
  /** Present only on documents returned as outstanding. */
  reason?: "never_accepted" | "version_changed";
  previously_accepted_version?: string;
}

export interface LegalConsentState {
  /** False when the legal tables are not yet migrated — nothing is enforced. */
  enforced: boolean;
  /** True while anything is outstanding, including the age attestation. */
  required: boolean;
  pending_documents: LegalDocument[];
  accepted_versions: Record<string, string>;
  age_attestation_required: boolean;
}

export interface LegalAcceptanceRecord {
  document_type: string;
  document_version: string;
  document_title: string | null;
  context: string;
  accepted_at: string | null;
  superseded_at: string | null;
}

export const DEFAULT_LEGAL_CONSENT_STATE: LegalConsentState = {
  enforced: false,
  required: false,
  pending_documents: [],
  accepted_versions: {},
  age_attestation_required: false,
};

/** Friendly labels for routes and headings. */
export const LEGAL_DOCUMENT_LABELS: Record<string, string> = {
  terms: "Terms of Use",
  privacy: "Privacy Notice",
  counseling_consent: "Informed Consent to Counselling",
  ai_processing: "AI & Automated Processing Notice",
};

/** URL slug <-> document type, so public links read well. */
export const LEGAL_SLUG_TO_TYPE: Record<string, string> = {
  terms: "terms",
  privacy: "privacy",
  consent: "counseling_consent",
  "counseling-consent": "counseling_consent",
  ai: "ai_processing",
  "ai-processing": "ai_processing",
};
