import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const r = await currentUser();
  if (r) redirect(r.session.portal === "admin" ? "/admin" : "/dashboard");
  const portal = sp.portal === "admin" ? "admin" : "staff";
  // Show the demo passwords on this page only when the deployment opts in (class demo).
  const demo = process.env.SHOW_DEMO_LOGINS === "true" && !!process.env.SEED_STAFF_PASSWORD && !!process.env.SEED_ADMIN_PASSWORD;

  return (
    <div className="login-shell">
      <section className="login-hero">
        <div>
          <div className="row" style={{ marginBottom: "2.5rem" }}>
            <span className="seal" style={{ width: 44, height: 44 }}>CC</span>
            <span className="small" style={{ letterSpacing: "0.08em", textTransform: "uppercase" }}>
              Pilot demo · Team 8 proposal to the Indiana Office of Judicial Administration
            </span>
          </div>
          <h1>Citation Checker for Protective Order Filings</h1>
          <p style={{ maxWidth: 480, color: "#c9d3e3" }}>
            Checks every citation in a motion or appellate brief against public legal sources, clears exact matches, and
            shows law clerks, magistrates and judges only the ones that need a person.
          </p>
          <ul style={{ paddingLeft: "1.1rem", color: "#d8e0ee", maxWidth: 480 }}>
            <li>Built for review under new Trial Rule 11.1 (effective Aug. 1, 2026)</li>
            <li>Checks that each filing reads like a court filing of the type it claims to be</li>
            <li>Filing content encrypted at rest (AES-256-GCM)</li>
            <li>Every sign-in, view and decision recorded in a tamper-evident audit trail</li>
            <li>Rule-based lookup, not AI judgment</li>
          </ul>
        </div>
        <p className="small" style={{ color: "#9fb0cc" }}>
          Product demo — not an official court system. Activity is logged. Pilot uses public appellate briefs and
          test filings — no live case files.
        </p>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="tabs" role="tablist">
            <Link href="/login" className={portal === "staff" ? "on" : ""} role="tab" aria-selected={portal === "staff"}>
              Court staff
            </Link>
            <Link href="/login?portal=admin" className={portal === "admin" ? "on" : ""} role="tab" aria-selected={portal === "admin"}>
              Administrator
            </Link>
          </div>
          <h2 className="serif" style={{ fontSize: "1.4rem", fontWeight: 500 }}>
            {portal === "admin" ? "Administrator sign in" : "Staff sign in"}
          </h2>
          <p className="muted small" style={{ marginTop: 0 }}>
            {portal === "admin"
              ? "Manage users, review the audit trail and check security status."
              : "Clerks, law clerks, Protection Order Specialists, magistrates and judges."}
          </p>
          {sp.expired && <div className="alert info" style={{ marginBottom: "1rem" }}>Your session ended. Please sign in again.</div>}
          <LoginForm portal={portal} key={portal} />

          <div className="demo-creds" style={{ marginTop: "1.25rem" }}>
            <b>Demo accounts</b>
            {portal === "admin" ? (
              <div style={{ marginTop: 4 }}>
                <code>admin</code>{demo && <> / <code>{process.env.SEED_ADMIN_PASSWORD}</code></>}
              </div>
            ) : (
              <div style={{ marginTop: 4, lineHeight: 1.8 }}>
                <code>drivera</code> (Clerk) · <code>mchen</code> (Law Clerk) · <code>jokafor</code> (Protection Order Specialist) · <code>mlopez</code> (Magistrate)
                <br />
                {demo ? <>Password for all four: <code>{process.env.SEED_STAFF_PASSWORD}</code></> : "Ask the pilot administrator for the test password."}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
