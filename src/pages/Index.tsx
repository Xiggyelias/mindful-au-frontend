import { Link, useNavigate } from "react-router-dom";
import { GraduationCap, Stethoscope, Shield, Users, Phone, Lock, Siren } from "lucide-react";
import { PortalCard } from "@/components/PortalCard";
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
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-background dark:bg-[#0e0508]">
      {/* Rich deep burgundy-obsidian room backdrop (matches the reference without square grid noise) */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute inset-0 hidden dark:block" style={{
          background:
            "radial-gradient(ellipse 68% 58% at 86% 18%, rgba(102, 22, 38, 0.72) 0%, rgba(56, 12, 22, 0.28) 45%, transparent 76%), radial-gradient(ellipse 58% 50% at 14% 72%, rgba(88, 22, 36, 0.56) 0%, transparent 72%), linear-gradient(155deg, #0d0508 0%, #15070c 52%, #1d0910 100%)",
        }} />

        {/* Flowing luminous silk ribbons matching the reference image & video motion */}
        <AuroraRibbons />

        {/* Light atmospheric scrim behind the headline ONLY so the waves shine straight
            through the translucent glass portal cards and emergency panel. */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 54% 28% at 50% 28%, hsl(var(--background) / 0.52) 0%, hsl(var(--background) / 0.16) 58%, transparent 100%)",
          }}
        />

        {/* Subtle grain keeps dark burgundy gradients silky without color banding */}
        <div
          className="absolute inset-0 opacity-[0.025]"
          style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
          }}
        />
      </div>

      <div className="relative z-10 flex min-h-[100dvh] flex-col">
        <LandingNav
          crisisTel={crisisTel}
          crisisLinkText={crisisLinkText}
          crisisAriaLabel={crisisAriaLabel}
          onSignIn={() => navigate("/student/login")}
        />

        <main className="flex flex-1 items-center justify-center px-4 py-4 sm:px-6 lg:py-5">
          <div className="w-full max-w-6xl">
            {/* Hero */}
            <div className="relative text-center">
              <ParticleField className="absolute left-1/2 top-1/2 h-[260px] w-full max-w-3xl -translate-x-1/2 -translate-y-1/2 opacity-60" />

              <div className="relative">
                <span className="landing-badge-breathe inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/[0.06] px-3.5 py-1 text-xs font-medium text-primary opacity-0 animate-fade-in backdrop-blur-md dark:border-[#f28482]/40 dark:bg-[#a62d3c]/25 dark:text-white/95 dark:shadow-[0_0_24px_-6px_rgba(236,92,102,0.6)]">
                  <Lock className="h-3 w-3 opacity-85" aria-hidden />
                  Confidential · {INSTITUTION_NAME}
                </span>

                <h1 className="mt-4 font-display text-3xl font-bold leading-[1.06] tracking-tight text-foreground opacity-0 animate-slide-up dark:text-white sm:text-5xl lg:text-[3.5rem]">
                  Counseling{" "}
                  <span className="text-gradient-hero landing-hero-sheen">
                    Management System
                  </span>
                </h1>

                <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground opacity-0 animate-slide-up stagger-1 dark:text-white/75 sm:text-[15px]">
                  Your mental health matters. Access confidential support, professional
                  counseling, and wellness resources with secure institutional sign-in.
                </p>
              </div>
            </div>

            {/* Portal Selection */}
            <div id="portals" className="mt-7 scroll-mt-24 sm:mt-8">
              <h2 className="sr-only">Choose your portal</h2>
              <div className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <PortalCard
                  title="Student & Staff Portal"
                  description="Students and staff can sign in with institutional accounts to access support tools."
                  icon={GraduationCap}
                  color="red"
                  onClick={() => navigate("/student/login")}
                  delay={80}
                />
                <PortalCard
                  title="Counselor Portal"
                  description="Manage appointments, communicate with students, and access counselor tools."
                  icon={Stethoscope}
                  color="blue"
                  onClick={() => navigate("/counselor/login")}
                  delay={150}
                />
                <PortalCard
                  title="Peer Counselor Portal"
                  description="Peer supporters can sign in to handle assigned conversations and escalations."
                  icon={Users}
                  color="blue"
                  onClick={() => navigate("/peer/login")}
                  delay={220}
                />
                <PortalCard
                  title="Admin Portal"
                  description="System administration, analytics, user management, and oversight tools."
                  icon={Shield}
                  color="purple"
                  onClick={() => navigate("/admin/login")}
                  delay={290}
                />
              </div>
            </div>

            {/* Compact Centered Emergency Helpline Capsule */}
            <div id="support" className="mx-auto mt-6 max-w-[680px] scroll-mt-24 opacity-0 animate-fade-in stagger-4 sm:mt-7">
              <div className="flex flex-col gap-3 rounded-2xl border border-border/55 bg-card/85 px-5 py-3 shadow-[0_10px_28px_-20px_rgba(120,24,42,0.18)] backdrop-blur-xl dark:border-white/[0.15] dark:bg-[#241317]/45 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_18px_42px_-24px_rgba(0,0,0,0.72)] sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:px-6">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-primary dark:text-[#f28482]">
                    <Siren className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    In case of emergency
                  </p>
                  <p className="mt-0.5 font-display text-base font-semibold leading-snug text-foreground dark:text-white sm:text-lg">
                    {crisisHeadline}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground dark:text-white/65">
                    Life-threatening emergencies: use your national emergency number or seek
                    immediate in-person help.
                  </p>
                </div>
                <a
                  href={crisisTel}
                  aria-label={crisisAriaLabel}
                  className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#c93748] via-[#b82d3f] to-[#9b1b30] px-5 text-sm font-semibold text-white shadow-[0_6px_18px_-6px_rgba(155,27,48,0.45)] transition-[transform,filter,box-shadow] duration-200 hover:-translate-y-px hover:brightness-110 dark:from-[#f0746e] dark:via-[#ea565c] dark:to-[#dc3d48] dark:shadow-[0_8px_24px_-8px_rgba(220,61,72,0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span>{crisisLinkText}</span>
                </a>
              </div>
            </div>
          </div>
        </main>

        {/* Compact Footer */}
        <footer className="px-4 pb-3 pt-1 text-center">
          <nav
            id="resources"
            className="mb-1.5 flex scroll-mt-28 flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs"
            aria-label="Legal"
          >
            {[
              { to: "/legal/terms", label: "Terms of Use" },
              { to: "/legal/privacy", label: "Privacy Notice" },
              { to: "/legal/consent", label: "Informed Consent" },
              { to: "/legal/ai", label: "AI & Automated Processing" },
            ].map((item, index) => (
              <span key={item.to} className="flex items-center gap-3">
                {index > 0 && (
                  <span aria-hidden className="text-muted-foreground/40 dark:text-white/30">
                    ·
                  </span>
                )}
                <Link
                  to={item.to}
                  className="text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline dark:text-white/65 dark:hover:text-white"
                >
                  {item.label}
                </Link>
              </span>
            ))}
          </nav>
          <p className="text-xs text-muted-foreground dark:text-white/65">
            © {new Date().getFullYear()} {INSTITUTION_NAME}. All rights reserved.
          </p>
          <p className="mx-auto mt-1 max-w-xl text-[11px] text-muted-foreground/80 dark:text-white/45">
            Mindful AU is not an emergency service and is not monitored around the clock. In an
            emergency, contact emergency services or go to the nearest hospital.
          </p>
        </footer>
      </div>
    </div>
  );
};

export default Index;
