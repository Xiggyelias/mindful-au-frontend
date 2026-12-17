import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, FileText, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Logo } from "@/components/Logo";
import { BackgroundEffects } from "@/components/BackgroundEffects";
import { LegalMarkdown } from "@/components/legal/LegalMarkdown";
import { api, getApiErrorMessage } from "@/lib/api";
import {
  LEGAL_DOCUMENT_LABELS,
  LEGAL_DOCUMENT_TYPES,
  LEGAL_SLUG_TO_TYPE,
  type LegalDocument,
} from "@/types/legal";

/**
 * Public, unauthenticated view of a legal document.
 *
 * These have to be readable before anyone signs up — a consent screen that is the first and
 * only place the terms appear is not meaningful consent.
 */
export const LegalDocumentPage = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [document, setDocument] = useState<LegalDocument | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const type = useMemo(() => LEGAL_SLUG_TO_TYPE[slug ?? ""] ?? slug ?? "terms", [slug]);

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

  return (
    <div className="relative min-h-screen bg-background">
      <BackgroundEffects />

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-4xl flex-col px-4 py-6 sm:px-6 lg:px-8">
        <header className="mb-6 flex items-center justify-between gap-3">
          <Link to="/" aria-label="Mindful AU home">
            <Logo size="md" />
          </Link>
          <Button variant="ghost" className="gap-2" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
        </header>

        {/* Crisis signposting sits above the document, not buried in clause 3. */}
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <p className="text-foreground/90">
            <span className="font-semibold">Mindful AU is not an emergency service.</span> If you
            are in immediate danger or thinking of harming yourself, contact emergency services
            or go to the nearest hospital.
          </p>
        </div>

        <nav className="mb-5 flex flex-wrap gap-2" aria-label="Legal documents">
          {LEGAL_DOCUMENT_TYPES.map((docType) => (
            <Button
              key={docType}
              asChild
              size="sm"
              variant={docType === type ? "default" : "outline"}
              className="gap-1.5 text-xs"
            >
              <Link to={`/legal/${slugFor(docType)}`}>
                <FileText className="h-3.5 w-3.5" />
                {LEGAL_DOCUMENT_LABELS[docType] ?? docType}
              </Link>
            </Button>
          ))}
        </nav>

        <Card variant="glass" className="flex-1">
          <CardContent className="p-5 sm:p-7">
            {isLoading && (
              <div className="flex items-center justify-center gap-3 py-16 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Loading document…</span>
              </div>
            )}

            {!isLoading && error && (
              <div className="py-12 text-center">
                <AlertTriangle className="mx-auto mb-3 h-7 w-7 text-destructive" />
                <p className="font-medium text-foreground">{error}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Please contact the Africa University Counselling Service for a copy.
                </p>
              </div>
            )}

            {!isLoading && !error && document && (
              <article>
                <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-border/60 pb-4 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border/60 px-2.5 py-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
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
          </CardContent>
        </Card>

        <footer className="py-6 text-center text-xs text-muted-foreground">
          Africa University Counselling Service · Mindful AU
        </footer>
      </div>
    </div>
  );
};

export default LegalDocumentPage;
