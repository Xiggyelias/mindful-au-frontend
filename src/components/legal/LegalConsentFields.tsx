import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ExternalLink, Loader2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import {
  LEGAL_DOCUMENT_LABELS,
  LEGAL_SLUG_TO_TYPE,
  type LegalAgeAttestation,
  type LegalDocument,
} from "@/types/legal";

export interface LegalConsentValue {
  /** Exact versions the user was shown, for the register payload. */
  accepted_documents: Array<{ type: string; version: string }>;
  age_attestation?: LegalAgeAttestation;
  guardian_name?: string;
  guardian_email?: string;
}

interface LegalConsentFieldsProps {
  /** Role being registered — decides which documents apply. */
  role: string;
  /** Called whenever the answers change. `isComplete` gates the submit button. */
  onChange: (value: LegalConsentValue, isComplete: boolean) => void;
}

const slugFor = (docType: string) =>
  Object.entries(LEGAL_SLUG_TO_TYPE).find(([, value]) => value === docType)?.[0] ?? docType;

/**
 * Consent block for the registration form.
 *
 * It reports the exact document versions it displayed, so the account that is created is
 * provably tied to the wording the person saw. Each title links to the full public document —
 * a tick box next to a title nobody can read is not consent.
 */
export const LegalConsentFields = ({ role, onChange }: LegalConsentFieldsProps) => {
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

  // A tick for a document that no longer applies to the selected role must not count.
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

    // When the documents could not be loaded we report "complete" so registration is not
    // dead-ended by a transient outage; the server still refuses anything unaccepted, and
    // the consent gate catches the account on first sign-in.
    onChange(value, loadFailed ? true : allAgreed && Boolean(ageAttestation) && guardianOk);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documents, agreed, ageAttestation, guardianName, guardianEmail, loadFailed]);

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-card/40 p-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading agreements…
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <p className="text-foreground/90">
          The agreements could not be loaded. You can continue, and you will be asked to read
          and accept them when you first sign in.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-border/60 bg-card/40 p-4">
      <div className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
        <p className="text-foreground/90">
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
          <span className="text-foreground">
            I have read and agree to the{" "}
            <Link
              to={`/legal/${slugFor(doc.type)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
              onClick={(e) => e.stopPropagation()}
            >
              {doc.title || LEGAL_DOCUMENT_LABELS[doc.type] || doc.type}
              <ExternalLink className="h-3 w-3" />
            </Link>
            <span className="ml-1 text-xs text-muted-foreground">(v{doc.version})</span>
          </span>
        </label>
      ))}

      <div className="space-y-2.5 border-t border-border/50 pt-3">
        <p className="text-xs font-medium text-muted-foreground">Please confirm your age</p>
        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <Checkbox
            checked={ageAttestation === "adult"}
            onCheckedChange={(checked) => setAgeAttestation(checked === true ? "adult" : null)}
            className="mt-0.5"
          />
          <span className="text-foreground">I am 18 years of age or older.</span>
        </label>
        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <Checkbox
            checked={ageAttestation === "minor_with_guardian_consent"}
            onCheckedChange={(checked) =>
              setAgeAttestation(checked === true ? "minor_with_guardian_consent" : null)
            }
            className="mt-0.5"
          />
          <span className="text-foreground">
            I am under 18, and my parent or legal guardian has agreed to my use of this service.
          </span>
        </label>

        {ageAttestation === "minor_with_guardian_consent" && (
          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="registerGuardianName" className="text-xs">
                Parent or guardian name
              </Label>
              <Input
                id="registerGuardianName"
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="Full name"
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="registerGuardianEmail" className="text-xs">
                Parent or guardian email
              </Label>
              <Input
                id="registerGuardianEmail"
                type="email"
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
