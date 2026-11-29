/**
 * Classes et élèves inscrits (avec mot de passe et avatar).
 * Tout tient dans une seule clé du stockage, modifiée sous verrou.
 */
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cleanAvatar, type AvatarConfig } from "./avatar/avatar.ts";
import { GameError } from "./imposter/logic.ts";
import { kv, withLock } from "./store.ts";

export type Classe = { id: string; name: string; createdAt: number };
export type Registered = {
  id: string;
  prenom: string;
  nom: string;
  name: string;
  classId: string;
  salt: string;
  hash: string;
  avatar: AvatarConfig | null;
  createdAt: number;
};
type School = { classes: Classe[]; students: Registered[] };

const KEY = "school:v1";
const newId = () => randomBytes(6).toString("hex");

export async function getSchool(): Promise<School> {
  return (await kv.get<School>(KEY)) ?? { classes: [], students: [] };
}

async function mutate<T>(fn: (s: School) => T): Promise<T> {
  return withLock("school", async () => {
    const s = await getSchool();
    const res = fn(s);
    await kv.set(KEY, s);
    return res;
  });
}

/* ------------------------------ mots de passe ------------------------------ */

export const MIN_PASSWORD = 4;
function hashPassword(pw: string, salt = randomBytes(12).toString("hex")) {
  return { salt, hash: scryptSync(pw, salt, 32).toString("hex") };
}
export function checkStudentPassword(st: Registered, pw: string) {
  const a = Buffer.from(scryptSync(pw, st.salt, 32).toString("hex"));
  const b = Buffer.from(st.hash);
  return a.length === b.length && timingSafeEqual(a, b);
}
function validPassword(pw: string) {
  if (pw.length < MIN_PASSWORD) throw new GameError(`Le mot de passe doit contenir au moins ${MIN_PASSWORD} caractères.`);
  if (pw.length > 64) throw new GameError("Le mot de passe est trop long.");
}
/** Mot de passe facile à lire et à recopier (ex. « loup-482 »). */
function friendlyPassword() {
  const words = ["loup", "ours", "lynx", "aigle", "renard", "castor", "hibou", "chamois", "biche", "lapin", "phoque", "pingouin", "tigre", "zebre", "koala", "panda"];
  const n = randomBytes(2).readUInt16BE(0);
  return `${words[n % words.length]}-${100 + (n % 900)}`;
}

/* -------------------------------- vues -------------------------------- */

/** Ce que tout le monde peut voir (écran de connexion) : classes et prénoms/noms. */
export async function publicList() {
  const s = await getSchool();
  return {
    classes: [...s.classes]
      .sort((a, b) => a.name.localeCompare(b.name, "fr"))
      .map((c) => ({
        id: c.id,
        name: c.name,
        students: s.students
          .filter((st) => st.classId === c.id)
          .sort((a, b) => a.nom.localeCompare(b.nom, "fr") || a.prenom.localeCompare(b.prenom, "fr"))
          .map((st) => ({ id: st.id, name: st.name })),
      })),
  };
}

/** Vue formateur (sans les mots de passe). */
export async function adminList() {
  const s = await getSchool();
  return {
    classes: [...s.classes].sort((a, b) => a.name.localeCompare(b.name, "fr")),
    students: s.students
      .map(({ id, prenom, nom, name, classId, avatar, createdAt }) => ({ id, prenom, nom, name, classId, avatar, createdAt }))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr") || a.prenom.localeCompare(b.prenom, "fr")),
  };
}

export async function findStudent(id: string) {
  return (await getSchool()).students.find((s) => s.id === id) ?? null;
}

export async function isRegisteredName(name: string) {
  const n = name.toLowerCase();
  return (await getSchool()).students.some((s) => s.name.toLowerCase() === n);
}

/* ------------------------------ formateur ------------------------------ */

const cleanClassName = (n: string) => n.replace(/\s+/g, " ").trim().slice(0, 40);

export async function createClass(name: string) {
  const n = cleanClassName(name);
  if (n.length < 1) throw new GameError("Donne un nom à la classe.");
  return mutate((s) => {
    if (s.classes.some((c) => c.name.toLowerCase() === n.toLowerCase())) throw new GameError("Cette classe existe déjà.");
    const c = { id: newId(), name: n, createdAt: Date.now() };
    s.classes.push(c);
    return c;
  });
}

export async function renameClass(id: string, name: string) {
  const n = cleanClassName(name);
  if (n.length < 1) throw new GameError("Donne un nom à la classe.");
  return mutate((s) => {
    const c = s.classes.find((x) => x.id === id);
    if (!c) throw new GameError("Classe introuvable.");
    if (s.classes.some((x) => x.id !== id && x.name.toLowerCase() === n.toLowerCase())) throw new GameError("Cette classe existe déjà.");
    c.name = n;
  });
}

export function deleteClass(id: string) {
  return mutate((s) => {
    if (s.students.some((st) => st.classId === id)) throw new GameError("La classe contient encore des élèves : supprime-les ou change-les de classe d'abord.");
    s.classes = s.classes.filter((c) => c.id !== id);
  });
}

export function resetPassword(id: string) {
  return mutate((s) => {
    const st = s.students.find((x) => x.id === id);
    if (!st) throw new GameError("Élève introuvable.");
    const pw = friendlyPassword();
    Object.assign(st, hashPassword(pw));
    return pw;
  });
}

export function moveStudent(id: string, classId: string) {
  return mutate((s) => {
    const st = s.students.find((x) => x.id === id);
    if (!st) throw new GameError("Élève introuvable.");
    if (!s.classes.some((c) => c.id === classId)) throw new GameError("Classe introuvable.");
    st.classId = classId;
  });
}

export function deleteStudent(id: string) {
  return mutate((s) => {
    s.students = s.students.filter((x) => x.id !== id);
  });
}

/* -------------------------------- élève -------------------------------- */

export async function register(student: { prenom: string; nom: string; name: string }, classId: string, password: string) {
  validPassword(password);
  return mutate((s) => {
    if (!s.classes.some((c) => c.id === classId)) throw new GameError("Choisis ta classe.");
    if (s.students.some((x) => x.name.toLowerCase() === student.name.toLowerCase()))
      throw new GameError("Un élève inscrit porte déjà ce nom : connecte-toi avec ton mot de passe.");
    const st: Registered = { id: newId(), ...student, classId, ...hashPassword(password), avatar: null, createdAt: Date.now() };
    s.students.push(st);
    return st;
  });
}

export async function setAvatar(id: string, avatar: unknown) {
  const a = cleanAvatar(avatar);
  if (!a) throw new GameError("Avatar invalide.");
  return mutate((s) => {
    const st = s.students.find((x) => x.id === id);
    if (!st) throw new GameError("Élève introuvable.");
    st.avatar = a;
    return a;
  });
}

export async function changePassword(id: string, oldPw: string, newPw: string) {
  validPassword(newPw);
  return mutate((s) => {
    const st = s.students.find((x) => x.id === id);
    if (!st) throw new GameError("Élève introuvable.");
    if (!checkStudentPassword(st, oldPw)) throw new GameError("L'ancien mot de passe est incorrect.");
    Object.assign(st, hashPassword(newPw));
  });
}
