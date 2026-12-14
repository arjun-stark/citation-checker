# Citation Checker for Protective Order Filings

A staff-facing citation checker built by Team 8 (AI for Impact, Fall 2026) for the Indiana Office of Judicial
Administration. It reads a court filing, finds every case, statute and court-rule citation, and looks each one up.
Exact matches are verified automatically; everything else goes to a person. The tool reports "found", never
"correct", and it never rejects a filing.

**Live prototype:** https://citation-checker-demo.vercel.app
**Source code:** https://github.com/arjun-stark/citation-checker
**Test logins:** shown on the sign-in page of the live prototype, and listed in the team's submission document.
They are not stored in this repository.

## How it is built

| Part | Where it lives |
|---|---|
| Code | This GitHub repository (public) |
| Data (users, filings, audit trail) | A separate **private** GitHub repository. Every record is a file under `data/`, encrypted before it leaves the app, and every change is a commit |
| Hosting | Vercel, connected to this repository: every push to `main` deploys automatically |
| Secrets (encryption keys, tokens, demo passwords) | Vercel environment variables only. Nothing secret is in this repository |

Next.js 15 (App Router, server actions), TypeScript, no client-side data access.

## What it does

- **Separate staff and administrator portals.** Five failed attempts lock an account for 15 minutes; sessions end
  after 60 minutes idle or 8 hours in total.
- **Check a filing:** paste up to 400,000 characters (about 130 pages). Citations are extracted and looked up, and
  the text gets a sanity check (does it read like a court filing, and like the document type selected).
- **Review:** highlighted filing text, a card for each flagged citation with research links (CourtListener,
  Westlaw, Lexis+, Indiana Code), a staff decision per flag, and a final determination
  ("no citation issues" or "refer to magistrate under T.R. 11.1").
- **Admin:** pilot metrics (planted fakes caught or missed, false flags, review time per tester), the full audit
  trail with filters, CSV export and an integrity check, user management, and a security page.

### Citation results

| Result | Meaning |
|---|---|
| Verified — exact match | Found in a legal source with a matching citation, case name and year |
| Not found | The source has no case at this citation (flagged; free databases are incomplete) |
| Case name mismatch | The citation exists but belongs to a differently named case |
| Year mismatch | The case exists, but the year given is off by more than one |
| Not checked | No source could be searched (outside the offline index, or live lookup unavailable) |

Sources, in order: a small offline index (`lib/reference.ts`), then CourtListener's citation-lookup API in one
batch per filing. Statutes and court rules are checked against the offline lists only.

## Security

- Filing content is encrypted with AES-256-GCM. Each record gets its own key (HKDF-SHA256) and the record id is
  bound in as additional authenticated data. Every stored value, in any backend, is encrypted the same way.
- Passwords are hashed with scrypt and a per-user salt.
- Sessions are HMAC-signed tokens in an HttpOnly, Secure, SameSite cookie, so any server instance can verify them.
  Account status is re-checked on every request.
- The audit trail is append-only and hash-chained with HMAC-SHA256; editing, deleting or reordering any entry
  breaks verification.
- Pages are sent with CSP, HSTS, frame-ancestors none and no-store headers.

## Environment variables

Set these in Vercel (Project → Settings → Environment Variables). Never commit them.

| Variable | Purpose |
|---|---|
| `DATA_ENCRYPTION_KEY` | Master key for record encryption (random, 32+ characters) |
| `SESSION_SECRET` | Signs session cookies |
| `AUDIT_HMAC_KEY` | Signs the audit chain |
| `GITHUB_TOKEN` | Fine-grained token with **Contents: read and write** on the private data repository only |
| `GITHUB_REPO` | The private data repository, as `owner/name` |
| `GITHUB_BRANCH` | Optional, defaults to `main` |
| `COURTLISTENER_API_TOKEN` | Optional. Turns on live case lookups (free account at courtlistener.com) |
| `SEED_ADMIN_PASSWORD` / `SEED_STAFF_PASSWORD` | Passwords given to the demo accounts when the data store is first seeded |
| `SHOW_DEMO_LOGINS` | `true` to print the demo logins on the sign-in page (class demo only) |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | Optional alternative storage: Upstash Redis |

Changing a key after data exists makes the old data unreadable. Rotate keys by re-encrypting, not by replacing.

## Run locally

```
npm install
npm run build && npm start
```

Without GitHub or Redis settings, data stays in server memory (fine on one machine, not on Vercel). Without the
seed password variables, random demo passwords are generated and printed to the console.

## Test data

All parties, case numbers and non-indexed citations in the seeded test filings (`lib/seed.ts`) are fictional. Each
test filing carries an answer key (its planted fake citations) so the pilot can measure what the tool catches.
Entries in the offline index should be checked against official sources before use outside the demo.
