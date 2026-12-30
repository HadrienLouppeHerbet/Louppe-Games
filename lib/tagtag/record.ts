/**
 * Tag-Tag : fin de partie → points au classement et historique des élèves inscrits.
 *
 * Règle (choix de l'utilisateur, 2026-12-12) : seul le vainqueur (le plus de points de manche, ex æquo compris)
 * gagne des points au classement, selon le nombre de manches : POINTS_PER_ROUND par manche, × le coefficient du jeu (lib/gameCoef.ts).
 * Les autres joueurs ont la partie dans leur historique, sans point. Si tout le monde est à égalité, personne ne gagne.
 * Les invités n'ont ni points ni historique, et une partie avec un invité ne compte au classement que pour les formateurs. Appelé par le serveur en direct (ds-live), jamais par Next.js.
 */
import { addHistory, placesBy } from "../history.ts";
import { logGame } from "../gameLog.ts";
import { addFixedGame } from "../points.ts";
import { getSchool, staffIds } from "../school.ts";
import { coefOf } from "../gameCoef.ts";
import { mapOf, type Room } from "./game.ts";
import { POINTS_PER_ROUND } from "./rules.ts";

export { POINTS_PER_ROUND };

export const TAG_GAME = "tag-tag";

/** Points de base du vainqueur d'une partie de `rounds` manches (avant le coefficient du jeu). */
export const basePoints = (rounds: number) => POINTS_PER_ROUND * rounds;
/** Points au classement du vainqueur d'une partie de `rounds` manches. */
export const winnerPoints = (rounds: number) => basePoints(rounds) * coefOf(TAG_GAME);

/** `points` : points de base (le coefficient est appliqué à l'enregistrement) */
export type TagOutcome = { n: number; result: "win" | "lose" | "draw"; place: number; points: number };

/** Résultat de chaque joueur (sans rien enregistrer). */
export function outcomes(r: Room): TagOutcome[] {
  const ps = r.players;
  const best = Math.max(...ps.map((p) => p.pts));
  const allTied = ps.every((p) => p.pts === best);
  const places = placesBy(ps, (p) => p.pts);
  return ps.map((p, i) => {
    const result = allTied ? "draw" : p.pts === best ? "win" : "lose";
    return { n: p.n, result, place: places[i], points: result === "win" ? basePoints(r.rounds) : 0 };
  });
}

/** Enregistre la partie terminée. `ms` : durée ; `ids` : place du joueur → identifiant de compte (« invite:… » pour un invité). */
export async function recordTagGame(r: Room, ids: Map<number, string>, ms?: number) {
  const at = Date.now();
  const res = outcomes(r);
  const registered = (n: number) => { const id = ids.get(n); return !!id && !id.startsWith("invite:"); };
  const guests = !r.players.every((p) => registered(p.n));
  // tout est lu avant la première attente : l'hôte peut relancer la salle (scores remis à 0) entre-temps
  const list = res.filter((o) => registered(o.n)).map((o) => {
    const p = r.players.find((x) => x.n === o.n)!;
    const detail = `🐈 ${p.pts} pt${p.pts > 1 ? "s" : ""} · ${o.place}${o.place === 1 ? "er" : "e"} · ${r.rounds} manche${r.rounds > 1 ? "s" : ""}`;
    const detailEn = `🐈 ${p.pts} pt${p.pts > 1 ? "s" : ""} · #${o.place} · ${r.rounds} round${r.rounds > 1 ? "s" : ""}`;
    const entry = { game: TAG_GAME, room: `Salle ${r.code}`, at, result: o.result, players: r.players.length, detail, detailEn, place: o.place };
    return { o, id: ids.get(o.n)!, entry };
  });
  const players = res.map((o) => ({ id: ids.get(o.n) ?? "", w: { win: 1, draw: 0.5, lose: 0 }[o.result], s: r.players.find((p) => p.n === o.n)!.pts }));
  const facts = { map: mapOf(r)?.name.fr ?? r.map, rounds: r.rounds, seconds: r.seconds };
  const staff = staffIds(await getSchool()), pupils = players.filter((p) => !staff.has(p.id));
  if (pupils.length) await logGame(TAG_GAME, { at, n: players.length, ms, f: facts, p: pupils.map(({ w, s }) => ({ w, s })) });
  await Promise.all(
    list.map(async ({ o, id, entry }) => {
      try {
        if (guests && !staff.has(id)) return await addHistory(id, { ...entry, points: 0, guests });
        const points = await addFixedGame(id, TAG_GAME, o.result, o.points, o.place);
        await addHistory(id, { ...entry, points, base: o.points });
      } catch (e) {
        console.error("tag-tag historique", e); // ne jamais bloquer la partie pour ça
      }
    }),
  );
}
