import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { AvatarConfig } from "./avatar/avatar.ts";
import type { ChessSet } from "./chess/sets.ts";
import { decodeGuest, encodeGuest, newGuest, type GuestCookie } from "./guest.ts";
import { getSchool, isStaffClass } from "./school.ts";
import { kv } from "./store.ts";
import type { ThemeId } from "./themes.ts";
import { verifyTotp } from "./totp.ts";

export const ADMIN_COOKIE = "lg_admin";
export const STUDENT_COOKIE = "lg_eleve";
/** Élève inscrit : identifiant signé (impossible à fabriquer sans le secret du serveur). */
export const REGISTERED_COOKIE = "lg_inscrit";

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

export type Student = {
  prenom: string;
  nom: string;
  name: string;
  /** élève inscrit uniquement */
  id?: string;
  classe?: string;
  /** inscrit : le sien (null : pas encore créé) ; invité : tiré au hasard à la connexion */
  avatar?: AvatarConfig | null;
  /** thème des pièces d'échecs */
  chessSet?: ChessSet;
  /** thème du site choisi sur le profil (absent : thème par défaut) */
  theme?: ThemeId;
  /** jeux favoris (élève inscrit) */
  favs?: string[];
  /** mot de passe réinitialisé par le formateur : à changer avant de jouer */
  mustChange?: boolean;
};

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

const sessionSecret = () => process.env.SESSION_SECRET || adminPassword() || "louppe-dev";
const signId = (id: string) => createHmac("sha256", sessionSecret()).update(`eleve-inscrit:${id}`).digest("hex");
export const registeredCookieValue = (id: string) => `${id}.${signId(id)}`;

function verifyRegistered(raw: string | undefined): string | null {
  if (!raw) return null;
  const [id, sig] = raw.split(".");
  if (!id || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(signId(id));
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}

/**
 * Le compte admin et le compte joueur sont séparés : une session admin n'a pas de joueur
 * (et ouvrir l'une ferme l'autre, voir setStudentSession et /api/admin/session).
 */
export async function currentStudent(): Promise<Student | null> {
  if (await isAdmin()) return null;
  const jar = await cookies();
  const regId = verifyRegistered(jar.get(REGISTERED_COOKIE)?.value);
  if (regId) {
    const school = await getSchool();
    const st = school.students.find((x) => x.id === regId);
    if (st) {
      const classe = school.classes.find((c) => c.id === st.classId)?.name;
      return { prenom: st.prenom, nom: st.nom, name: st.name, id: st.id, classe, avatar: st.avatar, favs: st.favs ?? [], ...(st.chessSet ? { chessSet: st.chessSet } : {}), ...(st.theme ? { theme: st.theme } : {}), ...(st.mustChange ? { mustChange: true } : {}) };
    }
  }
  const g = decodeGuest(jar.get(STUDENT_COOKIE)?.value);
  const s = g && makeStudent(g.prenom, g.nom);
  if (!g || !s) return null;
  return { ...s, avatar: g.avatar, ...(g.theme ? { theme: g.theme } : {}), ...(g.chessSet ? { chessSet: g.chessSet } : {}) };
}

/**
 * Peut voir les classements (noms et points des élèves) : un élève inscrit ou le formateur.
 * Les invités n'y ont pas accès, ni les visiteurs non connectés.
 */
export const canSeeRankings = async () => (await isAdmin()) || !!(await currentStudent())?.id;
export const NO_RANKING = "Les classements sont réservés aux élèves inscrits.";

/* ------------------- Formateur (compte formateur ou classe « Formateur ») ------------------- */

/** Classe des formateurs inscrits comme élèves (définie dans school.ts). */
export { isStaffClass };

/** Élève inscrit dans la classe Formateur. */
export const isStaffStudent = async () => isStaffClass((await currentStudent())?.classe);

/**
 * Peut créer et piloter les salles des jeux, et compte comme formateur dans les parties (tchat entre formateurs) :
 * le compte formateur, ou un élève inscrit dans la classe Formateur. Classes, élèves et sécurité restent au seul compte formateur.
 */
export const isStaff = async () => (await isAdmin()) || (await isStaffStudent());

const cookieOpts = (maxAge: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge });

const GUEST_AGE = 60 * 60 * 12;
/** Ouvre la session élève (invité : prénom + nom ; inscrit : en plus l'identifiant signé). */
export async function setStudentSession(s: { prenom: string; nom: string }, registeredId?: string) {
  const jar = await cookies();
  jar.delete(ADMIN_COOKIE); // se connecter en joueur ferme la session admin
  const age = registeredId ? 60 * 60 * 24 * 30 : GUEST_AGE;
  jar.set(STUDENT_COOKIE, encodeGuest(newGuest(s)), cookieOpts(age));
  if (registeredId) jar.set(REGISTERED_COOKIE, registeredCookieValue(registeredId), cookieOpts(age));
  else jar.delete(REGISTERED_COOKIE);
}

/** Invité connecté : enregistre son thème ou ses pièces d'échecs dans son cookie ; renvoie ce qu'il avait avant. */
export async function updateGuest(patch: Partial<Pick<GuestCookie, "theme" | "chessSet">>): Promise<GuestCookie | null> {
  const jar = await cookies();
  const before = decodeGuest(jar.get(STUDENT_COOKIE)?.value);
  if (before) jar.set(STUDENT_COOKIE, encodeGuest({ ...before, ...patch }), cookieOpts(GUEST_AGE));
  return before;
}

export async function clearStudentSession() {
  const jar = await cookies();
  jar.delete(STUDENT_COOKIE);
  jar.delete(REGISTERED_COOKIE);
}
