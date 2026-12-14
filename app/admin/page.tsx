import Link from "next/link";
import { requestContext, requireAdmin } from "@/lib/auth";
import { keyStatus } from "@/lib/crypto";
import { storageLabel } from "@/lib/store";
import {
  activeReviewer,
  audit,
  getAudit,
  getUsers,
  hasTamperBackup,
  listFilings,
  openFiling,
  toPublic,
  verifyAudit,
} from "@/lib/db";
import { liveLookupEnabled } from "@/lib/citations";
import { adminRestore, adminTamper, adminUserAction } from "../actions";
import { ago, fmt, Footer, TopBar } from "../components";
import { CreateUserForm } from "./CreateUserForm";

export const dynamic = "force-dynamic";

type SP = Record<string, string | undefined>;

export default async function AdminPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { user } = await requireAdmin();
  const tab = ["audit", "users", "security"].includes(sp.tab ?? "") ? sp.tab! : "overview";
  if (tab === "audit") await audit(user, "VIEW_AUDIT_LOG", "-", sp.actor || sp.action ? `Filtered: ${sp.actor ?? ""} ${sp.action ?? ""}`.trim() : "Viewed audit trail", await requestContext());

  return (
    <>
      <TopBar user={user} portal="admin" />
      <main className="wrap stack">
        <h1>Administration</h1>
        <nav className="subtabs">
          {[["overview", "Pilot overview"], ["audit", "Audit trail"], ["users", "Users"], ["security", "Security & encryption"]].map(([k, l]) => (
            <Link key={k} href={k === "overview" ? "/admin" : `/admin?tab=${k}`} className={tab === k ? "on" : ""}>{l}</Link>
          ))}
        </nav>
        {tab === "overview" && <Overview />}
        {tab === "audit" && <AuditTab sp={sp} />}
        {tab === "users" && <UsersTab selfId={user.id} />}
        {tab === "security" && <SecurityTab />}
      </main>
      <Footer />
    </>
  );
}

/* ---------------------------------------------------------------- overview */

async function Overview() {
  const filings = await listFilings();
  const users = (await getUsers()).filter((u) => u.role === "staff");
  let planted = 0, caught = 0, missed = 0, realCites = 0, falseFlags = 0, realUnchecked = 0, staffConfirmed = 0;
  const rows = filings.map((f) => {
    const s = openFiling(f);
    const key = s.plantedFakes;
    let fp = 0, fc = 0, fm = 0, ff = 0;
    if (key) {
      for (const c of s.citations) {
        const isFake = key.some((p) => c.raw.includes(p));
        const flagged = c.status !== "cleared";
        if (isFake) { fp++; if (flagged) fc++; else fm++; const d = f.decisions[c.id]; if (flagged && d && d.decision !== "verified_real") staffConfirmed++; }
        else { realCites++; if (c.status === "not_checked") realUnchecked++; else if (flagged) ff++; }
      }
      planted += fp; caught += fc; missed += fm; falseFlags += ff;
    }
    return { f, s, fp, fc, fm, ff, rev: activeReviewer(f) };
  });
  const perTester = users.map((u) => {
    const done = filings.filter((f) => f.determination?.by === u.id);
    const avg = done.length ? Math.round(done.reduce((n, f) => n + f.determination!.durationSec, 0) / done.length) : 0;
    const decisions = filings.reduce((n, f) => n + Object.values(f.decisions).filter((d) => d.by === u.id).length, 0);
    return { u, done: done.length, avg, decisions };
  });

  return (
    <div className="stack">
      <p className="muted" style={{ margin: 0 }}>
        Success criteria from the pilot memo: the tool flags every planted fake, wrongly flags few real cases, and cuts review time per filing.
      </p>
      <div className={`alert ${liveLookupEnabled() ? "ok" : "info"} small`}>
        {liveLookupEnabled()
          ? "Live lookup is on: citations outside the offline index are checked against CourtListener's citation-lookup API."
          : <>Live lookup is off. Citations outside the offline sample index are marked <b>Not checked</b>. To turn it on, create a free CourtListener account, copy its API token, and add it to the Vercel project as <code>COURTLISTENER_API_TOKEN</code>, then re-run checks.</>}
      </div>
      <div className="grid grid-4">
        <div className="card stat"><div className="n" style={{ color: caught === planted ? "var(--ok)" : "var(--bad)" }}>{caught}/{planted}</div><div className="l">Planted fakes flagged by the tool</div></div>
        <div className="card stat"><div className="n">{missed}</div><div className="l">Planted fakes missed</div></div>
        <div className="card stat"><div className="n">{falseFlags}/{realCites}</div><div className="l">Real citations wrongly flagged as not found or mismatched{realUnchecked ? ` (${realUnchecked} more not checked)` : ""}</div></div>
        <div className="card stat"><div className="n">{staffConfirmed}</div><div className="l">Fakes confirmed by staff review</div></div>
      </div>

      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead><tr><th>Test filing</th><th>Planted</th><th>Caught</th><th>Missed</th><th>False flags</th><th>Reviewing now</th><th>Result</th></tr></thead>
          <tbody>
            {rows.map(({ f, s, fp, fc, fm, ff, rev }) => (
              <tr key={f.id}>
                <td><Link href={`/filings/${f.id}`} prefetch={false}>{s.title}</Link><div className="small muted">{s.caseNumber}</div></td>
                <td>{s.plantedFakes ? fp : "—"}</td>
                <td>{s.plantedFakes ? fc : "—"}</td>
                <td>{s.plantedFakes ? <span className={fm ? "badge bad" : ""}>{fm}</span> : "—"}</td>
                <td>{s.plantedFakes ? ff : "—"}</td>
                <td>{rev ? <><b>{rev.name}</b><div className="small muted">{ago(rev.since)}</div></> : <span className="muted">—</span>}</td>
                <td>
                  {f.determination ? (
                    <>
                      <span className={`badge ${f.determination.value === "refer_tr_11_1" ? "bad" : "ok"}`}>{f.determination.value === "refer_tr_11_1" ? "Referred" : "No issues"}</span>
                      <div className="small muted">{f.determination.byName} · {f.determination.durationSec}s</div>
                    </>
                  ) : <span className="badge">{f.status === "in_review" ? "In review" : rev ? "Opened" : "Not started"}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Testers</h2>
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead><tr><th>Tester</th><th>Role</th><th>Filings completed</th><th>Flag decisions</th><th>Avg. review time</th><th>Last sign-in</th></tr></thead>
          <tbody>
            {perTester.map(({ u, done, avg, decisions }) => (
              <tr key={u.id}>
                <td><Link href={`/admin?tab=audit&actor=${encodeURIComponent(u.name)}`}>{u.name}</Link></td>
                <td>{u.title}</td>
                <td>{done}</td>
                <td>{decisions}</td>
                <td>{done ? `${Math.floor(avg / 60)}m ${avg % 60}s` : "—"}</td>
                <td className="small">{u.lastLogin ? fmt(u.lastLogin) : "never"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- audit */

async function AuditTab({ sp }: { sp: SP }) {
  const [all, integrity, tampered, filings] = await Promise.all([getAudit(), verifyAudit(), hasTamperBackup(), listFilings()]);
  const titles = Object.fromEntries(filings.map((f) => [f.id, openFiling(f).title]));
  const actors = [...new Set(all.map((e) => e.actor))].sort();
  const actions = [...new Set(all.map((e) => e.action))].sort();
  const entries = all
    .filter((e) => (!sp.actor || e.actor === sp.actor) && (!sp.action || e.action === sp.action) && (!sp.target || e.target === sp.target))
    .reverse();

  return (
    <div className="stack">
      <div className={`alert ${integrity.ok ? "ok" : "bad"}`}>
        {integrity.ok ? (
          <><b>Chain intact.</b> All {integrity.count} entries verified: each entry&apos;s HMAC-SHA256 links to the one before it.</>
        ) : (
          <><b>Tampering detected at entry #{integrity.brokenAt}.</b> A stored audit record was changed after it was written, so its signature no longer matches.</>
        )}
      </div>

      <div className="row" style={{ justifyContent: "space-between" }}>
        <form className="row" method="get" action="/admin">
          <input type="hidden" name="tab" value="audit" />
          <select name="actor" defaultValue={sp.actor ?? ""} style={{ width: "auto" }}>
            <option value="">All people</option>
            {actors.map((a) => <option key={a}>{a}</option>)}
          </select>
          <select name="action" defaultValue={sp.action ?? ""} style={{ width: "auto" }}>
            <option value="">All actions</option>
            {actions.map((a) => <option key={a}>{a}</option>)}
          </select>
          <select name="target" defaultValue={sp.target ?? ""} style={{ width: "auto" }}>
            <option value="">All filings</option>
            {filings.map((f) => <option key={f.id} value={f.id}>{titles[f.id]}</option>)}
          </select>
          <button className="btn btn-sm">Filter</button>
          {(sp.actor || sp.action || sp.target) && <Link className="btn btn-sm" href="/admin?tab=audit">Clear</Link>}
        </form>
        <div className="row">
          <a className="btn btn-sm" href="/admin/audit.csv">Export CSV</a>
          {tampered ? (
            <form action={adminRestore}><button className="btn btn-sm">Restore original entry</button></form>
          ) : (
            <form action={adminTamper}><button className="btn btn-sm btn-danger">Simulate tampering</button></form>
          )}
        </div>
      </div>

      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead><tr><th>#</th><th>Time (Indianapolis)</th><th>Who</th><th>Action</th><th>Filing / target</th><th>Detail</th><th>IP</th><th>Hash</th></tr></thead>
          <tbody>
            {entries.slice(0, 300).map((e) => (
              <tr key={e.seq}>
                <td className="mono">{e.seq}</td>
                <td className="small" style={{ whiteSpace: "nowrap" }}>{fmt(e.ts)}</td>
                <td><b>{e.actor}</b><div className="small muted">{e.role}</div></td>
                <td><span className={`badge ${/FAILED|LOCKED|DENIED|BLOCKED|TAMPER/.test(e.action) ? "bad" : /DECISION|COMPLETED/.test(e.action) ? "ok" : ""}`}>{e.action}</span></td>
                <td className="small">{titles[e.target] ? <Link href={`/admin?tab=audit&target=${e.target}`}>{titles[e.target]}</Link> : e.target}</td>
                <td className="small">{e.detail}</td>
                <td className="mono">{e.ip}</td>
                <td className="mono muted" title={e.hash}>{e.hash.slice(0, 10)}…</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">Showing {Math.min(entries.length, 300)} of {entries.length} matching entries, newest first.</p>
    </div>
  );
}

/* ---------------------------------------------------------------- users */

async function UsersTab({ selfId }: { selfId: string }) {
  const users = (await getUsers()).map(toPublic);
  return (
    <div className="grid grid-2">
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Last sign-in</th><th></th></tr></thead>
          <tbody>
            {users.map((u) => {
              const locked = u.lockedUntil > Date.now();
              return (
                <tr key={u.id}>
                  <td><b>{u.name}</b><div className="small muted">{u.username} · {u.title}</div></td>
                  <td><span className={`badge ${u.role === "admin" ? "info" : ""}`}>{u.role}</span></td>
                  <td>
                    {u.disabled ? <span className="badge bad">Disabled</span> : locked ? <span className="badge warn">Locked</span> : <span className="badge ok">Active</span>}
                  </td>
                  <td className="small">{u.lastLogin ? fmt(u.lastLogin) : "never"}</td>
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      {locked && <UserOp id={u.id} op="unlock" label="Unlock" />}
                      {u.id !== selfId && (u.disabled ? <UserOp id={u.id} op="enable" label="Enable" /> : <UserOp id={u.id} op="disable" label="Disable" danger />)}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h2>Add a tester</h2>
        <CreateUserForm />
      </div>
    </div>
  );
}

function UserOp({ id, op, label, danger }: { id: string; op: string; label: string; danger?: boolean }) {
  return (
    <form action={adminUserAction}>
      <input type="hidden" name="userId" value={id} />
      <input type="hidden" name="op" value={op} />
      <button className={`btn btn-sm ${danger ? "btn-danger" : ""}`}>{label}</button>
    </form>
  );
}

/* ---------------------------------------------------------------- security */

async function SecurityTab() {
  const filings = await listFilings();
  const sample = filings[0];
  const keys = keyStatus();
  return (
    <div className="stack">
      <div className="grid grid-2">
        <div className="card stack">
          <h2>Data protection</h2>
          <table>
            <tbody>
              <tr><th>Filings at rest</th><td>AES-256-GCM, per-record key via HKDF-SHA256, record id bound as AAD</td></tr>
              <tr><th>Passwords</th><td>scrypt (N=16384, r=8, p=1), per-user salt, constant-time compare</td></tr>
              <tr><th>Sessions</th><td>Self-contained HMAC-SHA256-signed token in an HttpOnly + Secure + SameSite cookie; 60 min idle / 8 h absolute timeout; account status re-checked on every request</td></tr>
              <tr><th>Audit trail</th><td>Append-only, HMAC-SHA256 hash chain; integrity verified on every view</td></tr>
              <tr><th>Sign-in</th><td>Separate staff and administrator portals; lockout after 5 failed attempts; generic error messages</td></tr>
              <tr><th>Transport & browser</th><td>HTTPS (HSTS), strict Content-Security-Policy, frame-ancestors none, no-store caching, no-referrer</td></tr>
              <tr><th>Storage</th><td>{storageLabel}</td></tr>
              <tr><th>Citation lookup</th><td>{liveLookupEnabled() ? "Offline sample index, then CourtListener citation-lookup API (live)" : "Offline sample index only (no CourtListener token set)"}</td></tr>
            </tbody>
          </table>
        </div>
        <div className="card stack">
          <h2>Keys</h2>
          <table>
            <thead><tr><th>Key</th><th>Source</th><th>Fingerprint</th></tr></thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.name}>
                  <td className="mono">{k.name}</td>
                  <td>{k.source === "environment" ? <span className="badge ok">environment</span> : <span className="badge warn">{k.source}</span>}</td>
                  <td className="mono">{k.fingerprint}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted" style={{ margin: 0 }}>Fingerprints are the first 12 hex characters of SHA-256(key). Key material is never displayed.</p>
        </div>
      </div>
      {sample && (
        <div className="card stack">
          <h2>What is actually stored</h2>
          <p className="small muted" style={{ margin: 0 }}>
            The stored record for one filing. Case number, caption, party names, text and citation results exist only inside <code>enc</code>;
            plaintext fields are workflow metadata.
          </p>
          <pre className="blob mono">{JSON.stringify({ ...sample, enc: { ...sample.enc, ct: sample.enc.ct.slice(0, 600) + "…" } }, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}
