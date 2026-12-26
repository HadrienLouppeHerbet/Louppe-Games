/**
 * Ce qui s'entend dans chaque jeu à salles : on compare deux états reçus de la même salle.
 * En classe, les élèves jouent côte à côte : un son ne doit jamais trahir un secret (rôle, imposteur, carte cachée).
 * Ici, on n'utilise que ce que toute la table sait déjà (tests/sound.test.ts).
 */
import type { Cue } from "./engine.ts";
import type { RoomView as Affreux } from "../affreux/logic.ts";
import type { RoomView as Alerte } from "../alerte/logic.ts";
import type { RoomView as Alpage } from "../alpage/logic.ts";
import type { RoomView as Chess } from "../chess/logic.ts";
import type { RoomView as Codes } from "../codes/logic.ts";
import type { RoomView as Gribouille } from "../gribouille/logic.ts";
import type { RoomView as Imposter } from "../imposter/logic.ts";
import type { RoomView as PetitBac } from "../petitbac/logic.ts";
import type { RoomView as President } from "../president/logic.ts";
import type { RoomView as Rummy } from "../rummy/logic.ts";
import type { RoomView as Rural } from "../rural/logic.ts";
import type { RoomView as Sillons } from "../sillons/logic.ts";
import type { RoomView as Tarot } from "../tarot/logic.ts";
import type { RoomView as Train } from "../train/logic.ts";
import type { RoomView as Werewolf } from "../werewolf/logic.ts";

const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
const count = <T>(l: T[], f: (x: T) => unknown) => l.filter(f).length;
/** Fin de partie : gagné ou perdu. */
const end = (v: { winners: string[]; me: { id: string } | null }): Cue => (v.me && v.winners.includes(v.me.id) ? "win" : v.winners.length ? "lose" : "round");
const myTurn = (a: { current: string | null }, b: { current: string | null; me: { id: string } | null }): Cue[] => (b.me && b.current === b.me.id && a.current !== b.me.id ? ["turn"] : []);
type Of<V> = (a: V, b: V) => Cue[];

const affreux: Of<Affreux> = (a, b) => {
  const e = b.event, out: Cue[] = [];
  if (e && e.n !== a.event?.n) out.push(({ go: "steps", coins: "buy", play: "card", pest: "cackle", fight: "strike", throw: "discard", move: "steps" } as const)[e.type]);
  return b.phase === "end" ? [...out, end(b)] : [...out, ...(b.phase === "play" ? myTurn(a, b) : [])];
};

const alerte: Of<Alerte> = (a, b) => {
  const out: Cue[] = [], cards = (v: Alerte) => sum(v.players.map((p) => p.cards)), total = (v: Alerte) => sum(Object.values(v.danger));
  const news = b.news && b.news.n !== a.news?.n;
  if (news) out.push(b.news!.storms ? "boss" : "bell");
  if (b.hearts < a.hearts) out.push(["strike", 0.6]);
  if (b.phase === "end") return [...out, [b.won ? "win" : "lose", 0.8]];
  if (b.solved.length > a.solved.length) out.push("levelup");
  if (b.safe.length > a.safe.length) out.push("relight");
  if (b.posts.length > a.posts.length) out.push("build");
  else if (!news && total(b) < total(a)) out.push("clean");
  else if (!news && b.players.some((p) => p.at !== a.players.find((x) => x.id === p.id)?.at)) out.push("steps");
  else if (!news && b.current === a.current && cards(b) === cards(a) && b.players.some((p) => p.cards !== a.players.find((x) => x.id === p.id)?.cards)) out.push("card");
  return [...out, ...(b.phase === "play" ? myTurn(a, b) : [])];
};

const alpage: Of<Alpage> = (a, b) => {
  const out: Cue[] = [], all = (v: Alpage, k: "houses" | "roads" | "cities") => sum(v.players.map((p) => p[k].length));
  const rolled = b.rolls > a.rolls;
  if (rolled) {
    out.push(["dice", 0]);
    if (b.dice && b.dice[0] + b.dice[1] === 7) out.push(["bad", 1.3]);
    else if (b.me && sum(b.gains[b.me.id] ?? [])) out.push(["buy", 1.5]);
  }
  if (b.wolf !== a.wolf) out.push("growl");
  if (all(b, "cities") > all(a, "cities")) out.push("levelup");
  else if (all(b, "houses") + all(b, "roads") > all(a, "houses") + all(a, "roads")) out.push("build");
  if (sum(b.players.map((p) => p.alpage)) > sum(a.players.map((p) => p.alpage))) out.push("draw");
  if (b.offer && !a.offer) out.push("pop");
  if ((b.longest && b.longest !== a.longest) || (b.pack && b.pack !== a.pack)) out.push("levelup");
  return b.phase === "end" ? [...out, end(b)] : [...out, ...myTurn(a, b)];
};

const chess: Of<Chess> = (a, b) => {
  const out: Cue[] = [], san = b.moves.length > a.moves.length ? b.moves[b.moves.length - 1] : "";
  if (san) out.push(san.includes("x") ? "capture" : "wood");
  if (/^O-O/.test(san)) out.push(["wood", 0.16]);
  if (b.phase === "end") return [...out, [!b.winner ? "round" : b.winner === b.me?.id ? "win" : "lose", 0.4]];
  if (san.endsWith("+")) out.push(["check", 0.12]);
  if (b.drawOffer && b.drawOffer !== a.drawOffer) out.push("pop");
  return out;
};

const president: Of<President> = (a, b) => {
  const out: Cue[] = [], cards = (v: President) => sum(v.players.map((p) => p.cards));
  if (b.round !== a.round) return ["shuffle", ...myTurn(a, b)];
  if (cards(b) < cards(a)) out.push("card");
  if (b.revolution !== a.revolution) out.push("revolution");
  else if (b.magic && !a.magic) out.push("reveal");
  if (b.skipped && b.skipped !== a.skipped) out.push("dull");
  if (b.passed.length > a.passed.length) out.push("pass");
  if (b.trickWinner && !a.trickWinner) out.push("trick");
  if (b.ranks.length > a.ranks.length && b.phase !== "end") out.push("good");
  if (b.phase === "end") return [...out, end(b)];
  if (b.phase === "roundEnd") return a.phase === "roundEnd" ? out : [...out, "round"];
  return [...out, ...myTurn(a, b)];
};

const rummy: Of<Rummy> = (a, b) => {
  if (b.round !== a.round) return ["shuffle", ...myTurn(a, b)];
  const out: Cue[] = [], cards = (v: Rummy) => sum(v.players.map((p) => p.cards));
  if (b.deckCount < a.deckCount || cards(b) > cards(a)) out.push("draw");
  if (b.discardTop !== a.discardTop && cards(b) <= cards(a)) out.push("card");
  if (b.outPlayer && !a.outPlayer) out.push("bell");
  if (b.phase === "end") return [...out, end(b)];
  if (b.phase === "roundEnd") return a.phase === "roundEnd" ? out : [...out, "round"];
  return [...out, ...myTurn(a, b)];
};

const HAZARD = { herd: "moo", mud: "splash", fuel: "sputter", tire: "burst", engine: "sputter" } as const;
const sillons: Of<Sillons> = (a, b) => {
  const m = b.move, out: Cue[] = [];
  if (m && m.n !== a.move?.n) {
    const k = m.card;
    out.push(m.type === "discard" ? "discard" : m.type === "riposte" ? "riposte" : /^\d+$/.test(k) ? "tractor" : k in HAZARD ? HAZARD[k as keyof typeof HAZARD]
      : k === "dog" ? "bark" : k === "convoy" || k === "tank" || k === "solid" || k === "ace" ? "levelup" : "repair");
  }
  return b.phase === "end" ? [...out, end(b)] : [...out, ...myTurn(a, b)];
};

const tarot: Of<Tarot> = (a, b) => {
  if (b.round !== a.round) return ["shuffle", ...myTurn(a, b)];
  const out: Cue[] = [], bids = (v: Tarot) => count(v.players, (p) => p.bid !== null);
  if (bids(b) > bids(a)) out.push("pop");
  if (b.trick.length > a.trick.length) out.push("card");
  if (b.trickWinner && !a.trickWinner) out.push("trick");
  if (b.phase === "end") return [...out, end(b)];
  if (b.phase === "roundEnd") {
    if (a.phase === "roundEnd") return out;
    return [...out, b.results.some((x) => x.playerId === b.me?.id && x.lost > 0) ? "bad" : "round"];
  }
  return [...out, ...myTurn(a, b)];
};

const TRAIN = { move: "steps", floor: "climb", turn: "page", shoot: "shoot", reflex: "dodge", horse: "gallop" } as const;
const train: Of<Train> = (a, b) => {
  const out: Cue[] = [], off = (v: Train) => count(v.players, (p) => p.status !== "active");
  if (b.phase === "planning") {
    if (a.phase !== "planning") out.push("whistle");
    else if (count(b.players, (p) => p.ready) > count(a.players, (p) => p.ready)) out.push("pop");
  }
  if (b.phase === "resolving" && (a.phase !== "resolving" || b.stepIndex > a.stepIndex) && b.current) {
    const card = b.players.find((p) => p.id === b.current!.playerId)?.shown?.[b.current.pass];
    if (card) out.push(TRAIN[card]);
  }
  if (off(b) > off(a)) out.push(["fall", 0.35]);
  if (b.phase === "roundEnd" && a.phase !== "roundEnd") out.push(["detach", 0.2], ...(b.detached?.to ? [["buy", 1] as Cue] : []));
  if (b.phase === "end") out.push([b.draw ? "round" : b.me && b.winners.includes(b.me.id) ? "win" : "lose", 0.6]);
  return out;
};

const rural: Of<Rural> = (a, b) => {
  const team = (v: Rural) => v.teams.find((t) => t.id === v.me?.teamId), built = (v: Rural) => team(v)?.buildings.length ?? 0;
  if (b.phase !== a.phase || b.round !== a.round) {
    if (b.phase === "end") return [end(b)];
    return [b.phase === "event" ? "reveal" : b.phase === "vote" ? "bell" : b.phase === "summary" ? "round" : "page"];
  }
  const out: Cue[] = [];
  if (built(b) > built(a)) out.push("build");
  if ((team(b)?.voted ?? 0) > (team(a)?.voted ?? 0) || (team(b)?.plans ?? 0) > (team(a)?.plans ?? 0)) out.push("pop");
  return out;
};

const gribouille: Of<Gribouille> = (a, b) => {
  if (b.phase === "end") return [end(b)];
  if (b.phase === "pick" && (a.phase !== "pick" || a.turn !== b.turn)) return [b.me && b.drawer === b.me.id ? "turn" : "page"];
  if (b.phase === "draw" && a.phase !== "draw") return ["go"];
  if (b.phase === "reveal" && a.phase !== "reveal") return ["reveal"];
  if (b.found.length > a.found.length) return [b.found.slice(a.found.length).some((f) => f.id === b.me?.id) ? "good" : "pop"];
  return [];
};

const petitbac: Of<PetitBac> = (a, b) => {
  if (b.phase === "end") return [end(b)];
  if (b.phase === "write" && (a.phase !== "write" || a.round !== b.round)) return ["reveal"];
  if (b.phase === "write" && b.stopBy && !a.stopBy) return ["buzzer"];
  if (b.phase === "vote" && a.phase !== "vote") return [b.stopBy && !a.stopBy ? "buzzer" : "bell"];
  if (b.phase === "scores" && a.phase !== "scores") return ["round"];
  if (b.phase === "vote") {
    if (b.cat !== a.cat) return ["page"];
    if (sum(b.rows.map((x) => x.contests)) > sum(a.rows.map((x) => x.contests))) return ["pop"];
  }
  return [];
};

const codes: Of<Codes> = (a, b) => {
  const out: Cue[] = [];
  if (b.clue && (!a.clue || a.team !== b.team || a.clue.word !== b.clue.word)) out.push("bell");
  b.grid.forEach((g, i) => { if (g.open && a.grid[i] && !a.grid[i].open) out.push(g.k === 3 ? "boom" : g.k === 2 ? "dull" : g.k === a.team ? "good" : "bad"); });
  if (b.phase === "end") return [...out, [b.winner === null || !b.me ? "round" : b.winner === b.me.team ? "win" : "lose", 0.7]];
  if (!out.includes("bell") && b.team !== a.team) out.push(b.me && b.me.team === b.team ? ["turn", 0.5] : ["page", 0.5]);
  return out;
};

/** Les mêmes sons pour tout le village, sauf à la fin : rien ne montre qui agit la nuit. */
const werewolf: Of<Werewolf> = (a, b) => {
  if (b.phase === "end") return [!b.me || !b.winner ? "round" : (b.me.role === "wolf") === (b.winner === "wolves") ? "win" : "lose"];
  const out: Cue[] = [];
  if (b.deaths.length > a.deaths.length) out.push("toll");
  if (b.phase === "night" && a.phase !== "night") out.push(["howl", out.length ? 1.2 : 0]);
  if (b.phase === "day" && a.phase === "night") out.unshift("rooster");
  if (b.phase === "day" && a.phase === "day" && count(b.players, (p) => p.voted) > count(a.players, (p) => p.voted)) out.push("pop");
  return out;
};

const imposter: Of<Imposter> = (a, b) => {
  if (b.phase === "end") return [!b.me || !b.winner || !b.secret ? "round" : !!b.secret.isImposter === (b.winner === "imposter") ? "win" : "lose"];
  if (b.phase === "voting" && a.phase !== "voting") return ["bell"];
  if (b.phase === "reveal" && a.phase !== "reveal") return ["reveal"];
  const out: Cue[] = [];
  if (b.clues.length > a.clues.length || (b.phase === "voting" && count(b.players, (p) => p.voted) > count(a.players, (p) => p.voted))) out.push("pop");
  if (b.phase === "clues" && b.me && b.currentSpeaker === b.me.id && (a.currentSpeaker !== b.me.id || a.phase !== "clues")) out.push("turn");
  return out;
};

const GAMES = { affreux, alerte, alpage, chess, president, rummy, sillons, tarot, train, rural, gribouille, petitbac, codes, werewolf, imposter };
export type SoundGame = keyof typeof GAMES;
type Any = { id: string; phase: string; players: unknown[] };

/** Sons à jouer quand la salle passe de l'état `a` à l'état `b`. */
export function cuesFor(slug: string, a: Any, b: Any): Cue[] {
  if (a.id !== b.id) return [];
  if (b.phase === "lobby") return a.phase === "lobby" && b.players.length > a.players.length ? ["pop"] : [];
  if (a.phase === "lobby" || (a.phase === "end" && b.phase !== "end")) return ["start"];
  if (a.phase === "end" || !(slug in GAMES)) return [];
  return (GAMES[slug as SoundGame] as unknown as Of<Any>)(a, b);
}
