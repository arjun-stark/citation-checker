# 6. Client handoff

For the Indiana Office of Judicial Administration and the Office of Court Technology.

## What you receive

| Item | Where |
|---|---|
| Working prototype | https://citation-checker-demo.vercel.app |
| Code (public) | This GitHub repository |
| Data (private, encrypted) | A separate private GitHub repository; to be transferred to the court |
| Hosting | Vercel project `citation-checker-demo`; deploys automatically from `main` |
| Evaluation test set and harness | `eval/` (run with `npm run eval`) |
| Documentation | `docs/` (evaluation, sources and rules, limitations, decision log, implementation, this handoff) |
| Demo script | Team submission |

## Accounts and roles

| Role | Can do |
|---|---|
| Staff (Clerk, Law Clerk, Protection Order Specialist, Magistrate) | Check filings, review flags, record decisions and determinations |
| Administrator (admin portal) | Everything above plus pilot metrics, audit trail and CSV export, integrity check, add/disable/unlock users, security status |

Test logins for reviewers are in the team's submission document and on the sign-in page while
`SHOW_DEMO_LOGINS=true`. Before real testers use the tool, create one account per person and disable the demo
accounts (admin → Users).

## Taking ownership: checklist

1. **Transfer the repositories.** GitHub → repository Settings → Transfer, for both the code and the data
   repository, to a court GitHub organization.
2. **Transfer the Vercel project** to a court Vercel team (Project Settings → Transfer), or import the code
   repository into a new Vercel project.
3. **Create a new GitHub token** for the data repository: fine-grained, *Contents: read and write* on the data
   repository only, with an expiry date. Set `GITHUB_TOKEN` and `GITHUB_REPO` in Vercel.
4. **Create a CourtListener account** (courtlistener.com → profile → API token) and set
   `COURTLISTENER_API_TOKEN`.
5. **Generate new keys** (`DATA_ENCRYPTION_KEY`, `SESSION_SECRET`, `AUDIT_HMAC_KEY`): 32+ random characters each.
   New keys can't read old data, so start with an empty data repository (the app seeds itself on first use).
6. **Set** `SEED_ADMIN_PASSWORD` and `SEED_STAFF_PASSWORD`, sign in as admin, create real accounts, then
   disable the demo accounts.
7. **Turn off** `SHOW_DEMO_LOGINS` and **revoke** Team 8's tokens and access.

All settings are listed in the README under "Environment variables". Settings take effect on the next deploy.

## Day-to-day operation

| Task | How |
|---|---|
| Is it up? | `GET /api/health` returns storage status, the audit entry count, whether the audit chain is intact, and live-lookup progress. No record contents |
| Deploy a change | Push or merge to `main`; Vercel builds and deploys. Pull requests get preview deployments |
| Check accuracy after a change | `npm run eval` (offline) or with `COURTLISTENER_API_TOKEN` set (live). Compare with `docs/1-evaluation.md` |
| Add a case, statute or rule to the offline index | Edit `lib/reference.ts`; verify against the official source first |
| See who looked at a filing | The filing's own audit trail, or admin → Audit, filtered by filing or person; CSV export for records |
| Prove the audit trail is intact | admin → Audit → Verify integrity |
| Someone is locked out | admin → Users → Unlock (5 failed attempts lock an account for 15 minutes) |
| CourtListener rate limit | Results become "Not checked" and are re-checked automatically about a minute later |

## Keys and data: do not

- Do not change `DATA_ENCRYPTION_KEY` or `AUDIT_HMAC_KEY` on a running system: existing data becomes unreadable
  and the audit chain stops verifying. Rotate by exporting, re-keying and re-importing.
- Do not put any key, token or password in the code repository. It is public.
- Do not make the data repository public. Its contents are encrypted, but file names and commit times show
  activity.

## Contacts

Team 8, AI for Impact (Northeastern University, Fall 2026): Chaitanya Agarwal, Namrata Anil Chavan, Nathanael
Soesetio, Ngoc Vo, Seungwon Woo, Arjun Seth.
