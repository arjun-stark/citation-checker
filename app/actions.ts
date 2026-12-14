"use server";

import { cookies } from "next/headers";
import { DOC_TYPES } from "@/lib/sanity";
import { MAX_FILING_CHARS } from "@/lib/limits";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { COOKIE, currentUser, requestContext, requireAdmin, requireUser, setSessionCookie } from "@/lib/auth";
import { hashPassword, randomId, verifyPassword } from "@/lib/crypto";
import {
  activeReviewer,
  addUser,
  audit,
  createFiling,
  getFiling,
  getUsers,
  newSession,
  openFiling,
  recheckFiling,
  restoreTamper,
  tamperDemo,
  updateFiling,
  updateUser,
  type Decision,
  type Determination,
  type Role,
} from "@/lib/db";

const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;

export async function loginAction(_prev: { error?: string } | undefined, form: FormData) {
  const username = String(form.get("username") ?? "").trim().toLowerCase().slice(0, 64);
  const password = String(form.get("password") ?? "").slice(0, 256);
  const portal: Role = form.get("portal") === "admin" ? "admin" : "staff";
  const ctx = await requestContext();
  const u = (await getUsers()).find((x) => x.username === username);
  const generic = { error: "Invalid username or password." };

  if (!u) {
    await audit({ id: "-", name: username || "(blank)", role: "unknown" }, "LOGIN_FAILED", portal, "Unknown username", ctx);
    return generic;
  }
  if (u.disabled) {
    await audit(u, "LOGIN_BLOCKED", portal, "Account disabled", ctx);
    return { error: "This account is disabled. Contact the Office of Court Technology." };
  }
  if (u.lockedUntil > Date.now()) {
    await audit(u, "LOGIN_BLOCKED", portal, "Account locked", ctx);
    return { error: "Too many failed attempts. This account is locked for 15 minutes." };
  }
  if (!verifyPassword(password, u.salt, u.hash)) {
    let locked = false;
    let attempt = 0;
    await updateUser(u.id, (x) => {
      x.failedAttempts += 1;
      attempt = x.failedAttempts;
      if (x.failedAttempts >= MAX_ATTEMPTS) {
        x.lockedUntil = Date.now() + LOCK_MS;
        x.failedAttempts = 0;
        locked = true;
      }
    }, "login: failed attempt");
    await audit(u, locked ? "ACCOUNT_LOCKED" : "LOGIN_FAILED", portal,
      locked ? `Bad password (attempt ${MAX_ATTEMPTS}/${MAX_ATTEMPTS}) — account locked 15 min` : `Bad password (attempt ${attempt}/${MAX_ATTEMPTS})`, ctx);
    return generic;
  }
  if (portal === "admin" && u.role !== "admin") {
    await audit(u, "ADMIN_LOGIN_DENIED", portal, "Non-admin account used on admin portal", ctx);
    return { error: "This account does not have administrator access." };
  }
  if (portal === "staff" && u.role === "admin") {
    return { error: "Administrator accounts must sign in through the Administrator portal." };
  }

  await updateUser(u.id, (x) => { x.failedAttempts = 0; x.lastLogin = Date.now(); }, "login: success");
  await setSessionCookie(newSession(u.id, portal));
  await audit(u, "LOGIN_SUCCESS", portal, `Signed in to ${portal} portal`, ctx);
  redirect(portal === "admin" ? "/admin" : "/dashboard");
}

export async function logoutAction() {
  const r = await currentUser();
  if (r) await audit(r.user, "LOGOUT", "-", "Signed out", await requestContext());
  (await cookies()).delete(COOKIE);
  redirect("/login");
}

/* ------------------------------------------------------------ filing review */

const DECISIONS: Decision[] = ["verified_real", "not_found_confirmed", "wrong_point"];

export async function recordDecision(form: FormData) {
  const { user } = await requireUser();
  const id = String(form.get("filingId"));
  const cid = String(form.get("citationId"));
  const decision = String(form.get("decision")) as Decision;
  if (!DECISIONS.includes(decision)) return;
  const f = await getFiling(id);
  if (!f) redirect("/dashboard?missing=1");
  const cit = openFiling(f).citations.find((c) => c.id === cid);
  if (!cit) return;
  await updateFiling(id, (x) => {
    x.decisions[cid] = { decision, by: user.id, byName: user.name, at: Date.now() };
    if (x.status === "new") x.status = "in_review";
    x.activeReviewer = { userId: user.id, name: user.name, title: user.title, since: x.activeReviewer?.userId === user.id ? x.activeReviewer.since : Date.now() };
    x.reviewStarts[user.id] ??= Date.now();
  }, "review: citation decision");
  await audit(user, "CITATION_DECISION", id, `${cid} (${cit.kind}) → ${decision}`, await requestContext());
  revalidatePath(`/filings/${id}`);
}

export async function completeReview(form: FormData) {
  const { user } = await requireUser();
  const id = String(form.get("filingId"));
  const value = String(form.get("determination")) as Determination;
  if (!["no_issues", "refer_tr_11_1"].includes(value)) return;
  let durationSec = 0;
  const f = await updateFiling(id, (x) => {
    durationSec = Math.round((Date.now() - (x.reviewStarts[user.id] ?? Date.now())) / 1000);
    x.determination = { value, by: user.id, byName: user.name, at: Date.now(), durationSec };
    x.status = "completed";
    x.activeReviewer = null;
  }, "review: completed");
  if (!f) redirect("/dashboard?missing=1");
  await audit(user, "REVIEW_COMPLETED", id, `Determination: ${value}; review time ${durationSec}s`, await requestContext());
  redirect(`/filings/${id}`);
}

export async function reopenReview(form: FormData) {
  const { user } = await requireUser();
  const id = String(form.get("filingId"));
  const f = await updateFiling(id, (x) => {
    x.status = "in_review";
    x.determination = null;
    x.reviewStarts[user.id] = Date.now();
    x.activeReviewer = { userId: user.id, name: user.name, title: user.title, since: Date.now() };
  }, "review: reopened");
  if (!f) redirect("/dashboard?missing=1");
  await audit(user, "REVIEW_REOPENED", id, "Determination cleared", await requestContext());
  redirect(`/filings/${id}`);
}

export async function releaseReview(form: FormData) {
  const { user } = await requireUser();
  const id = String(form.get("filingId"));
  let released = false;
  await updateFiling(id, (x) => {
    if (activeReviewer(x)?.userId !== user.id) return false;
    x.activeReviewer = null;
    released = true;
  }, "review: released");
  if (released) await audit(user, "REVIEW_RELEASED", id, "Stopped reviewing", await requestContext());
  redirect("/dashboard");
}

export async function rerunCheck(form: FormData) {
  const { user } = await requireUser();
  const id = String(form.get("filingId"));
  const f = await recheckFiling(id);
  if (!f) redirect("/dashboard?missing=1");
  await audit(user, "CHECK_RERUN", id, `${f.summary.total} citations, ${f.summary.flagged} flagged`, await requestContext());
  revalidatePath(`/filings/${id}`);
}

export async function createFilingAction(_prev: { error?: string } | undefined, form: FormData) {
  const { user } = await requireUser();
  const text = String(form.get("text") ?? "").replace(/\r\n?/g, "\n").trim(); // browsers send CRLF
  const title = String(form.get("title") ?? "").trim().slice(0, 200);
  if (text.length < 20) return { error: "Paste the filing text (at least a few sentences)." };
  if (text.length > MAX_FILING_CHARS)
    return { error: `Filing text is too long (${text.length.toLocaleString("en-US")} characters; the limit is ${MAX_FILING_CHARS.toLocaleString("en-US")}, about 130 pages).` };
  const docTypeIn = String(form.get("docType") ?? "Motion");
  const f = await createFiling(
    {
      docType: (DOC_TYPES as readonly string[]).includes(docTypeIn) ? docTypeIn : "Motion",
      county: String(form.get("county") ?? "").slice(0, 40) || "—",
      court: String(form.get("court") ?? "").trim().slice(0, 80) || "—",
      createdBy: user.id,
    },
    {
      caseNumber: String(form.get("caseNumber") ?? "").slice(0, 60) || "—",
      caption: String(form.get("caption") ?? "").slice(0, 200) || "—",
      title: title || "Untitled filing",
      filer: String(form.get("filer") ?? "").slice(0, 120) || "—",
      text,
    }
  );
  await audit(user, "FILING_UPLOADED", f.id, `${f.summary.total} citations found, ${f.summary.flagged} flagged; stored encrypted`, await requestContext());
  redirect(`/filings/${f.id}`);
}

/* ------------------------------------------------------------ admin */

export async function adminCreateUser(_prev: { error?: string; ok?: string } | undefined, form: FormData) {
  const { user } = await requireAdmin();
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  const title = String(form.get("title") ?? "").trim().slice(0, 80) || "Court staff";
  const role: Role = form.get("role") === "admin" ? "admin" : "staff";
  const password = String(form.get("password") ?? "");
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) return { error: "Username: 3–32 letters, numbers, dot, dash or underscore." };
  if (!name) return { error: "Name is required." };
  if (password.length < 10 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password))
    return { error: "Password must be at least 10 characters and include letters and numbers." };
  const ok = await addUser({
    id: randomId(8), username, name, title, role, ...hashPassword(password),
    disabled: false, failedAttempts: 0, lockedUntil: 0, createdAt: Date.now(),
  });
  if (!ok) return { error: "That username already exists." };
  await audit(user, "USER_CREATED", username, `${name} (${title}), role ${role}`, await requestContext());
  revalidatePath("/admin");
  return { ok: `Created ${username}.` };
}

export async function adminUserAction(form: FormData) {
  const { user } = await requireAdmin();
  const id = String(form.get("userId"));
  const op = String(form.get("op"));
  if (!["disable", "enable", "unlock"].includes(op)) return;
  if (id === user.id && op === "disable") return;
  const u = await updateUser(id, (x) => {
    if (op === "disable") x.disabled = true;
    else if (op === "enable") x.disabled = false;
    else { x.lockedUntil = 0; x.failedAttempts = 0; }
  }, `admin: ${op} user`);
  if (!u) return;
  await audit(user, `USER_${op.toUpperCase()}`, u.username, u.name, await requestContext());
  revalidatePath("/admin");
}

export async function adminTamper() {
  const { user } = await requireAdmin();
  const seq = await tamperDemo();
  await audit(user, "TAMPER_SIMULATION", seq ? `entry #${seq}` : "-", "Admin simulated editing a stored audit entry", await requestContext());
  redirect("/admin?tab=audit");
}

export async function adminRestore() {
  const { user } = await requireAdmin();
  await restoreTamper();
  await audit(user, "TAMPER_RESTORED", "-", "Original audit entry restored", await requestContext());
  redirect("/admin?tab=audit");
}
