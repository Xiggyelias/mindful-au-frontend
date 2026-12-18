# Using Mindful AU — for administrators

For whoever runs the service. Covers accounts, approvals, settings, backups,
analytics and the audit trail — and the boundary between administering the
service and seeing clinical content, which this system keeps deliberately
sharp.

## Contents

- [What an administrator can and cannot see](#what-an-administrator-can-and-cannot-see)
- [Signing in](#signing-in)
- [Your dashboard](#your-dashboard)
- [Approving staff](#approving-staff)
- [The institution allow-list](#the-institution-allow-list)
- [Students](#students)
- [Settings you must get right](#settings-you-must-get-right)
- [Backups](#backups)
- [Alerts](#alerts)
- [Analytics and reports](#analytics-and-reports)
- [Logs and the audit trail](#logs-and-the-audit-trail)
- [Wellness tips](#wellness-tips)
- [Legal documents](#legal-documents)
- [Routine duties](#routine-duties)
- [Problems](#problems)

## What an administrator can and cannot see

**You can:** manage accounts and roles, change system settings, read analytics
and aggregate reports, read the audit logs, manage the tip library, run and
verify backups, and send system notifications.

**You cannot:** read counselling messages, read counsellors' clinical notes, or
take part in a session.

That separation is deliberate and should not be worked around. If you need
clinical information for a legitimate purpose — a safeguarding process, a data
subject request — go through the counselling service rather than the database.
Administrative access is not clinical access.

## Signing in

**/admin/login** with email and password. Your role must be approved; the first
administrator is granted on the server during installation.

Idle sessions are signed out automatically **only when the `session_timeout`
setting is on**. See [Settings](#settings-you-must-get-right).

## Your dashboard

| | |
| --- | --- |
| **Dashboard** | Service overview |
| **Students** | Student accounts |
| **Counselors** | Staff accounts and the approval queue |
| **Analytics** | Service-level statistics |
| **AI Reports** | Generated reports |
| **Alerts** | Service-wide alert view |
| **Logs** | Activity and data-access logs |
| **Settings** | System settings and backups |

## Approving staff

A counsellor or peer counsellor who registers **cannot do anything until you
approve them**. They can sign in and see an empty application, which is the most
common support request you will get.

**Counselors** shows the queue. You can approve, reject, bulk-approve, or delete
an account that should not exist.

**Check before approving.** Approving a peer counsellor grants a student access
to other students' private conversations. Confirm with the counselling service
that the person has completed training.

**When someone leaves**, remove or unapprove their role — do not delete the
user. Deleting them orphans their clinical notes and destroys their audit trail.
Then revoke their signed-in devices.

## The institution allow-list

Only email addresses on the allow-list may hold a staff role. Add an address,
with the role it may hold, before that person registers; it saves a round trip.

This list is also what stops someone with a university address from registering
themselves as a counsellor.

## Students

Student accounts are created automatically on first Google sign-in, if the
domain matches. There is nothing to approve.

You can see accounts and service-level activity. You cannot read their
conversations.

## Settings you must get right

**Settings** holds runtime switches that take effect without a deployment. Four
of them matter more than the rest, and two default to off:

| Setting | Default | If left wrong |
| --- | --- | --- |
| **`auto_backup`** | **off** | **No backups are ever taken.** No verification, no restore drill. This is the single most consequential setting in the system |
| **`session_timeout`** | **off** | Idle sessions never expire, including on shared machines |
| `daily_reports` | off | No daily summary email |
| `panic_alerts` | off | Panic-button presses raise no alert |
| `crisis_hotline` | — | **Verify by dialling it.** This number is shown to students in distress |

Turn on `auto_backup` and `session_timeout` on day one and record that you did.

**Clear cache** after a settings change if something seems not to have taken.

## Backups

The backup panel lists each run with its size, checksum and verification state.

- A backup runs nightly at 02:00 and is verified at 02:30 — **only when
  `auto_backup` is on.**
- A restore drill runs on Sundays, restoring into a scratch database to prove
  the backup actually works.
- You can trigger **verify** and **drill** by hand.

**Three things to check regularly:**

1. There is a successful run from last night.
2. Its verification passed. A backup that exists but will not decrypt is not a
   backup.
3. Backups are copied **off this machine**. A backup stored only on the server
   it protects does not survive that server.

The backups are encrypted with the application key. **Keep that key somewhere
the backups are not** — someone holding both holds everything. Before any key
rotation, talk to whoever maintains the system: rotating it makes existing
backups unreadable.

## Alerts

The service-wide view of panic events, emergency requests and risk alerts.

You see that they happened and whether they were picked up. **Responding is
clinical work** — your role is to notice when something has not been
acknowledged and chase it, not to handle it yourself.

An alert sitting unacknowledged is the thing to escalate.

## Analytics and reports

Service-level figures: usage, sessions, appointments, wellbeing trends,
counsellor load. Exportable.

**Analytics is aggregate.** If a report would identify an individual student, or
reveal that a named person is in counselling, it is the wrong report. Be
especially careful with small cohorts, where "the three students in that faculty"
is as identifying as a name.

**AI Reports** generates narrative summaries. Review before circulating — AI
output can be confidently wrong, and a report on a counselling service carries
weight.

## Logs and the audit trail

**Logs** gives you:

- **Activity logs** — privileged actions: approvals, deletions, settings
  changes, identity reveals
- **Data access logs** — who opened which record, when, from where

This is the accountability backbone. It is how the university answers "who has
read my file", and it only works if someone looks at it and if it is retained.

**Review activity logs weekly.** Spot-check data access monthly for access
outside a caseload. The logs record everything and detect nothing by themselves.

**Before pruning either table for disk space**, agree the retention period with
the data protection contact. Trimming them to free disk destroys the ability to
investigate an incident, and that trade is almost never worth making.

## Wellness tips

You maintain the tip library shown to students and staff — add, edit, deactivate.
Tips are audience-targeted and not repeated to the same person on consecutive
days.

Keep them supportive and non-clinical. A tip is not advice and should not read
like it.

## Legal documents

Terms of Use, Privacy Notice, Informed Consent and the AI Processing Notice are
versioned, and users must accept the current version.

Publishing a new version is a maintenance task rather than a screen in the admin
interface — ask whoever maintains the system. Two things to know:

- If the change is material, every existing user is re-gated and must accept
  before continuing. That is correct, and you should expect support questions
  the day it happens.
- Old versions are never edited. What a user accepted must remain readable.

Several statements in those documents are only true once the university has done
something — appointed a data protection contact, confirmed retention periods,
verified the AI provider's contract. That checklist is in the handover pack.

## Routine duties

**Daily** — backup from last night succeeded and verified; nothing waiting in
the approval queue; no unacknowledged alerts.

**Weekly** — Sunday restore drill passed; review activity logs; check disk
space.

**Monthly** — remove roles for departed staff; spot-check data access logs;
confirm external service credentials are not expiring.

**Each term** — re-dial the crisis hotline number; confirm calls work from
off-campus; review whether the legal documents need updating.

## Problems

**A counsellor says the system is empty.** Their role is not approved.

**Someone cannot register as staff.** Their address is not on the allow-list.

**A student cannot sign in.** Their email domain, or their university Google
account itself.

**No backups are listed.** `auto_backup` is off.

**A backup failed verification.** Treat it as urgent — you may have no working
backup at all. Escalate to whoever maintains the system.

**A setting change did nothing.** Clear cache. If it still has no effect, it may
need a deployment-level change.

**Something is wrong with the panic button or the hotline number.** Escalate
immediately and tell the counselling service so they can cover it manually.
That is not a ticket to leave until tomorrow.
