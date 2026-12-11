/**
 * Ticket de connexion au serveur en direct : Next.js (qui connaît l'élève connecté) le signe, `ds-live` le vérifie
 * avec le même secret. Valable une minute : le navigateur le demande juste avant d'ouvrir la WebSocket.
 * Même secret que les sessions (lib/auth.ts) : SESSION_SECRET, sinon ADMIN_PASSWORD.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export type TicketUser = { id: string; name: string; staff: boolean };

const TTL_MS = 60_000;

function secret() {
  const s = process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || (process.env.NODE_ENV !== "production" ? "admin" : null);
  if (!s) throw new Error("Aucun secret : définis SESSION_SECRET ou ADMIN_PASSWORD.");
  return s;
}

const sign = (data: string) => createHmac("sha256", secret()).update(`ds-live:${data}`).digest("base64url");

export function makeTicket(u: TicketUser, now = Date.now()) {
  const data = Buffer.from(JSON.stringify({ ...u, exp: now + TTL_MS })).toString("base64url");
  return `${data}.${sign(data)}`;
}

/** L'élève du ticket, ou null (faux, abîmé ou expiré). */
export function readTicket(ticket: unknown, now = Date.now()): TicketUser | null {
  if (typeof ticket !== "string" || ticket.length > 2000) return null;
  const [data, sig] = ticket.split(".");
  if (!data || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(sign(data));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const u = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (typeof u.id !== "string" || typeof u.name !== "string" || !(u.exp > now)) return null;
    return { id: u.id, name: u.name, staff: u.staff === true };
  } catch {
    return null;
  }
}
