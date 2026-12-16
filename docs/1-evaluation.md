# 1. Evaluation results and test cases

## What we tested

The labeled test set (`eval/testset.ts`) has **8 filings and 58 labeled citations**. Every citation is
marked as real, fake, or "limit" (real, but cited for a point it doesn't support):

| Part | Filings | What it covers |
|---|---|---|
| Seeded test filings | 4 | The demo filings, with planted fakes and an answer key |
| Adversarial set | 3 | Fabrication patterns, formatting variants of real citations, near-miss case names |
| Public appellate brief | 1 | The table of authorities of a filed Indiana Court of Appeals brief: 15 real cases and a real statute |

All parties in the seeded and adversarial filings are fictional. The 13 planted fakes cover the patterns we
saw in Indiana protective order appeals and in AI-generated citations generally:

| Fake pattern | Example in the test set | How the tool reports it |
|---|---|---|
| Invented case and citation | Henderson v. Marlowe, 187 N.E.3d 902 | Not found (live) / Not checked (offline) |
| Real citation, wrong case name | Carrington v. Doyle, 790 N.E.2d 148 | Case name mismatch |
| Real citation, one party swapped | Morrison v. Pate, 831 N.E.2d 758 | Case name mismatch |
| Real case, wrong year | Barger v. Pate, … (2009) | Year mismatch |
| Real case, wrong volume | Indiana Ins. Co. v. Allis, 68 N.E.2d 1251 | Not found (live) / Not checked |
| Real case name, impossible page | Tisdial v. Young, 925 N.E.2d 7830 | Not found (live) / Not checked |
| Out-of-state reporter passed off as Indiana | Dalton v. Price, 512 P.3d 118 (Ind. Ct. App.) | Not found or mismatch (live) / Not checked |
| Westlaw-only (unpublished) citation | Grant v. Holloway, 2024 WL 3381902 | Not checked: always goes to a person |
| Statute section that doesn't exist | Ind. Code § 34-26-5-31 | Not checked |
| Statute title outside the Indiana Code | Ind. Code § 52-3-1-4 | Not found |
| Court rule that doesn't exist | Trial Rule 87 | Not checked |

Formatting variants of real citations: pin cites, page ranges, a citation broken across two lines, "N.E. 2d"
with a space, "I.C.", "Ind. Code Ann. §", "Indiana Code section …", "T.R." and "App. R." short forms, a
misspelled party name, a year off by one, and a table of authorities with dot leaders and page lists.

## Results

### Offline mode (built-in index only), run December 14, 2026

| Measure | Result | Pilot target |
|---|---|---|
| Planted fakes flagged for a person | **13 of 13** | Every planted fake |
| Planted fakes missed (false negatives) | **0** | None |
| Real citations wrongly flagged as not found or mismatched (false positives) | **0 of 44** | Few |
| Real citations verified automatically | 28 of 44 (64%) | — |
| Real citations sent to a person as "Not checked" | 16 of 44 | Rate recorded |
| Real citations the parser failed to find | 0 | — |
| Filing sanity-check tests passed | 4 of 4 | — |

How to read this: offline, **5 of the 13 fakes are positively identified** (case name mismatch, year
mismatch, impossible statute title). The other 8 are caught only because anything outside the small index goes
to a person as "Not checked". That is safe (nothing is wrongly cleared), but it does not reduce the reviewer's
work. All 16 "Not checked" real citations are the brief's cases and statute, which are not in the offline index.

### Live mode (index, then CourtListener), run December 16, 2026

Run with `npm run eval` and a CourtListener token in `COURTLISTENER_API_TOKEN` (or in `.env.local`).
Results are written to `eval/RESULTS-live.md`.

| Measure | Offline | Live | Pilot target |
|---|---|---|---|
| Planted fakes flagged for a person | 13 of 13 | **13 of 13** | Every planted fake |
| Planted fakes missed (false negatives) | 0 | **0** | None |
| Fakes positively identified (not found or mismatched, not just "Not checked") | 5 of 13 | **10 of 13** | — |
| Real citations wrongly flagged as not found or mismatched (false positives) | 0 of 44 | **0 of 44** | Few |
| Real citations verified automatically | 28 of 44 (64%) | **43 of 44 (98%)** | — |
| Real citations sent to a person as "Not checked" | 16 of 44 | **1 of 44** | Rate recorded |
| Filing sanity-check tests passed | 4 of 4 | 4 of 4 | — |

How to read this:

- **All 15 real cases from the filed brief were verified** by CourtListener, including ones with long
  insurance-company names and abbreviations ("Am. Family Ins.", "Prop. & Cas.").
- **The one real citation still sent to a person is a statute** (Ind. Code § 27-7-5-2). CourtListener covers
  case law only, so statutes outside the offline list stay "Not checked". This is the main gap a statute source
  would close (see `5-implementation.md`).
- **Fakes, by result:** 5 Not found, 4 Case name mismatch, 1 Year mismatch, 3 Not checked. Two invented cases
  (Whitfield v. State, Dalton v. Price) cite a volume and page where CourtListener has a *different* real case,
  so they show as name mismatches, with the real case shown to the reviewer.
- **The 3 fakes caught only as "Not checked"** are the ones no free source can disprove: a nonexistent statute
  section in a real chapter (§ 34-26-5-31), a Westlaw-only citation, and a nonexistent court rule (Trial Rule
  87). They still go to a person, which is the intended behavior.

The full per-citation table for each run is in `eval/RESULTS-offline.md` and `eval/RESULTS-live.md`.

## Errors found by the evaluation, and what we changed

| Found | Effect | Fix |
|---|---|---|
| Citations to non-Indiana reporters (P.3d, So. 3d, S.W.3d, …) and Westlaw-only citations were not extracted at all | A fake citing an out-of-state reporter, the pattern in *A.K. v. M.R.*, would be silently skipped: the worst kind of miss | The parser now recognizes the regional and federal reporters and "WL" citations. Westlaw-only citations always go to a person |
| A one-letter misspelling of a party name ("Bowers" for "Bower") was reported as a case name mismatch | False positive | Names now tolerate one typo in words of 5+ letters. A swapped party ("Morrison" for "Barger") is still caught |
| The offline index treated a year off by one as a mismatch; live lookup didn't | Inconsistent results | Both now allow one year either way (decision and reporter years can differ) |
| Table-of-authorities headings and dot leaders were merged into case names; Windows line breaks hid the headings | Wrong case names, so real cases could show as mismatches | Fixed in the parser (December 4); now covered by the brief test filing |
| Typo in a real brief: "68 N.E.2d 1251" for a 1994 case | The tool flagged it | Kept as a test case: a real case cited with the wrong volume should go to a person |

## How the tool handles uncertainty

The tool never decides that a citation is fake. It sorts each citation into one of five results, and only an
exact match skips the reviewer:

| Result | When | What the reviewer sees |
|---|---|---|
| Verified — exact match | Citation found, case name matches (one typo allowed), year within one | Listed under "Verified automatically"; no action needed |
| Case name mismatch | Citation exists but belongs to a differently named case | Flag, with the case the source has at that citation |
| Year mismatch | Case exists, but the year is off by more than one | Flag, with the source's year |
| Not found | The source has no case at the citation, or the statute title can't exist | Flag, worded "not found", never "fake": free databases are incomplete |
| Not checked | No source could be searched: outside the offline index, a Westlaw-only citation, a statute or rule not in the offline lists, or CourtListener unavailable or rate-limited | Amber flag with research links; counted separately from "Not found" |

If several cases share a citation (CourtListener status 300), the tool picks the one whose name matches.
If CourtListener is down or rate-limited, citations become "Not checked" (never "Verified") and the filing is
re-checked automatically about a minute later.

## Not measured yet

- **Review time** (tool vs. by hand) needs court staff testers and is a pilot measure. The prototype records
  review time for every determination.
- **Citations used for the wrong point** (the *I.H. v. O.K.* pattern) are out of scope by design. The test set
  includes one; the tool verifies it, as expected, and the reviewer must read the argument.
