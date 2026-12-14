# 3. Known limitations and failure modes

## By design

| Limitation | What it means for the reviewer |
|---|---|
| **Checks existence, not meaning** | A real case cited for a point it doesn't support (the *I.H. v. O.K.* pattern) is reported as Verified. The reviewer still reads the argument. The report says "found", never "correct" |
| **Never decides a citation is fake** | Every problem goes to a person. The tool does not reject filings, and filers see nothing new |
| **No legal advice** | The tool never suggests which case to cite instead |

## Coverage gaps

| Gap | Effect | Mitigation |
|---|---|---|
| Free databases are incomplete | A real case missing from CourtListener is reported as Not found | Worded "not found", never "fake"; research links on every flag |
| Statutes and court rules are checked only against short offline lists | Most real statutes come back Not checked, so they still need a person | Link to the Indiana Code on each card. Recommended: add an Indiana Code lookup |
| Westlaw-only (unpublished) citations | Always Not checked | Westlaw and Lexis+ links on the card |
| Short forms ("Id.", "supra", "*Essany*, 790 N.E.2d at 150") are not extracted | A pin cite to a page that doesn't exist in a real case is not checked | Short forms point back to a full citation that is checked |
| Pin cites are not checked | "790 N.E.2d 148, 999" passes if 148 is right | Reviewer reads the cited passage when it matters |
| Case name matching is word-based | Two cases that share a distinctive party name (for example, "Smith v. State" at a different citation) could match each other | Citation numbers must also match exactly, which makes this rare |
| Plain-text input only | Scanned PDFs or images need text extraction first | Paste text from the PDF; OCR is a recommended next step |
| English, Indiana-focused | Out-of-state cases are extracted and looked up, but out-of-state statutes are not | Flag for a person |

## Failure modes and what happens

| Failure | What the tool does |
|---|---|
| CourtListener down, slow (20-second timeout) or rate-limited | Affected citations become Not checked, never Verified. The filing is re-checked automatically about a minute later, or with Re-run check |
| CourtListener token invalid | All non-index cases are Not checked, with "CourtListener rejected the API token" |
| GitHub (the data store) unreachable | Pages show an error; nothing is lost. The health check at `/api/health` reports `ok: false` |
| Two staff save the same record at once | Writes use version checks and retry. No update is lost |
| An encryption key is changed or lost | Stored data can't be decrypted. Keys must be kept and rotated deliberately (see `6-handoff.md`) |
| Someone edits the audit trail | The integrity check on the admin Audit page reports the break and where it is |
| A parsing mistake on an unusual format | The citation may be missed or the case name misread. The highlighted filing text shows exactly what was found, so a reviewer can see a citation that wasn't highlighted |

## Prototype limits (not for production as-is)

- Demo accounts and fictional test filings. The pilot rule is public briefs and test filings only.
- GitHub as a database is fine for a pilot (a few users, hundreds of filings) but not for statewide volume:
  every write is a commit, and the GitHub API has rate limits. See `5-implementation.md`.
- No single sign-on. Court staff would normally sign in with their court accounts.
- Review time is recorded but hasn't been compared with checking by hand. That's a pilot measure.
