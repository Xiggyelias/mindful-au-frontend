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
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/Logo";
import { BackgroundEffects } from "@/components/BackgroundEffects";
import { LegalMarkdown } from "@/components/legal/LegalMarkdown";
import { useAuth } from "@/hooks/useAuth";
import { api, getApiErrorMessage } from "@/lib/api";
import { toast } from "sonner";
import {
  LEGAL_DOCUMENT_LABELS,
  type LegalAgeAttestation,
  type LegalDocument,
} from "@/types/legal";

/**
 * Blocking consent screen for a signed-in user with outstanding agreements.
 *
 * This is the path for people who were already using the platform before these documents
 * existed, and for anyone whose agreement predates a material change. It is deliberately a
 * full screen rather than a dismissible dialog: there is no way past it except reading each
 * document and agreeing, or declining. The server enforces the same rule, so this is the
 * honest presentation of a real block rather than a cosmetic one.
 *
 * Declining is a first-class answer, not an afterthought. Consent that cannot be refused is
 * not consent, so refusing is offered as plainly as agreeing: it is recorded against the exact
 * versions shown and the user is signed out of every device.
 */
export const LegalConsentGate = () => {
  const { legalConsent, refreshLegalConsent, refreshUser, signOut, user } = useAuth();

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

  // Fetch the full bodies: the consent status endpoint returns metadata only.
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
            return { ...full, reason: meta?.reason, previously_accepted_version: meta?.previously_accepted_version };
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

  // `[].every()` is true on purpose. A user who has accepted every document but never
  // answered the age question is still gated, and the age answer alone has to be able to
  // clear it — requiring at least one document here left that user on a screen whose only
  // button could never be enabled.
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

  /**
   * The user says no.
   *
   * The refusal is recorded before the sign-out, but a failure to record it must not trap
   * them on this screen: if the call fails we still sign them out. Being unable to leave
   * because the server is down would be the worse outcome by far.
   */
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
      // Last: signing out unmounts this screen, so nothing should set state after it.
      await signOut();
    }
  };

  const activeDoc = documents.find((d) => d.type === openDoc) ?? null;

  // Reading view for a single document.
  if (activeDoc) {
    return (
      <div className="relative min-h-screen bg-background">
        <BackgroundEffects />
        <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-4xl flex-col px-4 py-6 sm:px-6">
          <header className="mb-5 flex items-center justify-between gap-3">
            <Logo size="md" />
            <Button variant="ghost" className="gap-2" onClick={() => setOpenDoc(null)}>
              <ArrowLeft className="h-4 w-4" />
              Back to agreements
            </Button>
          </header>

          <Card variant="glass" className="flex-1">
            <CardContent className="p-5 sm:p-7">
              <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-border/60 pb-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border/60 px-2.5 py-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  Version {activeDoc.version}
                </span>
                {activeDoc.reason === "version_changed" && (
                  <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-amber-600 dark:text-amber-400">
                    Updated since you last agreed
                    {activeDoc.previously_accepted_version
                      ? ` (you accepted ${activeDoc.previously_accepted_version})`
                      : ""}
                  </span>
                )}
              </div>

              <LegalMarkdown body={activeDoc.body ?? ""} />

              <div className="mt-7 flex flex-col gap-3 border-t border-border/60 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                  <Checkbox
                    checked={Boolean(agreed[activeDoc.type])}
                    onCheckedChange={(checked) => {
                      setAgreed((prev) => ({ ...prev, [activeDoc.type]: checked === true }));
                      setReadDocs((prev) => ({ ...prev, [activeDoc.type]: true }));
                    }}
                    className="mt-0.5"
                  />
                  <span className="text-foreground">
                    I have read and I agree to the {activeDoc.title}.
                  </span>
                </label>
                <Button
                  onClick={() => {
                    setReadDocs((prev) => ({ ...prev, [activeDoc.type]: true }));
                    setOpenDoc(null);
                  }}
                  className="gap-2"
                >
                  Done
                  <Check className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-background">
      <BackgroundEffects />

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 py-6 sm:px-6">
        <header className="mb-6 flex items-center justify-between gap-3">
          <Logo size="md" />
          <Button variant="ghost" size="sm" className="gap-2" onClick={() => void signOut()}>
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
        </header>

        <Card variant="glass" className="flex-1">
          <CardContent className="p-5 sm:p-7">
            <div className="mb-6">
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Before you continue
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {pendingTypes.length > 0 && legalConsent.pending_documents.every((d) => d.reason === "version_changed")
                  ? "We have updated the agreements that cover your use of Mindful AU. Please read the new versions and confirm you agree."
                  : "Please read and agree to the following before using Mindful AU. You can open each one in full, and they stay available to you at any time."}
              </p>
            </div>

            <div className="mb-6 flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
              <p className="text-foreground/90">
                <span className="font-semibold">Mindful AU is not an emergency service.</span> If
                you are in immediate danger or thinking of harming yourself, contact emergency
                services or go to the nearest hospital right away.
              </p>
            </div>

            {isLoading && (
              <div className="flex items-center justify-center gap-3 py-12 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Loading the agreements…</span>
              </div>
            )}

            {!isLoading && loadError && (
              <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
                <p className="font-medium text-foreground">{loadError}</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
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
                      className="rounded-xl border border-border/60 bg-card/40 p-4 transition-colors hover:border-primary/40"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <FileText className="h-4 w-4 shrink-0 text-primary" />
                            <h2 className="font-semibold text-foreground">
                              {doc.title || LEGAL_DOCUMENT_LABELS[doc.type] || doc.type}
                            </h2>
                            <span className="rounded-full border border-border/60 px-2 py-0.5 text-[10px] text-muted-foreground">
                              v{doc.version}
                            </span>
                            {doc.reason === "version_changed" && (
                              <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-600 dark:text-amber-400">
                                Updated
                              </span>
                            )}
                          </div>
                          {doc.summary && (
                            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                              {doc.summary}
                            </p>
                          )}
                        </div>
                        <Button
                          variant={readDocs[doc.type] ? "outline" : "secondary"}
                          size="sm"
                          onClick={() => setOpenDoc(doc.type)}
                        >
                          {readDocs[doc.type] ? "Read again" : "Read in full"}
                        </Button>
                      </div>

                      <label className="mt-3.5 flex cursor-pointer items-start gap-2.5 border-t border-border/50 pt-3.5 text-sm">
                        <Checkbox
                          checked={Boolean(agreed[doc.type])}
                          onCheckedChange={(checked) =>
                            setAgreed((prev) => ({ ...prev, [doc.type]: checked === true }))
                          }
                          className="mt-0.5"
                        />
                        <span className="text-foreground">
                          I have read and I agree to the{" "}
                          <span className="font-medium">{doc.title}</span>.
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>

                {needsAge && (
                  <fieldset className="mt-5 rounded-xl border border-border/60 bg-card/40 p-4">
                    <legend className="px-1 text-sm font-semibold text-foreground">
                      Your age
                    </legend>
                    <p className="mb-3 text-sm text-muted-foreground">
                      If you are under 18, a parent or legal guardian must have agreed to your
                      use of this service.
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
                        <span className="text-foreground">I am 18 years of age or older.</span>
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
                        <span className="text-foreground">
                          I am under 18, and my parent or legal guardian has agreed to my use of
                          this service.
                        </span>
                      </label>
                    </div>

                    {ageAttestation === "minor_with_guardian_consent" && (
                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="guardianName">Parent or guardian name</Label>
                          <Input
                            id="guardianName"
                            value={guardianName}
                            onChange={(e) => setGuardianName(e.target.value)}
                            placeholder="Full name"
                            autoComplete="off"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="guardianEmail">Parent or guardian email</Label>
                          <Input
                            id="guardianEmail"
                            type="email"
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

                <div className="mt-6 border-t border-border/60 pt-5">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Signed in as {user?.email}. Your decision — either way — is recorded with
                    the version, the date and your device, as described in the{" "}
                    <Link to="/legal/privacy" className="underline underline-offset-2">
                      Privacy Notice
                    </Link>
                    . Agreeing is your choice: if you do not agree you cannot use Mindful AU,
                    and you will be signed out. Nothing is deleted, and you may sign in again
                    at any time.
                  </p>

                  <div className="mt-4 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
                    <Button
                      variant="ghost"
                      onClick={() => setDeclineOpen(true)}
                      disabled={isSubmitting || isDeclining}
                      className="gap-2 text-muted-foreground hover:text-destructive"
                    >
                      <XCircle className="h-4 w-4" />
                      I do not agree
                    </Button>
                    <Button
                      onClick={() => void handleSubmit()}
                      disabled={!canSubmit}
                      className="gap-2 sm:min-w-44"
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
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Sign out without agreeing?</AlertDialogTitle>
                      <AlertDialogDescription asChild>
                        <div className="space-y-2.5 text-sm">
                          <p>
                            Mindful AU cannot provide counselling, peer support or messaging
                            without your agreement, so you will be signed out of this and any
                            other device.
                          </p>
                          <p>
                            Your account and any existing records stay as they are. If you want
                            your personal information erased, that is a separate request — the{" "}
                            <Link to="/legal/privacy" className="underline underline-offset-2">
                              Privacy Notice
                            </Link>{" "}
                            explains how to make one.
                          </p>
                          <p className="font-medium text-foreground">
                            If you are in crisis right now, please contact emergency services or
                            go to the nearest hospital — you do not need an account for that.
                          </p>
                        </div>
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel disabled={isDeclining}>
                        Back to the agreements
                      </AlertDialogCancel>
                      <AlertDialogAction
                        onClick={(event) => {
                          // Keep the dialog mounted while the refusal is recorded.
                          event.preventDefault();
                          void handleDecline();
                        }}
                        disabled={isDeclining}
                        className="gap-2 bg-destructive text-destructive-foreground hover:bg-destructive/90"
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
                  <p className="mt-2.5 text-right text-xs text-muted-foreground">
                    Tick every agreement above to continue.
                  </p>
                )}
                {allAgreed && !ageReady && (
                  <p className="mt-2.5 text-right text-xs text-muted-foreground">
                    Please confirm your age to continue.
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default LegalConsentGate;
