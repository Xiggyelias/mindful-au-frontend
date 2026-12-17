import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  FileText,
  Loader2,
  LogOut,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AuthGlassCard,
  AuthPageShell,
  authCtaClass,
  authIconTileClass,
  authInputClass,
  authLabelClass,
  authLinkClass,
  authSecondaryBtnClass,
} from "@/components/auth/AuthPageShell";
import { LegalMarkdown } from "@/components/legal/LegalMarkdown";
import { useAuth } from "@/hooks/useAuth";
import { api, getApiErrorMessage } from "@/lib/api";
import { getRoleConsentProfile } from "@/lib/legalRoleContent";
import { toast } from "sonner";
import {
  LEGAL_DOCUMENT_LABELS,
  type LegalAgeAttestation,
  type LegalDocument,
} from "@/types/legal";

export const LegalConsentGate = () => {
  const { legalConsent, refreshLegalConsent, refreshUser, role, signOut, user } = useAuth();
  const profile = useMemo(() => getRoleConsentProfile(role), [role]);
  const RoleIcon = profile.icon;

  const [documents, setDocuments] = useState<LegalDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [agreed, setAgreed] = useState<Record<string, boolean>>({});
  const [isDeclining, setIsDeclining] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [openDoc, setOpenDoc] = useState<string | null>(null);
  const [readDocs, setReadDocs] = useState<Record<string, boolean>>({});

  const needsAge = legalConsent.age_attestation_required;
  const [ageAttestation, setAgeAttestation] = useState<LegalAgeAttestation | null>(null);
  const [guardianName, setGuardianName] = useState("");
  const [guardianEmail, setGuardianEmail] = useState("");

  const pendingTypes = useMemo(
    () => legalConsent.pending_documents.map((d) => d.type),
    [legalConsent.pending_documents]
  );

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const bodies = await Promise.all(
          pendingTypes.map(async (type) => {
            const meta = legalConsent.pending_documents.find((d) => d.type === type);
            const full = await api.getLegalDocument(type);
            return {
              ...full,
              reason: meta?.reason,
              previously_accepted_version: meta?.previously_accepted_version,
            };
          })
        );
        if (!cancelled) setDocuments(bodies);
      } catch (err: unknown) {
        if (!cancelled) {
          setLoadError(getApiErrorMessage(err, "The agreements could not be loaded."));
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    if (pendingTypes.length > 0) {
      void load();
    } else {
      setDocuments([]);
      setIsLoading(false);
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingTypes.join("|")]);

  const allAgreed = documents.every((d) => agreed[d.type]);
  const hasSomethingToSubmit = documents.length > 0 || needsAge;
  const ageReady =
    !needsAge ||
    ageAttestation === "adult" ||
    (ageAttestation === "minor_with_guardian_consent" &&
      guardianName.trim().length > 1 &&
      /^\S+@\S+\.\S+$/.test(guardianEmail.trim()));
  const canSubmit = hasSomethingToSubmit && allAgreed && ageReady && !isSubmitting;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setIsSubmitting(true);
    try {
      await api.submitLegalConsent({
        documents: documents.map((d) => ({ type: d.type, version: d.version })),
        ...(needsAge && ageAttestation ? { age_attestation: ageAttestation } : {}),
        ...(needsAge && ageAttestation === "minor_with_guardian_consent"
          ? { guardian_name: guardianName.trim(), guardian_email: guardianEmail.trim() }
          : {}),
      });

      const next = await refreshLegalConsent();
      if (next.required) {
        toast.error("Some agreements are still outstanding.");
      } else {
        toast.success("Thank you — your agreement has been recorded.");
        await refreshUser();
      }
    } catch (err: unknown) {
      const status = Number((err as { response?: { status?: unknown } })?.response?.status);
      if (status === 409) {
        toast.error("These documents were updated while this page was open. Reloading them.");
        await refreshLegalConsent();
      } else {
        toast.error(getApiErrorMessage(err, "Your agreement could not be recorded."));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDecline = async () => {
    if (isDeclining) return;
    setIsDeclining(true);
    try {
      await api.declineLegalConsent(pendingTypes);
    } catch {
      /* Recorded server-side where possible; never block the exit on it. */
    } finally {
      setDeclineOpen(false);
      setIsDeclining(false);
      toast("You have not agreed, so you have been signed out.", {
        description: "You can sign in again at any time if you change your mind.",
      });
      await signOut();
    }
  };

  const signOutButton = (
    <button
      type="button"
      onClick={() => void signOut()}
      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-border/70 bg-background/50 px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-muted dark:border-white/20 dark:bg-white/[0.08] dark:text-white/90 dark:hover:bg-white/[0.14] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
    >
      <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>Sign out</span>
    </button>
  );

  const activeDoc = documents.find((d) => d.type === openDoc) ?? null;

  if (activeDoc) {
    return (
      <AuthPageShell
        badgeText={profile.badgeText}
        headerMaxWidthClass="max-w-4xl"
        headerAction={
          <button
            type="button"
            onClick={() => setOpenDoc(null)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-border/70 bg-background/50 px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-muted dark:border-white/20 dark:bg-white/[0.08] dark:text-white/90 dark:hover:bg-white/[0.14] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>Back to agreements</span>
          </button>
        }
      >
        <AuthGlassCard className="max-w-4xl">
          <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-border/60 pb-4 text-xs dark:border-white/[0.12]">
            <span className="pill-neutral inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 dark:border-white/15 dark:bg-white/[0.06] dark:text-white/80">
              <ShieldCheck className="h-3.5 w-3.5 text-primary dark:text-[#f6a5a0]" />
              Version {activeDoc.version}
            </span>
            <span className="pill-brand inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 dark:border-[#f28482]/35 dark:bg-[#d94854]/20 dark:text-[#ffd2cc]">
              {profile.label} View
            </span>
            {activeDoc.reason === "version_changed" && (
              <span className="pill-warning rounded-full px-2.5 py-1">
                Updated since you last agreed
                {activeDoc.previously_accepted_version
                  ? ` (you accepted ${activeDoc.previously_accepted_version})`
                  : ""}
              </span>
            )}
          </div>

          <LegalMarkdown body={activeDoc.body ?? ""} />

          <div className="mt-7 flex flex-col gap-3 border-t border-border/60 pt-5 dark:border-white/[0.12] sm:flex-row sm:items-center sm:justify-between">
            <label className="flex cursor-pointer items-start gap-2.5 text-sm">
              <Checkbox
                checked={Boolean(agreed[activeDoc.type])}
                onCheckedChange={(checked) => {
                  setAgreed((prev) => ({ ...prev, [activeDoc.type]: checked === true }));
                  setReadDocs((prev) => ({ ...prev, [activeDoc.type]: true }));
                }}
                className="mt-0.5"
              />
              <span className="text-foreground dark:text-white/90">
                I have read and I agree to the {activeDoc.title}.
              </span>
            </label>
            <Button
              onClick={() => {
                setReadDocs((prev) => ({ ...prev, [activeDoc.type]: true }));
                setOpenDoc(null);
              }}
              className={`${authCtaClass} gap-2 sm:w-auto sm:min-w-32`}
            >
              Done
              <Check className="h-4 w-4" />
            </Button>
          </div>
        </AuthGlassCard>
      </AuthPageShell>
    );
  }

  const allUpdated =
    pendingTypes.length > 0 &&
    legalConsent.pending_documents.every((d) => d.reason === "version_changed");

  return (
    <AuthPageShell
      badgeText={profile.badgeText}
      headerMaxWidthClass="max-w-3xl"
      headerAction={signOutButton}
    >
      <AuthGlassCard className="max-w-3xl">
        <div className="mb-6 text-center">
          <div className={authIconTileClass}>
            <RoleIcon className="h-6 w-6" strokeWidth={1.7} />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground dark:text-white sm:text-3xl">
            {profile.title}
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground dark:text-white/70">
            {allUpdated ? profile.updatedIntro : profile.firstTimeIntro}
          </p>
        </div>

        {/* Role-specific summary callout */}
        <div className="mb-5 rounded-2xl border border-border/60 bg-background/45 p-4 dark:border-white/[0.14] dark:bg-white/[0.04]">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary dark:text-[#f6a5a0]">
            {profile.highlightsTitle}
          </p>
          <ul className="mt-2.5 space-y-2 text-sm text-muted-foreground dark:text-white/75">
            {profile.highlights.map((item) => (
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

        {/* Crisis notice */}
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-destructive-outline bg-destructive-surface p-3.5 text-sm text-destructive-on-surface">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <span className="font-semibold">Mindful AU is not an emergency service.</span> If you
            are in immediate danger or thinking of harming yourself, contact emergency services or
            go to the nearest hospital right away.
          </p>
        </div>

        {isLoading && (
          <div className="flex items-center justify-center gap-3 py-12 text-muted-foreground dark:text-white/70">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Loading your agreements…</span>
          </div>
        )}

        {!isLoading && loadError && (
          <div className="rounded-2xl border border-destructive-outline bg-destructive-surface p-4 text-sm text-destructive-on-surface">
            <p className="font-medium">{loadError}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3 rounded-full"
              onClick={() => void refreshLegalConsent()}
            >
              Try again
            </Button>
          </div>
        )}

        {!isLoading && !loadError && (
          <>
            <ul className="space-y-3">
              {documents.map((doc) => (
                <li
                  key={doc.type}
                  className="rounded-2xl border border-border/60 bg-background/45 p-4 transition-colors hover:border-primary/40 dark:border-white/[0.14] dark:bg-white/[0.04] dark:hover:border-[#f28482]/45"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-primary dark:text-[#f6a5a0]" />
                        <h2 className="font-semibold text-foreground dark:text-white">
                          {doc.title || LEGAL_DOCUMENT_LABELS[doc.type] || doc.type}
                        </h2>
                        <span className="pill-neutral rounded-full px-2 py-0.5 text-[10px] dark:border-white/15 dark:bg-white/[0.06] dark:text-white/75">
                          v{doc.version}
                        </span>
                        {doc.reason === "version_changed" && (
                          <span className="pill-warning rounded-full px-2 py-0.5 text-[10px]">
                            Updated
                          </span>
                        )}
                      </div>
                      {doc.summary && (
                        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground dark:text-white/70">
                          {doc.summary}
                        </p>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setOpenDoc(doc.type)}
                      className="rounded-full border border-border/70 bg-background/60 px-3.5 text-xs font-medium text-foreground hover:bg-muted dark:border-white/20 dark:bg-white/[0.08] dark:text-white/90 dark:hover:bg-white/[0.14]"
                    >
                      {readDocs[doc.type] ? "Read again" : "Read in full"}
                    </Button>
                  </div>

                  <label className="mt-3.5 flex cursor-pointer items-start gap-2.5 border-t border-border/50 pt-3.5 text-sm dark:border-white/[0.08]">
                    <Checkbox
                      checked={Boolean(agreed[doc.type])}
                      onCheckedChange={(checked) =>
                        setAgreed((prev) => ({ ...prev, [doc.type]: checked === true }))
                      }
                      className="mt-0.5"
                    />
                    <span className="text-foreground dark:text-white/90">
                      I have read and I agree to the{" "}
                      <span className="font-medium">{doc.title}</span>.
                    </span>
                  </label>
                </li>
              ))}
            </ul>

            {needsAge && (
              <fieldset className="mt-5 rounded-2xl border border-border/60 bg-background/45 p-4 dark:border-white/[0.14] dark:bg-white/[0.04]">
                <legend className="px-1 text-sm font-semibold text-foreground dark:text-white">
                  {profile.ageHeading}
                </legend>
                <p className="mb-3 text-sm text-muted-foreground dark:text-white/70">
                  {profile.ageDescription}
                </p>
                <div className="space-y-2.5">
                  <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                    <Checkbox
                      checked={ageAttestation === "adult"}
                      onCheckedChange={(checked) =>
                        setAgeAttestation(checked === true ? "adult" : null)
                      }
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
                        setAgeAttestation(
                          checked === true ? "minor_with_guardian_consent" : null
                        )
                      }
                      className="mt-0.5"
                    />
                    <span className="text-foreground dark:text-white/90">
                      I am under 18, and my parent or legal guardian has agreed to my use of this
                      service.
                    </span>
                  </label>
                </div>

                {ageAttestation === "minor_with_guardian_consent" && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="guardianName" className={authLabelClass}>
                        Parent or guardian name
                      </Label>
                      <Input
                        id="guardianName"
                        className={authInputClass}
                        value={guardianName}
                        onChange={(e) => setGuardianName(e.target.value)}
                        placeholder="Full name"
                        autoComplete="off"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="guardianEmail" className={authLabelClass}>
                        Parent or guardian email
                      </Label>
                      <Input
                        id="guardianEmail"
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
              </fieldset>
            )}

            <div className="mt-6 border-t border-border/60 pt-5 dark:border-white/[0.12]">
              <p className="text-xs leading-relaxed text-muted-foreground dark:text-white/65">
                Signed in as{" "}
                <span className="font-medium text-foreground dark:text-white/90">
                  {user?.email}
                </span>
                . Your decision — either way — is recorded with the version, date, and device, as
                described in the{" "}
                <Link to={`/legal/privacy?role=${profile.key}`} className={authLinkClass}>
                  Privacy Notice
                </Link>
                . Agreeing is your choice: if you do not agree you cannot use Mindful AU, and you
                will be signed out. Nothing is deleted, and you may sign in again at any time.
              </p>

              <div className="mt-4 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
                <Button
                  variant="ghost"
                  onClick={() => setDeclineOpen(true)}
                  disabled={isSubmitting || isDeclining}
                  className={`${authSecondaryBtnClass} gap-2 hover:border-destructive-outline hover:bg-destructive-surface hover:text-destructive-on-surface sm:w-auto sm:px-5`}
                >
                  <XCircle className="h-4 w-4" />
                  I do not agree
                </Button>
                <Button
                  onClick={() => void handleSubmit()}
                  disabled={!canSubmit}
                  className={`${authCtaClass} gap-2 sm:w-auto sm:min-w-48`}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Recording…
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      Agree and continue
                    </>
                  )}
                </Button>
              </div>
            </div>

            <AlertDialog open={declineOpen} onOpenChange={setDeclineOpen}>
              <AlertDialogContent className="border-border bg-card text-foreground">
                <AlertDialogHeader>
                  <AlertDialogTitle className="font-display">
                    Sign out without agreeing?
                  </AlertDialogTitle>
                  <AlertDialogDescription asChild>
                    <div className="space-y-2.5 text-sm text-muted-foreground">
                      <p>{profile.declineLead}</p>
                      <p>
                        Your account and any existing records stay as they are. If you want your
                        personal information erased, that is a separate request — the{" "}
                        <Link
                          to={`/legal/privacy?role=${profile.key}`}
                          className="font-medium text-primary underline underline-offset-2"
                        >
                          Privacy Notice
                        </Link>{" "}
                        explains how to make one.
                      </p>
                      <p className="font-medium text-foreground">
                        If you are in crisis right now, please contact emergency services or go to
                        the nearest hospital — you do not need an account for that.
                      </p>
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={isDeclining} className="rounded-full">
                    Back to the agreements
                  </AlertDialogCancel>
                  <AlertDialogAction
                    onClick={(event) => {
                      event.preventDefault();
                      void handleDecline();
                    }}
                    disabled={isDeclining}
                    className="gap-2 rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    {isDeclining ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Signing out…
                      </>
                    ) : (
                      <>
                        <LogOut className="h-4 w-4" />
                        I do not agree, sign me out
                      </>
                    )}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            {!allAgreed && documents.length > 0 && (
              <p className="mt-2.5 text-right text-xs text-muted-foreground dark:text-white/60">
                Tick every agreement above to continue.
              </p>
            )}
            {allAgreed && !ageReady && (
              <p className="mt-2.5 text-right text-xs text-muted-foreground dark:text-white/60">
                Please confirm your age to continue.
              </p>
            )}
          </>
        )}
      </AuthGlassCard>
    </AuthPageShell>
  );
};

export default LegalConsentGate;
