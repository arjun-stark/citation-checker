import { ensureSeeded, liveRecheckStatus, verifyAudit } from "@/lib/db";
import { storageMode } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Public health check: reports storage reachability and audit-chain integrity, no record contents. */
export async function GET() {
  const started = Date.now();
  try {
    await ensureSeeded();
    const chain = await verifyAudit();
    const liveLookup = await liveRecheckStatus();
    return Response.json({ ok: true, storage: storageMode, auditEntries: chain.count, auditChainIntact: chain.ok, liveLookup, ms: Date.now() - started });
  } catch (e) {
    return Response.json({ ok: false, storage: storageMode, error: (e as Error).message.replace(/for .*$/, "").slice(0, 120) }, { status: 503 });
  }
}
