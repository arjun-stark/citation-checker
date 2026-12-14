import Link from "next/link";
import { logoutAction } from "./actions";
import type { PublicUser } from "@/lib/db";
import { storageMode } from "@/lib/store";

export function TopBar({ user, portal }: { user: PublicUser; portal: "staff" | "admin" }) {
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Link href={portal === "admin" ? "/admin" : "/dashboard"} className="brand">
            <span className="seal">CC</span>
            <span>
              Citation Checker
              <span className="small" style={{ display: "block", fontWeight: 400, color: "#c9d3e3" }}>
                Protective Order Filings · Pilot
              </span>
            </span>
          </Link>
          <nav className="nav">
            {portal === "staff" ? (
              <>
                <Link href="/dashboard">Needs review</Link>
                <Link href="/dashboard?view=reviewed">Reviewed</Link>
                <Link href="/filings/new">Check a filing</Link>
              </>
            ) : (
              <>
                <Link href="/admin">Overview</Link>
                <Link href="/admin?tab=audit">Audit trail</Link>
                <Link href="/admin?tab=users">Users</Link>
                <Link href="/admin?tab=security">Security</Link>
              </>
            )}
          </nav>
          <div className="spacer" />
          <div className="who">
            <b>{user.name}</b>
            <div>{user.title}{portal === "admin" ? " · Administrator" : ""}</div>
          </div>
          <form action={logoutAction}>
            <button className="btn btn-sm" type="submit">Sign out</button>
          </form>
        </div>
      </header>
      {storageMode === "memory" && (
        <div className="alert warn" style={{ borderRadius: 0, textAlign: "center" }}>
          Local demo mode: data is kept in server memory. Set GITHUB_TOKEN and GITHUB_REPO to store it in a private GitHub repository.
        </div>
      )}
    </>
  );
}

export function fmt(ts: number) {
  return new Date(ts).toLocaleString("en-US", {
    timeZone: "America/Indiana/Indianapolis",
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit",
  });
}

export function ago(ts: number) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

export function Footer() {
  return (
    <footer className="foot">
      Rule-based lookup, not AI judgment. The checker reports whether authority was <b>found</b>, never whether it is <b>correct</b> — staff still read the argument.
    </footer>
  );
}
