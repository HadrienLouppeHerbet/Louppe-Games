import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { kv } from "./store.ts";
import { verifyTotp } from "./totp.ts";

export const ADMIN_COOKIE = "lg_admin";
export const STUDENT_COOKIE = "lg_eleve";

/* ------------------------------ Formateur ------------------------------ */

function adminPassword(): string | null {
  const p = process.env.ADMIN_PASSWORD;
  if (p) return p;
  // Local development fallback only.
  if (process.env.NODE_ENV !== "production") return "admin";
  return null;
}

function sessionValue(password: string) {
  return createHmac("sha256", password).update("louppe-game-admin-v1").digest("hex");
}

export const adminConfigured = () => adminPassword() !== null;

export async function isAdmin(): Promise<boolean> {
  const p = adminPassword();
  if (!p) return false;
  const c = (await cookies()).get(ADMIN_COOKIE)?.value;
  return !!c && c === sessionValue(p);
}

/** Returns the session cookie value if the password is right. */
export function checkPassword(input: string): string | null {
  const p = adminPassword();
  if (!p) return null;
  const a = Buffer.from(input);
  const b = Buffer.from(p);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return sessionValue(p);
}

const TOTP_KEY = "admin:totp";
const TOTP_PENDING_KEY = "admin:totp:pending";
const TOTP_LAST_KEY = "admin:totp:last";

export const getTotpSecret = () => kv.get<string>(TOTP_KEY);
export const totpEnabled = async () => !!(await getTotpSecret());
export const setPendingTotp = (secret: string) => kv.set(TOTP_PENDING_KEY, secret, 15 * 60);
export const getPendingTotp = () => kv.get<string>(TOTP_PENDING_KEY);
export async function enableTotp(secret: string) {
  await kv.set(TOTP_KEY, secret);
  await kv.del(TOTP_PENDING_KEY);
}
export const disableTotp = () => kv.del(TOTP_KEY);

/** Returns the session cookie value if the authenticator code is right. */
export async function checkTotp(code: string): Promise<string | null> {
  const p = adminPassword();
  const secret = await getTotpSecret();
  if (!p || !secret) return null;
  const step = verifyTotp(secret, code);
  if (step === null) return null;
  const last = await kv.get<number>(TOTP_LAST_KEY);
  if (last !== null && step <= last) return null; // code already used
  await kv.set(TOTP_LAST_KEY, step, 120);
  return sessionValue(p);
}

/**
 * Brute-force protection: max 8 failed attempts per IP and 30 in total
 * per 15 minutes.
 */
export async function loginBlocked(ip: string): Promise<boolean> {
  const [a, b] = await Promise.all([kv.get<number>(`rl:login:${ip}`), kv.get<number>("rl:login:all")]);
  return (a ?? 0) >= 8 || (b ?? 0) >= 30;
}
export async function loginFailed(ip: string) {
  await Promise.all([kv.incr(`rl:login:${ip}`, 900), kv.incr("rl:login:all", 900)]);
}

export const clientIp = (req: Request) =>
  req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";

/* -------------------------------- Élève -------------------------------- */

export type Student = { prenom: string; nom: string; name: string };

const cleanPart = (s: string) =>
  s
    .replace(/[^\p{L}\p{M}' -]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 25)
    .toLowerCase()
    .replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());

export function makeStudent(prenom: string, nom: string): Student | null {
  const p = cleanPart(prenom);
  const n = cleanPart(nom);
  if (p.length < 2 || n.length < 1) return null;
  return { prenom: p, nom: n, name: `${p} ${n.toUpperCase()}` };
}

export async function currentStudent(): Promise<Student | null> {
  const raw = (await cookies()).get(STUDENT_COOKIE)?.value;
  if (!raw) return null;
  try {
    const { prenom, nom } = JSON.parse(decodeURIComponent(raw));
    return makeStudent(String(prenom), String(nom));
  } catch {
    return null;
  }
}
