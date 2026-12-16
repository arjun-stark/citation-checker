/**
 * Runs the citation checker on the labeled test set and scores it.
 *
 *   npm run eval                         offline mode (built-in index only)
 *   COURTLISTENER_API_TOKEN=... npm run eval   live mode (index, then CourtListener)
 *
 * The token can also go in .env.local (gitignored) as COURTLISTENER_API_TOKEN=...
 *
 * Writes eval/RESULTS-<mode>.md and prints a summary. "Flagged" means sent to a person
 * (any result other than Verified).
 */
import fs from "node:fs";
import path from "node:path";
import { checkFiling, liveLookupEnabled, type CitationResult } from "../lib/citations";
import { sanityCheck } from "../lib/sanity";
import { SANITY_TESTS, TEST_SET, type Label } from "./testset";

if (!process.env.COURTLISTENER_API_TOKEN && fs.existsSync(".env.local")) process.loadEnvFile(".env.local");

const mode = liveLookupEnabled() ? "live" : "offline";
const flagged = (c: CitationResult) => c.status !== "cleared";

interface Row { filing: string; label: Label | null; c: CitationResult | null; outcome: string }

function matches(l: Label, c: CitationResult) {
  return c.key === l.key && (!l.name || (c.caseName ?? "").includes(l.name)) && (!l.year || c.year === l.year);
}

async function main() {
  const rows: Row[] = [];
  for (const f of TEST_SET) {
    const cites = await checkFiling(f.text);
    const failed = cites.find((c) => c.lookupError);
    if (failed) {
      console.error(`Live lookup failed (${failed.reason}) — no results written. Check COURTLISTENER_API_TOKEN.`);
      process.exit(1);
    }
    const used = new Set<string>();
    for (const l of f.labels) {
      const c = cites.find((x) => !used.has(x.id) && matches(l, x));
      if (c) used.add(c.id);
      let outcome: string;
      if (!c) outcome = l.truth === "fake" ? "FN (not extracted)" : "missed (not extracted)";
      else if (l.truth === "fake") outcome = flagged(c) ? "TP (fake flagged)" : "FN (fake verified)";
      else if (l.truth === "limit") outcome = flagged(c) ? "flagged" : "verified (expected: tool checks existence, not meaning)";
      else outcome = flagged(c) ? (c.status === "not_checked" ? "FP: not checked" : "FP: wrongly flagged") : "TN (real verified)";
      rows.push({ filing: f.id, label: l, c: c ?? null, outcome });
    }
    for (const c of cites) if (!used.has(c.id)) rows.push({ filing: f.id, label: null, c, outcome: "unlabeled extraction" });
  }

  const count = (p: (r: Row) => boolean) => rows.filter(p).length;
  const fakes = rows.filter((r) => r.label?.truth === "fake");
  const reals = rows.filter((r) => r.label?.truth === "real");
  const tp = count((r) => r.outcome.startsWith("TP"));
  const fn = count((r) => r.outcome.startsWith("FN"));
  const fpWrong = count((r) => r.outcome === "FP: wrongly flagged");
  const fpUnchecked = count((r) => r.outcome === "FP: not checked");
  const tn = count((r) => r.outcome.startsWith("TN"));
  const missedReal = count((r) => r.outcome === "missed (not extracted)");
  const unlabeled = count((r) => r.outcome === "unlabeled extraction");
  const byStatus: Record<string, number> = {};
  for (const r of fakes) if (r.c) byStatus[r.c.status] = (byStatus[r.c.status] ?? 0) + 1;

  const sanity = SANITY_TESTS.map((t) => {
    const w = sanityCheck(t.docType, t.text, 1);
    const pass = t.expectWarning ? w.some((x) => t.expectWarning!.test(x)) : w.length === 0;
    return { id: t.id, pass, warnings: w };
  });

  const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "—");
  const lines: string[] = [];
  lines.push(`# Evaluation results (${mode} mode)`, "");
  lines.push(`Run: ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC · ${TEST_SET.length} test filings · ${rows.filter((r) => r.label).length} labeled citations`, "");
  lines.push(mode === "live"
    ? "Sources: built-in offline index, then CourtListener's citation-lookup API."
    : "Sources: built-in offline index only (no CourtListener token). Citations outside the index are marked Not checked and sent to a person.", "");
  lines.push("## Summary", "", "| Measure | Result |", "|---|---|");
  lines.push(`| Planted fakes flagged for a person | **${tp} of ${fakes.length}** (${pct(tp, fakes.length)}) |`);
  lines.push(`| Planted fakes missed (false negatives) | **${fn}** |`);
  lines.push(`| Real citations verified automatically | ${tn} of ${reals.length} (${pct(tn, reals.length)}) |`);
  lines.push(`| Real citations wrongly flagged as not found or mismatched | **${fpWrong}** of ${reals.length} |`);
  lines.push(`| Real citations sent to a person as Not checked | ${fpUnchecked} of ${reals.length} |`);
  lines.push(`| Real citations not extracted at all | ${missedReal} |`);
  lines.push(`| Citations found that were not in the answer key | ${unlabeled} |`);
  lines.push(`| Filing sanity-check tests passed | ${sanity.filter((s) => s.pass).length} of ${sanity.length} |`, "");
  lines.push("How the flagged fakes were reported: " + Object.entries(byStatus).map(([k, v]) => `${k} ${v}`).join(", ") + ".", "");
  lines.push("## Every labeled citation", "", "| Filing | Citation | Truth | What it tests | Tool result | Outcome |", "|---|---|---|---|---|---|");
  for (const r of rows) {
    const raw = (r.c?.raw ?? r.label?.key ?? "").replace(/\|/g, "/").replace(/\s+/g, " ").slice(0, 90);
    lines.push(`| ${r.filing} | ${raw} | ${r.label?.truth ?? "—"} | ${r.label?.type ?? "—"} | ${r.c ? r.c.status : "—"} | ${r.outcome} |`);
  }
  lines.push("", "## Filing sanity check", "", "| Test | Pass | Warnings |", "|---|---|---|");
  for (const s of sanity) lines.push(`| ${s.id} | ${s.pass ? "yes" : "NO"} | ${s.warnings.join(" ").replace(/\|/g, "/") || "none"} |`);

  const out = path.join(process.cwd(), "eval", `RESULTS-${mode}.md`);
  fs.writeFileSync(out, lines.join("\n") + "\n");
  console.log(lines.slice(0, 16).join("\n"));
  console.log(`\nFull results: ${path.relative(process.cwd(), out)}`);
  const issues = rows.filter((r) => /^FN|wrongly|missed|unlabeled/.test(r.outcome));
  if (issues.length) {
    console.log("\nItems to look at:");
    for (const r of issues) console.log(`  ${r.filing}  ${r.outcome.padEnd(24)} ${r.c?.status ?? ""}  ${(r.c?.raw ?? r.label?.key ?? "").replace(/\s+/g, " ").slice(0, 80)}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
