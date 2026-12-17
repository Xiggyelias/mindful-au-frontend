import { Link, useNavigate } from "react-router-dom";
import { GraduationCap, Stethoscope, Shield, Users, Phone, Lock } from "lucide-react";
import { PortalCard } from "@/components/PortalCard";
import { BackgroundEffects } from "@/components/BackgroundEffects";
import { ParticleField } from "@/components/ParticleField";
import { AuroraRibbons } from "@/components/AuroraRibbons";
import { LandingNav } from "@/components/LandingNav";
import { resolveCrisisHotlineTelHref, resolveInstitutionName } from "@/lib/runtimeConfig";

const INSTITUTION_NAME = resolveInstitutionName();

/** Institutional default when `VITE_CRISIS_HOTLINE_*` is not set (Africa University / campus short code). */
const DEFAULT_CRISIS_TEL_HREF = "tel:393";
const DEFAULT_CRISIS_HEADLINE = "Youth Advocates Helpline";
const DEFAULT_CRISIS_LINK_CTA = "Call 393";

const Index = () => {
  const navigate = useNavigate();
  const crisisTel = resolveCrisisHotlineTelHref() ?? DEFAULT_CRISIS_TEL_HREF;

  const nameEnv = String(import.meta.env.VITE_CRISIS_HOTLINE_NAME ?? "").trim();
  const labelLegacy = String(import.meta.env.VITE_CRISIS_HOTLINE_LABEL ?? "").trim();
  const crisisHeadline =
    nameEnv ||
    (labelLegacy.includes(":")
      ? labelLegacy.split(":")[0]?.trim() || DEFAULT_CRISIS_HEADLINE
      : labelLegacy || DEFAULT_CRISIS_HEADLINE);

  const ctaEnv = String(import.meta.env.VITE_CRISIS_HOTLINE_CTA ?? "").trim();
  const crisisLinkText =
    ctaEnv ||
    (labelLegacy.includes(":") ? labelLegacy.split(":").slice(1).join(":").trim() : "") ||
    DEFAULT_CRISIS_LINK_CTA;

  const crisisTelPlain = crisisTel.replace(/^tel:/i, "").replace(/\s+/g, "");
  const crisisAriaLabel = `${crisisHeadline}, ${crisisLinkText} (${crisisTelPlain})`;

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-background">
      <BackgroundEffects />
      {/* The ribbons are fixed rather than scrolled with the page: they are the room the
          content sits in, not an element of it. */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <AuroraRibbons />
        {/* A scrim between the ribbons and the content. The aurora is deliberately bright,
            and a bright band passing under a paragraph is a contrast failure, not a mood —
            this keeps the middle of the page, where all the text lives, dark enough to
            read against while leaving the edges lit. */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 62% 48% at 50% 44%, hsl(var(--background) / 0.78) 0%, hsl(var(--background) / 0.45) 52%, hsl(var(--background) / 0.08) 82%, transparent 100%)",
          }}
        />
      </div>

      <div className="relative z-10 min-h-[100dvh] flex flex-col">
        <LandingNav
          crisisTel={crisisTel}
          crisisLinkText={crisisLinkText}
          crisisAriaLabel={crisisAriaLabel}
          onSignIn={() => navigate("/student/login")}
        />

        {/* Main Content */}
        {/* max-w-4xl split four ways gave each card about 200px, which is what forced
            every title onto three lines and clipped every description mid-word. The page
            is wider now and the cards stack 1 / 2 / 4 so they are never squeezed. */}
        <main className="flex-1 flex items-center justify-center px-4 py-10 sm:px-6">
          <div className="w-full max-w-6xl">
            {/* Hero */}
            <div className="relative text-center">
              {/* The motes sit behind the headline only, not the whole page: drifting
                  specks under a grid of buttons makes the buttons feel unstable. */}
              <ParticleField className="absolute left-1/2 top-1/2 h-[340px] w-full max-w-3xl -translate-x-1/2 -translate-y-1/2 opacity-70" />

              <div className="relative">
                <span className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/60 px-3.5 py-1.5 text-xs font-medium text-muted-foreground opacity-0 animate-fade-in backdrop-blur-sm">
                  <Lock className="h-3 w-3" aria-hidden />
                  Confidential · {INSTITUTION_NAME}
                </span>

                <h1 className="mt-7 font-display text-4xl font-bold leading-[1.04] tracking-tight text-foreground opacity-0 animate-slide-up sm:text-5xl lg:text-[4.25rem]">
                  Counseling{" "}
                  <span className="text-gradient-hero">Management System</span>
                </h1>

                <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground opacity-0 animate-slide-up stagger-1 sm:text-lg">
                  Your mental health matters. Access confidential support, professional
                  counseling, and wellness resources with secure institutional sign-in.
                </p>
              </div>
            </div>

            {/* Portal Selection */}
            <div id="portals" className="mt-16 scroll-mt-24">
              <h2 className="sr-only">Choose your portal</h2>
              <div className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <PortalCard
                  title="Student & Staff Portal"
                  description="Students and staff can sign in with institutional accounts to access support tools."
                  icon={GraduationCap}
                  color="red"
                  onClick={() => navigate("/student/login")}
                  delay={100}
                />
                <PortalCard
                  title="Counselor Portal"
                  description="Manage appointments, communicate with students, and access counselor tools."
                  icon={Stethoscope}
                  color="blue"
                  onClick={() => navigate("/counselor/login")}
                  delay={180}
                />
                <PortalCard
                  title="Peer Counselor Portal"
                  description="Peer supporters can sign in to handle assigned conversations and escalations."
                  icon={Users}
                  color="blue"
                  onClick={() => navigate("/peer/login")}
                  delay={260}
                />
                <PortalCard
                  title="Admin Portal"
                  description="System administration, analytics, user management, and oversight tools."
                  icon={Shield}
                  color="purple"
                  onClick={() => navigate("/admin/login")}
                  delay={340}
                />
              </div>
            </div>

            {/* Emergency.
                This was four lines of loose centred text under the cards, which is where
                the least important thing on a page usually goes. Someone in crisis should
                be able to find it at a glance, so it is a contained panel with the number
                as a real target. It stays calm on purpose: a red alarm panel on a landing
                page is read as decoration within a week, and this one has to still carry
                weight on the day it matters. */}
            <div id="support" className="mx-auto mt-14 max-w-4xl scroll-mt-24 opacity-0 animate-fade-in stagger-4">
              <div className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card/60 p-5 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:p-6">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                    <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                    In case of emergency
                  </p>
                  <p className="mt-1.5 font-display text-xl font-bold text-foreground">{crisisHeadline}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    Life-threatening emergencies: use your national emergency number or seek
                    immediate in-person help.
                  </p>
                </div>
                <a
                  href={crisisTel}
                  aria-label={crisisAriaLabel}
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-6 text-base font-semibold text-primary-foreground shadow-[0_0_28px_-8px_hsl(var(--primary)/0.9)] transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <Phone className="h-4 w-4 shrink-0" aria-hidden />
                  <span>{crisisLinkText}</span>
                </a>
              </div>
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="p-6 text-center">
          {/* Legal documents are reachable from the landing page, before sign-up — a consent
              screen is not the only place the terms should appear. */}
          <nav
            id="resources"
            className="mb-3 flex scroll-mt-28 flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs"
            aria-label="Legal"
          >
            {[
              { to: "/legal/terms", label: "Terms of Use" },
              { to: "/legal/privacy", label: "Privacy Notice" },
              { to: "/legal/consent", label: "Informed Consent" },
              { to: "/legal/ai", label: "AI & Automated Processing" },
            ].map((item, index) => (
              <span key={item.to} className="flex items-center gap-3">
                {index > 0 && <span aria-hidden className="text-muted-foreground/40">·</span>}
                <Link
                  to={item.to}
                  className="text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
                >
                  {item.label}
                </Link>
              </span>
            ))}
          </nav>
          <p className="text-sm text-muted-foreground">
            © {new Date().getFullYear()} {INSTITUTION_NAME}. All rights reserved.
          </p>
          <p className="mx-auto mt-2 max-w-xl text-xs text-muted-foreground/80">
            Mindful AU is not an emergency service and is not monitored around the clock. In an
            emergency, contact emergency services or go to the nearest hospital.
          </p>
        </footer>
      </div>
    </div>
  );
};

export default Index;
