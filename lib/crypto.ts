/**
 * Chiffrement des données personnelles des élèves (prénom, nom) avant stockage.
 * AES-256-GCM. Clé : variable STUDENT_DATA_KEY si elle existe, sinon dérivée du mot de passe formateur.
 * Au déchiffrement, on essaie les deux clés : on peut donc ajouter STUDENT_DATA_KEY plus tard sans rien perdre
 * (les données sont rechiffrées avec la nouvelle clé au prochain enregistrement).
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto";

const PREFIX = "v1:";

function adminPw() {
  return process.env.ADMIN_PASSWORD || (process.env.NODE_ENV !== "production" ? "admin" : null);
}

const cache = new Map<string, Buffer>();
function derived(pw: string) {
  let k = cache.get(pw);
  if (!k) {
    k = scryptSync(pw, "louppe-games:donnees-eleves", 32);
    cache.set(pw, k);
  }
  return k;
}

/** La clé dédiée est-elle configurée ? (sinon, changer le mot de passe formateur rendrait les noms illisibles) */
export const dedicatedKey = () => !!process.env.STUDENT_DATA_KEY;

function keys(): Buffer[] {
  const out: Buffer[] = [];
  if (process.env.STUDENT_DATA_KEY) out.push(createHash("sha256").update(process.env.STUDENT_DATA_KEY).digest());
  const pw = adminPw();
  if (pw) out.push(derived(pw));
  if (!out.length) throw new Error("Aucune clé de chiffrement : définis STUDENT_DATA_KEY ou ADMIN_PASSWORD.");
  return out;
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", keys()[0], iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return PREFIX + Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}

/** Renvoie null si aucune clé ne convient (données illisibles). */
export function decrypt(value: string): string | null {
  if (!value.startsWith(PREFIX)) return null;
  const raw = Buffer.from(value.slice(PREFIX.length), "base64");
  const iv = raw.subarray(0, 12), tag = raw.subarray(12, 28), ct = raw.subarray(28);
  for (const k of keys()) {
    try {
      const d = createDecipheriv("aes-256-gcm", k, iv);
      d.setAuthTag(tag);
      return Buffer.concat([d.update(ct), d.final()]).toString("utf8");
    } catch {
      // clé suivante
    }
  }
  return null;
}
