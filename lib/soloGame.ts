/** Sans code serveur : importable par les pages (Stats par joueur). */
import type { HistoryEntry } from "./history.ts";

/**
 * Partie jouée seul : Dog Shepherd, salles « Solo · » / « Test · » (contre les robots), ou partie notée 0 point sans
 * invité ni points fixés par le jeu (contre les robots, lib/history.ts). Tag-Tag et Échecs à deux fixent leurs points
 * (`base`), même 0 pour le perdant : ce sont des parties à plusieurs.
 */
export const isSolo = (e: HistoryEntry) =>
  e.game === "dog-shepherd" || /^(Solo|Test) · /.test(e.room) || (e.points === 0 && !e.guests && e.base === undefined);
