import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { activeReviewer, listFilings, openFiling } from "@/lib/db";
import { liveLookupEnabled, STATUS_LABEL } from "@/lib/citations";
import { ago, fmt, Footer, TopBar } from "../components";

export const dynamic = "force-dynamic";

type View = "open" | "reviewed" | "all";

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const view: View = sp.view === "reviewed" || sp.view === "all" ? sp.view : "open";
  const { user, session } = await requireUser();
  const filings = await listFilings();
  const rows = filings.map((f) => ({ f, s: openFiling(f), rev: activeReviewer(f) }));
  const open = rows.filter((r) => r.f.status !== "completed");
  const reviewed = rows.filter((r) => r.f.status === "completed");
  const shown = view === "open" ? open : view === "reviewed" ? reviewed : rows;
  const totalFlags = rows.reduce((n, r) => n + r.f.summary.flagged, 0);
  const totalCites = rows.reduce((n, r) => n + r.f.summary.total, 0);
  const totalUnchecked = rows.reduce((n, r) => n + (r.f.summary.notChecked ?? 0), 0);

  return (
    <>
      <TopBar user={user} portal={session.portal} />
      <main className="wrap stack">
        {sp.denied && <div className="alert bad">That area is for administrators signed in through the Administrator portal.</div>}
        {sp.missing && <div className="alert warn">That filing could not be found.</div>}
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div>
            <h1>Filings</h1>
            <p className="muted" style={{ margin: 0 }}>
              Every filing has already been run through the citation checker. Citations with an exact match in a legal
              source are verified automatically; open a filing to review only the ones that need a law clerk or judge.
            </p>
          </div>
          <Link href="/filings/new" className="btn btn-primary">+ Check a filing</Link>
        </div>

        <div className="grid grid-4">
          <div className="card stat"><div className="n">{open.length}</div><div className="l">Awaiting staff review</div></div>
          <div className="card stat"><div className="n">{reviewed.length}</div><div className="l">Reviewed by staff</div></div>
          <div className="card stat"><div className="n">{totalCites - totalFlags}<span className="muted" style={{ fontSize: "1rem" }}> / {totalCites}</span></div><div className="l">Citations verified automatically (exact match)</div></div>
          <div className="card stat"><div className="n" style={{ color: "var(--bad)" }}>{totalFlags}</div><div className="l">Need a person{totalUnchecked ? ` (${totalUnchecked} not checked)` : ""}</div></div>
        </div>
        {!liveLookupEnabled() && totalUnchecked > 0 && (
          <div className="alert info small">
            Live CourtListener lookup is off, so citations outside the small offline sample index show as <b>Not checked</b>,
            not <b>Not found</b>. An administrator can turn live lookup on with a free CourtListener API token.
          </div>
        )}

        <nav className="subtabs" style={{ marginBottom: 0 }}>
          <Link href="/dashboard" className={view === "open" ? "on" : ""}>Needs review ({open.length})</Link>
          <Link href="/dashboard?view=reviewed" className={view === "reviewed" ? "on" : ""}>Reviewed ({reviewed.length})</Link>
          <Link href="/dashboard?view=all" className={view === "all" ? "on" : ""}>All checked filings ({rows.length})</Link>
        </nav>

        {shown.length === 0 && (
          <div className="card muted">
            {view === "reviewed" ? "No filings have been reviewed yet. Open one from Needs review and record a determination." : "Nothing here."}
          </div>
        )}

        <div className="stack">
          {shown.map(({ f, s, rev }) => {
            const flagged = s.citations.filter((c) => c.status !== "cleared");
            const decided = flagged.filter((c) => f.decisions[c.id]).length;
            const unchecked = flagged.filter((c) => c.status === "not_checked").length;
            return (
              <div key={f.id} className="card" style={{ padding: "1rem 1.1rem" }}>
                <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div style={{ minWidth: 0 }}>
                    <Link href={`/filings/${f.id}`} prefetch={false}><b className="serif" style={{ fontSize: "1.05rem" }}>{s.title}</b></Link>
                    <div className="small muted">
                      {s.caseNumber} · {f.court && f.court !== "—" ? `${f.court} · ` : ""}{f.county} County · {f.docType} · checked {fmt(f.checkedAt ?? f.createdAt)}
                      {f.isTest && <span className="badge info" style={{ marginLeft: 6 }}>Test filing</span>}
                    </div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <span className="badge ok">{f.summary.cleared} verified</span>
                    {f.summary.flagged - unchecked > 0 && <span className="badge bad">{f.summary.flagged - unchecked} not found / mismatch</span>}
                    {unchecked > 0 && <span className="badge warn">{unchecked} not checked</span>}
                    {f.summary.flagged === 0 && <span className="badge ok">no flags</span>}
                    {f.status === "completed" ? (
                      <span className={`badge ${f.determination?.value === "refer_tr_11_1" ? "bad" : "ok"}`}>
                        {f.determination?.value === "refer_tr_11_1" ? "Referred (T.R. 11.1)" : "Reviewed — no issues"}
                      </span>
                    ) : f.status === "in_review" ? (
                      <span className="badge warn">In review · {decided}/{flagged.length} flags decided</span>
                    ) : (
                      <span className="badge">Not yet reviewed</span>
                    )}
                  </div>
                </div>

                {(s.sanity ?? []).map((w, i) => <div key={i} className="small" style={{ color: "var(--warn)", marginTop: 6 }}>⚠ {w}</div>)}
                {flagged.length > 0 && (
                  <ul style={{ margin: "0.6rem 0 0", paddingLeft: "1.1rem" }} className="small">
                    {flagged.map((c) => (
                      <li key={c.id}>
                        <span className="serif">{c.raw}</span> — <span style={{ color: c.status === "not_checked" ? "var(--warn)" : "var(--bad)" }}>{STATUS_LABEL[c.status]}</span>
                        {f.decisions[c.id] && <span className="muted"> · staff: {f.decisions[c.id].decision.replace(/_/g, " ")}</span>}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="row small muted" style={{ marginTop: "0.6rem", justifyContent: "space-between" }}>
                  <span>
                    {f.determination
                      ? <>Reviewed by <b>{f.determination.byName}</b> · {fmt(f.determination.at)} · {f.determination.durationSec}s</>
                      : rev
                        ? <>Currently reviewing: <b>{rev.name}{rev.userId === user.id ? " (you)" : ""}</b> ({rev.title}) since {ago(rev.since)}</>
                        : "No one is reviewing this filing right now."}
                  </span>
                  <Link href={`/filings/${f.id}`} prefetch={false} className="btn btn-sm">
                    {f.status === "completed" ? "View results" : "Review"} →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </main>
      <Footer />
    </>
  );
}
