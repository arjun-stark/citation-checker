import "server-only";
import crypto from "node:crypto";
import { kvGet, kvSet, kvSetNX, kvUpdate } from "./store";
import { decryptJSON, encryptJSON, hashPassword, hmac, randomId, safeEqual, type EncBlob } from "./crypto";
import { checkFiling, liveLookupEnabled, type CitationResult } from "./citations";
import { after } from "next/server";
import { DEMO_USERS, MIGRATION_V3_USERS, TEST_FILINGS } from "./seed";
import { sanityCheck } from "./sanity";

/* ------------------------------------------------------------------ types */

export type Role = "staff" | "admin";

export interface User {
  id: string;
  username: string;
  name: string;
  title: string;
  role: Role;
  salt: string;
  hash: string;
  disabled: boolean;
  failedAttempts: number;
  lockedUntil: number;
  lastLogin?: number;
  createdAt: number;
}

export type PublicUser = Omit<User, "salt" | "hash">;

/** Sensitive filing content — only ever stored encrypted. */
export interface FilingSecret {
  caseNumber: string;
  caption: string;
  title: string;
  filer: string;
  text: string;
  citations: CitationResult[];
  plantedFakes: string[] | null; // answer key for test filings
  sanity?: string[]; // filing sanity-check warnings
}

export type Decision = "verified_real" | "not_found_confirmed" | "wrong_point";
export type Determination = "no_issues" | "refer_tr_11_1";

export interface Filing {
  id: string;
  docType: string;
  county: string;
  court?: string;
  isTest: boolean;
  createdAt: number;
  createdBy: string;
  checkedAt: number;
  liveCheckedAt?: number; // last check that reached CourtListener without errors
  enc: EncBlob;
  summary: { total: number; cleared: number; flagged: number; notChecked?: number };
  status: "new" | "in_review" | "completed";
  decisions: Record<string, { decision: Decision; by: string; byName: string; at: number }>;
  reviewStarts: Record<string, number>;
  viewLog: Record<string, number>;
  activeReviewer: { userId: string; name: string; title: string; since: number } | null;
  determination: { value: Determination; by: string; byName: string; at: number; durationSec: number } | null;
}

export interface AuditEntry {
  seq: number;
  ts: number;
  actorId: string;
  actor: string;
  role: string;
  action: string;
  target: string;
  detail: string;
  ip: string;
  ua: string;
  prevHash: string;
  hash: string;
}

/* ------------------------------------------------------------------ seeding */

const SEED_FLAG = "seeded-v2";
const g = globalThis as unknown as { __ccSeeded?: boolean; __ccRecheck?: "running" | "done" };

/** Stable id for a seeded record, so every server instance agrees on it. */
const stableId = (s: string) => crypto.createHash("sha256").update(s).digest("base64url").slice(0, 12);

export async function ensureSeeded() {
  scheduleLiveRecheck();
  if (g.__ccSeeded) return;
  if (await kvGet(SEED_FLAG)) { await ensureMigrated(); g.__ccSeeded = true; return; }
  if (!(await kvSetNX("seed-lock", Date.now(), "seed: lock"))) {
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 250));
      if (await kvGet(SEED_FLAG)) { g.__ccSeeded = true; return; }
    }
    return;
  }
  const users: User[] = DEMO_USERS.map((u) => ({
    id: u.username,
    username: u.username,
    name: u.name,
    title: u.title,
    role: u.role,
    ...hashPassword(u.password),
    disabled: false,
    failedAttempts: 0,
    lockedUntil: 0,
    createdAt: Date.now(),
  }));
  await kvSet("users", users, "seed: demo accounts");
  const ids: string[] = [];
  for (const f of TEST_FILINGS) {
    const filing = await buildFiling(
      stableId(f.caseNumber),
      { docType: f.docType, county: f.county, court: f.court, isTest: true, createdBy: "seed" },
      { caseNumber: f.caseNumber, caption: f.caption, title: f.title, filer: f.filer, text: f.text, plantedFakes: f.plantedFakes }
    );
    await kvSet(`filing:${filing.id}`, filing, "seed: test filing");
    ids.push(filing.id);
  }
  await kvSet("filing-ids", ids, "seed: filing index");
  await audit({ id: "system", name: "System", role: "system" }, "SYSTEM_SEEDED", "-", `${users.length} accounts, ${ids.length} test filings`, {});
  await kvSet(SEED_FLAG, Date.now(), "seed: done");
  await kvSet(MIGRATION_FLAG, Date.now(), "migrate v3: not needed for a fresh seed");
  g.__ccSeeded = true;
}

/**
 * v3 migration (pilot feedback): court field, "Appellate brief" wording, a Magistrate demo
 * account, and a fresh citation check on every stored filing with the new parser.
 */
const MIGRATION_FLAG = "migrated-v3";
async function ensureMigrated() {
  if (await kvGet(MIGRATION_FLAG)) return;
  if (!(await kvSetNX("migrate-v3-lock", Date.now(), "migrate v3: lock"))) {
    // A lock older than 2 minutes means the instance that took it died: take over.
    const held = await kvGet<number>("migrate-v3-lock");
    if (held && Date.now() - held > 120_000) {
      await kvSet("migrate-v3-lock", Date.now(), "migrate v3: take over stale lock");
      return runMigrationV3();
    }
    for (let i = 0; i < 120; i++) {
      await new Promise((r) => setTimeout(r, 250));
      if (await kvGet(MIGRATION_FLAG)) return;
    }
    return;
  }
  return runMigrationV3();
}

async function runMigrationV3() {
  const seedCourt = new Map(TEST_FILINGS.map((f) => [stableId(f.caseNumber), f]));
  for (const id of (await kvGet<string[]>("filing-ids")) ?? []) {
    const f = await kvGet<Filing>(`filing:${id}`);
    if (!f) continue;
    const seed = seedCourt.get(id);
    const s = openFiling(f);
    // Seeded filings get their updated text and answer key too.
    const next: FilingSecret = seed ? { ...s, text: seed.text, plantedFakes: seed.plantedFakes, title: seed.title } : s;
    const docType = seed?.docType ?? (f.docType === "Appeal brief" ? "Appellate brief" : f.docType);
    const citations = await checkFiling(next.text);
    const enc = encryptJSON({ ...next, citations, sanity: sanityCheck(docType, next.text, citations.length) } satisfies FilingSecret, id);
    await updateFiling(id, (x) => {
      x.docType = docType;
      x.court = x.court ?? seed?.court ?? "—";
      x.enc = enc;
      x.checkedAt = Date.now();
      x.summary = summarize(citations);
      x.decisions = carryDecisions(x.decisions, s.citations, citations, next.text === s.text);
    }, "migrate v3: re-check filing");
  }
  await kvUpdate<User[]>("users", (users) => {
    if (!users) return undefined;
    const add = MIGRATION_V3_USERS.filter((u) => !users.some((x) => x.id === u.username));
    if (!add.length) return undefined;
    return [...users, ...add.map((u) => ({
      id: u.username, username: u.username, name: u.name, title: u.title, role: u.role,
      ...hashPassword(u.password), disabled: false, failedAttempts: 0, lockedUntil: 0, createdAt: Date.now(),
    }))];
  }, "migrate v3: magistrate demo account");
  await audit({ id: "system", name: "System", role: "system" }, "SYSTEM_MIGRATED", "-", "v3: court field, appellate brief wording, all filings re-checked", {});
  await kvSet(MIGRATION_FLAG, Date.now(), "migrate v3: done");
}

/* ------------------------------------------------------------------ users */

export async function getUsers(): Promise<User[]> {
  await ensureSeeded();
  return (await kvGet<User[]>("users")) ?? [];
}

/** Atomically change one user record. */
export async function updateUser(id: string, fn: (u: User) => void, message = "update user") {
  let found: User | null = null;
  await kvUpdate<User[]>(
    "users",
    (users) => {
      const u = users?.find((x) => x.id === id);
      if (!users || !u) return undefined;
      fn(u);
      found = u;
      return users;
    },
    message
  );
  return found as User | null;
}

export async function addUser(u: User) {
  let ok = false;
  await kvUpdate<User[]>("users", (users) => {
    if (!users || users.some((x) => x.username === u.username)) return undefined;
    ok = true;
    return [...users, u];
  }, "add user");
  return ok;
}

export function toPublic(u: User): PublicUser {
  const { salt: _s, hash: _h, ...rest } = u;
  return rest;
}

/* ------------------------------------------------------------------ sessions */

/**
 * Sessions are self-contained, HMAC-signed tokens (no server-side session store), so any
 * server instance can validate them. Every request also re-checks that the account exists
 * and is enabled, so disabling an account ends its sessions immediately.
 */
export interface Session {
  sid: string;
  userId: string;
  portal: Role;
  createdAt: number;
  lastSeen: number;
}

export const SESSION_ABSOLUTE_MS = 8 * 60 * 60 * 1000;
export const SESSION_IDLE_MS = 60 * 60 * 1000;

export function signSession(s: Session): string {
  const body = Buffer.from(JSON.stringify(s)).toString("base64url");
  return `${body}.${hmac("SESSION_SECRET", body)}`;
}

export function newSession(userId: string, portal: Role): Session {
  return { sid: randomId(16), userId, portal, createdAt: Date.now(), lastSeen: Date.now() };
}

export function parseSession(token: string): Session | null {
  const [body, sig] = token.split(".");
  if (!body || !sig || !safeEqual(sig, hmac("SESSION_SECRET", body))) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Session;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ filings */

async function buildFiling(
  id: string,
  meta: { docType: string; county: string; court: string; isTest: boolean; createdBy: string },
  secret: Omit<FilingSecret, "citations" | "sanity">
): Promise<Filing> {
  const citations = await checkFiling(secret.text);
  const sanity = sanityCheck(meta.docType, secret.text, citations.length);
  return {
    id,
    ...meta,
    createdAt: Date.now(),
    checkedAt: Date.now(),
    liveCheckedAt: liveOk(citations) ? Date.now() : undefined,
    enc: encryptJSON({ ...secret, citations, sanity } satisfies FilingSecret, id),
    summary: summarize(citations),
    status: "new",
    decisions: {},
    reviewStarts: {},
    viewLog: {},
    activeReviewer: null,
    determination: null,
  };
}

export async function createFiling(
  meta: { docType: string; county: string; court: string; createdBy: string },
  secret: Omit<FilingSecret, "citations" | "plantedFakes" | "sanity">
) {
  await ensureSeeded();
  const f = await buildFiling(randomId(9), { ...meta, isTest: false }, { ...secret, plantedFakes: null });
  await kvSet(`filing:${f.id}`, f, "add filing");
  await kvUpdate<string[]>("filing-ids", (ids) => [f.id, ...(ids ?? [])], "index filing");
  return f;
}

export async function getFiling(id: string) {
  await ensureSeeded();
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) return null;
  return kvGet<Filing>(`filing:${id}`);
}

/** Atomically change a filing. Return false from fn to skip the write. */
export async function updateFiling(id: string, fn: (f: Filing) => void | false, message = "update filing") {
  return kvUpdate<Filing>(`filing:${id}`, (f) => {
    if (!f) return undefined;
    f.viewLog ??= {};
    return fn(f) === false ? undefined : f;
  }, message);
}

export async function listFilings(): Promise<Filing[]> {
  await ensureSeeded();
  const ids = (await kvGet<string[]>("filing-ids")) ?? [];
  const all = await Promise.all(ids.map((id) => kvGet<Filing>(`filing:${id}`)));
  return all.filter(Boolean) as Filing[];
}

export function openFiling(f: Filing): FilingSecret {
  return decryptJSON<FilingSecret>(f.enc, f.id);
}

export async function recheckFiling(id: string) {
  const f = await getFiling(id);
  if (!f) return null;
  const s = openFiling(f);
  const citations = await checkFiling(s.text);
  const enc = encryptJSON({ ...s, citations, sanity: sanityCheck(f.docType, s.text, citations.length) } satisfies FilingSecret, id);
  return updateFiling(id, (x) => {
    x.enc = enc;
    x.checkedAt = Date.now();
    x.liveCheckedAt = liveOk(citations) ? Date.now() : x.liveCheckedAt;
    x.summary = summarize(citations);
    x.decisions = carryDecisions(x.decisions, s.citations, citations, true);
  }, "re-run check");
}

/**
 * Decisions are keyed by citation id, and ids can shift when results change: carry each
 * decision over to the same citation (same cite, same place), else drop it. A citation that
 * is now verified automatically no longer needs a decision.
 */
function carryDecisions(decisions: Filing["decisions"], before: CitationResult[], now: CitationResult[], sameText: boolean) {
  const moved: Filing["decisions"] = {};
  for (const [k, d] of Object.entries(decisions)) {
    const old = before.find((c) => c.id === k);
    const hit = old && now.find((c) => c.key === old.key && c.status !== "cleared" && (!sameText || c.start === old.start) && !moved[c.id]);
    if (hit) moved[hit.id] = d;
  }
  return moved;
}

/** True when live lookup is on and this check reached CourtListener without errors. */
function liveOk(citations: CitationResult[]) {
  return liveLookupEnabled() && !citations.some((c) => c.lookupError);
}

/* ---------------------------------------------- background live re-check */

/**
 * When live lookup is on, filings never checked against CourtListener (uploaded before the
 * token was added) are re-checked in the background, after the current response is sent.
 * One instance at a time (a lease in storage). On a rate limit or outage it pauses a minute
 * and a later request picks up where it stopped.
 */
function scheduleLiveRecheck() {
  if (!liveLookupEnabled() || g.__ccRecheck) return;
  g.__ccRecheck = "running";
  const run = () =>
    runLiveRecheck().then(
      (done) => { g.__ccRecheck = done ? "done" : undefined; },
      () => { g.__ccRecheck = undefined; }
    );
  try { after(run); } catch { g.__ccRecheck = undefined; } // not inside a request: skip
}

type Lease = { until: number; owner: string };
async function runLiveRecheck(): Promise<boolean> {
  if (!(await kvGet(SEED_FLAG))) return false;
  const owner = randomId(8);
  const got = await kvUpdate<Lease>("recheck-lease",
    (cur) => (cur && cur.until > Date.now() ? undefined : { until: Date.now() + 120_000, owner }), "live re-check: lease");
  if (got?.owner !== owner) return false; // another instance is on it, or cooling down
  let pause = 0, pending = false;
  try {
    for (const id of (await kvGet<string[]>("filing-ids")) ?? []) {
      const f = await kvGet<Filing>(`filing:${id}`);
      if (!f || f.liveCheckedAt) continue;
      const s = openFiling(f);
      const citations = await checkFiling(s.text);
      if (!liveOk(citations)) { pending = true; pause = 60_000; break; } // rate limit or outage: later
      const enc = encryptJSON({ ...s, citations, sanity: sanityCheck(f.docType, s.text, citations.length) } satisfies FilingSecret, id);
      const sum = summarize(citations);
      await updateFiling(id, (x) => {
        x.enc = enc;
        x.checkedAt = x.liveCheckedAt = Date.now();
        x.summary = sum;
        x.decisions = carryDecisions(x.decisions, s.citations, citations, true);
      }, "live re-check: filing");
      await audit({ id: "system", name: "System", role: "system" }, "CHECK_RERUN", id,
        `Re-checked against CourtListener: ${sum.total} citations, ${sum.flagged} need a person`, {});
    }
  } finally {
    await kvSet("recheck-lease", { until: Date.now() + pause, owner: "" }, "live re-check: release");
  }
  return !pending;
}

/** Progress of the background live re-check, for the health endpoint (no record contents). */
export async function liveRecheckStatus() {
  if (!liveLookupEnabled()) return { enabled: false };
  const filings = await listFilings();
  return { enabled: true, filings: filings.length, liveChecked: filings.filter((f) => f.liveCheckedAt).length };
}

function summarize(citations: CitationResult[]) {
  const cleared = citations.filter((c) => c.status === "cleared").length;
  const notChecked = citations.filter((c) => c.status === "not_checked").length;
  return { total: citations.length, cleared, flagged: citations.length - cleared, notChecked };
}

export const REVIEW_LOCK_MS = 15 * 60 * 1000;
export function activeReviewer(f: Filing) {
  return f.activeReviewer && Date.now() - f.activeReviewer.since < REVIEW_LOCK_MS ? f.activeReviewer : null;
}

/* ------------------------------------------------------------------ audit trail */

/**
 * Append-only, hash-chained audit log. Each entry's hash is
 * HMAC-SHA256(AUDIT_HMAC_KEY, prevHash || canonical(entry)), so editing, deleting or
 * reordering any entry breaks verification.
 *
 * Storage: a small "audit-head" record (last seq + hash) is updated atomically to reserve
 * the next sequence number, then the entry is appended to a chunk of 200 entries.
 */
const CHUNK = 200;
interface AuditHead { seq: number; hash: string }

function entryHash(e: Omit<AuditEntry, "hash">) {
  const canonical = JSON.stringify([e.seq, e.ts, e.actorId, e.actor, e.role, e.action, e.target, e.detail, e.ip, e.ua, e.prevHash]);
  return hmac("AUDIT_HMAC_KEY", canonical);
}

export async function audit(
  actor: { id: string; name: string; role: string },
  action: string,
  target: string,
  detail: string,
  ctx: { ip?: string; ua?: string }
) {
  let entry: AuditEntry | null = null;
  await kvUpdate<AuditHead>("audit-head", (head) => {
    const base = {
      seq: (head?.seq ?? 0) + 1,
      ts: Date.now(),
      actorId: actor.id,
      actor: actor.name,
      role: actor.role,
      action,
      target,
      detail,
      ip: ctx.ip ?? "-",
      ua: (ctx.ua ?? "-").slice(0, 160),
      prevHash: head?.hash ?? "GENESIS",
    };
    entry = { ...base, hash: entryHash(base) };
    return { seq: entry.seq, hash: entry.hash };
  }, `audit: ${action}`);
  const e = entry as AuditEntry | null;
  if (!e) return;
  const chunk = Math.floor((e.seq - 1) / CHUNK);
  await kvUpdate<AuditEntry[]>(`audit:${chunk}`, (list) => [...(list ?? []), e], `audit: #${e.seq} ${action}`);
}

export async function getAudit(): Promise<AuditEntry[]> {
  await ensureSeeded();
  const head = await kvGet<AuditHead>("audit-head");
  if (!head) return [];
  const chunks = Math.floor((head.seq - 1) / CHUNK) + 1;
  const lists = await Promise.all(Array.from({ length: chunks }, (_, i) => kvGet<AuditEntry[]>(`audit:${i}`)));
  return lists.flatMap((l) => l ?? []).sort((a, b) => a.seq - b.seq);
}

export async function verifyAudit(): Promise<{ ok: boolean; count: number; brokenAt?: number }> {
  const entries = await getAudit();
  let prev = "GENESIS";
  let expectSeq = 1;
  for (const e of entries) {
    const { hash, ...rest } = e;
    if (e.seq !== expectSeq || e.prevHash !== prev || entryHash(rest) !== hash) return { ok: false, count: entries.length, brokenAt: e.seq };
    prev = hash;
    expectSeq++;
  }
  return { ok: true, count: entries.length };
}

/** Demo only: alter one stored entry to show that verification catches tampering. */
export async function tamperDemo(): Promise<number | null> {
  const entries = await getAudit();
  const target = entries.find((e) => e.action === "VIEW_FILING") ?? entries[Math.max(0, entries.length - 2)];
  if (!target) return null;
  await kvSet("tamper-backup", target, "demo: tamper backup");
  const chunk = Math.floor((target.seq - 1) / CHUNK);
  await kvUpdate<AuditEntry[]>(`audit:${chunk}`, (list) =>
    list?.map((e) => (e.seq === target.seq ? { ...e, actor: "Someone Else", detail: e.detail + " (edited)" } : e)), "demo: tamper");
  return target.seq;
}

export async function restoreTamper() {
  const b = await kvGet<AuditEntry>("tamper-backup");
  if (!b) return false;
  const chunk = Math.floor((b.seq - 1) / CHUNK);
  await kvUpdate<AuditEntry[]>(`audit:${chunk}`, (list) => list?.map((e) => (e.seq === b.seq ? b : e)), "demo: restore");
  await kvSet("tamper-backup", null, "demo: clear backup");
  return true;
}

export async function hasTamperBackup() {
  return !!(await kvGet("tamper-backup"));
}
