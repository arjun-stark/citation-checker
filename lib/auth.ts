import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  getUsers,
  parseSession,
  signSession,
  SESSION_ABSOLUTE_MS,
  SESSION_IDLE_MS,
  toPublic,
  type PublicUser,
  type Session,
} from "./db";

export const COOKIE = "cc_session";

export async function requestContext() {
  const h = await headers();
  return {
    ip: (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "local").split(",")[0].trim(),
    ua: h.get("user-agent") ?? "-",
  };
}

export async function setSessionCookie(s: Session) {
  (await cookies()).set(COOKIE, signSession(s), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_ABSOLUTE_MS / 1000),
  });
}

export async function currentUser(): Promise<{ user: PublicUser; session: Session } | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const session = parseSession(raw);
  if (!session) return null;
  const now = Date.now();
  if (now - session.createdAt > SESSION_ABSOLUTE_MS || now - session.lastSeen > SESSION_IDLE_MS) return null;
  const u = (await getUsers()).find((x) => x.id === session.userId);
  if (!u || u.disabled) return null;
  // Rolling idle timeout. Cookies can only be written from actions/route handlers,
  // so during a plain page render this silently does nothing.
  if (now - session.lastSeen > 60_000) {
    try {
      await setSessionCookie({ ...session, lastSeen: now });
    } catch {
      /* read-only context */
    }
  }
  return { user: toPublic(u), session };
}

export async function requireUser() {
  const r = await currentUser();
  if (!r) redirect("/login?expired=1");
  return r;
}

export async function requireAdmin() {
  const r = await currentUser();
  if (!r) redirect("/login?portal=admin&expired=1");
  if (r.user.role !== "admin" || r.session.portal !== "admin") redirect("/dashboard?denied=1");
  return r;
}
