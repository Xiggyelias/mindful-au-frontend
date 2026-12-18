# Frontend guide

The React client: how it is laid out, how it routes and authenticates, the
design system it must stay inside, and how to verify a change.

Backend documentation lives in `mindful-au-backend/docs/`.

## Contents

- [Stack](#stack)
- [Layout](#layout)
- [Routing and guards](#routing-and-guards)
- [Authentication in the client](#authentication-in-the-client)
- [Talking to the API](#talking-to-the-api)
- [Real time](#real-time)
- [Calls and the spatial lounge](#calls-and-the-spatial-lounge)
- [The design system](#the-design-system)
- [Environment variables](#environment-variables)
- [Verifying a change](#verifying-a-change)
- [Building and deploying](#building-and-deploying)
- [Rough edges](#rough-edges)

## Stack

React 18, Vite, TypeScript, Tailwind, shadcn/ui on Radix primitives. Routing is
`react-router-dom`, server state is TanStack Query, HTTP is Axios, forms are
`react-hook-form` with Zod, animation is Framer Motion, charts are Recharts,
toasts are Sonner, real-time audio is `livekit-client`, and real-time
presence/signalling is `@supabase/supabase-js`.

## Layout

```
src/
  App.tsx            the route table — read this first
  main.tsx           entry
  index.css          design tokens
  pages/
    student/ peer/ counselor/ admin/    one directory per role
    Index.tsx, LegalDocumentPage.tsx, OAuthCallback.tsx, NotFound.tsx
  components/
    ui/              shadcn primitives — generated, avoid editing
    student/ peer/ counselor/           role-specific
    chat/ call/ assessment/ legal/ notifications/ privacy/ pwa/ settings/ shared/
    ProtectedRoute.tsx, DashboardSidebar.tsx, DashboardHeader.tsx, Logo.tsx, ...
  config/            navigation items per role
  hooks/             useAuth, useChatSession, useLiveKit, useIncomingCalls, ...
  lib/               api.ts and ~40 focused modules
  integrations/      Supabase client
  services/          client-side service wrappers
  workers/           web workers (message decryption)
  types/
```

`src/config/*NavItems.ts` holds each role's sidebar. Adding a screen to the menu
means editing one of those files, not the sidebar component.

## Routing and guards

`src/App.tsx` is the whole route table, lazily loaded behind a `Suspense`
fallback.

| Public | |
| --- | --- |
| `/` | Landing page |
| `/student/login`, `/counselor/login`, `/peer/login`, `/admin/login` | Sign-in |
| `/counselor/register`, `/admin/register` | Registration (role still needs approval) |
| `/legal/:slug` | Legal documents, readable without signing in |
| `/oauth/callback` | Google return URL |

Everything else is wrapped in `ProtectedRoute` with the roles allowed:

| Area | Roles |
| --- | --- |
| `/student/*` | `student` |
| `/peer/*` | `peer_counselor` |
| `/counselor/*` | `counselor` (plus `peer_counselor` on `/counselor/messages`) |
| `/admin/*` | `admin` |
| `/student/spatial-lounge`, `/peer/spatial-lounge` | **both** `student` and `peer_counselor` |

The lounge routes are the one place two roles share a page: `PeerSpatialLounge.tsx`
serves both sides, branching on `isPeerCounselor`.

**`ProtectedRoute` is convenience, not security.** It decides what to render.
Every restriction it expresses must also be enforced by the API, because a route
guard is a few lines of JavaScript in the user's browser.

## Authentication in the client

`hooks/useAuth.tsx` holds the session. Students arrive via Google: the app sends
them to the backend's OAuth route, Google returns to `/oauth/callback`, and the
app exchanges a one-time ticket for a bearer token. Staff sign in with a
password and then pass 2FA.

Two API responses drive navigation rather than being shown as errors:

| Response | The app does |
| --- | --- |
| `403` + `code: two_factor_required` | Redirect to `/counselor/2fa` or `/peer/2fa` |
| `403` + `code: legal_consent_required` | Redirect to the consent gate |

Both are handled centrally in `src/lib/api.ts`. A component should never need to
know about them.

Declining consent signs the user out, on both the student and the staff side.
That is intended behaviour, not an error path.

## Talking to the API

**Every request goes through `src/lib/api.ts`.** It owns the base URL, the
bearer token, the interceptor above, and a typed wrapper per endpoint. Do not
call `axios` from a component — the interceptor is the only thing keeping the
consent and 2FA redirects consistent.

Server state goes through TanStack Query. Use it rather than `useEffect` +
`useState` for anything fetched.

## Real time

**Supabase Realtime** carries presence, typing indicators and call ringing — not
message content. The client uses the publishable key. See
`src/integrations/` and the `chatRealtimeEvents`, `incomingCallRealtime` and
`chatTypingCache` modules in `src/lib/`.

Messages themselves arrive over the API; realtime is what makes a conversation
feel live. When Supabase is down, chat still works on refresh — which is why a
realtime outage is easy to miss and worth monitoring.

## Calls and the spatial lounge

**Calls** are WebRTC, authorised by the backend, signalled over Supabase. STUN
alone is not enough on campus or mobile networks — `VITE_WEBRTC_TURN_*` must be
configured, and tested from a mobile network rather than from the office.

**The spatial lounge** (`src/pages/peer/PeerSpatialLounge.tsx`,
`src/components/peer/SpatialMeadow.tsx`) uses LiveKit as the primary transport
with direct WebRTC as a fallback, and Supabase presence plus broadcast for
positions. Every transport funnels through one `upsertRemoteParticipant`, so one
person can only ever occupy one avatar and one audio node.

Two invariants that are easy to break:

1. **Identity must be canonical.** Presence, broadcast moves and audio-node keys
   must all agree with `LiveKitService::loungeIdentity(userId, role)`. When they
   diverge, spatial attenuation stops working silently.
2. **A known partner is not a present one.** The token response tells the client
   who the session's partner is. Applying that profile when they *arrive* is
   correct; seeding it into `participants` on load is not — it draws an avatar
   for someone who never joined, flips the status pill, and hides the invite
   controls, which are gated on `participants.length === 0`. That bug has been
   fixed once; the comments in `connectSessionLounge` explain why, and are
   there to stop it coming back.

## The design system

Tokens are HSL custom properties in `src/index.css`, consumed as
`hsl(var(--token))` through Tailwind. Dark mode is `class`-based.

**Colour carries meaning, never decoration.**

| Purpose | Tokens |
| --- | --- |
| Structure | `background`, `card`, `muted`, `border`, `foreground`, `muted-foreground` |
| Brand and interaction | `primary` — AU red, `351 70% 38%` — and `primary-foreground`, `accent` |
| State | `success`, `warning`, `info`, `destructive`, each with `-surface`, `-on-surface`, `-outline`, plus `-foreground` |

Rules, applied in review:

- No hex literals, no `rgb()`, no raw Tailwind palette classes
  (`bg-blue-500`, `text-green-600`). Size utilities like `text-[10px]` are fine.
- A status hue only where it encodes state. Four stat cards tinted four
  different colours because they sit side by side is the fault this codebase has
  been swept for twice.
- No multi-hue decorative gradients.
- `src/components/peer/SpatialMeadow.tsx` is exempt illustration; so are the
  always-dark call-stage near-blacks.

There is **no `xs` breakpoint** — `sm` (640px) is the first step up. Check every
screen at 375px; students are on phones.

Handle loading, empty and error states explicitly. In a counselling app a silent
failure is worse than a visible one.

## Environment variables

`VITE_*` only, and **inlined at build time**. Setting them as runtime
environment variables does nothing — the bundle is already built. Pass them as
Docker build arguments; see [../deploy/DOKPLOY.md](../deploy/DOKPLOY.md) and
`mindful-au-backend/docs/CONFIGURATION.md`.

Locally, Vite reads: `.env.development.local` > `.env.local` >
`.env.development` > `.env`. A forgotten `.env.development.local` silently
overrides everything — check for one when the app calls the wrong API.

The values worth double-checking before go-live: `VITE_API_URL`, the
`VITE_CRISIS_HOTLINE_*` set (shown to students in distress), and the
`VITE_WEBRTC_TURN_*` set (without which calls fail off-campus). Debug flags
(`VITE_WEBRTC_DEBUG`, `VITE_CALL_SIGNAL_DEBUG`, `VITE_DEBUG_WEB_PUSH`) must be
off.

## Verifying a change

```bash
npm run lint
npx tsc -p tsconfig.app.json --noEmit
npm run build
```

**`npm run build` does not typecheck.** It is `vite build`, which transpiles and
discards types, so a type error builds cleanly and fails in front of a user. Run
the typecheck separately, every time.

`npm run verify` runs lint plus typecheck. `npm run check:prod` adds both audit
tools, the build and the backend suite. End-to-end tests are
`npm run test:e2e` (Playwright; builds first).

Expect one pre-existing error: `src/pages/peer/PeerSpatialLounge.tsx` has a
`TS2367` where TypeScript narrows `pc.signalingState` and does not model
`setLocalDescription({type: "rollback"})` changing it. The runtime logic is
correct — do not "fix" it by changing the WebRTC flow. There are also
pre-existing unused-import warnings; do not add more.

## Building and deploying

```bash
npm ci
npm run build        # → dist/
```

`dist/` is static. Serve it with `deploy/nginx/default.conf`, which includes the
SPA fallback — without one, every route but `/` 404s on refresh.

Confirm the build captured the right API URL rather than trusting the compose
file:

```bash
grep -o 'https://[a-z0-9.-]*/api' dist/assets/*.js | head
```

Any `VITE_*` change needs a rebuild, not a restart. Deploy the client and the
API together — a client built against a newer API calling a rolled-back one
fails in ways that look like data problems.

## Rough edges

- **`PeerSpatialLounge.tsx` is large** and serves both roles in two layouts. It
  is the file most in need of breaking up.
- **`CounselorMessages.tsx` is also large**, with colour-decision helpers that
  predate the token sweep.
- **`/counselor/ai-insights` exists but is not in the sidebar.** It is reachable
  by URL only.
- **`/chat-test` is a development page**, mounted only when
  `import.meta.env.DEV` is true, so it is absent from a production build. Keep
  that gate if the route is touched.
- **`index.html` carries a `canonical` link** that may not match the deployed
  hostname — check before go-live.
- Build logs (`frontend-dev.*.log`) and `test-results/` are committed in the
  working tree and are not deliverables.
