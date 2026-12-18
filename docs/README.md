# Mindful AU — client documentation

Documentation for the React client of the Africa University counselling
platform. The API and all system, security and operational documentation live
in `mindful-au-backend/docs/` — start at its `README.md` for deployment,
configuration, operations, security and data protection.

## For the people using the system

| Guide | For |
| --- | --- |
| [USER-GUIDE-STUDENT.md](USER-GUIDE-STUDENT.md) | Students — signing in, chat, the meadow, appointments, calls, privacy, getting urgent help |
| [USER-GUIDE-PEER-COUNSELLOR.md](USER-GUIDE-PEER-COUNSELLOR.md) | Peer counsellors — scope, availability, inviting to the meadow, when and how to escalate |
| [USER-GUIDE-COUNSELLOR.md](USER-GUIDE-COUNSELLOR.md) | Counsellors — caseload, notes, appointments, calls, risk, peer supervision, referrals |
| [USER-GUIDE-ADMIN.md](USER-GUIDE-ADMIN.md) | Administrators — approvals, the settings that matter, backups, logs, analytics |

These are written to be handed to the people concerned, not read only by
developers. The peer counsellor and counsellor guides state where each role's
authority stops, which is the part most worth reading before first use.

## For developers

| Document | What it covers |
| --- | --- |
| [FRONTEND-GUIDE.md](FRONTEND-GUIDE.md) | Layout, routing and guards, auth in the client, real time, the spatial lounge invariants, the design system, verification, deployment |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Component diagrams: clients → API → data, call signalling, privacy boundaries, the ML pipeline |
| [AI-WELLNESS-CHAT.md](AI-WELLNESS-CHAT.md) | The AI assistant: provider cascade, crisis detection, prompts, schema |
| [CHAT_SCAN_REPORT.md](CHAT_SCAN_REPORT.md) | Chat architecture, end-to-end encryption, key files and hooks |
| [e2e-testing.md](e2e-testing.md) | Playwright suite and browser matrix |
| [../deploy/DOKPLOY.md](../deploy/DOKPLOY.md) | Deploying the client, and the build arguments it needs |

## Three things that catch everyone

1. **`VITE_*` values are baked in at build time.** Setting them as runtime
   environment variables does nothing. Pass them as Docker build arguments and
   confirm them in the built bundle.
2. **`npm run build` does not typecheck.** Run
   `npx tsc -p tsconfig.app.json --noEmit` separately, or a type error ships.
3. **Colour carries meaning here.** Neutral for structure, AU red for brand and
   interaction, the status hues only where they encode state. See
   [FRONTEND-GUIDE.md](FRONTEND-GUIDE.md#the-design-system) before restyling
   anything.
