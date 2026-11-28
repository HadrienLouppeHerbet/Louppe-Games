import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "lg_admin";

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

export function checkPassword(input: string): string | null {
  const p = adminPassword();
  if (!p) return null;
  const a = Buffer.from(input);
  const b = Buffer.from(p);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return sessionValue(p);
}

export async function isAdmin(): Promise<boolean> {
  const p = adminPassword();
  if (!p) return false;
  const c = (await cookies()).get(ADMIN_COOKIE)?.value;
  return !!c && c === sessionValue(p);
}

export const adminConfigured = () => adminPassword() !== null;
