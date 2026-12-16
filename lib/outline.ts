/**
 * Finds the headings in a filing's plain text, for the table of contents on the "Full petition" tab.
 *
 * Filings arrive as pasted text, so headings are found by layout, not markup:
 *   level 1  section titles: a short line in capitals ("ARGUMENT", "STATEMENT OF THE CASE"), or a known
 *            section name on a line of its own ("Conclusion", "Summary of Argument")
 *   level 2  Roman-numeral points ("I. Standard of review."); lettered points when there are no Roman ones
 *   level 3  lettered points under a Roman-numeral point ("A. The messages …")
 *   level 4  numbered paragraphs ("1. A petitioner must show …") and the WHEREFORE clause
 * Table-of-contents lines (dot leaders, trailing page numbers) are skipped: they would only link to themselves.
 */

export interface Heading {
  id: string;
  level: 1 | 2 | 3 | 4;
  label: string;
  /** Character range of the heading text inside the filing, for the anchor and its emphasis. */
  start: number;
  end: number;
}

const SECTION_NAMES =
  /^(introduction|background|facts|discussion|argument|conclusion|jurisdiction(al statement)?|standard of review|summary of (the )?argument|statement of (the )?(case|facts|issues?( presented)?)|table of (contents|authorities)|certificate of (service|compliance|word count)|prayer for relief|relief requested|verification|procedural history)\s*:?$/i;
const TOC_LINE = /\.{4,}|…{2,}|\s\d{1,3}(,\s*\d{1,3})*\s*$/; // dot leaders, or "… 4, 7, 12" page lists
const BANNER = /^TEST FILING\b/;

// Periods that don't end a sentence in legal writing ("Ind. Code", "Smith v. Jones", "Ct. App.", "A.S.").
const ABBREV = /(?:^|[\s(])(?:[A-Za-z]|v|vs|Ind|Ct|App|Co|Corp|Inc|Ins|No|Nos|Mut|Cas|Prop|Exch|Am|Nat'l|Ann|Ch|Cir|Dist|Supp|Gov|Dep't|St|Mr|Mrs|Ms|Dr|Jr|Sr|N\.E|S\.E|S\.W|N\.W|U\.S|F|P|So|Cal|Ill|Mass|R|T\.R|App\.\s?R|Ind\.\s?Code|e\.g|i\.e|cf|et al|id|Id)\.$/;

/** Text up to the end of the first sentence, skipping abbreviation periods. */
function firstSentence(s: string): string {
  const re = /[.?!:](?=\s|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const upto = s.slice(0, m.index + 1);
    if (m[0] === "." && ABBREV.test(upto)) continue;
    if (upto.length >= 3) return upto;
  }
  return s;
}

/** First sentence of a point heading, cut at a word boundary. */
function shortLabel(s: string, max = 90) {
  const sentence = firstSentence(s);
  if (sentence.length <= max) return sentence.replace(/[.:]$/, "");
  const cut = sentence.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(" ") > 40 ? cut.lastIndexOf(" ") : max).trimEnd() + "…";
}

export function outline(text: string): Heading[] {
  const out: Heading[] = [];
  let sawRoman = false;
  let lastLetter = ""; // "C." after "B." is a letter, not Roman 100
  const re = /[^\r\n]*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m[0] === "") { re.lastIndex++; if (re.lastIndex > text.length) break; continue; }
    const raw = m[0];
    const lead = raw.length - raw.trimStart().length;
    const line = raw.trim();
    const at = m.index + lead;
    if (!line || BANNER.test(line)) continue;

    const letters = line.replace(/[^A-Za-z]/g, "");
    const caps = letters.length >= 4 && letters === letters.toUpperCase() && line.length <= 100;
    const push = (level: Heading["level"], label: string, len: number) =>
      out.push({ id: `sec-${out.length + 1}`, level, label, start: at, end: at + len });

    if (/\.{4,}|…{2,}/.test(line) || (line.length < 120 && TOC_LINE.test(line))) continue;

    const point = line.match(/^((?:[IVXLC]{1,6}|[A-H])\.)(\s+)(\S.*)$/);
    if (point) {
      // Emphasize the numeral and the heading sentence, when the sentence is heading-length.
      const sentence = firstSentence(point[3]);
      const len = point[1].length + point[2].length + (sentence.length <= 120 ? sentence.length : 0);
      const mark = point[1].slice(0, -1);
      const letter = /^[A-H]$/.test(mark) && (!/^[IVXLC]$/.test(mark) || (lastLetter && mark.charCodeAt(0) === lastLetter.charCodeAt(0) + 1) || (mark === "A"));
      if (letter) lastLetter = mark; else { sawRoman = true; lastLetter = ""; }
      push(letter && sawRoman ? 3 : 2, `${point[1]} ${shortLabel(point[3])}`, len);
      continue;
    }
    if ((caps || SECTION_NAMES.test(line)) && !/[.;,]$/.test(line)) {
      push(1, line.replace(/:$/, ""), line.length);
      sawRoman = false; // a new section starts its own numbering
      lastLetter = "";
      continue;
    }
    const para = line.match(/^(\d{1,3})\.\s+(\S.*)$/);
    if (para) {
      push(4, `¶ ${para[1]} ${shortLabel(para[2], 70)}`, para[1].length + 1);
      continue;
    }
    if (/^WHEREFORE\b/.test(line)) push(4, "Relief requested", "WHEREFORE".length);
  }
  return out;
}
