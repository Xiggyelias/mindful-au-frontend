import { Link, useNavigate } from "react-router-dom";
import { GraduationCap, Stethoscope, Shield, Users, Phone, Lock } from "lucide-react";
import { Logo } from "@/components/Logo";
import { PortalCard } from "@/components/PortalCard";
import { BackgroundEffects } from "@/components/BackgroundEffects";
import { ParticleField } from "@/components/ParticleField";
import { ThemeToggle } from "@/components/ThemeToggle";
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
    <div className="min-h-[100dvh] bg-background relative">
      <BackgroundEffects />

      <div className="relative z-10 min-h-[100dvh] flex flex-col">
        {/* Header */}
        <header className="p-6 lg:p-8 flex items-center justify-between">
          <Logo size="md" />
          <ThemeToggle />
        </header>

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

                <h1 className="mt-6 font-display text-4xl font-bold leading-[1.05] tracking-tight text-foreground opacity-0 animate-slide-up sm:text-5xl lg:text-6xl">
                  Counseling{" "}
                  <span className="text-gradient">Management System</span>
                </h1>

                <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground opacity-0 animate-slide-up stagger-1 sm:text-lg">
                  Your mental health matters. Access confidential support, professional
                  counseling, and wellness resources with secure institutional sign-in.
                </p>
              </div>
            </div>

            {/* Portal Selection */}
            <div className="mt-14">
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
            <div className="mx-auto mt-14 max-w-2xl opacity-0 animate-fade-in stagger-4">
              <div className="rounded-2xl border border-border/70 bg-card/40 p-5 text-center backdrop-blur-sm sm:p-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  In case of emergency
                </p>
                <p className="mt-2 text-base font-semibold text-foreground">{crisisHeadline}</p>
                <a
                  href={crisisTel}
                  aria-label={crisisAriaLabel}
                  className="mt-3 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/[0.06] px-5 py-2.5 text-base font-semibold text-primary transition-colors hover:border-primary/50 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <Phone className="h-4 w-4 shrink-0" aria-hidden />
                  <span>{crisisLinkText}</span>
                </a>
                <p className="mx-auto mt-3 max-w-md text-xs leading-relaxed text-muted-foreground">
                  Life-threatening emergencies: use your national emergency number or seek
                  immediate in-person help.
                </p>
              </div>
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="p-6 text-center">
          {/* Legal documents are reachable from the landing page, before sign-up — a consent
              screen is not the only place the terms should appear. */}
          <nav
            className="mb-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs"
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
