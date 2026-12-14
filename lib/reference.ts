/**
 * Built-in reference index used when no CourtListener API token is configured.
 *
 * This is a small offline sample for the demo: a handful of published Indiana protective-order
 * decisions, sections of the Indiana Code, and Indiana court rules. In the pilot, lookups go to
 * free public sources (CourtListener citation-lookup API, the online Indiana Code). Set
 * COURTLISTENER_API_TOKEN to enable live case lookups. Verify entries against the official
 * source before relying on them outside the demo.
 */

export interface CaseRecord {
  name: string;
  volume: string;
  reporter: string; // normalized, e.g. "N.E.2d"
  page: string;
  court: string;
  year: string;
}

export const CASES: CaseRecord[] = [
  { name: "Essany v. Bower", volume: "790", reporter: "N.E.2d", page: "148", court: "Ind. Ct. App.", year: "2003" },
  { name: "Barger v. Pate", volume: "831", reporter: "N.E.2d", page: "758", court: "Ind. Ct. App.", year: "2005" },
  { name: "A.S. v. T.H.", volume: "920", reporter: "N.E.2d", page: "803", court: "Ind. Ct. App.", year: "2010" },
  { name: "Tisdial v. Young", volume: "925", reporter: "N.E.2d", page: "783", court: "Ind. Ct. App.", year: "2010" },
  { name: "Mysliwy v. Mysliwy", volume: "953", reporter: "N.E.2d", page: "1072", court: "Ind. Ct. App.", year: "2011" },
];

/** Indiana Code sections in the index (title-article-chapter-section). */
export const STATUTES: Record<string, string> = {
  "34-26-5-1": "Civil Protection Order Act — construction and purpose",
  "34-26-5-2": "Who may file a petition for an order for protection",
  "34-26-5-3": "Forms and petition requirements",
  "34-26-5-9": "Issuance of orders; relief available",
  "34-26-5-10": "Hearings on petitions",
  "34-6-2-34.5": "Definition: domestic or family violence",
  "35-46-1-15.1": "Invasion of privacy (violation of a protective order)",
  "35-45-10-1": "Definition: stalk",
  "35-45-10-5": "Stalking",
};

/** Indiana court rules in the index, keyed "<Set> <number>". */
export const RULES: Record<string, string> = {
  "Trial 11": "Signing of pleadings",
  "Trial 11.1": "Self-represented filers: certification that cited authority exists (eff. Aug. 1, 2026)",
  "Trial 12": "Defenses and objections",
  "Trial 41": "Dismissal of actions",
  "Trial 52": "Findings by the court",
  "Trial 59": "Motion to correct error",
  "Trial 60": "Relief from judgment or order",
  "Appellate 9": "Initiation of the appeal",
  "Appellate 46": "Arrangement and contents of briefs",
  "Appellate 65": "Opinions and memorandum decisions",
  "Evidence 401": "Test for relevant evidence",
  "Evidence 801": "Definitions that apply to hearsay",
};
