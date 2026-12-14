# 4. Decision log

Research and scoping decisions come from the team's term work. Build decisions were made while building the
prototype, December 2026.

## Problem and scope

| Date | Decision | Why |
|---|---|---|
| *[team: date]* | Moved from emergency shelter to AI-drafted court filings | Shelter is outside the court's control; Bob Rath named quality checks on AI-drafted filings as the court's problem |
| *[team: date]* | Narrowed to protective order cases | Narrower docket with clear state forms, and petitioners' safety is at stake; family law is the fallback |
| *[team: date]* | Count verifiable bad citations instead of detecting AI use | AI-detection tools are unvalidated on legal text; a missing case can be checked |
| Oct. 9, 2026 | Flag what can't be found; never suggest which case to use instead | Bob Rath: flagging is acceptable, recommending a case is legal advice. Janelle O'Malley's test: "should" signals advice |
| *[team: date]* | Pilot on motions and appellate briefs, not petitions | Petitions use state forms; every fabricated citation we found was in a motion or brief |

## Build

| Date | Decision | Why | Alternatives considered |
|---|---|---|---|
| Dec. 1 | Rule-based extraction and exact-match lookup; no AI model | Predictable, explainable results; fits the AI Governance Committee's toolkit; nothing to hallucinate | An LLM to read citations (rejected: it can invent matches) |
| Dec. 1 | Staff-facing only; the tool never rejects a filing | Filers see nothing new; Trial Rule 11.1 decisions stay with the court | Filer-facing checker (out of scope; risk of legal advice) |
| Dec. 1 | Separate staff and administrator portals; account lockout; session timeouts | Court security expectations | Single login page |
| Dec. 1 | Encrypt every filing at rest (AES-256-GCM, a key per record) | Filings can contain sensitive personal information | Rely on the host's disk encryption only |
| Dec. 1 | Hash-chained audit trail of every sign-in, view and decision | The court asked to see which staff member reviewed each filing, and to trust that the log hasn't been edited | Plain log table (can be edited silently) |
| Dec. 2 | Store data outside the server | Vercel runs several server copies; data kept in memory was lost between them (the "Check a filing" bug) | — |
| Dec. 2 | Use a private GitHub repository as the database | Free, no new vendor terms to accept, every change is a commit (a second audit record), data stays encrypted | Upstash Redis (declined: required accepting new terms); a hosted SQL database (more setup and cost) |
| Dec. 3 | Stateless signed sessions | Any server copy can verify a session without shared storage | Server-side session table |
| Dec. 4 | Separate "Not checked" from "Not found" | Bob Rath's feedback: "not found" when nothing was searched is misleading | One combined "flagged" status |
| Dec. 4 | Live CourtListener lookups, one batch request per filing | Free, covers Indiana appellate decisions, one call per filing stays within rate limits | Westlaw/Lexis APIs (paid licenses); scraping public pages (blocked, and against terms) |
| Dec. 4 | Fuzzy case-name matching and a one-year tolerance | Bluebook abbreviations ("Ins. Co.") and decision vs. reporter years are normal, not errors | Exact string match (too many false flags) |
| Dec. 4 | Court field, "Appellate brief" wording, research links, 400,000-character limit, filing sanity check, Magistrate role | Bob Rath's demo feedback; the tool should serve law clerks and judges | — |
| Dec. 8 | Automatic background re-check when live lookup becomes available | Filings checked before the token existed were stuck at "Not checked" | Ask staff to press Re-run check on every filing |
| Dec. 14 | Code in a public GitHub repository; Vercel deploys from it | Course requirement; the court can see, run and continue the code | Deploy from a laptop (no history, single point of failure) |
| Dec. 14 | Demo passwords moved from the code to Vercel settings | No credentials in a public repository | Keep demo passwords in code (rejected) |
| Dec. 14 | Extract out-of-state reporters and Westlaw-only citations | The evaluation showed these were silently skipped: a fake could pass unseen | — |
| Dec. 14 | Allow one typo in case names | The evaluation showed a misspelled party name being flagged as a mismatch | — |
