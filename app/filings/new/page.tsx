import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Footer, TopBar } from "../../components";
import { NewFilingForm } from "./NewFilingForm";

export const dynamic = "force-dynamic";

export default async function NewFiling() {
  const { user, session } = await requireUser();
  return (
    <>
      <TopBar user={user} portal={session.portal} />
      <main className="wrap stack" style={{ maxWidth: 860 }}>
        <div className="small"><Link href="/dashboard">← Filings</Link></div>
        <h1>Check a filing</h1>
        <p className="muted" style={{ marginTop: 0 }}>
          Paste the text of a motion, petition or appellate brief, up to about 130 pages. Citations are extracted and
          looked up, and the text gets a quick sanity check (does it read like a court filing, and like the document type
          you picked). The filing is encrypted (AES-256-GCM) before it is stored. <b>Pilot rule:</b> use public appellate briefs or test filings only — do not
          upload live case files.
        </p>
        <div className="card"><NewFilingForm /></div>
      </main>
      <Footer />
    </>
  );
}
