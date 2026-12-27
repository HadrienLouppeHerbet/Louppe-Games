/**
 * Classes et élèves inscrits (avec mot de passe et avatar).
 * Tout tient dans une seule clé du stockage, modifiée sous verrou.
 * Le prénom et le nom des élèves sont chiffrés dans la base (voir crypto.ts) : jamais stockés en clair.
 */
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cleanAvatar, isLegacyAvatar, randomAvatar, type AvatarConfig } from "./avatar/avatar.ts";
import { isChessSet, type ChessSet } from "./chess/sets.ts";
import { decrypt, dedicatedKey, encrypt } from "./crypto.ts";
import { PLAYED_GAMES } from "./games.ts";
import { GameError } from "./imposter/logic.ts";
import { kv, withLock } from "./store.ts";
import { isTheme, type ThemeId } from "./themes.ts";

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
  /** thème des pièces d'échecs (absent : thème par défaut) */
  chessSet?: ChessSet;
  /** thème du site choisi sur le profil (absent : jamais choisi, thème par défaut) */
  theme?: ThemeId;
  /** jeux favoris (adresses, dans l'ordre d'ajout) */
  favs?: string[];
  createdAt: number;
  /** mot de passe réinitialisé par le formateur (RESET_PASSWORD) : à changer à la prochaine connexion */
  mustChange?: boolean;
  /** nom chiffré illisible avec les clés actuelles : on le conserve tel quel */
  locked?: string;
};
type School = { classes: Classe[]; students: Registered[] };

/** Forme stockée : identité chiffrée dans `enc` (les anciennes fiches en clair sont converties au prochain enregistrement). */
type StoredStudent = Omit<Registered, "prenom" | "nom" | "name" | "locked"> & { enc?: string; prenom?: string; nom?: string; name?: string };
type Stored = { classes: Classe[]; students: StoredStudent[] };

function decode(st: StoredStudent): Registered {
  const { enc, prenom, nom, name, ...fields } = st;
  // un avatar de l'ancien pack (ou devenu invalide) est simplement oublié : l'élève en recrée un
  const rest = { ...fields, avatar: cleanAvatar(fields.avatar) };
  if (!isTheme(rest.theme)) delete rest.theme;
  if (enc) {
    const plain = decrypt(enc);
    if (plain) return { ...rest, ...(JSON.parse(plain) as { prenom: string; nom: string; name: string }) };
    return { ...rest, prenom: "?", nom: "?", name: `(nom illisible ${st.id.slice(0, 4)})`, locked: enc };
  }
  return { ...rest, prenom: prenom ?? "?", nom: nom ?? "?", name: name ?? "?" };
}

function encode(st: Registered): StoredStudent {
  const { prenom, nom, name, locked, ...rest } = st;
  return { ...rest, enc: locked ?? encrypt(JSON.stringify({ prenom, nom, name })) };
}

/** Classe des formateurs inscrits comme élèves (« Formateur », « Formateurs », sans tenir compte des accents ni de la casse). */
export const isStaffClass = (name?: string | null) =>
  !!name && /^formateurs?$/i.test(name.normalize("NFD").replace(/\p{M}/gu, "").trim());

/** Identifiants des formateurs inscrits (classe Formateur). */
export function staffIds(school: School): Set<string> {
  const classes = new Set(school.classes.filter((c) => isStaffClass(c.name)).map((c) => c.id));
  return new Set(school.students.filter((s) => classes.has(s.classId)).map((s) => s.id));
}

const KEY = "school:v1";
const newId = () => randomBytes(6).toString("hex");

export async function getSchool(migrate = true): Promise<School> {
  const raw = (await kv.get<Stored>(KEY)) ?? { classes: [], students: [] };
  // avatars de l'ancien pack (visage, yeux, coiffure…) : remplacés une fois pour toutes par un animal tiré au hasard
  // (avant le chiffrement ci-dessous, qui oublierait ces avatars au lieu de les remplacer)
  if (migrate && raw.students.some((x) => isLegacyAvatar(x.avatar))) {
    await migrateAvatars();
    return getSchool(migrate);
  }
  // anciennes fiches encore en clair : on les chiffre tout de suite
  if (migrate && raw.students.some((x) => !x.enc)) return mutate((s) => s);
  return { classes: raw.classes, students: raw.students.map(decode) };
}

/** Chaque élève qui avait un avatar de l'ancien pack reçoit une combinaison animal + accessoire au hasard. */
async function migrateAvatars() {
  await withLock("school", async () => {
    const raw = (await kv.get<Stored>(KEY)) ?? { classes: [], students: [] };
    let changed = false;
    for (const st of raw.students)
      if (isLegacyAvatar(st.avatar)) {
        st.avatar = randomAvatar();
        changed = true;
      }
    if (changed) await kv.set(KEY, raw);
  });
}

/** Pour vérifier que rien n'est en clair (tests, page formateur). */
export const rawSchool = () => kv.get<Stored>(KEY);

async function mutate<T>(fn: (s: School) => T): Promise<T> {
  return withLock("school", async () => {
    const s = await getSchool(false);
    const res = fn(s);
    await kv.set(KEY, { classes: s.classes, students: s.students.map(encode) } satisfies Stored);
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
/** Mot de passe donné par le formateur quand il réinitialise : l'élève doit le changer à sa prochaine connexion. */
export const RESET_PASSWORD = "1234";

/* -------------------------------- vues -------------------------------- */

/** Ordre des niveaux de l'établissement (le plus long préfixe reconnu l'emporte). */
const CLASS_ORDER = ["4", "3", "2cf", "1cf", "tcf", "2cv", "1cv", "tcv", "toil", "btm", "bm"];
const BY_LENGTH = [...CLASS_ORDER].sort((a, b) => b.length - a.length);

/** « 4ème A », « 2nde CF 1 », « Terminale CV »… → « 4a », « 2cf1 », « tcv ». */
function classKey(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/terminale|term\b/g, "t")
    .replace(/^(\d)\s*(?:eme|e|nde|de|ere|re|er)(?![a-z])/, "$1")
    .replace(/[^a-z0-9]/g, "");
}

/** Tri des classes : 4, 3, 2CF, 1CF, TCF, 2CV, 1CV, TCV, TOIL, BTM, BM ; puis A avant B, 1 avant 2 ; les autres à la fin. */
export function compareClasses(a: string, b: string) {
  const rank = (name: string) => {
    const k = classKey(name);
    const p = BY_LENGTH.find((x) => k.startsWith(x));
    return { i: p ? CLASS_ORDER.indexOf(p) : CLASS_ORDER.length, rest: p ? k.slice(p.length) : k };
  };
  const A = rank(a), B = rank(b);
  return A.i - B.i || A.rest.localeCompare(B.rest, "fr", { numeric: true }) || a.localeCompare(b, "fr", { numeric: true });
}

/** Ce que tout le monde peut voir (écran de connexion) : classes et prénoms/noms. */
export async function publicList() {
  const s = await getSchool();
  return {
    classes: [...s.classes]
      .sort((a, b) => compareClasses(a.name, b.name))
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
    /** false : les noms sont chiffrés avec une clé tirée du mot de passe formateur (le changer les rendrait illisibles) */
    dedicatedKey: dedicatedKey(),
    classes: [...s.classes].sort((a, b) => compareClasses(a.name, b.name)),
    students: s.students
      .map(({ id, prenom, nom, name, classId, avatar, createdAt, mustChange, locked }) => ({ id, prenom, nom, name, classId, avatar, createdAt, mustChange: !!mustChange, locked: !!locked }))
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

/** Mot de passe remis à RESET_PASSWORD (« 1234 ») : l'élève devra en choisir un autre à sa prochaine connexion. */
export async function resetPassword(id: string) {
  const pw = await mutate((s) => {
    const st = s.students.find((x) => x.id === id);
    if (!st) throw new GameError("Élève introuvable.");
    Object.assign(st, hashPassword(RESET_PASSWORD), { mustChange: true });
    return RESET_PASSWORD;
  });
  await kv.del(`rl:eleve:${id}`); // l'élève bloqué par trop d'essais peut se reconnecter tout de suite
  return pw;
}

/** Le formateur corrige le prénom et le nom (déjà nettoyés par makeStudent) d'un élève inscrit. */
export function renameStudent(id: string, student: { prenom: string; nom: string; name: string }) {
  return mutate((s) => {
    const st = s.students.find((x) => x.id === id);
    if (!st) throw new GameError("Élève introuvable.");
    if (s.students.some((x) => x.id !== id && x.name.toLowerCase() === student.name.toLowerCase()))
      throw new GameError("Un autre élève inscrit porte déjà ce nom.");
    Object.assign(st, student);
    delete st.locked; // nom illisible remplacé par le nouveau, qui sera chiffré avec la clé actuelle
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

/** Ajoute ou retire un jeu des favoris ; renvoie la liste à jour. */
export async function setFav(id: string, slug: unknown, on: boolean) {
  if (!PLAYED_GAMES.some((g) => g.slug === slug)) throw new GameError("Jeu inconnu.");
  return mutate((s) => {
    const st = s.students.find((x) => x.id === id);
    if (!st) throw new GameError("Élève introuvable.");
    st.favs = [...(st.favs ?? []).filter((x) => x !== slug), ...(on ? [slug as string] : [])];
    return st.favs;
  });
}

/** Thème des pièces d'échecs choisi sur le profil. */
export async function setChessSet(id: string, set: unknown) {
  if (!isChessSet(set)) throw new GameError("Thème de pièces inconnu.");
  return mutate((s) => {
    const st = s.students.find((x) => x.id === id);
    if (!st) throw new GameError("Élève introuvable.");
    st.chessSet = set;
    return set;
  });
}

/** Thème du site choisi sur le profil. */
export async function setTheme(id: string, theme: unknown) {
  if (!isTheme(theme)) throw new GameError("Thème inconnu.");
  return mutate((s) => {
    const st = s.students.find((x) => x.id === id);
    if (!st) throw new GameError("Élève introuvable.");
    st.theme = theme;
    return theme;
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

/** Nouveau mot de passe choisi par l'élève juste après une réinitialisation (sans redemander « 1234 »). */
export async function setNewPassword(id: string, newPw: string) {
  validPassword(newPw);
  if (newPw === RESET_PASSWORD) throw new GameError("Choisis un mot de passe différent de 1234.");
  return mutate((s) => {
    const st = s.students.find((x) => x.id === id);
    if (!st) throw new GameError("Élève introuvable.");
    if (!st.mustChange) throw new GameError("Utilise « Changer mon mot de passe » dans ton profil.");
    Object.assign(st, hashPassword(newPw));
    delete st.mustChange;
  });
}

export async function changePassword(id: string, oldPw: string, newPw: string) {
  validPassword(newPw);
  if (newPw === oldPw) throw new GameError("Le nouveau mot de passe doit être différent de l'ancien.");
  // même limite d'essais que la connexion (app/api/session/inscrit) : 10 erreurs, puis 15 minutes d'attente
  const rl = `rl:eleve:${id}`;
  if (((await kv.get<number>(rl)) ?? 0) >= 10) throw new GameError("Trop d'essais. Réessaie dans 15 minutes.");
  let wrong = false;
  await mutate((s) => {
    const st = s.students.find((x) => x.id === id);
    if (!st) throw new GameError("Élève introuvable.");
    if (!checkStudentPassword(st, oldPw)) return (wrong = true);
    Object.assign(st, hashPassword(newPw));
    delete st.mustChange;
  });
  if (wrong) {
    await kv.incr(rl, 900);
    throw new GameError("L'ancien mot de passe est incorrect.");
  }
  await kv.del(rl);
}
