/**
 * Export des avatars des élèves pour une analyse par une IA (espace formateur).
 * Les élèves sont ANONYMISÉS : un numéro (A001…) et leur classe, jamais leur prénom ni leur nom.
 * Le rapport contient le catalogue du pack, les statistiques d'utilisation, les combinaisons fréquentes et chaque avatar.
 */
import { DEFAULT_AVATAR, findItem, hasConflict, SLOTS, choices, type AvatarConfig, type SlotName } from "./avatar.ts";

export type ExportStudent = { classe: string; avatar: AvatarConfig | null };
type ItemRef = { id: string; label: string; group: string | null };

const ref = (id: string | null | undefined): ItemRef | null => {
  const f = findItem(id);
  return f ? { id: f.item.id, label: f.item.label, group: f.item.group ?? null } : null;
};

/** Numéro anonyme de l'avatar n° i (A001, A002…), le même dans le rapport et sur la planche d'images. */
export const avatarRef = (i: number) => `A${String(i + 1).padStart(3, "0")}`;

/** Les élèves qui ont un avatar, dans l'ordre de l'export (par classe). */
export function withAvatars(students: ExportStudent[]) {
  return students.filter((s): s is ExportStudent & { avatar: AvatarConfig } => !!s.avatar).sort((a, b) => a.classe.localeCompare(b.classe, "fr", { numeric: true }));
}

/** Paires d'emplacements dont les combinaisons sont intéressantes à analyser. */
const PAIRS: [SlotName, SlotName][] = [
  ["hair", "torso"], ["face", "hair"], ["hair", "hat"], ["eyes", "brows"], ["mouth", "nose"], ["torso", "hat"], ["glasses", "hat"], ["hand_left", "hand_right"],
];

export function buildAvatarReport(students: ExportStudent[], now = new Date()) {
  const avs = withAvatars(students);
  const n = avs.length;
  const pct = (x: number) => (n ? Math.round((x / n) * 1000) / 10 : 0);

  // utilisation de chaque élément, emplacement par emplacement (y compris ceux jamais choisis)
  const usage = Object.fromEntries(
    SLOTS.map((s) => {
      const counts = new Map<string, number>();
      for (const a of avs) {
        const id = a.avatar[s.name];
        if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      const items = choices(s.name)
        .map((it) => ({ id: it.id, label: it.label, group: it.group ?? null, count: counts.get(it.id) ?? 0, percent: pct(counts.get(it.id) ?? 0) }))
        .sort((x, y) => y.count - x.count || x.id.localeCompare(y.id));
      const empty = avs.filter((a) => !a.avatar[s.name]).length;
      return [s.name, { slot: s.fr, optional: s.optional, chosenPercent: pct(n - empty), none: empty, items }];
    }),
  );

  const unused = Object.fromEntries(SLOTS.map((s) => [s.name, usage[s.name].items.filter((i) => i.count === 0).map((i) => `${i.id} (${i.label})`)]));

  const combos = Object.fromEntries(
    PAIRS.map(([a, b]) => {
      const c = new Map<string, number>();
      for (const x of avs) {
        const ia = x.avatar[a], ib = x.avatar[b];
        if (!ia && !ib) continue;
        const key = `${ia ? `${ia} (${ref(ia)?.label})` : "aucun"} + ${ib ? `${ib} (${ref(ib)?.label})` : "aucun"}`;
        c.set(key, (c.get(key) ?? 0) + 1);
      }
      const top = [...c.entries()].sort((x, y) => y[1] - x[1]).slice(0, 15).map(([combo, count]) => ({ combo, count }));
      return [`${a}+${b}`, top];
    }),
  );

  // styles « garçon » / « fille » du pack mélangés sur un même avatar
  const groupsOf = (a: AvatarConfig) => [...new Set(SLOTS.map((s) => ref(a[s.name])?.group).filter((g): g is string => !!g))];
  const mixed = avs.filter((a) => groupsOf(a.avatar).length > 1).length;
  const isDefault = (a: AvatarConfig) => SLOTS.every((s) => (a[s.name] ?? null) === (DEFAULT_AVATAR[s.name] ?? null));
  const accessories = (a: AvatarConfig) => (["facial_hair", "face_accessory", "glasses", "hat", "hand_left", "hand_right"] as SlotName[]).filter((s) => a[s]).length;

  const byClass: Record<string, { eleves: number; avecAvatar: number }> = {};
  for (const s of students) {
    const c = (byClass[s.classe] ??= { eleves: 0, avecAvatar: 0 });
    c.eleves++;
    if (s.avatar) c.avecAvatar++;
  }

  return {
    titre: "Avatars créés par les élèves — Louppe Games",
    genereLe: now.toISOString(),
    lisezMoi: [
      "Ce fichier décrit les avatars créés par des élèves (14-18 ans) avec un éditeur d'avatars en calques PNG 512×512.",
      "Les élèves sont anonymes : chaque avatar a un numéro (A001…), le même que sur la planche d'images exportée à côté.",
      "« pack » liste tous les éléments disponibles par emplacement (id, nom, style « garcon »/« fille » quand il existe).",
      "« utilisation » donne, pour chaque emplacement, combien d'élèves ont choisi chaque élément (y compris ceux jamais choisis).",
      "« combinaisons » donne les associations les plus fréquentes entre deux emplacements.",
      "But de l'analyse : comprendre les goûts des élèves, repérer les éléments boudés ou trop proches, les combinaisons qui marchent ou qui jurent, et proposer des améliorations du pack.",
    ],
    resume: {
      eleves: students.length,
      avecAvatar: n,
      sansAvatar: students.length - n,
      avatarParDefautInchange: avs.filter((a) => isDefault(a.avatar)).length,
      stylesMelanges: { nombre: mixed, pourcent: pct(mixed), explication: "avatars qui mélangent des éléments marqués « garcon » et « fille »" },
      accessoiresParAvatar: n ? Math.round((avs.reduce((s, a) => s + accessories(a.avatar), 0) / n) * 100) / 100 : 0,
      mechesNonCachees: avs.filter((a) => a.avatar.tuck === false).length,
      avatarsAvecDefautGraphique: avs.filter((a) => hasConflict(a.avatar)).length,
      parClasse: byClass,
    },
    pack: SLOTS.map((s) => ({ emplacement: s.name, nom: s.fr, facultatif: s.optional, elements: choices(s.name).map((it) => ({ id: it.id, label: it.label, group: it.group ?? null })) })),
    utilisation: usage,
    jamaisChoisis: unused,
    combinaisons: combos,
    avatars: avs.map((a, i) => ({
      ref: avatarRef(i),
      classe: a.classe,
      styles: groupsOf(a.avatar),
      elements: Object.fromEntries(SLOTS.map((s) => [s.name, ref(a.avatar[s.name])])),
      cacherMechesSousChapeau: a.avatar.tuck !== false,
    })),
  };
}

export type AvatarReport = ReturnType<typeof buildAvatarReport>;
