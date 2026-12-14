# 2. Source and rule documentation

The checker is rule-based. It uses no AI model: citations are found with text patterns and looked up for an
exact match. The code is in `lib/citations.ts` (extraction, lookup, matching), `lib/reference.ts` (offline
index) and `lib/sanity.ts` (filing sanity check).

## Sources searched, in order

| # | Source | Covers | When used |
|---|---|---|---|
| 1 | Built-in offline index (`lib/reference.ts`) | 5 Indiana protective order decisions, 9 Indiana Code sections, 12 Indiana court rules | Always, first |
| 2 | CourtListener citation-lookup API (Free Law Project), `POST /api/rest/v4/citation-lookup/` | Published U.S. case law, including Indiana Supreme Court and Court of Appeals decisions in N.E., N.E.2d and N.E.3d | Cases not in the index, when `COURTLISTENER_API_TOKEN` is set. One request per 60,000 characters of filing text |

Statutes and court rules are checked against the offline lists only. CourtListener covers case law, not the
Indiana Code or the Rules of Court. Each citation card also links to CourtListener, Westlaw, Lexis+, the
Indiana Code on iga.in.gov, or the Indiana Rules of Court, so a reviewer can check by hand in one click.

## What counts as a citation

| Kind | Pattern | Examples recognized |
|---|---|---|
| Case | volume, reporter, first page, optional pin cite, optional (court year) | `790 N.E.2d 148, 152 (Ind. Ct. App. 2003)`, `920 N.E. 2d 803`, a citation broken across a line |
| Reporters | N.E., N.E.2d, N.E.3d, Ind., Ind. App., U.S., S. Ct., L. Ed. 2d, F., F.2d–F.4th, F. Supp., F. App'x, and the other regional reporters (A., P., N.W., S.W., S.E., So.) plus Ill., Cal. Rptr. and Mass. | |
| Westlaw-only | `2024 WL 3381902` | Always "Not checked" |
| Case name | Read backwards from the citation to "X v. Y,". Stops at sentence ends, signals (see, cf., but see, accord, e.g.), headings and table-of-authorities dot leaders. Bluebook abbreviations (Ins., Co., Mut., Cas., Nat'l, …) don't end a name | `United Nat'l Ins. Co. v. DePrizio` |
| Statute | `Ind. Code § 34-26-5-9`, `Ind. Code Ann. §`, `I.C. 34-26-5-9`, `Indiana Code section …` | |
| Court rule | `Trial Rule 11.1`, `Ind. Appellate Rule 46`, `Evidence Rule 801`, `T.R. 59`, `App. R. 46`, `Evid. R. 801` | |

Not recognized: short forms ("*Id.* at 152", "*Essany*, 790 N.E.2d at 150"), "supra", and citations to
secondary sources, administrative rules, or other states' statutes.

## Match rules

| Check | Rule |
|---|---|
| Case citation | Same volume, reporter and first page (spaces in the reporter ignored) |
| Case name | Every party named in the filing must share a distinctive word with the source's case name. Common words (Insurance, Co., State, County, …) don't count. One typo is allowed in words of 5 or more letters. If a party has no distinctive word, it isn't held against the match |
| Year | Within one year of the source's year |
| Several cases at one citation | The case whose name matches is used |
| Statute | Exact section in the offline list → Verified. Title outside 1–36 → Not found. Anything else → Not checked |
| Court rule | Exact rule in the offline list → Verified. Otherwise → Not checked |

Results are reported as Verified, Case name mismatch, Year mismatch, Not found, or Not checked (see
`1-evaluation.md`, "How the tool handles uncertainty"). The tool says "found", never "correct", and never
labels a citation fake.

## Filing sanity check

Before anyone reads the citations, the text is checked for:
- **Does it look like a court filing?** At least two of: a caption ("In the … Court"), a cause or case number,
  party roles, a named court, closing language (Wherefore, Respectfully submitted, Certificate of service),
  "v.", or Indiana legal citations.
- **Does it match the document type selected?** Keyword patterns for Motion, Appellate brief, Petition, Order
  and Response in the first 4,000 characters.
- **Are there any citations?**

These are warnings only. Nothing is rejected.

## Updating the index

Add cases, statutes or rules to `lib/reference.ts` and redeploy (a push to `main` deploys automatically).
Check every new entry against the official source first. Index entries are trusted without a live lookup.
