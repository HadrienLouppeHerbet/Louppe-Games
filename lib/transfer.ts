/**
 * Déménagement des données vers un autre serveur : export de toute la base dans un fichier, puis import.
 * Les noms des élèves sont déchiffrés dans le fichier (le nouveau serveur n'a pas la même clé) ;
 * à l'import, ils sont rechiffrés aussitôt avec la clé du nouveau serveur.
 */
import { decrypt } from "./crypto.ts";
import { GameError } from "./imposter/logic.ts";
import { getSchool } from "./school.ts";
import { kv, type Entry } from "./store.ts";

export const EXPORT_FORMAT = "louppe-games-export";
export type ExportFile = { format: typeof EXPORT_FORMAT; version: 1; exportedAt: number; unreadable: number; entries: Entry[] };

const SCHOOL_KEY = "school:v1";
/** Verrous et code d'activation en cours : sans intérêt sur un autre serveur. */
const skipped = (key: string) => key.startsWith("lock:") || key === "admin:totp:pending";

type StoredStudent = { enc?: string; [k: string]: unknown };
type StoredSchool = { classes: unknown[]; students: StoredStudent[] };

/** Fiches élèves avec le nom en clair (forme acceptée par school.ts, qui la rechiffre à la lecture). */
function clearSchool(s: StoredSchool): { school: StoredSchool; unreadable: number } {
  let unreadable = 0;
  const students = s.students.map((st) => {
    if (!st.enc) return st;
    const plain = decrypt(st.enc);
    if (!plain) {
      unreadable++;
      return st;
    }
    const { enc: _enc, ...rest } = st;
    return { ...rest, ...(JSON.parse(plain) as { prenom: string; nom: string; name: string }) };
  });
  return { school: { ...s, students }, unreadable };
}

export async function exportAll(): Promise<ExportFile> {
  let unreadable = 0;
  const entries = (await kv.dump())
    .filter((e) => !skipped(e.key))
    .map((e) => {
      if (e.key !== SCHOOL_KEY || e.type !== "string") return e;
      const c = clearSchool(e.value as StoredSchool);
      unreadable = c.unreadable;
      return { ...e, value: c.school };
    })
    .sort((a, b) => a.key.localeCompare(b.key));
  return { format: EXPORT_FORMAT, version: 1, exportedAt: Date.now(), unreadable, entries };
}

function check(file: unknown): ExportFile {
  const f = file as Partial<ExportFile> | null;
  if (!f || f.format !== EXPORT_FORMAT || f.version !== 1 || !Array.isArray(f.entries))
    throw new GameError("Ce fichier n'est pas un export Louppe Games.");
  for (const e of f.entries) {
    const ok =
      e && typeof e.key === "string" && (e.ttl === null || (typeof e.ttl === "number" && e.ttl > 0)) &&
      ((e.type === "string" && "value" in e) || (e.type === "set" && Array.isArray(e.members) && e.members.every((m) => typeof m === "string")));
    if (!ok) throw new GameError("Fichier d'export abîmé.");
  }
  return f as ExportFile;
}

/** Remplace TOUTE la base par le contenu du fichier. */
export async function importAll(file: unknown) {
  const f = check(file);
  await kv.flush();
  for (const e of f.entries) {
    if (skipped(e.key)) continue;
    if (e.type === "set") for (const m of e.members) await kv.sadd(e.key, m);
    else await kv.set(e.key, e.value, e.ttl ?? undefined);
  }
  // rechiffre tout de suite les noms avec la clé de ce serveur
  const school = await getSchool();
  return { keys: f.entries.length, students: school.students.length, unreadable: school.students.filter((s) => s.locked).length };
}
