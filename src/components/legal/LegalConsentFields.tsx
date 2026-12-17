import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ExternalLink, Loader2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authInputClass, authLabelClass, authLinkClass } from "@/components/auth/AuthPageShell";
import { api } from "@/lib/api";
import { getRoleConsentProfile } from "@/lib/legalRoleContent";
import {
  LEGAL_DOCUMENT_LABELS,
  LEGAL_SLUG_TO_TYPE,
  type LegalAgeAttestation,
  type LegalDocument,
} from "@/types/legal";

export interface LegalConsentValue {
  accepted_documents: Array<{ type: string; version: string }>;
  age_attestation?: LegalAgeAttestation;
  guardian_name?: string;
  guardian_email?: string;
}

interface LegalConsentFieldsProps {
  role: string;
  onChange: (value: LegalConsentValue, isComplete: boolean) => void;
}

const slugFor = (docType: string) =>
  Object.entries(LEGAL_SLUG_TO_TYPE).find(([, value]) => value === docType)?.[0] ?? docType;

export const LegalConsentFields = ({ role, onChange }: LegalConsentFieldsProps) => {
  const profile = useMemo(() => getRoleConsentProfile(role), [role]);
  const [documents, setDocuments] = useState<LegalDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [agreed, setAgreed] = useState<Record<string, boolean>>({});
  const [ageAttestation, setAgeAttestation] = useState<LegalAgeAttestation | null>(null);
  const [guardianName, setGuardianName] = useState("");
  const [guardianEmail, setGuardianEmail] = useState("");

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      setLoadFailed(false);
      try {
        const { documents: all } = await api.getLegalDocuments();
        if (cancelled) return;
        const applicable = (all ?? []).filter(
          (doc) =>
            doc.requires_acceptance &&
            (!doc.applies_to_roles || doc.applies_to_roles.includes(role))
        );
        setDocuments(applicable);
      } catch {
        if (!cancelled) setLoadFailed(true);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [role]);

  useEffect(() => {
    const applicableTypes = new Set(documents.map((d) => d.type));
    const scopedAgreed = Object.fromEntries(
      Object.entries(agreed).filter(([type]) => applicableTypes.has(type))
    );

    const allAgreed =
      documents.length > 0 && documents.every((doc) => scopedAgreed[doc.type] === true);
    const guardianOk =
      ageAttestation === "adult" ||
      (ageAttestation === "minor_with_guardian_consent" &&
        guardianName.trim().length > 1 &&
        /^\S+@\S+\.\S+$/.test(guardianEmail.trim()));

    const value: LegalConsentValue = {
      accepted_documents: documents.map((doc) => ({ type: doc.type, version: doc.version })),
      ...(ageAttestation ? { age_attestation: ageAttestation } : {}),
      ...(ageAttestation === "minor_with_guardian_consent"
        ? { guardian_name: guardianName.trim(), guardian_email: guardianEmail.trim() }
        : {}),
    };

    onChange(value, loadFailed ? true : allAgreed && Boolean(ageAttestation) && guardianOk);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documents, agreed, ageAttestation, guardianName, guardianEmail, loadFailed]);

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-border/60 bg-background/45 p-4 text-sm text-muted-foreground dark:border-white/[0.14] dark:bg-white/[0.04] dark:text-white/70">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading agreements…
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div className="flex items-start gap-2.5 rounded-2xl border border-warning-outline bg-warning-surface p-3.5 text-sm text-warning-on-surface">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          The agreements could not be loaded. You can continue, and you will be asked to read and
          accept them when you first sign in.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3.5 rounded-2xl border border-border/60 bg-background/45 p-4 dark:border-white/[0.14] dark:bg-white/[0.04]">
      <div className="rounded-xl border border-border/50 bg-background/40 p-3 dark:border-white/[0.1] dark:bg-white/[0.03]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-primary dark:text-[#f6a5a0]">
          {profile.highlightsTitle}
        </p>
        <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground dark:text-white/70">
          {profile.highlights.map((item) => (
            <li key={item} className="flex items-start gap-2 leading-relaxed">
              <span
                aria-hidden
                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary dark:bg-[#f28482]"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-destructive-outline bg-destructive-surface p-3 text-xs text-destructive-on-surface">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <p>
          <span className="font-semibold">Mindful AU is not an emergency service.</span> In an
          emergency, contact emergency services or go to the nearest hospital.
        </p>
      </div>

      {documents.map((doc) => (
        <label key={doc.type} className="flex cursor-pointer items-start gap-2.5 text-sm">
          <Checkbox
            checked={Boolean(agreed[doc.type])}
            onCheckedChange={(checked) =>
              setAgreed((prev) => ({ ...prev, [doc.type]: checked === true }))
            }
            className="mt-0.5"
          />
          <span className="text-foreground dark:text-white/90">
            I have read and agree to the{" "}
            <Link
              to={`/legal/${slugFor(doc.type)}?role=${profile.key}`}
              target="_blank"
              rel="noreferrer"
              className={`${authLinkClass} inline-flex items-center gap-1 underline`}
              onClick={(e) => e.stopPropagation()}
            >
              {doc.title || LEGAL_DOCUMENT_LABELS[doc.type] || doc.type}
              <ExternalLink className="h-3 w-3" />
            </Link>
            <span className="ml-1 text-xs text-muted-foreground dark:text-white/60">
              (v{doc.version})
            </span>
          </span>
        </label>
      ))}

      <div className="space-y-2.5 border-t border-border/50 pt-3 dark:border-white/[0.08]">
        <p className="text-xs font-medium text-muted-foreground dark:text-white/70">
          {profile.ageHeading}
        </p>
        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <Checkbox
            checked={ageAttestation === "adult"}
            onCheckedChange={(checked) => setAgeAttestation(checked === true ? "adult" : null)}
            className="mt-0.5"
          />
          <span className="text-foreground dark:text-white/90">
            I am 18 years of age or older.
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <Checkbox
            checked={ageAttestation === "minor_with_guardian_consent"}
            onCheckedChange={(checked) =>
              setAgeAttestation(checked === true ? "minor_with_guardian_consent" : null)
            }
            className="mt-0.5"
          />
          <span className="text-foreground dark:text-white/90">
            I am under 18, and my parent or legal guardian has agreed to my use of this service.
          </span>
        </label>

        {ageAttestation === "minor_with_guardian_consent" && (
          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="registerGuardianName" className={authLabelClass}>
                Parent or guardian name
              </Label>
              <Input
                id="registerGuardianName"
                className={authInputClass}
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="Full name"
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="registerGuardianEmail" className={authLabelClass}>
                Parent or guardian email
              </Label>
              <Input
                id="registerGuardianEmail"
                type="email"
                className={authInputClass}
                value={guardianEmail}
                onChange={(e) => setGuardianEmail(e.target.value)}
                placeholder="name@example.com"
                autoComplete="off"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default LegalConsentFields;
