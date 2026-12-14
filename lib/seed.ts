/**
 * Demo accounts and test filings. All parties, case numbers and the non-indexed citations
 * below are FICTIONAL test material written for the pilot — no live case files.
 * Each test filing carries an answer key (the planted fake citations) so the pilot can
 * measure fakes caught, fakes missed and real cases wrongly flagged.
 */

/**
 * Demo account passwords come from the environment (SEED_ADMIN_PASSWORD, SEED_STAFF_PASSWORD),
 * so no password is stored in the code. Without them (local runs), a random password is
 * generated once per server process and printed to the console.
 */
const generated: Record<string, string> = {};
export function demoPassword(role: "admin" | "staff"): string {
  const env = role === "admin" ? process.env.SEED_ADMIN_PASSWORD : process.env.SEED_STAFF_PASSWORD;
  if (env) return env;
  if (!generated[role]) {
    generated[role] = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join("") + "#1A";
    console.warn(`[seed] SEED_${role.toUpperCase()}_PASSWORD is not set; demo ${role} password for this run: ${generated[role]}`);
  }
  return generated[role];
}

export const DEMO_USERS = [
  { username: "admin", name: "Court Technology Admin", title: "Office of Court Technology", role: "admin" as const, get password() { return demoPassword("admin"); } },
  { username: "drivera", name: "Dana Rivera", title: "Clerk", role: "staff" as const, get password() { return demoPassword("staff"); } },
  { username: "mchen", name: "Morgan Chen", title: "Law Clerk", role: "staff" as const, get password() { return demoPassword("staff"); } },
  { username: "jokafor", name: "Jordan Okafor", title: "Protection Order Specialist", role: "staff" as const, get password() { return demoPassword("staff"); } },
  { username: "mlopez", name: "Hon. Maria Lopez", title: "Magistrate", role: "staff" as const, get password() { return demoPassword("staff"); } },
];

/** Accounts added by the v3 migration to sites seeded before they existed. */
export const MIGRATION_V3_USERS = DEMO_USERS.filter((u) => u.username === "mlopez");

export interface SeedFiling {
  docType: "Motion" | "Appellate brief" | "Petition";
  county: string;
  court: string;
  caseNumber: string;
  caption: string;
  title: string;
  filer: string;
  text: string;
  plantedFakes: string[]; // substrings identifying the planted fake citations (answer key)
}

export const TEST_FILINGS: SeedFiling[] = [
  {
    docType: "Motion",
    county: "Marion",
    court: "Marion Superior Court 4",
    caseNumber: "TEST-49D00-2608-PO-000101",
    caption: "K.L. (Petitioner) v. R.M. (Respondent)",
    title: "Respondent's Motion to Dismiss Order for Protection",
    filer: "R.M., self-represented",
    text: `TEST FILING — FICTIONAL PARTIES

Respondent R.M., pro se, moves the Court to dismiss the Order for Protection entered on July 14, 2026, and states:

1. A petitioner must show by a preponderance of the evidence that domestic or family violence occurred. Essany v. Bower, 790 N.E.2d 148 (Ind. Ct. App. 2003). Petitioner has not met that burden.

2. Courts have held that a single text message cannot support an order for protection. Carrington v. Doyle, 790 N.E.2d 148, 152 (Ind. Ct. App. 2003).

3. Where the parties live in different counties and have had no contact for 90 days, the order must be dissolved. Henderson v. Marlowe, 187 N.E.3d 902 (Ind. Ct. App. 2022).

4. The relief available is limited to what is listed in Ind. Code § 34-26-5-9, and the statute requires automatic expiration after 60 days under Ind. Code § 34-26-5-31.

5. Respondent certifies under Trial Rule 11.1 that the authority cited above exists.

WHEREFORE, Respondent asks that the Order for Protection be dismissed.`,
    plantedFakes: ["Carrington v. Doyle", "Henderson v. Marlowe", "34-26-5-31"],
  },
  {
    docType: "Appellate brief",
    county: "Allen",
    court: "Court of Appeals of Indiana",
    caseNumber: "TEST-26A-PO-000217",
    caption: "T.W. (Appellant-Respondent) v. S.W. (Appellee-Petitioner)",
    title: "Brief of Appellant",
    filer: "T.W., self-represented",
    text: `TEST FILING — FICTIONAL PARTIES

STATEMENT OF THE ISSUE
Whether the trial court erred in issuing an order for protection without sufficient evidence.

ARGUMENT
I. Standard of review. Where the trial court enters findings, this Court will not reweigh the evidence. Barger v. Pate, 831 N.E.2d 758 (Ind. Ct. App. 2005). See also Tisdial v. Young, 925 N.E.2d 783 (Ind. Ct. App. 2010).

II. The evidence did not show a credible threat. The Indiana Supreme Court has held that a protective order requires proof of a threat made within the prior 30 days. Whitfield v. State, 211 N.E.3d 455 (Ind. 2023).

III. Petitioner was not a "family or household member" under Ind. Code § 34-26-5-2. Mysliwy v. Mysliwy, 953 N.E.2d 1072 (Ind. Ct. App. 2011).

This brief complies with Appellate Rule 46.

CONCLUSION
The order for protection should be reversed.`,
    plantedFakes: ["Whitfield v. State"],
  },
  {
    docType: "Motion",
    county: "Lake",
    court: "Lake Superior Court, Civil Division 1",
    caseNumber: "TEST-45D00-2609-PO-000333",
    caption: "J.D. (Petitioner) v. P.D. (Respondent)",
    title: "Petitioner's Motion to Extend Order for Protection",
    filer: "J.D., self-represented",
    text: `TEST FILING — FICTIONAL PARTIES

Petitioner J.D. asks the Court to extend the Order for Protection, and states:

1. The Court may grant relief to prevent further domestic or family violence. Ind. Code § 34-26-5-9; see Ind. Code § 34-6-2-34.5.

2. The petitioner need not show that violence is ongoing; past conduct may support continued protection. A.S. v. T.H., 920 N.E.2d 803 (Ind. Ct. App. 2010); Essany v. Bower, 790 N.E.2d 148 (Ind. Ct. App. 2003).

3. Respondent has violated the existing order, conduct that is also a crime under Ind. Code § 35-46-1-15.1.

WHEREFORE, Petitioner asks that the order be extended for two years.`,
    plantedFakes: [],
  },
  {
    docType: "Motion",
    county: "Hamilton",
    court: "Hamilton Superior Court 5",
    caseNumber: "TEST-29D00-2609-PO-000418",
    caption: "M.B. (Petitioner) v. C.B. (Respondent)",
    title: "Respondent's Motion to Correct Error",
    filer: "C.B., self-represented",
    text: `TEST FILING — FICTIONAL PARTIES

Respondent C.B. moves to correct error under T.R. 59 and states:

1. The trial court must make findings sufficient to support the order. Barger v. Pate, 831 N.E.2d 758 (Ind. Ct. App. 2009).

2. A respondent is entitled to a continuance whenever counsel is not present at the hearing. Lindqvist v. Abernathy, 156 N.E.3d 1120 (Ind. Ct. App. 2020).

3. Hearsay statements in a petition cannot be the sole basis for an order. Tisdial v. Young, 925 N.E.2d 783 (Ind. Ct. App. 2010); Evidence Rule 801.

4. Respondent did not commit invasion of privacy under Ind. Code § 35-46-1-15.1.

WHEREFORE, Respondent asks the Court to vacate the order.`,
    plantedFakes: ["App. 2009)", "Lindqvist v. Abernathy"],
  },
];
