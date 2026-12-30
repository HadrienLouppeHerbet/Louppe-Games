/** Parties terminées de chaque jeu, jouées par les robots (mêmes règles que le site), pour les tests des statistiques. */
import * as affreux from "../lib/affreux/logic.ts";
import * as alerte from "../lib/alerte/logic.ts";
import * as alpage from "../lib/alpage/logic.ts";
import * as president from "../lib/president/logic.ts";
import * as rummy from "../lib/rummy/logic.ts";
import * as rural from "../lib/rural/logic.ts";
import * as sillons from "../lib/sillons/logic.ts";
import * as tarot from "../lib/tarot/logic.ts";
import * as train from "../lib/train/logic.ts";
import * as veilleurs from "../lib/veilleurs/logic.ts";

type Room = { phase: string; solo?: boolean; name: string; players: { id: string; name: string; bot?: boolean }[] };
/** joue tout seul jusqu'à la fin, puis donne aux premiers joueurs le nom de vrais élèves */
function run<R extends Room>(r: R, advance: (r: R, now: number) => boolean, names: string[]) {
  let now = Date.now();
  for (const p of r.players) p.bot = true;
  for (let i = 0; i < 60_000 && r.phase !== "end"; i++) advance(r, (now += 20_000));
  if (r.phase !== "end") throw new Error(`partie pas finie : ${r.name}`);
  names.forEach((n, i) => { r.players[i].name = n; r.players[i].bot = undefined; });
  r.solo = names.length === 1;
  return r;
}
export const PLAY: Record<string, (names: string[]) => Room> = {
  affreux: (n) => run(affreux.createSolo("Test", 2).room, affreux.advance, n),
  alerte: (n) => { const { room: r, me } = alerte.createSolo("Test", 2); alerte.pick(r, me.id, "pompier"); return run(r, alerte.advance, n); },
  alpage: (n) => run(alpage.createSolo("Test", 8).room, alpage.advance, n),
  president: (n) => run(president.createSolo("Test", 3).room, president.advance, n),
  rummy: (n) => run(rummy.createSolo("Test", 3).room, rummy.advance, n),
  sillons: (n) => run(sillons.createSolo("Test", 500).room, sillons.advance, n),
  tarot: (n) => run(tarot.createSolo("Test", 3).room, tarot.advance, n),
  train: (n) => run(train.createSolo("Test", {}).room, train.advance, n),
  veilleurs: (n) => { const { room: r, me } = veilleurs.createSolo("Test", 2); veilleurs.pick(r, me.id, "smith"); return run(r, veilleurs.advance, n); },
  rural: (n) => {
    const { room: r, me } = rural.createSolo("Test", { teams: 3, rounds: 3 });
    for (let i = 0; i < 200 && r.phase !== "end"; i++) { rural.advance(r); rural.soloNext(r, me.id); }
    return run(r, rural.advance, n);
  },
};
