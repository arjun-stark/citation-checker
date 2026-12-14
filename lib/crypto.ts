/**
 * Cryptography helpers (Node's built-in crypto, no third-party code).
 *
 * - Filing data at rest: AES-256-GCM (authenticated encryption). Each record gets its own
 *   key derived with HKDF-SHA256 from the master key + a random salt, and the record id is
 *   bound in as Additional Authenticated Data so ciphertext can't be swapped between records.
 * - Passwords: scrypt (N=16384, r=8, p=1) with a per-user random salt, constant-time compare.
 * - Session tokens and audit-chain entries: HMAC-SHA256.
 *
 * Keys come from environment variables. If one is missing (local demo), a random key is
 * generated per server process — never a hard-coded key.
 */
import "server-only";
import crypto from "node:crypto";

type KeyName = "DATA_ENCRYPTION_KEY" | "SESSION_SECRET" | "AUDIT_HMAC_KEY";
const g = globalThis as unknown as { __ccKeys?: Partial<Record<KeyName, Buffer>> };
const ephemeral = (g.__ccKeys ??= {});

function key(name: KeyName): Buffer {
  const v = process.env[name];
  if (v && v.length >= 16) return crypto.createHash("sha256").update(v).digest();
  return (ephemeral[name] ??= crypto.randomBytes(32));
}

export function keyStatus() {
  const names: KeyName[] = ["DATA_ENCRYPTION_KEY", "SESSION_SECRET", "AUDIT_HMAC_KEY"];
  return names.map((n) => ({
    name: n,
    source: process.env[n] && process.env[n]!.length >= 16 ? "environment" : "ephemeral (random per process)",
    fingerprint: crypto.createHash("sha256").update(key(n)).digest("hex").slice(0, 12),
  }));
}

export interface EncBlob {
  v: 1;
  alg: "AES-256-GCM";
  kdf: "HKDF-SHA256";
  salt: string;
  iv: string;
  tag: string;
  ct: string;
}

export function encryptJSON(obj: unknown, recordId: string): EncBlob {
  const salt = crypto.randomBytes(16);
  const k = Buffer.from(crypto.hkdfSync("sha256", key("DATA_ENCRYPTION_KEY"), salt, "filing-record", 32));
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", k, iv);
  cipher.setAAD(Buffer.from(recordId));
  const ct = Buffer.concat([cipher.update(JSON.stringify(obj), "utf8"), cipher.final()]);
  return {
    v: 1,
    alg: "AES-256-GCM",
    kdf: "HKDF-SHA256",
    salt: salt.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ct: ct.toString("base64"),
  };
}

export function decryptJSON<T>(blob: EncBlob, recordId: string): T {
  const k = Buffer.from(
    crypto.hkdfSync("sha256", key("DATA_ENCRYPTION_KEY"), Buffer.from(blob.salt, "base64"), "filing-record", 32)
  );
  const decipher = crypto.createDecipheriv("aes-256-gcm", k, Buffer.from(blob.iv, "base64"));
  decipher.setAAD(Buffer.from(recordId));
  decipher.setAuthTag(Buffer.from(blob.tag, "base64"));
  const pt = Buffer.concat([decipher.update(Buffer.from(blob.ct, "base64")), decipher.final()]);
  return JSON.parse(pt.toString("utf8")) as T;
}

export function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return { salt: salt.toString("base64"), hash: hash.toString("base64") };
}

export function verifyPassword(password: string, salt: string, hash: string): boolean {
  const expected = Buffer.from(hash, "base64");
  const actual = crypto.scryptSync(password, Buffer.from(salt, "base64"), expected.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(expected, actual);
}

export function hmac(which: "SESSION_SECRET" | "AUDIT_HMAC_KEY", data: string): string {
  return crypto.createHmac("sha256", key(which)).update(data).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export function randomId(bytes = 16): string {
  return crypto.randomBytes(bytes).toString("base64url");
}
