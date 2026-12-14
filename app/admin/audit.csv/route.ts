import { currentUser, requestContext } from "@/lib/auth";
import { audit, getAudit } from "@/lib/db";

export const dynamic = "force-dynamic";

function cell(v: unknown) {
  let s = String(v ?? "");
  if (s.length > 1 && /^[=+\-@]/.test(s)) s = "'" + s; // guard against CSV formula injection
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET() {
  const r = await currentUser();
  if (!r || r.user.role !== "admin" || r.session.portal !== "admin") return new Response("Forbidden", { status: 403 });
  const entries = await getAudit();
  await audit(r.user, "AUDIT_EXPORTED", "-", `${entries.length} entries exported as CSV`, await requestContext());
  const header = ["seq", "timestamp_utc", "actor", "role", "action", "target", "detail", "ip", "user_agent", "prev_hash", "hash"];
  const lines = entries.map((e) =>
    [e.seq, new Date(e.ts).toISOString(), e.actor, e.role, e.action, e.target, e.detail, e.ip, e.ua, e.prevHash, e.hash].map(cell).join(",")
  );
  return new Response([header.join(","), ...lines].join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="audit-trail-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
