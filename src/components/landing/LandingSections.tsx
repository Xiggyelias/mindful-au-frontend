import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  HeartHandshake,
  MessageCircle,
  Phone,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const MeadowPreview = lazy(() => import("./MeadowPreview"));

/*
 * Everything stated here is a promise to someone deciding whether to ask for help. It is
 * taken from the student guide and the legal documents (backend resources/legal), so when
 * those change, this has to change with them.
 */

const WAYS: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: MessageCircle,
    title: "Talk to a professional counselor",
    body: "By chat, voice or video. Your messages are kept, so you can pick up where you left off.",
  },
  {
    icon: HeartHandshake,
    title: "Talk to a peer counselor",
    body: "A trained student who listens, supervised by professionals. You can ask for a professional counselor at any time.",
  },
  {
    icon: CalendarDays,
    title: "Book a time that suits you",
    body: "See open times, choose one and get a reminder before it starts.",
  },
  {
    icon: Sparkles,
    title: "Think it through with the AI assistant",
    body: "There at any hour if you want to find the words first. It is not a counselor, and you never have to use it.",
  },
];

const STEPS: { title: string; body: string }[] = [
  {
    title: "Sign in with your university Google account",
    body: "There is no new password to remember. The first time, you read what you are agreeing to, and you can say no.",
  },
  {
    title: "Choose who to talk to",
    body: "A professional or a peer, now or at a booked time. You also choose whether to share your name or stay anonymous.",
  },
  {
    title: "Start wherever you like",
    body: "Say as much or as little as you want. You can pause, stop or ask for someone else without giving a reason.",
  },
];

const AUDIENCE: { who: string; answer: string; detail: string }[] = [
  {
    who: "Your lecturers, faculty and family",
    answer: "No",
    detail: "Nothing is shared with them, and it is not part of your academic record.",
  },
  {
    who: "The counselor or peer supporting you",
    answer: "Yes",
    detail: "They see what you share so they can help. If you chose to be anonymous, they do not see your name.",
  },
  {
    who: "Supervising clinicians",
    answer: "For your care",
    detail: "They check the quality of support and are bound by the same confidentiality.",
  },
  {
    who: "Platform administrators",
    answer: "Only if needed",
    detail: "Only as far as running the service requires. Access to clinical content is logged.",
  },
];

const QUESTIONS: { q: string; a: ReactNode }[] = [
  {
    q: "Is my problem serious enough?",
    a: "Yes. You do not need a crisis or a diagnosis. Stress, sleep, exams, relationships, money or just not feeling like yourself are all good reasons to talk.",
  },
  {
    q: "Can I really stay anonymous?",
    a: "Yes, and you choose it for each conversation. Your counselor sees that someone needs support, but not who you are. The one limit is a serious risk to your life or someone else's, when the service may need to act.",
  },
  {
    q: "Will someone answer straight away?",
    a: "Not always. The service is not staffed around the clock, so a message may wait. If you cannot wait, call the helpline or go to the nearest hospital.",
  },
  {
    q: "What happens to what I write to the AI assistant?",
    a: (
      <>
        It may be sent to an outside AI service to produce a reply, after details that identify
        you are removed. The{" "}
        <Link to="/legal/ai" className="font-medium text-foreground underline underline-offset-4 dark:text-white">
          AI notice
        </Link>{" "}
        explains exactly how.
      </>
    ),
  },
  {
    q: "What if it does not feel right with my counselor?",
    a: "Ask for a different one. You do not have to explain, and it will not affect the care you get or your standing at the University.",
  },
];

const heading =
  "font-display text-[1.75rem] font-bold leading-[1.15] tracking-tight text-foreground [text-wrap:balance] dark:text-white sm:text-4xl";
const body = "text-[15px] leading-relaxed text-muted-foreground dark:text-white/75";
const glass =
  "rounded-2xl border border-border/60 bg-card/75 backdrop-blur-xl dark:border-white/[0.15] dark:bg-[#241317]/55 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_18px_42px_-24px_rgba(0,0,0,0.72)]";

export const primaryCta =
  "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#d9434f] to-[#b8283a] px-7 text-[15px] font-semibold text-white shadow-[0_10px_28px_-10px_rgba(220,61,72,0.7)] transition-[transform,filter] duration-200 hover:-translate-y-px hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f28482] focus-visible:ring-offset-2 focus-visible:ring-offset-background";
export const secondaryCta =
  "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-border bg-card/70 px-6 text-[15px] font-medium text-foreground backdrop-blur-md transition-colors hover:bg-card dark:border-white/25 dark:bg-white/[0.08] dark:text-white dark:hover:bg-white/[0.14] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** Loads the meadow only when it is about to be seen, so the first screen stays light. */
const LazyMeadow = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      setNear(true);
      return;
    }
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNear(true);
          seen.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  return (
    <div ref={ref} className="relative aspect-[1000/650] w-full overflow-hidden bg-muted dark:bg-[#0d1f29]">
      {near && (
        <Suspense fallback={null}>
          <MeadowPreview />
        </Suspense>
      )}
    </div>
  );
};

interface LandingSectionsProps {
  crisisTel: string;
  crisisLinkText: string;
  crisisAriaLabel: string;
}

export const LandingSections = ({ crisisTel, crisisLinkText, crisisAriaLabel }: LandingSectionsProps) => (
  <div className="relative mt-14 sm:mt-16">
    {/* Settles the ribbons behind longer reading, without cutting them off. */}
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-background/70 to-background/85 [--tw-gradient-via-position:16%] dark:via-[#0e0508]/65 dark:to-[#0e0508]/80"
    />

    <div className="relative px-4 pb-20 sm:px-6 sm:pb-24">
      <div className="mx-auto max-w-6xl space-y-20 sm:space-y-28">
        {/* What help there is */}
        <section id="support" aria-labelledby="support-title" className="scroll-mt-28">
          <div className="max-w-2xl">
            <h2 id="support-title" className={heading}>
              Support in the way that suits you
            </h2>
            <p className={cn(body, "mt-3")}>
              Some days you want an expert. Some days you want someone your own age who gets it.
              Both are here, and you can change your mind.
            </p>
          </div>

          <div className="mt-9 grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
            <ul className="divide-y divide-border/70 border-y border-border/70 dark:divide-white/[0.14] dark:border-white/[0.14] lg:col-span-6">
              {WAYS.map(({ icon: Icon, title, body: text }) => (
                <li key={title} className="flex gap-4 py-5">
                  <Icon
                    className="mt-0.5 h-5 w-5 shrink-0 text-primary dark:text-[#f8a5a5]"
                    strokeWidth={1.8}
                    aria-hidden
                  />
                  <div>
                    <h3 className="font-display text-lg font-semibold leading-snug text-foreground dark:text-white">
                      {title}
                    </h3>
                    <p className={cn(body, "mt-1")}>{text}</p>
                  </div>
                </li>
              ))}
            </ul>

            <figure className={cn(glass, "overflow-hidden lg:col-span-6")}>
              <LazyMeadow />
              <figcaption className="p-5 sm:p-6">
                <h3 className="font-display text-lg font-semibold leading-snug text-foreground dark:text-white">
                  The Heart-to-Heart Meadow
                </h3>
                <p className={cn(body, "mt-1")}>
                  A quiet garden where you and your peer counselor talk by voice. Walk closer and you
                  hear each other more clearly. You are always invited first, and &ldquo;not
                  now&rdquo; is a fine answer.
                </p>
              </figcaption>
            </figure>
          </div>
        </section>

        {/* What happens next */}
        <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-28">
          <h2 id="how-title" className={heading}>
            What happens when you reach out
          </h2>
          <ol className="mt-9 grid gap-8 md:grid-cols-3 md:gap-10">
            {STEPS.map((step, i) => (
              <li key={step.title} className="border-t-2 border-primary/60 pt-5 dark:border-[#f28482]/60">
                <span className="font-display text-3xl font-bold leading-none text-primary dark:text-[#f8a5a5]" aria-hidden>
                  {i + 1}
                </span>
                <h3 className="mt-3 font-display text-lg font-semibold leading-snug text-foreground dark:text-white">
                  {step.title}
                </h3>
                <p className={cn(body, "mt-1.5")}>{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Who can see it */}
        <section id="privacy" aria-labelledby="privacy-title" className="scroll-mt-28">
          <div className="max-w-2xl">
            <h2 id="privacy-title" className={heading}>
              Who can see what you share?
            </h2>
            <p className={cn(body, "mt-3")}>It is the first thing most people want to know, so here it is plainly.</p>
          </div>

          <div className={cn(glass, "mt-8 overflow-hidden")}>
            <dl className="divide-y divide-border/70 dark:divide-white/[0.12]">
              {AUDIENCE.map((row) => (
                <div
                  key={row.who}
                  className="grid gap-x-8 gap-y-1 px-5 py-4 sm:px-7 md:grid-cols-[minmax(0,15rem)_8.5rem_minmax(0,1fr)] md:items-baseline md:py-5"
                >
                  <dt className="text-[15px] font-semibold text-foreground dark:text-white">{row.who}</dt>
                  <dd className="font-display text-lg font-semibold text-primary dark:text-[#f8a5a5]">{row.answer}</dd>
                  <dd className={body}>{row.detail}</dd>
                </div>
              ))}
            </dl>
            <div className="border-t border-border/70 bg-primary/[0.06] px-5 py-5 dark:border-white/[0.12] dark:bg-[#a62d3c]/20 sm:px-7">
              <p className="text-[15px] leading-relaxed text-foreground dark:text-white/90">
                <strong className="font-semibold">There are limits.</strong> If someone&rsquo;s life or
                safety is at serious risk, someone vulnerable is being harmed, or a court orders it,
                the service may have to tell others. It shares the minimum, and tells you unless that
                would add to the risk.
              </p>
              <p className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium">
                <Link to="/legal/privacy" className="text-foreground underline underline-offset-4 dark:text-white">
                  Read the Privacy Notice
                </Link>
                <Link to="/legal/consent" className="text-foreground underline underline-offset-4 dark:text-white">
                  Read what you consent to
                </Link>
              </p>
            </div>
          </div>
        </section>

        {/* Common worries */}
        <section id="questions" aria-labelledby="questions-title" className="scroll-mt-28">
          <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-4">
              <h2 id="questions-title" className={heading}>
                Before you decide
              </h2>
              <p className={cn(body, "mt-3")}>Questions students often sit with before asking for help.</p>
            </div>
            <div className="divide-y divide-border/70 border-y border-border/70 dark:divide-white/[0.14] dark:border-white/[0.14] lg:col-span-8">
              {QUESTIONS.map(({ q, a }, i) => (
                <details key={q} className="group" open={i === 0}>
                  <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 rounded-md py-4 text-base font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 dark:text-white [&::-webkit-details-marker]:hidden">
                    {q}
                    <ChevronDown
                      className="h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180 dark:text-white/70"
                      aria-hidden
                    />
                  </summary>
                  <p className={cn(body, "max-w-[62ch] pb-5")}>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* One last, easy way in */}
        <section aria-labelledby="start-title" className={cn(glass, "px-6 py-12 text-center sm:px-10 sm:py-14")}>
          <h2 id="start-title" className={heading}>
            You don&rsquo;t have to have the right words
          </h2>
          <p className={cn(body, "mx-auto mt-3 max-w-lg")}>
            &ldquo;I&rsquo;m not okay and I don&rsquo;t know why&rdquo; is a perfectly good first message.
          </p>
          <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Link to="/student/login" className={primaryCta}>
              Talk to someone
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <a href={crisisTel} aria-label={crisisAriaLabel} className={secondaryCta}>
              <Phone className="h-4 w-4" aria-hidden />
              Urgent? {crisisLinkText}
            </a>
          </div>
        </section>
      </div>
    </div>
  </div>
);
