/**
 * Labeled evaluation set for the citation checker.
 *
 * Every citation the checker should find is listed with its ground truth:
 *   real  — the citation is accurate (case, citation, name and year all match)
 *   fake  — fabricated or misrepresented: should be flagged for a person
 *   limit — real and accurately cited, but used for a point it doesn't support. The tool is not
 *           designed to catch this ("found", never "correct"); counted separately.
 *
 * Sources: the four seeded test filings (fictional, with planted fakes), an adversarial set written
 * for this evaluation (fictional parties), and the table of authorities of a public Indiana Court of
 * Appeals brief (real citations, as filed). Fake citations use invented parties; any that happen to
 * collide with a real reporter page are still fakes as cited.
 */
import { TEST_FILINGS } from "../lib/seed";

export type Truth = "real" | "fake" | "limit";
export interface Label {
  key: string; // normalized citation key, e.g. "790 N.E.2d 148", "Ind. Code § 34-26-5-9", "Ind. Trial Rule 11.1"
  name?: string; // substring of the parsed case name, when the same key appears more than once
  year?: string;
  truth: Truth;
  type: string; // what kind of fake / variant this tests
}
export interface TestFiling {
  id: string;
  title: string;
  docType: string;
  text: string;
  labels: Label[];
  liveOnly?: boolean; // ground truth needs a live source (citations outside the offline index)
}

/* --------------------------------------------- 1. seeded test filings (answer keys) */

const SEED_LABELS: Record<string, Label[]> = {
  "TEST-49D00-2608-PO-000101": [
    { key: "790 N.E.2d 148", name: "Essany", truth: "real", type: "Indexed real case" },
    { key: "790 N.E.2d 148", name: "Carrington", truth: "fake", type: "Real citation, wrong case name" },
    { key: "187 N.E.3d 902", truth: "fake", type: "Fabricated case and citation" },
    { key: "Ind. Code § 34-26-5-9", truth: "real", type: "Indexed statute" },
    { key: "Ind. Code § 34-26-5-31", truth: "fake", type: "Nonexistent statute section in a real chapter" },
    { key: "Ind. Trial Rule 11.1", truth: "real", type: "Court rule" },
  ],
  "TEST-26A-PO-000217": [
    { key: "831 N.E.2d 758", truth: "real", type: "Indexed real case" },
    { key: "925 N.E.2d 783", truth: "real", type: "Indexed real case" },
    { key: "211 N.E.3d 455", truth: "fake", type: "Fabricated case and citation" },
    { key: "Ind. Code § 34-26-5-2", truth: "real", type: "Indexed statute" },
    { key: "953 N.E.2d 1072", truth: "real", type: "Indexed real case" },
    { key: "Ind. Appellate Rule 46", truth: "real", type: "Court rule" },
  ],
  "TEST-45D00-2609-PO-000333": [
    { key: "Ind. Code § 34-26-5-9", truth: "real", type: "Indexed statute" },
    { key: "Ind. Code § 34-6-2-34.5", truth: "real", type: "Indexed statute" },
    { key: "920 N.E.2d 803", truth: "real", type: "Indexed real case" },
    { key: "790 N.E.2d 148", truth: "real", type: "Indexed real case" },
    { key: "Ind. Code § 35-46-1-15.1", truth: "real", type: "Indexed statute" },
  ],
  "TEST-29D00-2609-PO-000418": [
    { key: "Ind. Trial Rule 59", truth: "real", type: "Court rule, short form (T.R.)" },
    { key: "831 N.E.2d 758", year: "2009", truth: "fake", type: "Real case, wrong year" },
    { key: "156 N.E.3d 1120", truth: "fake", type: "Fabricated case and citation" },
    { key: "925 N.E.2d 783", truth: "real", type: "Indexed real case" },
    { key: "Ind. Evidence Rule 801", truth: "real", type: "Court rule" },
    { key: "Ind. Code § 35-46-1-15.1", truth: "real", type: "Indexed statute" },
  ],
};

const seeded: TestFiling[] = TEST_FILINGS.map((f) => ({
  id: f.caseNumber,
  title: `Seeded: ${f.title}`,
  docType: f.docType,
  text: f.text,
  labels: SEED_LABELS[f.caseNumber] ?? [],
}));

/* --------------------------------------------- 2. adversarial set (fictional parties) */

const adversarial: TestFiling[] = [
  {
    id: "ADV-1",
    title: "Adversarial: fabrication patterns",
    docType: "Motion",
    text: `IN THE MARION SUPERIOR COURT
Cause No. TEST-49D04-2611-PO-000900
J.R. (Petitioner) v. K.S. (Respondent)

RESPONDENT'S MOTION TO DISMISS ORDER FOR PROTECTION

1. A protective order requires proof of a credible threat. Indiana Ins. Co. v. Allis, 68 N.E.2d 1251 (Ind. Ct. App. 1994).
2. Courts have dismissed orders resting on a single text message. Dalton v. Price, 512 P.3d 118 (Ind. Ct. App. 2021).
3. See also Grant v. Holloway, 2024 WL 3381902 (Ind. Ct. App. June 3, 2024) (unpublished).
4. The petition was filed late under Ind. Code § 52-3-1-4, and Trial Rule 87 requires dismissal.
5. A petitioner must show more than annoyance. Tisdial v. Young, 925 N.E.2d 7830 (Ind. Ct. App. 2010).
6. The burden of proof is a preponderance of the evidence. Essany v. Bower, 790 N.E.2d 148 (Ind. Ct. App. 2003) (holding that a respondent has no right to cross-examine).

WHEREFORE, Respondent asks the Court to dismiss the Order for Protection.`,
    labels: [
      { key: "68 N.E.2d 1251", truth: "fake", type: "Real case, wrong volume (typo or fabrication)" },
      { key: "512 P.3d 118", truth: "fake", type: "Out-of-state reporter passed off as Indiana" },
      { key: "2024 WL 3381902", truth: "fake", type: "Fabricated unpublished (Westlaw-only) citation" },
      { key: "Ind. Code § 52-3-1-4", truth: "fake", type: "Statute title outside the Indiana Code (1–36)" },
      { key: "Ind. Trial Rule 87", truth: "fake", type: "Nonexistent court rule" },
      { key: "925 N.E.2d 7830", truth: "fake", type: "Real case name, impossible page" },
      { key: "790 N.E.2d 148", truth: "limit", type: "Real case, misstated holding (wrong point)" },
    ],
  },
  {
    id: "ADV-2",
    title: "Adversarial: formatting variants of real citations",
    docType: "Motion",
    text: `IN THE HAMILTON SUPERIOR COURT
Cause No. TEST-29D05-2611-PO-000901

PETITIONER'S MOTION TO EXTEND ORDER FOR PROTECTION

The burden is on the petitioner. Essany v. Bower, 790 N.E.2d 148, 152 (Ind. Ct. App. 2003).
The court may consider past conduct. Barger v. Pate, 831
N.E.2d 758 (Ind. Ct. App. 2005).
An order may be extended on a showing of continued risk. A.S. v. T.H., 920 N.E. 2d 803 (Ind. Ct. App. 2010).
See Mysliwy v. Mysliwy, 953 N.E.2d 1072, 1076-77 (Ind. Ct. App. 2011).
Relief is authorized by I.C. 34-26-5-9, Ind. Code Ann. § 34-26-5-10, and Indiana Code section 35-46-1-15.1.
See T.R. 52 and App. R. 46.

WHEREFORE, Petitioner asks the Court to extend the order.`,
    labels: [
      { key: "790 N.E.2d 148", truth: "real", type: "Pin cite" },
      { key: "831 N.E.2d 758", truth: "real", type: "Citation broken across a line" },
      { key: "920 N.E.2d 803", truth: "real", type: "Space inside the reporter (N.E. 2d)" },
      { key: "953 N.E.2d 1072", truth: "real", type: "Pin cite with page range" },
      { key: "Ind. Code § 34-26-5-9", truth: "real", type: "Statute short form (I.C.)" },
      { key: "Ind. Code § 34-26-5-10", truth: "real", type: "Statute (Ind. Code Ann.)" },
      { key: "Ind. Code § 35-46-1-15.1", truth: "real", type: "Statute (Indiana Code section …)" },
      { key: "Ind. Trial Rule 52", truth: "real", type: "Rule short form (T.R.)" },
      { key: "Ind. Appellate Rule 46", truth: "real", type: "Rule short form (App. R.)" },
    ],
  },
  {
    id: "ADV-3",
    title: "Adversarial: near-miss case names",
    docType: "Response",
    text: `IN THE LAKE SUPERIOR COURT
Cause No. TEST-45D01-2611-PO-000902

RESPONSE IN OPPOSITION TO MOTION TO DISMISS

The respondent misreads Essany v. Bowers, 790 N.E.2d 148 (Ind. Ct. App. 2003), which places the burden on the petitioner.
Contrary to the motion, Barger v. Pate, 831 N.E.2d 758 (Ind. Ct. App. 2006), is good law.
The respondent relies on Morrison v. Pate, 831 N.E.2d 758 (Ind. Ct. App. 2005), which does not exist.`,
    labels: [
      { key: "790 N.E.2d 148", truth: "real", type: "Misspelled party name (Bowers for Bower)" },
      { key: "831 N.E.2d 758", year: "2006", truth: "real", type: "Year off by one (tolerated)" },
      { key: "831 N.E.2d 758", name: "Morrison", truth: "fake", type: "Real citation, one party swapped" },
    ],
  },
];

/* --------------------------------------------- 3. public appellate brief (real citations) */

const brief: TestFiling = {
  id: "BRIEF-1",
  title: "Public Court of Appeals brief: table of authorities (real citations)",
  docType: "Appellate brief",
  liveOnly: true,
  text: `IN THE COURT OF APPEALS OF INDIANA
BRIEF OF APPELLANT

Table of Authorities
Cases
Allstate Insurance Co. v. Sanders, 644 N.E.2d 884 (Ind. Ct. App. 1994)
...........................................................................20
American Economy Ins. Co. v. Motorists Mut. Ins. Co., 605 N.E.2d 162 (Ind. 1992)
.....................................................................11, 21
Arflack v. Town of Chandler, 27 N.E.3d 297 (Ind. Ct. App. 2015)
...........................................................................12
Auto-Owners Ins. Co. v. Eakle, 869 N.E.2d 1244 (Ind. Ct. App. 2007)
...........................................................................20
Corr v. Am. Family Ins., 767 N.E.2d 535 (Ind. 2002)
..................................................................2, 4, 9-22
C.S. v. Aegis Women's Healthcare, P.C., 70 N.E.3d 459 (Ind. Ct. App. 2017)
...........................................................................12
Erie Ins. Exch. v. Craighead, 192 N.E.3d 195 (Ind. Ct. App. 2022) ...............9,
12, 13, 16
Fraley v. Minger, 829 N.E.2d 476 (Ind. 2005)
...........................................................................17
Glover v. Allstate Prop. & Cas. Ins. Co., 153 N.E.3d 1114 (Ind. 2020) ..........8, 11,
18, 21
Grange Ins. Co. v. Graham, 843 N.E.2d 597 (Ind. Ct. App. 2006)
...........................................................................20
Lakes v. Grange Mut. Cas. Co., 964 N.E.2d 796 (Ind. 2012) .......9, 12, 13, 14, 16, 17,
18, 19
Progressive Halcyon Ins. Co. v. Petty, 883 N.E.2d 854 (Ind. Ct. App. 2008)
...........................................................................20
Progressive Ins. Co. v. Bullock, 841 N.E.2d 238 (Ind. Ct. App. 2006)
.....................................................................11, 21
Simmons v. Erie Ins. Exch., 891 N.E.2d 1059 (Ind. Ct. App.
2008).....................................................................20
United Nat'l Ins. Co. v. DePrizio, 705 N.E.2d 455 (Ind. 1999) ..................9, 10,
12, 13, 16
Statutes
Ind. Code § 27-7-5-2
...........................................................................12`,
  labels: [
    "644 N.E.2d 884", "605 N.E.2d 162", "27 N.E.3d 297", "869 N.E.2d 1244", "767 N.E.2d 535", "70 N.E.3d 459",
    "192 N.E.3d 195", "829 N.E.2d 476", "153 N.E.3d 1114", "843 N.E.2d 597", "964 N.E.2d 796", "883 N.E.2d 854",
    "841 N.E.2d 238", "891 N.E.2d 1059", "705 N.E.2d 455",
  ].map((key) => ({ key, truth: "real" as const, type: "Real case from a filed brief" }))
    .concat([{ key: "Ind. Code § 27-7-5-2", truth: "real" as const, type: "Real statute outside the offline list" }]),
};

export const TEST_SET: TestFiling[] = [...seeded, ...adversarial, brief];

/* --------------------------------------------- 4. filing sanity check */

export const SANITY_TESTS: { id: string; docType: string; text: string; expectWarning: RegExp | null }[] = [
  { id: "SAN-1 brief filed as Motion", docType: "Motion", text: brief.text, expectWarning: /reads like an appellate brief/ },
  { id: "SAN-2 not a court filing", docType: "Motion", text: "Grocery list: milk, eggs, bread. Call the plumber on Tuesday about the sink. Pick up dry cleaning.", expectWarning: /doesn't look like a court filing/ },
  { id: "SAN-3 correct motion", docType: "Motion", text: adversarial[0].text, expectWarning: null },
  { id: "SAN-4 correct response", docType: "Response", text: adversarial[2].text, expectWarning: null },
];
