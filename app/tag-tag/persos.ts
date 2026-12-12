/**
 * Tag-Tag : les personnages (pack Tag-Tag-Personnages, planches préparées par scripts/tagtag-persos.cjs).
 *
 * - Chaque joueur choisit son modèle (garçon ou fille) dans le salon ; le serveur lui donne une couleur de maillot
 *   libre pour ce modèle (lib/tagtag/game.ts, `dress`) : deux joueurs n'ont pas la même tenue.
 * - Le chat (désigné par le serveur) est dessiné en chat tigré ; quand le rôle passe, l'ancien chat retrouve sa tenue.
 * - Planche : 8 lignes (directions) × 4 images de course (125 ms chacune), cases de 128 px, pieds en (64, 120).
 *   La direction vient du déplacement (8 secteurs de 45°) ; à l'arrêt, la dernière direction, 2e image.
 */
const BASE = "/tag-tag/persos/";
export const COLORS = ["rouge", "bleu", "vert", "jaune", "violet", "orange", "rose", "cyan"] as const;
export const HEX: Record<(typeof COLORS)[number], string> = {
  rouge: "#ed2939",
  bleu: "#2064ed",
  vert: "#11ad55",
  jaune: "#ffdc16",
  violet: "#8934dc",
  orange: "#ff8015",
  rose: "#ff52ba",
  cyan: "#00cfe3",
};

/** Tenue d'un joueur : modèle g (0 garçon, 1 fille) et couleur c (0 à 7), comme les envoie le serveur. */
export function look(p: { g: number; c: number }) {
  const color = COLORS[p.c % 8];
  const model = p.g === 1 ? "feminin" : "masculin";
  return { color, model, id: `${model}-${color}`, hex: HEX[color] };
}
export const portrait = (p: { g: number; c: number }) => `${BASE}portraits/${look(p).id}.webp`;
/** modèle choisi, gardé sur l'appareil pour les prochaines salles */
const PREF = "tagtag:modele";
export function savedModel(): 0 | 1 | undefined {
  try {
    const v = localStorage.getItem(PREF);
    return v === "0" ? 0 : v === "1" ? 1 : undefined;
  } catch {
    return undefined;
  }
}
export function saveModel(g: 0 | 1) {
  try {
    localStorage.setItem(PREF, String(g));
  } catch {
    /* navigation privée : pas de mémoire, tant pis */
  }
}
export const CAT_PORTRAIT = `${BASE}portraits/chat.webp`;

const CELL = 128;
const FOOT = 120 / 128;
/** part de la case occupée par la silhouette (du haut de la tête aux pieds) */
export const BODY = 0.875;

/** Ligne de la planche selon le déplacement : droite, bas-droite, bas, bas-gauche, gauche, haut-gauche, haut, haut-droite. */
const SECTOR_ROW = [3, 5, 0, 4, 2, 6, 1, 7];
export function rowOf(dx: number, dy: number) {
  const s = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  return SECTOR_ROW[(s + 8) % 8];
}

/** Dessin des coureurs : planches chargées à la demande, dernière direction gardée par joueur. */
export function runners() {
  const sheets = new Map<string, HTMLImageElement>();
  const sheet = (id: string) => {
    let im = sheets.get(id);
    if (!im) {
      im = new Image();
      im.decoding = "async";
      im.src = BASE + id + ".webp";
      sheets.set(id, im);
    }
    return im;
  };
  const rows = new Map<number, number>();
  /**
   * Coureur n (tenue `who`), pieds en (x, y), case de côté `size` ; (dx, dy) : son déplacement, `running` : il court.
   * Renvoie false tant que sa planche n'est pas chargée (rien n'est dessiné).
   */
  return function draw(c: CanvasRenderingContext2D, n: number, who: { g: number; c: number }, cat: boolean, x: number, y: number, size: number, dx: number, dy: number, running: boolean, time: number) {
    let row = rows.get(n) ?? 0;
    if (running && (dx || dy)) rows.set(n, (row = rowOf(dx, dy)));
    // les deux planches sont chargées dès le début : pas de trou quand le rôle passe
    const own = sheet(look(who).id),
      chat = sheet("chat");
    const im = cat ? chat : own;
    if (!im.complete || !im.naturalWidth) return false;
    const phase = running ? Math.floor(time / 125) % 4 : 1;
    c.drawImage(im, phase * CELL, row * CELL, CELL, CELL, x - size / 2, y - size * FOOT, size, size);
    return true;
  };
}
