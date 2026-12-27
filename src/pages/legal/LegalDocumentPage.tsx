import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AlertTriangle, FileText, Loader2, ShieldCheck } from "lucide-react";
import { AuthGlassCard, AuthPageShell } from "@/components/auth/AuthPageShell";
import { LegalMarkdown } from "@/components/legal/LegalMarkdown";
import { useAuth } from "@/hooks/useAuth";
import { api, getApiErrorMessage } from "@/lib/api";
import {
  ROLE_CONSENT_KEYS,
  getRoleConsentProfile,
  resolveConsentRole,
  type ConsentRoleKey,
} from "@/lib/legalRoleContent";
import {
  LEGAL_DOCUMENT_LABELS,
  LEGAL_DOCUMENT_TYPES,
  LEGAL_SLUG_TO_TYPE,
  type LegalDocument,
} from "@/types/legal";
import { cn } from "@/lib/utils";

export const LegalDocumentPage = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { role: authRole } = useAuth();

  const [document, setDocument] = useState<LegalDocument | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const type = useMemo(() => LEGAL_SLUG_TO_TYPE[slug ?? ""] ?? slug ?? "terms", [slug]);
  const selectedRole: ConsentRoleKey = useMemo(() => {
    const paramRole = searchParams.get("role");
    return resolveConsentRole(paramRole || authRole || "student");
  }, [searchParams, authRole]);

  const roleProfile = useMemo(() => getRoleConsentProfile(selectedRole), [selectedRole]);
  const RoleIcon = roleProfile.icon;

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const doc = await api.getLegalDocument(type);
        if (!cancelled) setDocument(doc);
      } catch (err: unknown) {
        if (!cancelled) {
          setError(getApiErrorMessage(err, "This document could not be loaded right now."));
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [type]);

  const slugFor = (docType: string) =>
    Object.entries(LEGAL_SLUG_TO_TYPE).find(([, value]) => value === docType)?.[0] ?? docType;

  const selectRole = (nextRole: ConsentRoleKey) => {
    const next = new URLSearchParams(searchParams);
    next.set("role", nextRole);
    setSearchParams(next, { replace: true });
  };

  return (
    <AuthPageShell
      badgeText={roleProfile.badgeText}
      headerMaxWidthClass="max-w-4xl"
      onBack={() => navigate(-1)}
    >
      <div className="w-full max-w-4xl space-y-4">
        <h1 className="sr-only">{LEGAL_DOCUMENT_LABELS[type] ?? "Legal document"}</h1>
        {/* Crisis signposting sits cleanly above the document */}
        <div className="flex items-start gap-3 rounded-2xl border border-destructive-outline bg-destructive-surface p-3.5 text-sm text-destructive-on-surface backdrop-blur-md">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <span className="font-semibold">Mindful AU is not an emergency service.</span> If you
            are in immediate danger or thinking of harming yourself, contact emergency services or
            go to the nearest hospital.
          </p>
        </div>

        {/* Document tabs */}
        <nav className="flex flex-wrap gap-2" aria-label="Legal documents">
          {LEGAL_DOCUMENT_TYPES.map((docType) => {
            const active = docType === type;
            return (
              <Link
                key={docType}
                to={`/legal/${slugFor(docType)}?role=${selectedRole}`}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-all duration-200 backdrop-blur-md",
                  active
                    ? "border-transparent bg-gradient-to-r from-[#f0746e] to-[#dc3d48] text-white shadow-[0_8px_22px_-8px_rgba(220,61,72,0.6)]"
                    : "border-border/70 bg-card/70 text-foreground hover:bg-muted dark:border-white/[0.14] dark:bg-[#231216]/55 dark:text-white/80 dark:hover:bg-white/[0.12] dark:hover:text-white"
                )}
              >
                <FileText className="h-3.5 w-3.5" />
                {LEGAL_DOCUMENT_LABELS[docType] ?? docType}
              </Link>
            );
          })}
        </nav>

        <AuthGlassCard className="max-w-4xl">
          {/* Role-tailored perspective switcher */}
          <div className="mb-6 rounded-2xl border border-border/60 bg-background/45 p-4 dark:border-white/[0.14] dark:bg-white/[0.04]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary dark:border-[#f28482]/35 dark:bg-[#d94854]/20 dark:text-[#f8a5a5]">
                  <RoleIcon className="h-4 w-4" strokeWidth={1.7} />
                </span>
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-foreground dark:text-white/90">
                  {roleProfile.highlightsTitle}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="View summary by role">
                {ROLE_CONSENT_KEYS.map((key) => {
                  const p = getRoleConsentProfile(key);
                  const isSelected = selectedRole === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => selectRole(key)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                        isSelected
                          ? "border-primary/40 bg-primary/15 text-primary dark:border-[#f28482]/50 dark:bg-[#d94854]/25 dark:text-[#ffd2cc]"
                          : "border-border/60 bg-transparent text-muted-foreground hover:text-foreground dark:border-white/[0.14] dark:text-white/65 dark:hover:text-white"
                      )}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground dark:text-white/75">
              {roleProfile.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5 leading-relaxed">
                  <span
                    aria-hidden
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary dark:bg-[#f28482]"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {isLoading && (
            <div className="flex items-center justify-center gap-3 py-16 text-muted-foreground dark:text-white/70">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Loading document…</span>
            </div>
          )}

          {!isLoading && error && (
            <div className="py-12 text-center">
              <AlertTriangle className="mx-auto mb-3 h-7 w-7 text-destructive-on-surface" />
              <p className="font-medium text-foreground dark:text-white">{error}</p>
              <p className="mt-1 text-sm text-muted-foreground dark:text-white/70">
                Please contact the Africa University Counselling Service for a copy.
              </p>
            </div>
          )}

          {!isLoading && !error && document && (
            <article>
              <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-border/60 pb-4 text-xs text-muted-foreground dark:border-white/[0.12] dark:text-white/70">
                <span className="pill-neutral inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 dark:border-white/15 dark:bg-white/[0.06] dark:text-white/80">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary dark:text-[#f6a5a0]" />
                  Version {document.version}
                </span>
                {document.effective_at && (
                  <span>
                    Effective{" "}
                    {new Date(document.effective_at).toLocaleDateString(undefined, {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </span>
                )}
              </div>
              <LegalMarkdown body={document.body ?? ""} />
            </article>
          )}
        </AuthGlassCard>
      </div>
    </AuthPageShell>
  );
};

export default LegalDocumentPage;
