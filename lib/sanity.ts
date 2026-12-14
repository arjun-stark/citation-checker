/**
 * Filing sanity check: a few plain-text heuristics run before anyone reads the citations.
 * They catch the mistakes that waste a reviewer's time: the wrong document type picked at
 * upload, or text that isn't a court filing at all. Warnings only; nothing is rejected.
 */

export const DOC_TYPES = ["Motion", "Appellate brief", "Petition", "Order", "Response"] as const;

const TYPE_SIGNS: Record<string, RegExp> = {
  Motion: /\bmotion\s+(to|for|in)\b|\bmoves\s+(the\s+court|to|for)\b/i,
  "Appellate brief": /\bbrief\s+of\s+(the\s+)?(appellant|appellee|petitioner|respondent)\b|\bappellant'?s\s+(opening\s+)?brief\b|\bstatement\s+of\s+the\s+issues\b|\bstandard\s+of\s+review\b|\bcourt\s+of\s+appeals\b/i,
  Petition: /\bpetition\s+(for|to)\b|\bpetitioner\s+requests\b/i,
  Order: /\bit\s+is\s+(therefore\s+)?(ordered|adjudged)\b|\bso\s+ordered\b/i,
  Response: /\bresponse\s+(to|in\s+opposition)\b|\bin\s+opposition\s+to\b/i,
};

const COURT_SIGNS = [
  /\bin\s+the\s+[\w\s]{0,40}court\b/i,
  /\b(cause|case)\s+no\.?\b/i,
  /\b(petitioner|respondent|appellant|appellee|plaintiff|defendant)\b/i,
  /\b(superior|circuit|appellate|supreme)\s+court\b|\bcourt\s+of\s+appeals\b/i,
  /\b(respectfully\s+submitted|certificate\s+of\s+service|wherefore)\b/i,
  /\bv\.\s+[A-Z]/,
  /\b(Ind\.\s+Code|Trial\s+Rule|T\.R\.|Appellate\s+Rule)\b/,
];

export function sanityCheck(docType: string, text: string, citationCount: number): string[] {
  const out: string[] = [];
  const signs = COURT_SIGNS.filter((r) => r.test(text)).length;
  if (signs < 2)
    out.push("This text doesn't look like a court filing: no caption, parties, cause number or court references were found. Check that the right document was uploaded.");
  if (citationCount === 0) out.push("No citations were found. If the filing cites cases, check that the text pasted in full.");

  const head = text.slice(0, 4000);
  const detected = Object.entries(TYPE_SIGNS).filter(([, r]) => r.test(head)).map(([t]) => t);
  const sel = TYPE_SIGNS[docType];
  if (sel && !sel.test(head) && detected.length)
    out.push(`Filed as “${docType}”, but the text reads like ${detected.map((d) => (/^[aeiou]/i.test(d) ? "an " : "a ") + d.toLowerCase()).join(" or ")}. Check the document type.`);
  return out;
}
