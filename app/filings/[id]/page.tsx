import Link from "next/link";
import { notFound } from "next/navigation";
import { requestContext, requireUser } from "@/lib/auth";
import { activeReviewer, audit, getAudit, getFiling, openFiling, updateFiling, type Decision } from "@/lib/db";
import { liveLookupEnabled, researchLinks, STATUS_HELP, STATUS_LABEL, type CheckStatus, type CitationResult } from "@/lib/citations";
import { completeReview, recordDecision, releaseReview, reopenReview, rerunCheck } from "../../actions";
import { ago, fmt, Footer, TopBar } from "../../components";
import { PetitionView } from "./petition";
import { FilingTabs } from "./tabs";

export const dynamic = "force-dynamic";

const DECISIONS: { v: Decision; label: string }[] = [
  { v: "verified_real", label: "Verified — it exists" },
  { v: "not_found_confirmed", label: "Could not locate — treat as nonexistent" },
  { v: "wrong_point", label: "Exists, but doesn't support the point" },
];
const DECISION_LABEL = Object.fromEntries(DECISIONS.map((d) => [d.v, d.label])) as Record<Decision, string>;

const markClass = (st: CheckStatus) => (st === "cleared" ? "cleared" : st === "not_checked" ? "unchecked" : "flagged");
const badgeClass = (st: CheckStatus) => (st === "cleared" ? "ok" : st === "not_checked" ? "warn" : "bad");

function Links({ c }: { c: CitationResult }) {
  return (
    <div className="links">
      <span className="muted">Look it up:</span>
      {researchLinks(c).map((l) => (
        <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer">{l.label}</a>
      ))}
    </div>
  );
}

function Highlighted({ text, cites }: { text: string; cites: CitationResult[] }) {
  const parts: React.ReactNode[] = [];
  let pos = 0;
  for (const c of cites) {
    if (c.start < pos) continue;
    parts.push(text.slice(pos, c.start));
    parts.push(
      <mark key={c.id} className={markClass(c.status)} title={STATUS_LABEL[c.status]}>
        <a href={`#${c.id}`}>{text.slice(c.start, c.end)}</a>
      </mark>
    );
    pos = c.end;
  }
  parts.push(text.slice(pos));
  return <div className="doc">{parts}</div>;
}

export default async function FilingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const { id } = await params;
  const { view } = await searchParams;
  const { user, session } = await requireUser();
  const found = await getFiling(id);
  if (!found) notFound();

  // --- reviewer presence + audit (atomic update so parallel reviewers don't clash) ----
  const ctx = await requestContext();
  const existing = activeReviewer(found);
  const otherReviewer = existing && existing.userId !== user.id ? existing : null;
  // Write the audit entry first: if it can't be recorded, the filing is not shown.
  const lastView = found.viewLog?.[user.id];
  const logView = !lastView || Date.now() - lastView > 2 * 60 * 1000;
  if (logView)
    await audit(user, "VIEW_FILING", id, otherReviewer ? `Opened while ${otherReviewer.name} is reviewing` : "Opened filing (decrypted for display)", ctx);
  const f =
    (await updateFiling(id, (x) => {
      let dirty = false;
      if (x.status !== "completed") {
        if (!activeReviewer(x)) { x.activeReviewer = { userId: user.id, name: user.name, title: user.title, since: Date.now() }; dirty = true; }
        if (!x.reviewStarts[user.id]) { x.reviewStarts[user.id] = Date.now(); dirty = true; }
      }
      if (logView) { x.viewLog[user.id] = Date.now(); dirty = true; }
      return dirty ? undefined : false;
    }, "review: opened")) ?? found;

  const s = openFiling(f);
  const flagged = s.citations.filter((c) => c.status !== "cleared");
  const cleared = s.citations.filter((c) => c.status === "cleared");
  const unchecked = flagged.filter((c) => c.status === "not_checked");
  const problems = flagged.filter((c) => c.status !== "not_checked");
  const live = liveLookupEnabled();
  const undecided = flagged.filter((c) => !f.decisions[c.id]).length;
  const trail = (await getAudit()).filter((e) => e.target === f.id).reverse();
  const reviewers = [...new Set(trail.filter((e) => e.actorId !== "system").map((e) => e.actor))];
  const done = f.status === "completed";

  return (
    <>
      <TopBar user={user} portal={session.portal} />
      <main className="wrap stack">
        <div className="small"><Link href="/dashboard">← Filings</Link></div>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <h1 className="serif" style={{ fontWeight: 500 }}>{s.title}</h1>
            <div className="muted small">
              {s.caption} · {s.caseNumber} · {f.court && f.court !== "—" ? `${f.court} · ` : ""}{f.county} County · {f.docType} · Filed by {s.filer}
              {f.isTest && <span className="badge info" style={{ marginLeft: 6 }}>Test filing</span>}
            </div>
          </div>
          <div className="row">
            <form action={rerunCheck}><input type="hidden" name="filingId" value={f.id} /><button className="btn btn-sm">Re-run check</button></form>
            {!done && <form action={releaseReview}><input type="hidden" name="filingId" value={f.id} /><button className="btn btn-sm">Stop reviewing</button></form>}
          </div>
        </div>

        {otherReviewer && (
          <div className="alert warn">
            <b>{otherReviewer.name}</b> ({otherReviewer.title}) has been reviewing this filing since {fmt(otherReviewer.since)}.
            Your access has been recorded in the audit trail.
          </div>
        )}

        {(s.sanity ?? []).map((w, i) => (
          <div key={i} className="alert warn"><b>Filing check:</b> {w}</div>
        ))}
        {!live && unchecked.length > 0 && (
          <div className="alert info">
            <b>Live lookup is off.</b> {unchecked.length} citation{unchecked.length === 1 ? " is" : "s are"} marked “Not checked”:
            they aren't in the offline sample index, and no CourtListener API token is set, so nothing was searched.
            Not checked does not mean not found. Use the research links on each one.
          </div>
        )}

        <FilingTabs
          initial={view === "petition" ? "petition" : "check"}
          petition={<PetitionView text={s.text} cites={s.citations} />}
          check={<>
        <div className="grid grid-4">
          <div className="card stat"><div className="n">{s.citations.length}</div><div className="l">Citations found in the filing</div></div>
          <div className="card stat"><div className="n" style={{ color: "var(--ok)" }}>{cleared.length}</div><div className="l">Verified: exact match in a legal source</div></div>
          <div className="card stat"><div className="n" style={{ color: "var(--bad)" }}>{problems.length}</div><div className="l">Problems: not found or mismatched</div></div>
          <div className="card stat"><div className="n" style={{ color: "var(--warn)" }}>{unchecked.length}</div><div className="l">Not checked: look up by hand</div></div>
        </div>

        <details className="card" style={{ padding: "0.8rem 1rem" }}>
          <summary><b>What the results mean</b> <span className="small muted">· {flagged.length - undecided}/{flagged.length} flags reviewed</span></summary>
          <ul className="legend" style={{ marginTop: "0.75rem" }}>
            {(Object.keys(STATUS_LABEL) as CheckStatus[]).map((k) => (
              <li key={k}><span><span className={`badge ${badgeClass(k)}`}>{STATUS_LABEL[k]}</span></span><span>{STATUS_HELP[k]}</span></li>
            ))}
          </ul>
          <p className="small muted" style={{ marginBottom: 0 }}>
            “Verified” means the citation was found, not that the case says what the filing claims. Reading the argument is still the reviewer's job.
          </p>
        </details>

        <div className="grid grid-2">
          <section className="stack">
            <h2>Filing text</h2>
            <Highlighted text={s.text} cites={s.citations} />
            <p className="small muted">
              <mark className="cleared">green</mark> verified, exact match · <mark className="flagged">red</mark> not found or mismatched · <mark className="unchecked">amber</mark> not checked
            </p>
          </section>

          <section className="stack">
            <h2>Citations to review ({flagged.length})</h2>
            {flagged.length === 0 && <div className="alert ok">Every citation was verified with an exact match. Reviewers still read the argument: “found” is not “correct.”</div>}
            {flagged.map((c) => {
              const d = f.decisions[c.id];
              return (
                <div key={c.id} id={c.id} className={`cite ${c.status === "not_checked" ? "unchecked" : "flag"}`}>
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <span className={`badge ${badgeClass(c.status)}`} title={STATUS_HELP[c.status]}>{STATUS_LABEL[c.status]}</span>
                    <span className="small muted">{c.kind} · {c.source}</span>
                  </div>
                  <div className="raw" style={{ marginTop: 6 }}>{c.raw}</div>
                  <div className="small" style={{ marginTop: 4 }}>{c.reason}</div>
                  {c.matched && <div className="small muted">Source has: {c.matched}</div>}
                  <Links c={c} />
                  {d ? (
                    <div className="small" style={{ marginTop: 8 }}>
                      <span className={`badge ${d.decision === "verified_real" ? "ok" : "bad"}`}>{DECISION_LABEL[d.decision]}</span>{" "}
                      <span className="muted">— {d.byName}, {fmt(d.at)}</span>
                    </div>
                  ) : null}
                  {!done && (
                    <div className="decision-row">
                      {DECISIONS.map((opt) => (
                        <form key={opt.v} action={recordDecision}>
                          <input type="hidden" name="filingId" value={f.id} />
                          <input type="hidden" name="citationId" value={c.id} />
                          <input type="hidden" name="decision" value={opt.v} />
                          <button className={`btn btn-sm ${d?.decision === opt.v ? "btn-primary" : ""}`}>{opt.label}</button>
                        </form>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            <details className="card" style={{ padding: "0.8rem 1rem" }}>
              <summary><b>Verified automatically: exact match ({cleared.length})</b></summary>
              <div className="stack" style={{ marginTop: "0.75rem" }}>
                {cleared.map((c) => (
                  <div key={c.id} id={c.id} className="cite clear">
                    <div className="row" style={{ justifyContent: "space-between" }}>
                      <span className="badge ok">{STATUS_LABEL[c.status]}</span>
                      <span className="small muted">{c.kind} · {c.source}</span>
                    </div>
                    <div className="raw" style={{ marginTop: 6 }}>{c.raw}</div>
                    {c.matched && <div className="small muted">{c.matched}</div>}
                    <Links c={c} />
                  </div>
                ))}
              </div>
            </details>

            <div className="card">
              <h3>Determination</h3>
              {done && f.determination ? (
                <div className="stack">
                  <div className={`alert ${f.determination.value === "refer_tr_11_1" ? "bad" : "ok"}`}>
                    {f.determination.value === "refer_tr_11_1"
                      ? "Citation issues found — referred to the magistrate under Trial Rule 11.1."
                      : "No citation issues found."}
                    <div className="small">
                      {f.determination.byName} · {fmt(f.determination.at)} · review time {Math.floor(f.determination.durationSec / 60)}m {f.determination.durationSec % 60}s
                    </div>
                  </div>
                  <form action={reopenReview}><input type="hidden" name="filingId" value={f.id} /><button className="btn btn-sm">Reopen review</button></form>
                </div>
              ) : (
                <form action={completeReview} className="stack">
                  <input type="hidden" name="filingId" value={f.id} />
                  {undecided > 0 && <div className="small muted">{undecided} flagged citation(s) still have no decision.</div>}
                  <div className="row">
                    <button className="btn" name="determination" value="no_issues">No citation issues</button>
                    <button className="btn btn-primary" name="determination" value="refer_tr_11_1">Refer to magistrate (T.R. 11.1)</button>
                  </div>
                  <div className="small muted">No filing is rejected by the tool. Filers see nothing new.</div>
                </form>
              )}
            </div>

            <div className="card">
              <h3>Audit trail for this filing</h3>
              <p className="small muted" style={{ marginTop: 0 }}>
                Court staff who have accessed it: {reviewers.length ? reviewers.join(", ") : "—"}
              </p>
              <ul className="timeline">
                {trail.slice(0, 25).map((e) => (
                  <li key={e.seq}>
                    <b>{e.actor}</b> <span className="badge">{e.action}</span>
                    <div className="muted">{e.detail}</div>
                    <div className="small muted">{fmt(e.ts)} ({ago(e.ts)}) · #{e.seq}</div>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
          </>}
        />
      </main>
      <Footer />
    </>
  );
}
