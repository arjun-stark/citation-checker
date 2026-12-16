import { STATUS_LABEL, type CheckStatus, type CitationResult } from "@/lib/citations";
import { outline } from "@/lib/outline";
import { PetitionToc } from "./tabs";

const markClass = (st: CheckStatus) => (st === "cleared" ? "cleared" : st === "not_checked" ? "unchecked" : "flagged");
const DOC_ID = "petition-doc";

type Piece =
  | { kind: "cite"; start: number; end: number; c: CitationResult }
  | { kind: "head"; start: number; end: number; id: string; level: number };

/** The whole filing, with headings anchored for the table of contents and citations highlighted. */
export function PetitionView({ text, cites }: { text: string; cites: CitationResult[] }) {
  const heads = outline(text);

  // Citations never overlap each other; a heading's emphasis stops where a citation begins.
  const pieces: Piece[] = [];
  let last = -1;
  for (const c of [...cites].sort((a, b) => a.start - b.start)) {
    if (c.start < last) continue;
    pieces.push({ kind: "cite", start: c.start, end: c.end, c });
    last = c.end;
  }
  const citeAt = pieces.slice();
  for (const h of heads) {
    let { start, end } = h;
    for (const p of citeAt) {
      if (p.start <= start && start < p.end) { start = end = p.start; break; } // heading begins inside a citation
      if (start < p.start && p.start < end) end = p.start;
    }
    pieces.push({ kind: "head", start, end, id: h.id, level: h.level });
  }
  // Headings sort before a citation that starts at the same place, so the anchor sits in front of it.
  pieces.sort((a, b) => a.start - b.start || (a.kind === "head" ? -1 : 1));

  const parts: React.ReactNode[] = [];
  let pos = 0;
  for (const p of pieces) {
    parts.push(text.slice(pos, p.start));
    if (p.kind === "head") {
      parts.push(<strong key={p.id} id={p.id} className={`doc-h l${p.level}`}>{text.slice(p.start, p.end)}</strong>);
    } else {
      parts.push(<mark key={p.c.id} className={markClass(p.c.status)} title={STATUS_LABEL[p.c.status]}>{text.slice(p.start, p.end)}</mark>);
    }
    pos = p.end;
  }
  parts.push(text.slice(pos));

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return (
    <div className="petition">
      <aside className="card petition-toc">
        <div className="toc-head">
          <h3 style={{ margin: 0 }}>Contents</h3>
          <span className="small muted">{heads.length} heading{heads.length === 1 ? "" : "s"}</span>
        </div>
        <PetitionToc items={heads.map((h) => ({ id: h.id, level: h.level, label: h.label }))} docId={DOC_ID} />
      </aside>
      <section className="stack" style={{ minWidth: 0 }}>
        <div className="doc petition-doc" id={DOC_ID} tabIndex={0} aria-label="Full text of the filing">{parts}</div>
        <p className="small muted" style={{ margin: 0 }}>
          {words.toLocaleString()} words · {cites.length} citation{cites.length === 1 ? "" : "s"} highlighted:{" "}
          <mark className="cleared">green</mark> verified · <mark className="flagged">red</mark> not found or mismatched ·{" "}
          <mark className="unchecked">amber</mark> not checked. Decisions are made on the Citation check tab.
        </p>
      </section>
    </div>
  );
}
