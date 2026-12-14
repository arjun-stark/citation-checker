# 5. Implementation and scaling recommendations

## Stage 1: Pilot (6 weeks, as proposed)

Run the prototype as it is, with 3 to 5 court staff testers, public appellate briefs and test filings only.

- **Before testing:** replace the demo accounts with one account per tester (admin → Users), turn off
  `SHOW_DEMO_LOGINS`, and confirm live lookup is on (admin → Security shows the lookup mode).
- **Measure:** fakes caught and missed, real cases wrongly flagged, how often "Not checked" appears, and review
  time with the tool vs. by hand. The admin Overview page and the audit CSV export give all of these.
- **Cost:** $0 in licenses. Vercel free/hobby tier, GitHub free, CourtListener free API token.

## Stage 2: Court-owned pilot (if the pilot is a "go")

Owner: the Office of Court Technology.

| Change | Why | Effort |
|---|---|---|
| Transfer both GitHub repositories (code and data) and the Vercel project to court-owned accounts | The court controls the code, data and keys | Hours |
| Generate new encryption, session and audit keys; re-seed | Team 8 should not hold production keys | Hours |
| Sign-in with court accounts (Microsoft Entra ID / single sign-on) | No separate passwords; accounts close when staff leave | Days |
| Move data from GitHub to a managed database (for example Azure SQL or PostgreSQL) | GitHub is not built for many concurrent writes or large volumes; a database also supports retention rules | 1–2 weeks. Only `lib/store.ts` changes: the rest of the app uses `kvGet`/`kvSet`/`kvUpdate` |
| Add an Indiana Code lookup (iga.in.gov) for statutes | Most statutes are "Not checked" today | Days |
| Data retention and deletion policy for uploaded filings | Court records rules | Policy |

## Stage 3: Statewide

| Recommendation | Why |
|---|---|
| Run the check at e-filing intake and attach the report to the filing for the judge | Today the first check happens on the judge's desk; intake is where the time is saved |
| Add a commercial citator (Westlaw or Lexis) as a second source for "Not found" results | Free databases are incomplete; a paid lookup only for flagged citations keeps the license cost low |
| Extend to family law dockets | Divorce and custody appeals show the same pattern |
| Keep the rules: exact match clears, everything else goes to a person, never "fake", never advice | These are what make the tool safe to use and easy to explain |
| Publish accuracy each quarter from the audit data (flags confirmed vs. overturned by staff) | Keeps trust as filings and AI tools change |

## Running costs (estimates)

| Item | Pilot | Statewide |
|---|---|---|
| Hosting | Vercel free/hobby tier | Court cloud (Azure) or Vercel Pro, ~$20/user/month or existing court hosting |
| Case lookups | CourtListener free tier | CourtListener (free or a supporting membership); optional commercial citator |
| Database | GitHub (free) | Managed database, existing court licensing |
| Staff time | ~1 hour per tester | Replaces hand-checking of every citation |
