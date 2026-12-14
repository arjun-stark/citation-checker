/**
 * Storage adapter. Three backends, picked from environment variables:
 *
 * 1. GitHub (GITHUB_TOKEN + GITHUB_REPO="owner/name", optional GITHUB_BRANCH) — each key is
 *    one file under data/ in a private repository; every write is a commit. Writes use the
 *    file's sha for optimistic locking, so concurrent writers from different server instances
 *    never overwrite each other silently (the loser re-reads and retries).
 * 2. Upstash Redis / Vercel KV (KV_REST_API_URL + KV_REST_API_TOKEN).
 * 3. In-process memory (local demo). Not shared between serverless instances.
 *
 * Every value is encrypted with AES-256-GCM before it leaves the app, so the backing store
 * (GitHub included) only ever holds ciphertext.
 */
import "server-only";
import { decryptJSON, encryptJSON, type EncBlob } from "./crypto";

const GH_TOKEN = process.env.GITHUB_TOKEN;
const GH_REPO = process.env.GITHUB_REPO;
const GH_BRANCH = process.env.GITHUB_BRANCH || "main";
const GH_API = process.env.GITHUB_API_URL || "https://api.github.com";
const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const storageMode: "github" | "redis" | "memory" =
  GH_TOKEN && GH_REPO ? "github" : KV_URL && KV_TOKEN ? "redis" : "memory";

export const storageLabel =
  storageMode === "github"
    ? `GitHub private repository (${GH_REPO}, branch ${GH_BRANCH}) — encrypted files, one commit per change`
    : storageMode === "redis"
      ? "Upstash Redis (durable)"
      : "Server memory (demo mode — resets on restart, not shared between server instances)";

class Conflict extends Error {}

/* ------------------------------------------------------------- raw backends */

interface Raw {
  value: string | null; // serialized EncBlob JSON
  version: string | null; // GitHub sha; null if missing
}

const g = globalThis as unknown as { __ccMem?: Map<string, string>; __ccCache?: Map<string, { raw: Raw; at: number }> };
const mem = (g.__ccMem ??= new Map());
const cache = (g.__ccCache ??= new Map());
const CACHE_MS = 1500;

function ghPath(key: string) {
  return `data/${key.replace(/[^a-zA-Z0-9_-]/g, "-")}.json`;
}

async function gh(path: string, init: RequestInit & { accept?: string } = {}) {
  const res = await fetch(`${GH_API}/repos/${GH_REPO}/contents/${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${GH_TOKEN}`,
      Accept: init.accept ?? "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "citation-checker-demo",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    cache: "no-store",
  });
  return res;
}

async function readRaw(key: string, fresh = false): Promise<Raw> {
  const hit = cache.get(key);
  if (!fresh && hit && Date.now() - hit.at < CACHE_MS) return hit.raw;
  let raw: Raw;
  if (storageMode === "github") {
    const path = ghPath(key);
    const res = await gh(`${path}?ref=${encodeURIComponent(GH_BRANCH)}&_=${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
    if (res.status === 404) raw = { value: null, version: null };
    else if (!res.ok) throw new Error(`GitHub read failed (${res.status}) for ${path}`);
    else {
      const j = (await res.json()) as { content?: string; encoding?: string; sha: string };
      let text: string;
      if (j.encoding === "base64" && j.content) text = Buffer.from(j.content, "base64").toString("utf8");
      else {
        const r2 = await gh(`${path}?ref=${encodeURIComponent(GH_BRANCH)}&_=${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, { accept: "application/vnd.github.raw" });
        if (!r2.ok) throw new Error(`GitHub raw read failed (${r2.status}) for ${path}`);
        text = await r2.text();
      }
      raw = { value: text.trim() === "null" ? null : text, version: j.sha };
    }
  } else if (storageMode === "redis") {
    const v = await redis<string | null>(["GET", "cc:" + key]);
    raw = { value: v, version: v ? "x" : null };
  } else {
    const v = mem.get(key) ?? null;
    raw = { value: v, version: v ? "x" : null };
  }
  cache.set(key, { raw, at: Date.now() });
  return raw;
}

/** Write a value. `expected`: undefined = overwrite unconditionally, null = must not exist, string = must match version. */
async function writeRaw(key: string, value: string, expected: string | null | undefined, message: string) {
  if (storageMode === "github") {
    const path = ghPath(key);
    let sha = expected ?? undefined;
    if (expected === undefined) sha = (await readRaw(key, true)).version ?? undefined;
    const res = await gh(path, {
      method: "PUT",
      body: JSON.stringify({
        message,
        content: Buffer.from(value, "utf8").toString("base64"),
        branch: GH_BRANCH,
        ...(sha ? { sha } : {}),
      }),
    });
    if (res.status === 409 || res.status === 422) {
      cache.delete(key);
      throw new Conflict(`Write conflict on ${path}`);
    }
    if (!res.ok) throw new Error(`GitHub write failed (${res.status}) for ${path}: ${(await res.text()).slice(0, 200)}`);
    const j = (await res.json()) as { content: { sha: string } };
    cache.set(key, { raw: { value, version: j.content.sha }, at: Date.now() });
    return;
  }
  if (storageMode === "redis") {
    if (expected === null) {
      const ok = await redis<string | null>(["SET", "cc:" + key, value, "NX"]);
      if (ok !== "OK") throw new Conflict("exists");
    } else await redis(["SET", "cc:" + key, value]);
  } else {
    if (expected === null && mem.has(key)) throw new Conflict("exists");
    mem.set(key, value);
  }
  cache.set(key, { raw: { value, version: "x" }, at: Date.now() });
}

async function redis<T = unknown>(cmd: (string | number)[]): Promise<T> {
  const res = await fetch(KV_URL!, {
    method: "POST",
    headers: { Authorization: `Bearer ${KV_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
    cache: "no-store",
  });
  const json = (await res.json()) as { result?: T; error?: string };
  if (json.error) throw new Error(`Storage error: ${json.error}`);
  return json.result as T;
}

/* ------------------------------------------------------------- encrypted values */

const seal = (key: string, v: unknown) => JSON.stringify(encryptJSON(v, "store:" + key));
const unseal = <T>(key: string, s: string | null): T | null => {
  if (!s || s.trim() === "null") return null; // cleared value
  return decryptJSON<T>(JSON.parse(s) as EncBlob, "store:" + key);
};

export async function kvGet<T>(key: string): Promise<T | null> {
  return unseal<T>(key, (await readRaw(key)).value);
}

export async function kvSet(key: string, value: unknown, message?: string): Promise<void> {
  await writeRaw(key, value === null ? "null" : seal(key, value), undefined, message ?? `update ${key.split(":")[0]}`);
}

/** Create only if missing. Returns false if it already exists. */
export async function kvSetNX(key: string, value: unknown, message?: string): Promise<boolean> {
  const cur = await readRaw(key, true);
  if (cur.value) return false;
  try {
    await writeRaw(key, seal(key, value), cur.version, message ?? `create ${key.split(":")[0]}`);
    return true;
  } catch (e) {
    if (e instanceof Conflict) return false;
    throw e;
  }
}

/**
 * Atomic read-modify-write. `fn` receives the current value and returns the new one
 * (or undefined to skip writing). Retries on concurrent-write conflicts.
 */
const locks = ((globalThis as unknown as { __ccLocks?: Map<string, Promise<unknown>> }).__ccLocks ??= new Map());

/** Serialize work on one key within this server instance (cuts cross-request conflicts to zero locally). */
function withLock<R>(key: string, work: () => Promise<R>): Promise<R> {
  const prev = locks.get(key) ?? Promise.resolve();
  const run = prev.catch(() => {}).then(work);
  const tail = run.catch(() => {});
  locks.set(key, tail);
  tail.then(() => { if (locks.get(key) === tail) locks.delete(key); });
  return run;
}

export function kvUpdate<T>(key: string, fn: (cur: T | null) => T | undefined, message?: string): Promise<T | null> {
  return withLock(key, async () => {
    // Conflicts here can only come from other server instances: retry with jittered backoff.
    for (let attempt = 0; attempt < 14; attempt++) {
      const cur = await readRaw(key, attempt > 0 || storageMode === "github");
      const next = fn(unseal<T>(key, cur.value));
      if (next === undefined) return unseal<T>(key, cur.value);
      try {
        await writeRaw(key, seal(key, next), cur.version, message ?? `update ${key.split(":")[0]}`);
        return next;
      } catch (e) {
        if (!(e instanceof Conflict)) throw e;
        const base = Math.min(2000, 100 * 2 ** Math.min(attempt, 4));
        await new Promise((r) => setTimeout(r, base / 2 + Math.random() * base));
      }
    }
    throw new Error(`Could not save ${key}: too many concurrent changes. Please try again.`);
  });
}
