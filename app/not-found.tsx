import Link from "next/link";

export default function NotFound() {
  return (
    <main className="wrap" style={{ maxWidth: 560, textAlign: "center", paddingTop: "4rem" }}>
      <h1 className="serif" style={{ fontWeight: 500 }}>Filing not found</h1>
      <p className="muted">It may have been removed, or the link is incomplete.</p>
      <Link className="btn btn-primary" href="/dashboard">Back to filings</Link>
    </main>
  );
}
