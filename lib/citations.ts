/**
 * Rule-based citation checker. No AI judgment: citations are extracted with patterns and
 * looked up for an exact match. Exact matches are verified automatically; everything else
 * goes to a person. The checker reports "found", never "correct" — it does not test whether
 * the case supports the argument.
 *
 * Sources, in order:
 *  1. The small built-in reference index (lib/reference.ts).
 *  2. CourtListener's citation-lookup API, one batch request per filing, when
 *     COURTLISTENER_API_TOKEN is set (free account at courtlistener.com).
 * Without a token, a citation outside the index is "Not checked", never "Not found".
 */
import { CASES, RULES, STATUTES } from "./reference";

export type CitationKind = "case" | "statute" | "rule";
export type CheckStatus = "cleared" | "not_found" | "not_checked" | "name_mismatch" | "year_mismatch";

export interface CitationResult {
  id: string;
  kind: CitationKind;
  raw: string;
  start: number;
  end: number;
  key: string; // normalized, e.g. "790 N.E.2d 148" or "Ind. Code § 34-26-5-9"
  caseName?: string;
  year?: string;
  status: CheckStatus;
  reason: string;
  source: string;
  matched?: string;
  sourceUrl?: string;
  lookupError?: boolean; // live lookup failed (rate limit, outage, bad token): retry later
}

export const STATUS_LABEL: Record<CheckStatus, string> = {
  cleared: "Verified — exact match",
  not_found: "Not found",
  not_checked: "Not checked",
  name_mismatch: "Case name mismatch",
  year_mismatch: "Year mismatch",
};

export const STATUS_HELP: Record<CheckStatus, string> = {
  cleared: "Found in a legal source with the same reporter citation, a matching case name and year. No action needed unless you want to confirm the case supports the argument.",
  not_found: "The source checked has no case at this citation. Look it up before treating it as fabricated — free databases are incomplete.",
  not_checked: "The checker could not look this up automatically. Use the research links to check it by hand.",
  name_mismatch: "The citation exists, but belongs to a differently named case — a common sign of an invented or garbled citation.",
  year_mismatch: "The case exists, but the year given doesn't match the decision year.",
};

/* ------------------------------------------------------------ extraction */

// Indiana reporters first, then the other regional and federal reporters: a fake citation to an
// out-of-state reporter must still be extracted, or it would be silently skipped.
const REPORTER = String.raw`N\.\s?E\.(?:\s?[23]d)?|Ind\.\s?App\.|Ind\.|U\.\s?S\.|S\.\s?Ct\.|L\.\s?Ed\.\s?2d|F\.\s?Supp\.(?:\s?[23]d)?|F\.\s?App'x|F\.(?:\s?(?:2d|3d|4th))?|N\.\s?W\.(?:\s?2d)?|S\.\s?W\.(?:\s?[23]d)?|S\.\s?E\.(?:\s?2d)?|So\.(?:\s?[23]d)?|A\.(?:\s?[23]d)?|P\.(?:\s?[23]d)?|Ill\.\s?App\.\s?3d|Ill\.\s?2d|Cal\.\s?Rptr\.(?:\s?[23]d)?|Mass\.\s?App\.\s?Ct\.|Mass\.`;
/** Westlaw-only citations ("2024 WL 3381902"): free sources can't look these up. */
const WL_RE = /\b(\d{4})\s+WL\s+(\d{3,9})\b(?:\s*,\s*at\s*\*\d+)?(?:\s*\(([^()]{0,60}?)\))?/g;
const CASE_RE = new RegExp(
  String.raw`\b(\d{1,4})\s+(${REPORTER})\s+(\d{1,5})(?:\s*,\s*\d{1,5}(?:\s*[-–]\s*\d{1,5})?)?(?:\s*\(([^()]{0,40}?)\s*(\d{4})\))?`,
  "g"
);
const STATUTE_RE =
  /\b(?:Ind(?:iana)?\.?\s+Code(?:\s+Ann\.)?|I\.\s?C\.)\s*(?:§{1,2}|[Ss]ec(?:tion|\.)?)?\s*(\d{1,2}-\d{1,2}(?:\.\d+)?-\d{1,2}(?:\.\d+)?-\d{1,3}(?:\.\d+)?)/g;
const RULE_RE =
  /\b(?:Ind(?:iana)?\.?\s+)?(Trial|Appellate|Evidence)\s+Rule\s+(\d{1,3}(?:\.\d+)?)|\b(T\.\s?R\.|App\.\s?R\.|Evid\.\s?R\.)\s*(\d{1,3}(?:\.\d+)?)/g;

/** Bluebook-style abbreviations that end in a period but do not end a sentence. */
const ABBREV = new Set(
  ("Ins Mut Co Corp Inc Ltd Ass'n Assocs Bros Cnty Dep't Dist Exch Fam Fed Hosp Int'l Mfg Nat'l Prop Cas Sav Sys Twp " +
    "Univ Am Gen Mem'l Med Ctr Bd Comm'n Comm'r Auth Dev Envtl Equip Fin Gov't Grp Indus Inv Mgmt Mktg Pub Rd Reg'l Res " +
    "Serv Servs Soc'y Transp Tel Util Ind Ill Mich Ky Ohio Ry Sch Sec St Ave Prods Cmty Elec Emps Agric Admin Ent Lab Liab " +
    "Chem Constr Educ Hous Ret Tr Tech Mun Pa Cal Fla Tex Wis Minn Mo Ark Ala Ga Ok Okla Ariz Colo Conn Del Mass Md Neb Nev " +
    "Ore Tenn Va Wash Wyo Mont Mortg Ret Ent Fid Guar Indem Litig Lodg Mach Mkt Mech Mgt Off Org Pharm Pros Prot Rehab " +
    "Rest Sanit Ss Supp Surv Tel Transcon Unemployment Unif Vill Def Pet Resp Appellee Appellant rel")
    .split(/\s+/)
);
const SIGNALS = new Set(["see", "also", "cf.", "but", "accord", "compare", "e.g.,", "contra", "and", "with", "under", "in", "citing", "quoting"]);
const HEADINGS = /(^|\n)[ \t]*(table of authorities|table of contents|cases|cases cited|statutes|rules|other authorities|authorities cited|constitutional provisions)[ \t\r]*(?=\r?\n)/gi;

function isAbbrev(w: string) {
  const bare = w.replace(/[.,;:]+$/, "");
  return ABBREV.has(bare) || /^([A-Z]\.)+$/.test(w.replace(/,$/, "")) || /^[A-Z]\.$/.test(w);
}

/** Look backwards from a reporter citation for "X v. Y," and return "X v. Y". */
function findCaseName(before: string): string | undefined {
  // Headings and dot-leader page lists end a name; ordinary line wraps don't.
  const flat = before
    .replace(HEADINGS, "$1 ; ")
    .replace(/\.{3,}[\s\d,–-]*/g, " ; ")
    .replace(/\s+/g, " ");
  const m = flat.match(/,\s*$/);
  if (!m) return undefined;
  const body = flat.slice(0, m.index);
  const vi = body.lastIndexOf(" v. ");
  if (vi < 0) {
    const r = body.match(/(In re [A-Z][\w.'& ]{1,80})$/);
    return r?.[1];
  }
  const right = body.slice(vi + 4).trim();
  if (!right || right.length > 90 || /[;()]/.test(right)) return undefined;
  const words = body.slice(0, vi).split(" ");
  const picked: string[] = [];
  for (let i = words.length - 1; i >= 0 && picked.length < 8; i--) {
    const w = words[i].replace(/^[("'“\[]+/, "");
    if (!w || /[;:)]/.test(w)) break;
    if (SIGNALS.has(w.toLowerCase())) break;
    if (/\.$/.test(w) && !isAbbrev(w) && picked.length > 0) break; // sentence end
    if (/,$/.test(w) && picked.length > 0 && !isAbbrev(w)) break;
    if (/^[A-Z0-9]/.test(w) || /^(of|the|and|&|ex|rel\.|for|de|la)$/.test(w)) picked.unshift(w.replace(/[;:]$/, ""));
    else break;
  }
  if (!picked.length) return undefined;
  return `${picked.join(" ")} v. ${right}`;
}

/* ------------------------------------------------------------ name matching */

const NAME_STOP = new Set(
  ("the of and a an in re ex rel inc co corp company corporation ins insurance mut mutual cas casualty prop property ltd llc " +
    "pc p c assn association natl national am american gen general state indiana ind city town county cnty dept department " +
    "exch exchange fam family bd board comm commn commr inc et al v vs").split(" ")
);

export function normName(n: string) {
  return n.toLowerCase().replace(/\bversus\b/g, "v").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

function distinctive(party: string) {
  return normName(party).split(" ").filter((t) => t.length > 1 && !NAME_STOP.has(t));
}

/**
 * Fuzzy case-name comparison, tolerant of Bluebook abbreviations ("Ins. Co." vs "Insurance
 * Company"). Matches when each cited party shares a distinctive word with the source name.
 */
/** Same word, allowing one typo in longer names ("Bowers" for "Bower", "Myslewy" for "Mysliwy"). */
function closeWord(a: string, b: string) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

export function namesMatch(cited: string, source: string) {
  const srcWords = normName(source).split(" ");
  const src = { has: (t: string) => srcWords.some((w) => closeWord(t, w)) };
  const parties = cited.split(/\s+v\.?\s+/i);
  if (parties.length < 2) return distinctive(cited).some((t) => src.has(t));
  return parties.every((p) => {
    const d = distinctive(p);
    return d.length === 0 || d.some((t) => src.has(t));
  });
}

/* ------------------------------------------------------------ live lookup */

interface LiveCluster { name?: string; year?: string; url?: string }
interface LiveHit { status: number; clusters: LiveCluster[] }

const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * One CourtListener citation-lookup request per ≤60,000-character chunk of the filing.
 * Returns a map keyed by compacted citation ("790ne2d148"), or null when no token is set.
 */
async function liveBatch(text: string): Promise<{ hits: Map<string, LiveHit>; error?: string } | null> {
  const token = process.env.COURTLISTENER_API_TOKEN;
  if (!token) return null;
  const api = process.env.COURTLISTENER_API_URL || "https://www.courtlistener.com/api/rest/v4/citation-lookup/";
  const hits = new Map<string, LiveHit>();
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += 60_000) chunks.push(text.slice(i, i + 60_000));
  for (const chunk of chunks) {
    try {
      const res = await fetch(api, {
        method: "POST",
        headers: { Authorization: `Token ${token}`, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ text: chunk }),
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      });
      if (res.status === 429) return { hits, error: "CourtListener's rate limit was reached. Use Re-run check in a minute." };
      if (res.status === 401 || res.status === 403) return { hits, error: "CourtListener rejected the API token." };
      if (!res.ok) return { hits, error: `CourtListener returned an error (${res.status}).` };
      const data = (await res.json()) as {
        citation: string;
        normalized_citations?: string[];
        status: number;
        clusters?: { case_name?: string; date_filed?: string; absolute_url?: string }[];
      }[];
      for (const d of data) {
        const hit: LiveHit = {
          status: d.status,
          clusters: (d.clusters ?? []).map((c) => ({
            name: c.case_name,
            year: c.date_filed?.slice(0, 4),
            url: c.absolute_url ? `https://www.courtlistener.com${c.absolute_url}` : undefined,
          })),
        };
        for (const k of [d.citation, ...(d.normalized_citations ?? [])]) hits.set(compact(k), hit);
      }
    } catch {
      return { hits, error: "CourtListener could not be reached." };
    }
  }
  return { hits };
}

/* ------------------------------------------------------------ check */

function normReporter(r: string) {
  return r.replace(/\s+/g, "");
}

export async function checkFiling(text: string): Promise<CitationResult[]> {
  const out: Omit<CitationResult, "id">[] = [];

  // 1. Extract cases.
  const pending: Omit<CitationResult, "id">[] = [];
  for (const m of text.matchAll(CASE_RE)) {
    const [raw, vol, rep, page, , year] = m;
    const start = m.index!;
    const before = text.slice(Math.max(0, start - 220), start);
    const caseName = findCaseName(before);
    let realStart = start;
    if (caseName) {
      // The name starts at the left party's first word, just before the last " v." in the window.
      const vMatches = [...before.matchAll(/\sv\.\s/g)];
      const vAt = vMatches.length ? vMatches[vMatches.length - 1].index! : -1;
      const first = caseName.split(" ")[0];
      const idx = before.lastIndexOf(first, vAt >= 0 ? vAt : before.length);
      if (idx >= 0) realStart = start - (before.length - idx);
    }
    const key = `${vol} ${normReporter(rep)} ${page}`;
    const base = {
      kind: "case" as const,
      raw: text.slice(realStart, start + raw.length).replace(/\s+/g, " "),
      start: realStart,
      end: start + raw.length,
      key,
      caseName,
      year,
    };
    const rec = CASES.find((c) => `${c.volume} ${c.reporter} ${c.page}` === key);
    if (rec) {
      const label = `${rec.name}, ${key} (${rec.court} ${rec.year})`;
      if (caseName && !namesMatch(caseName, rec.name))
        out.push({ ...base, status: "name_mismatch", source: "Reference index", matched: label,
          reason: `This citation belongs to ${rec.name}, not "${caseName}".` });
      else if (year && Math.abs(Number(year) - Number(rec.year)) > 1) // decision vs. reporter year can differ by one
        out.push({ ...base, status: "year_mismatch", source: "Reference index", matched: label,
          reason: `Case found, but it was decided in ${rec.year}, not ${year}.` });
      else out.push({ ...base, status: "cleared", source: "Reference index", matched: label, reason: "Exact match found." });
    } else pending.push({ ...base, status: "not_checked", source: "—", reason: "" });
  }

  // 2. Live lookup for the rest (one batch call).
  const live = pending.length ? await liveBatch(text) : null;
  for (const p of pending) {
    const hit = live?.hits.get(compact(p.key));
    if (!live) {
      out.push({ ...p, source: "Not checked", reason: "Not in the offline sample index, and live CourtListener lookup is not turned on." });
    } else if (!hit) {
      out.push({ ...p, source: "CourtListener", lookupError: !!live.error, reason: live.error ?? "CourtListener did not recognize this as a citation it can look up." });
    } else if (hit.status === 404) {
      out.push({ ...p, status: "not_found", source: "CourtListener",
        reason: "CourtListener has no case at this citation. Flagged for review, not marked fake: free databases are incomplete." });
    } else if ((hit.status === 200 || hit.status === 300) && hit.clusters.length) {
      // With several candidates (300), prefer the one whose name matches the filing.
      const c = hit.clusters.find((x) => p.caseName && x.name && namesMatch(p.caseName, x.name)) ?? hit.clusters[0];
      const h = { name: c.name, year: c.year, url: c.url };
      const label = h.name ? `${h.name}${h.year ? ` (${h.year})` : ""}` : p.key;
      if (p.caseName && h.name && !namesMatch(p.caseName, h.name))
        out.push({ ...p, status: "name_mismatch", source: "CourtListener", matched: label, sourceUrl: h.url,
          reason: `CourtListener has this citation as ${h.name}, not "${p.caseName}".` });
      else if (p.year && h.year && Math.abs(Number(p.year) - Number(h.year)) > 1)
        out.push({ ...p, status: "year_mismatch", source: "CourtListener", matched: label, sourceUrl: h.url,
          reason: `Case found, but CourtListener dates it ${h.year}, not ${p.year}.` });
      else out.push({ ...p, status: "cleared", source: "CourtListener", matched: label, sourceUrl: h.url, reason: "Exact match found." });
    } else {
      out.push({ ...p, source: "CourtListener", lookupError: !!live.error, reason: live.error ?? `CourtListener could not check this citation (status ${hit.status}).` });
    }
  }

  // 2b. Westlaw-only citations: always go to a person.
  for (const m of text.matchAll(WL_RE)) {
    const start = m.index!;
    const before = text.slice(Math.max(0, start - 220), start);
    out.push({
      kind: "case", raw: m[0], start, end: start + m[0].length, key: `${m[1]} WL ${m[2]}`,
      caseName: findCaseName(before), year: m[1], status: "not_checked", source: "Not checked",
      reason: "Westlaw-only citation (unpublished or not yet in a reporter). Free sources can't look these up; check it on Westlaw.",
    });
  }

  // 3. Statutes.
  for (const m of text.matchAll(STATUTE_RE)) {
    const sec = m[1];
    const title = STATUTES[sec];
    const titleNo = Number(sec.split("-")[0]);
    const base = { kind: "statute" as const, raw: m[0], start: m.index!, end: m.index! + m[0].length, key: `Ind. Code § ${sec}` };
    if (title) out.push({ ...base, status: "cleared", source: "Indiana Code index", matched: `Ind. Code § ${sec} — ${title}`, reason: "Section exists." });
    else if (titleNo < 1 || titleNo > 36)
      out.push({ ...base, status: "not_found", source: "Indiana Code structure", reason: `The Indiana Code has titles 1–36; there is no title ${titleNo}.` });
    else out.push({ ...base, status: "not_checked", source: "Not checked", reason: "Valid Indiana Code format, but this section isn't in the offline list. Check it on iga.in.gov." });
  }

  // 4. Court rules.
  for (const m of text.matchAll(RULE_RE)) {
    const set = m[1] ?? ({ "T.R.": "Trial", "App.R.": "Appellate", "Evid.R.": "Evidence" } as Record<string, string>)[m[3].replace(/\s/g, "")];
    const num = m[2] ?? m[4];
    const title = RULES[`${set} ${num}`];
    out.push({
      kind: "rule", raw: m[0], start: m.index!, end: m.index! + m[0].length, key: `Ind. ${set} Rule ${num}`,
      status: title ? "cleared" : "not_checked",
      source: title ? "Indiana Rules of Court index" : "Not checked",
      matched: title ? `Ind. ${set} Rule ${num} — ${title}` : undefined,
      reason: title ? "Rule exists." : "This rule isn't in the offline list. Check it in the Indiana Rules of Court.",
    });
  }

  return out.sort((a, b) => a.start - b.start).map((c, i) => ({ ...c, id: `cit-${i + 1}` }));
}

/* ------------------------------------------------------------ research links */

export function researchLinks(c: CitationResult): { label: string; href: string }[] {
  const q = encodeURIComponent(c.key);
  if (c.kind === "case") {
    const [vol, rep, page] = c.key.split(" ");
    if (rep === "WL")
      return [
        { label: "Westlaw", href: `https://1.next.westlaw.com/Link/Document/FullText?findType=Y&cite=${q}` },
        { label: "Lexis+", href: `https://advance.lexis.com/search/?pdsearchterms=${q}` },
      ];
    return [
      { label: "CourtListener", href: c.sourceUrl ?? `https://www.courtlistener.com/c/${encodeURIComponent(rep)}/${vol}/${page}/` },
      { label: "Westlaw", href: `https://1.next.westlaw.com/Link/Document/FullText?findType=Y&cite=${q}` },
      { label: "Lexis+", href: `https://advance.lexis.com/search/?pdsearchterms=${q}` },
    ];
  }
  if (c.kind === "statute") {
    const sec = c.key.replace("Ind. Code § ", "");
    return [
      { label: "Indiana Code (IGA)", href: `https://iga.in.gov/laws/${new Date().getFullYear()}/ic/titles/${sec.split("-")[0]}` },
      { label: "Westlaw", href: `https://1.next.westlaw.com/Link/Document/FullText?findType=Y&cite=${encodeURIComponent("IN ST " + sec)}` },
      { label: "Lexis+", href: `https://advance.lexis.com/search/?pdsearchterms=${encodeURIComponent("Ind. Code Ann. § " + sec)}` },
    ];
  }
  return [{ label: "Indiana Rules of Court", href: "https://rules.incourts.gov/" }];
}

export const liveLookupEnabled = () => !!process.env.COURTLISTENER_API_TOKEN;
