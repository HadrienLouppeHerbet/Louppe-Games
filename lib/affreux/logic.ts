/**
 * « Les Affreux » — 2 ou 3 joueurs, chacun son méchant, son domaine et SON but (lib/affreux/data.ts).
 * Principe des jeux de méchants à buts différents ; personnages, textes, cartes et dessins à nous.
 *
 *  - Au début, chacun choisit son méchant (dans l'ordre du tirage).
 *  - À son tour : aller dans un AUTRE lieu, faire chaque action visible du lieu une fois au plus, dans l'ordre voulu,
 *    puis finir : la main est complétée à HAND cartes.
 *  - Un gêneur dans un lieu cache ses deux premières actions. On le chasse avec des sbires du même lieu dont la force
 *    totale suffit (le jeu prend les moins forts possible ; ils sont défaussés). Il quitte la partie : elle finit toujours.
 *  - Embêter : on regarde 2 cartes du paquet de gêneurs d'un adversaire, on en joue une chez lui. À 3 joueurs, on ne peut
 *    pas embêter celui qui vient de l'être.
 *  - Buts : sorcière, baron, pirate et extraterrestre, vérifiés au début de leur tour ; professeur, en allumant son robot ;
 *    comtesse, dès le CATCHe gêneur chassé (elle peut en attirer elle-même : carte « invite »).
 */
import { GameError, randomId, shuffle } from "../imposter/logic.ts";
import type { AvatarConfig } from "../avatar/avatar.ts";
import { restartAt, tryRestart } from "../roomOrder.ts";
import { speedOf, turnMs, untimed, type Speed } from "../timer.ts";
import { waitFor, type Waits } from "../standby.ts";
import { ARMY, cardOf, CATCH, CHEST, copies, COVERED, DATA, kind, RICH, VILLAINS, type Slot, type VillainId } from "./data.ts";

export { ARMY, CATCH, CHEST, RICH, DATA, VILLAINS, cardOf, kind, type VillainId, type Slot } from "./data.ts";
export const MIN_PLAYERS = 2, MAX_PLAYERS = 3, SOLO_PLAYERS = 3;
export const HAND = 4;
export const CONTROL = 3, LIGHT = 5, BROOM = 3, TAX = 3, GOLD = 3;
export const TURN_MS = 60_000, BOT_DELAY_MS = 1500;
export const BOT_NAMES = ["Robot Max", "Robot Ada", "Robot Léo"];

export type Spot = { allies: string[]; goals: string[]; pests: string[] };
export type Player = {
  look?: AvatarConfig | null;
  id: string; token: string; name: string; joinedAt: number;
  villain: VillainId | null; coins: number; hand: string[]; deck: string[]; trash: string[]; pestDeck: string[]; pestTrash: string[];
  spots: Spot[]; at: number | null; /** gêneurs chassés */ caught?: number;
  wins: number; away?: boolean; bot?: boolean; staff?: boolean;
};
export type Phase = "lobby" | "pick" | "play" | "end";
/** dernière chose faite, montrée à tout le monde */
export type Event = { n: number; by: string; type: "go" | "coins" | "play" | "pest" | "fight" | "throw" | "move"; card?: string; target?: string; spot?: number; count?: number; /** gêneur balayé, sbire qui s'enfuit */ gone?: string };
export type Room = {
  id: string; name: string; maxPlayers: number; autoStart: boolean; fill: boolean; speed?: Speed;
  phase: Phase; players: Player[]; order: string[]; turnIdx: number; turns: number;
  /** le joueur a choisi son lieu ce tour-ci ; numéros des actions déjà faites */
  moved: boolean; done: number[];
  /** « Embêter » en cours : 2 cartes à départager */
  pending: { target: string; cards: string[] } | null;
  lastPested: string | null;
  event: Event | null; events: number;
  /** dernières actions : ce qui s'est passé depuis le tour de chacun */
  feed?: Event[];
  actBy: number | null; lastActionAt: number;
  log: [string, string][]; winners: string[]; gamesPlayed: number; solo?: boolean;
  chat?: import("../chat.ts").ChatMessage[];
  createdAt: number; updatedAt: number;
};
type Rng = () => number;

export function createRoom(o: { name: string; maxPlayers: number; autoStart?: boolean; speed?: unknown; fill?: boolean }): Room {
  const name = o.name.trim().slice(0, 40);
  if (!name) throw new GameError("Donne un nom à la salle.");
  const maxPlayers = Math.floor(o.maxPlayers);
  if (!(maxPlayers >= MIN_PLAYERS && maxPlayers <= MAX_PLAYERS)) throw new GameError(`Le nombre de joueurs doit être entre ${MIN_PLAYERS} et ${MAX_PLAYERS}.`);
  const now = Date.now();
  return {
    id: randomId(8), name, maxPlayers, autoStart: o.autoStart ?? true, fill: !!o.fill, speed: speedOf(o.speed),
    phase: "lobby", players: [], order: [], turnIdx: 0, turns: 0, moved: false, done: [], pending: null, lastPested: null, event: null, events: 0,
    actBy: null, lastActionAt: now, log: [], winners: [], gamesPlayed: 0, createdAt: now, updatedAt: now,
  };
}

const find = (r: Room, id: string | null | undefined) => r.players.find((p) => p.id === id);
const must = (r: Room, id: string) => find(r, id)!;
const playing = (r: Pick<Room, "phase">) => r.phase === "play" || r.phase === "pick";
export const currentId = (r: Room) => (playing(r) ? (r.order[r.turnIdx] ?? null) : null);
const say = (r: Room, fr: string, en: string) => {
  r.log.push([fr, en]);
  if (r.log.length > 60) r.log.shift();
};
const FRESH = () => ({ villain: null as VillainId | null, coins: 0, hand: [] as string[], deck: [] as string[], trash: [] as string[], pestDeck: [] as string[], pestTrash: [] as string[], spots: Array.from({ length: 4 }, (): Spot => ({ allies: [], goals: [], pests: [] })), at: null as number | null, caught: 0, away: false });
const newPlayer = (name: string, rng: Rng, bot?: boolean): Player => ({ id: randomId(10, rng), token: randomId(24, rng), name, joinedAt: Date.now(), ...FRESH(), wins: 0, ...(bot ? { bot } : {}) });

export function join(r: Room, rawName: string, rng: Rng = Math.random) {
  const name = rawName.replace(/\s+/g, " ").trim().slice(0, 40);
  if (name.length < 2) throw new GameError("Ton nom doit contenir au moins 2 caractères.");
  const existing = r.players.find((p) => !p.bot && p.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing;
  if (r.phase !== "lobby") throw new GameError("Cette partie a déjà commencé.");
  if (r.players.length >= r.maxPlayers) throw new GameError("Cette salle est complète.");
  const p = newPlayer(name, rng);
  r.players.push(p);
  if (r.autoStart && r.players.length === r.maxPlayers) startGame(r, rng);
  return p;
}
export function leave(r: Room, id: string) {
  if (r.phase !== "lobby") throw new GameError("Tu ne peux pas quitter une partie en cours.");
  r.players = r.players.filter((p) => p.id !== id);
}

export function startGame(r: Room, rng: Rng = Math.random, now = Date.now()) {
  if (playing(r)) throw new GameError("La partie est déjà en cours.");
  const humans = r.solo ? r.players : r.players.filter((p) => !p.bot);
  if (humans.length + (r.fill && !r.solo && humans.length ? r.maxPlayers - humans.length : 0) < MIN_PLAYERS) throw new GameError(`Il faut au moins ${MIN_PLAYERS} joueurs.`);
  r.players = humans;
  if (r.fill && !r.solo) for (let i = 0; r.players.length < r.maxPlayers; i++) r.players.push(newPlayer(BOT_NAMES[i] ?? `Robot ${i + 1}`, rng, true));
  for (const p of r.players) Object.assign(p, FRESH());
  // les vrais joueurs choisissent leur méchant avant les robots
  r.order = shuffle(r.players.map((p) => p.id), rng).sort((a, b) => Number(!!must(r, a).bot) - Number(!!must(r, b).bot));
  Object.assign(r, { phase: "pick", turnIdx: 0, turns: 0, moved: false, done: [], pending: null, lastPested: null, event: null, feed: [], log: [], winners: [], gamesPlayed: r.gamesPlayed + 1 });
  say(r, "🎭 Chacun choisit son affreux.", "🎭 Everyone picks a villain.");
  clock(r, now);
}
function clock(r: Room, now: number) {
  r.lastActionAt = now;
  r.actBy = now + turnMs(r, TURN_MS);
}

/** Choisir son méchant ; quand tout le monde a choisi, la partie commence (ordre retiré au sort). */
export function pick(r: Room, id: string, v: unknown, now = Date.now(), rng: Rng = Math.random) {
  if (r.phase !== "pick" || currentId(r) !== id) throw new GameError("Ce n'est pas à toi de choisir.");
  if (!VILLAINS.includes(v as VillainId)) throw new GameError("Méchant inconnu.");
  if (r.players.some((p) => p.villain === v)) throw new GameError("Ce méchant est déjà pris.");
  const p = must(r, id), d = DATA[v as VillainId];
  p.villain = v as VillainId;
  p.deck = shuffle(copies(d.cards), rng);
  p.pestDeck = shuffle(copies(d.pests), rng);
  p.hand = p.deck.splice(0, HAND);
  say(r, `🎭 ${p.name} joue ${d.name[0]}.`, `🎭 ${p.name} plays ${d.name[1]}.`);
  if (r.turnIdx + 1 < r.order.length) {
    r.turnIdx++;
    return clock(r, now);
  }
  r.order = shuffle(r.order, rng);
  r.order.forEach((x, i) => (must(r, x).coins = i + 1));
  r.phase = "play";
  r.turnIdx = 0;
  clock(r, now);
}

/* ------------------------------- état d'un domaine ------------------------------- */

export const strength = (p: Player, s: number) => p.spots[s].allies.reduce((n, c) => n + cardOf(p.villain!, c).str, 0);
export const controlled = (p: Player, s: number) => !p.spots[s].pests.length && strength(p, s) >= CONTROL;
/** Armée de l'extraterrestre : ses sbires dans la soucoupe, moins les gêneurs qui y sont. */
export const army = (p: Player) => strength(p, 0) - p.spots[0].pests.reduce((n, c) => n + cardOf(p.villain!, c).str, 0);
/** Avancement écrit avec les vrais nombres du but : « 31/48 », « 2/7 »… */
export const goalText = (p: Player) => (p.villain === "pirate" ? `${p.coins}/${RICH}` : p.villain === "vampire" ? `${p.caught ?? 0}/${CATCH}` : p.villain === "alien" ? `${Math.max(0, army(p))}/${ARMY}` : `${progress(p)}/4`);
/** Avancement vers le but, sur 4 (ingrédients posés, lieux contrôlés, morceaux du robot). */
export function progress(p: Player): number {
  if (!p.villain) return 0;
  if (p.villain === "pirate") return Math.min(4, Math.floor((p.coins * 4) / RICH));
  if (p.villain === "vampire") return Math.min(4, Math.floor(((p.caught ?? 0) * 4) / CATCH));
  if (p.villain === "alien") return Math.min(4, Math.max(0, Math.floor((army(p) * 4) / ARMY)));
  return p.villain === "baron" ? p.spots.filter((_, s) => controlled(p, s)).length : p.spots.reduce((n, s) => n + s.goals.length, 0);
}
const pestCount = (p: Player) => p.spots.reduce((n, s) => n + s.pests.length, 0);
/** But atteint au début de son tour (le professeur, lui, gagne en allumant son robot). */
const ready = (p: Player) => progress(p) === 4 && (p.villain === "witch" || p.villain === "pirate" ? !pestCount(p) : p.villain === "alien" || p.villain === "baron");
/** Gêneurs que la comtesse peut encore attirer. */
export const lurable = (p: Pick<Player, "villain" | "pestDeck" | "pestTrash">) => [...p.pestDeck, ...p.pestTrash].filter((c) => cardOf(p.villain!, c).type === "hero").sort();
export const covered = (p: Player, s: number, slot: number) => slot < COVERED && p.spots[s].pests.length > 0;
/** Sbires dépensés pour chasser cette carte : le moins de force possible ; null s'ils ne suffisent pas. */
export function hunters(p: Player, s: number, pest: string): string[] | null {
  const need = cardOf(p.villain!, pest).str, all = p.spots[s].allies;
  let best: { list: string[]; sum: number } | null = null;
  for (let m = 1; m < 1 << Math.min(all.length, 12); m++) {
    const list = all.filter((_, i) => m & (1 << i)), sum = list.reduce((n, c) => n + cardOf(p.villain!, c).str, 0);
    if (sum >= need && (!best || sum < best.sum || (sum === best.sum && list.length < best.list.length))) best = { list, sum };
  }
  return best?.list ?? null;
}
/** Le professeur peut allumer son robot. */
export const canLight = (p: Player) => p.villain === "prof" && p.at === 1 && progress(p) === 4 && !p.spots[1].pests.length && p.coins >= LIGHT;

/* ------------------------------------ jouer ------------------------------------ */

function turnOf(r: Room, id: string, moved: boolean) {
  if (r.phase !== "play") throw new GameError("Ce n'est pas le moment.");
  if (currentId(r) !== id) throw new GameError("Ce n'est pas ton tour.");
  if (r.pending) throw new GameError("Choisis d'abord la carte à jouer chez l'autre.");
  if (moved !== r.moved) throw new GameError(moved ? "Va d'abord dans un autre lieu." : "Tu as déjà changé de lieu.");
  return must(r, id);
}
const show = (r: Room, e: Omit<Event, "n">, now: number) => {
  r.event = { ...e, n: ++r.events };
  r.feed = [...(r.feed ?? []), r.event].slice(-60);
  r.lastActionAt = now;
};
const spotOk = (s: unknown): s is number => Number.isInteger(s) && (s as number) >= 0 && (s as number) < 4;

export function go(r: Room, id: string, spot: unknown, now = Date.now()) {
  const p = turnOf(r, id, false);
  if (!spotOk(spot)) throw new GameError("Choisis un lieu.");
  if (spot === p.at) throw new GameError("Tu dois changer de lieu à chaque tour.");
  p.at = spot;
  r.moved = true;
  show(r, { by: id, type: "go", spot }, now);
}

function drawCards(p: Player, n: number, rng: Rng) {
  for (let i = 0; i < n; i++) {
    if (!p.deck.length) {
      if (!p.trash.length) return;
      p.deck = shuffle(p.trash, rng);
      p.trash = [];
    }
    p.hand.push(p.deck.shift()!);
  }
}

/** Détails d'une action : carte jouée, lieu, gêneur visé, sbire déplacé, cartes jetées, adversaire. */
export type Opt = { card?: string; spot?: number; pest?: string; ally?: string; cards?: string[]; target?: string };

/** Effet d'une action chez soi (tout sauf « embêter »). `rng` null : essai d'un robot, qui ne regarde pas sa pioche. */
function apply(p: Player, kindOfSlot: Slot, o: Opt, rng: Rng | null): Omit<Event, "n" | "by"> {
  const v = p.villain!;
  if (kindOfSlot[0] === "c") {
    const count = Number(kindOfSlot[1]);
    p.coins += count;
    return { type: "coins", count };
  }
  if (kindOfSlot === "throw") {
    const cards = [...new Set(o.cards ?? [])];
    if (!cards.length || !cards.every((c) => p.hand.includes(c))) throw new GameError("Choisis les cartes à jeter.");
    p.hand = p.hand.filter((c) => !cards.includes(c));
    p.trash.push(...cards);
    return { type: "throw", count: cards.length };
  }
  if (kindOfSlot === "move") {
    const from = p.spots.findIndex((s) => s.allies.includes(o.ally ?? ""));
    if (from < 0 || !spotOk(o.spot) || o.spot === from) throw new GameError("Choisis un sbire, puis un autre lieu.");
    p.spots[from].allies = p.spots[from].allies.filter((c) => c !== o.ally);
    p.spots[o.spot].allies.push(o.ally!);
    return { type: "move", card: o.ally, spot: o.spot };
  }
  if (kindOfSlot === "fight") {
    const s = p.spots.findIndex((x) => x.pests.includes(o.pest ?? ""));
    if (s < 0) throw new GameError("Choisis un gêneur à chasser.");
    const team = hunters(p, s, o.pest!);
    if (!team) throw new GameError("Tes sbires de ce lieu ne sont pas assez forts.");
    p.spots[s].allies = p.spots[s].allies.filter((c) => !team.includes(c));
    p.trash.push(...team);
    p.spots[s].pests = p.spots[s].pests.filter((c) => c !== o.pest);
    p.caught = (p.caught ?? 0) + 1;
    return { type: "fight", card: o.pest, spot: s, count: team.length };
  }
  // jouer une carte
  if (!o.card || !p.hand.includes(o.card)) throw new GameError("Cette carte n'est pas dans ta main.");
  const c = cardOf(v, o.card), k = kind(o.card);
  if (c.cost > p.coins) throw new GameError("Tu n'as pas assez de pièces.");
  const out: Omit<Event, "n" | "by"> = { type: "play", card: o.card };
  if (c.type === "ally") {
    if (!spotOk(o.spot)) throw new GameError("Choisis un lieu.");
    p.spots[o.spot].allies.push(o.card);
    out.spot = o.spot;
  } else if (c.type === "goal") {
    const s = p.spots[c.spot!];
    if (s.pests.length) throw new GameError("Un gêneur t'empêche de poser cette carte : chasse-le d'abord.");
    if (s.goals.some((g) => kind(g) === k)) throw new GameError("Tu as déjà posé cette carte.");
    s.goals.push(o.card);
    out.spot = c.spot;
  } else if (k === "broom") {
    const s = p.spots.find((x) => x.pests.includes(o.pest ?? ""));
    if (!s || cardOf(v, o.pest!).str > BROOM) throw new GameError(`Choisis un gêneur de force ${BROOM} ou moins.`);
    s.pests = s.pests.filter((x) => x !== o.pest);
    out.gone = o.pest;
    p.caught = (p.caught ?? 0) + 1;
  } else if (k === "invite") {
    if (!spotOk(o.spot)) throw new GameError("Choisis un lieu.");
    const all = lurable(p);
    if (!all.length) throw new GameError("Il n'y a plus de visiteur à attirer.");
    // un robot qui essaie ne sait pas qui viendra : il imagine un visiteur moyen
    const who = all[rng ? Math.floor(rng() * all.length) : all.length >> 1];
    p.pestDeck = p.pestDeck.filter((x) => x !== who);
    p.pestTrash = p.pestTrash.filter((x) => x !== who);
    p.spots[o.spot].pests.push(who);
    out.spot = o.spot;
    out.gone = who;
  }
  p.coins -= c.cost;
  p.hand = p.hand.filter((x) => x !== o.card);
  if (c.type === "trick") {
    p.trash.push(o.card);
    if (k === "gold") p.coins += GOLD;
    if (k === "chest") p.coins += CHEST;
    if (k === "idea" && rng) drawCards(p, 2, rng);
  }
  return out;
}

/** Adversaires qu'on peut embêter. */
export const pestTargets = (r: Room, id: string) => r.players.filter((p) => p.id !== id && (r.players.length < 3 || p.id !== r.lastPested)).map((p) => p.id);

/** Faire l'action numéro `slot` du lieu où l'on est. */
export function act(r: Room, id: string, slot: unknown, o: Opt = {}, now = Date.now(), rng: Rng = Math.random) {
  const p = turnOf(r, id, true);
  const k = spotOk(slot) ? DATA[p.villain!].spots[p.at!].slots[slot] : null;
  if (!k || !spotOk(slot)) throw new GameError("Choisis une action.");
  if (r.done.includes(slot)) throw new GameError("Tu as déjà fait cette action.");
  if (covered(p, p.at!, slot)) throw new GameError("Un gêneur cache cette action.");
  if (k === "pest") {
    const t = pestTargets(r, id).includes(o.target ?? "") ? must(r, o.target!) : null;
    if (!t) throw new GameError("Tu ne peux pas embêter ce joueur maintenant.");
    if (t.pestDeck.length < 2) {
      t.pestDeck.push(...shuffle(t.pestTrash, rng));
      t.pestTrash = [];
    }
    if (!t.pestDeck.length) throw new GameError("Ce joueur a déjà tous ses gêneurs chez lui.");
    r.pending = { target: t.id, cards: t.pestDeck.splice(0, 2) };
    r.done.push(slot);
    r.lastActionAt = now;
    return;
  }
  const e = apply(p, k, o, rng);
  r.done.push(slot);
  show(r, { by: id, ...e }, now);
  const name = (i: 0 | 1) => (e.card ? cardOf(p.villain!, e.card).name[i] : "");
  if (e.type === "play") say(r, `🃏 ${p.name} joue « ${name(0)} ».`, `🃏 ${p.name} plays “${name(1)}”.`);
  if (e.type === "fight") say(r, `💨 ${p.name} chasse « ${name(0)} ».`, `💨 ${p.name} drives away “${name(1)}”.`);
  if (p.villain === "vampire" && progress(p) === 4) finish(r, p);
}

/** Embêter, suite : jouer l'une des 2 cartes chez l'adversaire (un gêneur ou une panique, dans un lieu). */
export function choose(r: Room, id: string, card: unknown, spot: unknown, now = Date.now()) {
  if (r.phase !== "play" || currentId(r) !== id || !r.pending) throw new GameError("Ce n'est pas le moment.");
  const { target, cards } = r.pending, t = must(r, target), me = must(r, id);
  if (!cards.includes(card as string)) throw new GameError("Choisis une des cartes.");
  const c = cardOf(t.villain!, card as string), k = kind(card as string);
  const e: Omit<Event, "n"> = { by: id, type: "pest", card: card as string, target };
  if (c.type === "hero") {
    if (!spotOk(spot)) throw new GameError("Choisis un lieu.");
    t.spots[spot].pests.push(card as string);
    e.spot = spot;
  } else {
    if (k === "tax") {
      e.count = Math.min(TAX, t.coins);
      t.coins -= e.count;
    } else if (t.spots.some((s) => s.allies.length)) {
      if (!spotOk(spot) || !t.spots[spot].allies.length) throw new GameError("Choisis un lieu où il y a un sbire.");
      const out = [...t.spots[spot].allies].sort((a, b) => cardOf(t.villain!, b).str - cardOf(t.villain!, a).str)[0];
      t.spots[spot].allies = t.spots[spot].allies.filter((x) => x !== out);
      t.trash.push(out);
      e.spot = spot;
      e.gone = out;
    }
  }
  t.pestTrash.push(...cards.filter((x) => x !== card));
  r.pending = null;
  r.lastPested = target;
  show(r, e, now);
  say(r, `😈 ${me.name} embête ${t.name} : « ${c.name[0]} ».`, `😈 ${me.name} pesters ${t.name}: “${c.name[1]}”.`);
}

/** Le professeur allume son robot : il gagne. */
export function light(r: Room, id: string) {
  const p = turnOf(r, id, true);
  if (!canLight(p)) throw new GameError("Ton robot n'est pas prêt.");
  p.coins -= LIGHT;
  finish(r, p);
}

export function endTurn(r: Room, id: string, now = Date.now(), rng: Rng = Math.random) {
  const p = turnOf(r, id, true);
  drawCards(p, HAND - p.hand.length, rng);
  r.turnIdx = (r.turnIdx + 1) % r.order.length;
  r.turns++;
  r.moved = false;
  r.done = [];
  const next = must(r, r.order[r.turnIdx]);
  if (ready(next)) return finish(r, next);
  clock(r, now);
}

function finish(r: Room, p: Player) {
  p.wins += 1;
  Object.assign(r, { phase: "end", winners: [p.id], actBy: null, pending: null });
  say(r, `🏆 ${p.name} gagne avec ${DATA[p.villain!].name[0]} !`, `🏆 ${p.name} wins with ${DATA[p.villain!].name[1]}!`);
}
/** Classement de fin : le gagnant, puis l'avancement vers le but. */
export const scoreOf = (r: Pick<Room, "winners">, p: Player) => (r.winners.includes(p.id) ? 10 : progress(p));

/* ------------------------ temps et joueurs virtuels ------------------------ */

/** Ce que vaut un domaine aux yeux d'un robot. */
function worth(p: Player): number {
  const v = p.villain!, prog = progress(p), saving = v === "prof" && prog === 4;
  const pirate = v === "pirate", vamp = v === "vampire", alien = v === "alien";
  let n = vamp ? (p.caught ?? 0) * 26 : 0;
  n += pirate ? Math.min(p.coins, RICH + 3) * 1.7 : saving ? Math.min(p.coins, LIGHT) * 4 + p.coins * 0.1 : Math.min(p.coins, 8) + Math.max(0, p.coins - 8) * 0.2;
  p.spots.forEach((s, i) => {
    const str = strength(p, i), need = s.pests.reduce((a, x) => a + cardOf(v, x).str, 0), baron = v === "baron";
    n += s.goals.length * 24;
    if (alien && !i) return void (n += Math.min(str - need, ARMY + 3) * 4 - s.pests.length * 3);
    if (alien) return void (n += Math.min(str, need || 4) * 1.4 - s.pests.length * 5);
    // la comtesse aime les visiteurs, s'il y a de quoi les chasser
    if (vamp && need) return void (n += s.pests.length * 9 + Math.min(str, need) * 3.6 - need * 1.4 - (i === 0 ? 1 : 0));
    if (need) {
      // des gêneurs : rassembler ici assez de force pour les chasser
      n -= s.pests.length * (v === "prof" && i > 1 ? 8 : 14) + need * 2.5;
      n += Math.min(str, need + (baron ? CONTROL : 0)) * 3.1 + Math.max(0, str - need) * 0.5;
    } else n += baron ? Math.min(str, CONTROL) * 5 + (str >= CONTROL ? 9 : 0) + Math.max(0, str - CONTROL) * 1.1 : Math.min(str, 6) * 1.2;
  });
  for (const c of p.hand) {
    const d = cardOf(v, c), k = kind(c);
    n += k === "chest" ? 4 : k === "invite" ? 2 : d.type === "goal" ? (dead(p, c) ? -1.5 : p.spots[d.spot!].pests.length ? 2 : 7) : d.type === "ally" ? d.str * 0.7 : k === "broom" ? 2.2 : 0.2;
  }
  return n;
}
/** Carte de but déjà posée : elle ne sert plus. */
const dead = (p: Player, c: string) => {
  const d = cardOf(p.villain!, c);
  return d.type === "goal" && p.spots[d.spot!].goals.some((g) => kind(g) === kind(c));
};
/** Toutes les façons de faire cette action chez soi. */
function options(p: Player, k: Slot): Opt[] {
  const pests = p.spots.flatMap((s) => s.pests), v = p.villain!;
  if (k[0] === "c") return [{}];
  if (k === "fight") return pests.map((pest) => ({ pest }));
  if (k === "move") return v === "baron" || v === "alien" || pests.length ? p.spots.flatMap((s, i) => s.allies.flatMap((ally) => [0, 1, 2, 3].filter((x) => x !== i).map((spot) => ({ ally, spot })))) : [];
  if (k === "throw") {
    // les cartes mortes et les trésors en trop ; sinon tout ce qui n'aide pas à trouver le but
    const junk = p.hand.filter((c) => dead(p, c) || (cardOf(v, c).type === "goal" && p.spots[cardOf(v, c).spot!].pests.length > 0) || (kind(c) === "gold" && p.coins > 6 && v !== "pirate"));
    const more = p.hand.filter((c) => junk.includes(c) || (["witch", "prof"].includes(v) && progress(p) < 4 && cardOf(v, c).type !== "goal") || (v === "alien" && cardOf(v, c).type !== "ally") || (v === "vampire" && !["invite", "gold"].includes(kind(c)) && (cardOf(v, c).type !== "ally" || p.spots.filter((x) => x.allies.length).length > 0)) || (v === "pirate" && !pests.length && kind(c) !== "chest"));
    return [junk, more].filter((cards) => cards.length).map((cards) => ({ cards }));
  }
  return p.hand.flatMap((card): Opt[] => {
    const d = cardOf(v, card);
    if (d.cost > p.coins) return [];
    if (d.type === "ally") return [0, 1, 2, 3].map((spot) => ({ card, spot }));
    if (d.type === "goal") return p.spots[d.spot!].pests.length || dead(p, card) ? [] : [{ card }];
    return kind(card) === "broom" ? pests.filter((x) => cardOf(v, x).str <= BROOM).map((pest) => ({ card, pest })) : kind(card) === "invite" ? (lurable(p).length ? [0, 1, 2, 3].map((spot) => ({ card, spot })) : []) : [{ card }];
  });
}
const copy = (p: Player): Player => ({ ...p, hand: [...p.hand], trash: [], spots: p.spots.map((s) => ({ allies: [...s.allies], goals: [...s.goals], pests: [...s.pests] })) });

/** Meilleure action chez soi au lieu où l'on est ; null : plus rien d'utile. */
function bestAct(p: Player, done: number[]): { slot: number; o: Opt; gain: number; after: Player } | null {
  let best: { slot: number; o: Opt; gain: number; after: Player } | null = null;
  const now = worth(p);
  DATA[p.villain!].spots[p.at!].slots.forEach((k, slot) => {
    if (k === "pest" || done.includes(slot) || covered(p, p.at!, slot)) return;
    for (const o of options(p, k)) {
      const after = copy(p);
      try { apply(after, k, o, null); } catch { continue; }
      // jeter des cartes ou en piocher : il en espère de meilleures
      const gain = worth(after) - now + (k === "throw" ? o.cards!.length * 3 : 0) + (o.card && kind(o.card) === "idea" ? 5 : 0);
      if (gain > 0.3 && (!best || gain > best.gain)) best = { slot, o, gain, after };
    }
  });
  return best;
}
const pestSlot = (p: Player, done: number[]) => DATA[p.villain!].spots[p.at!].slots.findIndex((k, i) => k === "pest" && !done.includes(i) && !covered(p, p.at!, i));
/** Le meilleur tour possible dans ce lieu, chez soi. */
function plan(p: Player, s: number): { acts: (Opt & { slot: number })[]; gain: number; light: boolean } {
  let q: Player = { ...copy(p), at: s }, gain = 0;
  const acts: (Opt & { slot: number })[] = [];
  while (!canLight(q)) {
    const b = bestAct(q, acts.map((a) => a.slot));
    if (!b) return { acts, gain, light: false };
    gain += b.gain;
    q = b.after;
    acts.push({ slot: b.slot, ...b.o });
  }
  return { acts, gain, light: true };
}
/** Lieu où le tour rapporte le plus. */
function bestSpot(r: Room, p: Player, rng: Rng): number {
  // partie qui s'éternise : un peu de hasard, pour que deux robots ne tournent pas en rond
  const noise = Math.max(0, r.turns / r.players.length - 25);
  const left = !!victim(r, p.id);
  const danger = Math.max(...r.players.filter((x) => x.id !== p.id).map(progress));
  const value = (s: number) => {
    const { gain, light } = plan(p, s);
    return light ? 1e6 : gain + (left && pestSlot({ ...p, at: s }, []) >= 0 ? 5 + danger * danger * 1.6 : 0);
  };
  return [0, 1, 2, 3].filter((s) => s !== p.at).map((s) => [s, value(s) + rng() * noise]).sort((a, b) => b[1] - a[1])[0][0];
}
/** Carte et lieu les plus gênants pour la cible. */
function bestPest(r: Room): { card: string; spot?: number } {
  const t = must(r, r.pending!.target), base = worth(t);
  let best = { card: r.pending!.cards[0], spot: 0 as number | undefined, gain: -Infinity };
  for (const card of r.pending!.cards) {
    const k = kind(card);
    for (const spot of [0, 1, 2, 3]) {
      const q = copy(t);
      if (cardOf(t.villain!, card).type === "hero") q.spots[spot].pests.push(card);
      else if (k === "tax") q.coins = Math.max(0, q.coins - TAX);
      else q.spots[spot].allies = [...q.spots[spot].allies].sort((a, b) => cardOf(t.villain!, b).str - cardOf(t.villain!, a).str).slice(1);
      const gain = base - worth(q);
      if (k === "panic" && t.spots.some((s) => s.allies.length) && !t.spots[spot].allies.length) continue;
      if (gain > best.gain) best = { card, spot, gain };
    }
  }
  return best;
}

/** Conseil au joueur dont c'est le tour : ce qu'un robot ferait à sa place (il ne voit rien de caché). */
export type Hint = { spot?: number; slot?: number; card?: string; pest?: string; ally?: string; cards?: string[]; target?: string; light?: boolean; end?: boolean; /** au moment de choisir un lieu : ce qu'on pourra y faire */ acts?: (Opt & { slot: number })[] };
export function hintFor(r: Room, id: string): Hint | null {
  const p = find(r, id);
  if (!p || r.phase !== "play" || currentId(r) !== id) return null;
  if (r.pending) return bestPest(r);
  if (!r.moved) {
    const spot = bestSpot(r, p, () => 0), { acts, light } = plan(p, spot);
    return { spot, acts, light };
  }
  if (canLight(p)) return { light: true };
  const b = bestAct(p, r.done);
  if (b) return { slot: b.slot, ...b.o };
  const s = pestSlot(p, r.done), target = s >= 0 ? victim(r, id) : undefined;
  return target ? { slot: s, target } : { end: true };
}
/** Celui qu'il vaut mieux embêter : le plus près du but, s'il lui reste des gêneurs. */
const victim = (r: Room, id: string) => pestTargets(r, id).map((x) => must(r, x)).filter((x) => x.pestDeck.length + x.pestTrash.length && !(x.villain === "vampire" && x.spots.some((_, i) => strength(x, i) > 2))).sort((a, c) => menace(c) - menace(a) || pestCount(a) - pestCount(c))[0]?.id;
/** Envoyer un gêneur à la comtesse peut l'aider : les robots préfèrent viser quelqu'un d'autre, et s'abstiennent dès qu'elle a des sbires. */
const menace = (p: Player) => progress(p) - (p.villain === "vampire" ? 1.5 : 0);

/** Il reste quelque chose d'utile à faire à ce robot dans son tour. */
const hasMore = (r: Room, p: Player) => canLight(p) || !!bestAct(p, r.done) || (pestSlot(p, r.done) >= 0 && !!victim(r, p.id));

/** Un pas d'un robot (ou d'un joueur absent). */
export function botStep(r: Room, id: string, now = Date.now(), rng: Rng = Math.random) {
  const p = must(r, id);
  if (r.phase === "pick") {
    const free = VILLAINS.filter((v) => !r.players.some((x) => x.villain === v));
    return pick(r, id, free[Math.floor(rng() * free.length)], now, rng);
  }
  if (r.pending) {
    const b = bestPest(r);
    return choose(r, id, b.card, b.spot, now);
  }
  if (!r.moved) return go(r, id, bestSpot(r, p, rng), now);
  if (canLight(p)) return light(r, id);
  const b = bestAct(p, r.done);
  if (b) return act(r, id, b.slot, b.o, now, rng);
  const s = pestSlot(p, r.done);
  if (s >= 0) {
    const target = victim(r, id);
    if (target) return act(r, id, s, { target }, now, rng);
  }
  endTurn(r, id, now, rng);
}

/** Joueurs que la partie attend : partis, elle se met en pause au lieu de jouer pour eux (lib/standby.ts). */
export const waits = (r: Room): Waits => waitFor(find(r, currentId(r)), untimed(r) ? null : r.actBy);

export function advance(r: Room, now = Date.now(), rng: Rng = Math.random): boolean {
  if (tryRestart(r as Room & { endedAt?: number | null }, (x) => startGame(x, rng, now), now)) return true;
  const p = find(r, currentId(r));
  if (!p) return false;
  if (p.bot) {
    if (now < r.lastActionAt + BOT_DELAY_MS) return false;
    botStep(r, p.id, now, rng);
    // sans temps mort : la carte d'« embêter » suit aussitôt, et le tour finit avec sa dernière action
    if (r.pending) botStep(r, p.id, now, rng);
    if (r.phase === "play" && r.moved && !hasMore(r, p)) endTurn(r, p.id, now, rng);
    return true;
  }
  if (untimed(r) || r.actBy === null || now < r.actBy) return false;
  if (!p.away) {
    p.away = true;
    say(r, `⏱️ ${p.name} n'a pas joué à temps.`, `⏱️ ${p.name} ran out of time.`);
  }
  // le jeu finit le tour à sa place
  const turn = r.turns, phase = r.phase;
  for (let i = 0; i < 20 && r.phase === phase && r.turns === turn && currentId(r) === p.id; i++) botStep(r, p.id, now, rng);
  return true;
}
/** Un joueur agit : il n'est plus considéré comme absent. */
export function back(r: Room, id: string, now = Date.now()) {
  const p = find(r, id);
  if (!p?.away) return;
  p.away = false;
  if (currentId(r) === id) r.actBy = now + turnMs(r, TURN_MS);
}

/* ------------------------------- pilotage ------------------------------- */

export function createSolo(studentName: string, bots = SOLO_PLAYERS - 1, rng: Rng = Math.random) {
  const n = bots === 1 ? 1 : 2;
  const r = createRoom({ name: `Solo · ${studentName}`, maxPlayers: n + 1, autoStart: false });
  r.solo = true;
  const me = join(r, studentName, rng);
  for (const b of BOT_NAMES.slice(0, n)) r.players.push(newPlayer(b, rng, true));
  startGame(r, rng);
  return { room: r, me };
}
/** Seul contre des robots : ils finissent leurs tours d'un coup. */
export function skipBots(r: Room, id: string, now = Date.now(), rng: Rng = Math.random) {
  if (!r.solo || !find(r, id)) throw new GameError("Ce n'est pas le moment.");
  for (let i = 0; i < 300 && playing(r) && must(r, currentId(r)!).bot; i++) botStep(r, currentId(r)!, now, rng);
}
export function replaySolo(r: Room, playerId: string, rng: Rng = Math.random) {
  if (!r.solo) throw new GameError("Seul le formateur peut relancer cette partie.");
  if (r.phase !== "end") throw new GameError("La partie n'est pas terminée.");
  if (!find(r, playerId)) throw new GameError("Tu ne fais pas partie de cette salle.");
  startGame(r, rng);
}
export function backToLobby(r: Room) {
  Object.assign(r, { phase: "lobby", order: [], pending: null, event: null, winners: [], actBy: null, moved: false, done: [] });
  if (!r.solo) r.players = r.players.filter((p) => !p.bot);
  for (const p of r.players) Object.assign(p, FRESH());
}
/** Retirer un joueur ; en pleine partie, un robot prend sa place. */
export function kick(r: Room, id: string, rng: Rng = Math.random) {
  const p = find(r, id);
  if (!p) throw new GameError("Joueur introuvable.");
  if (!playing(r)) {
    r.players = r.players.filter((x) => x.id !== id);
    r.order = r.order.filter((x) => x !== id);
    r.winners = r.winners.filter((x) => x !== id);
    return;
  }
  if (p.bot) throw new GameError("C'est déjà un robot.");
  say(r, `🤖 Un robot remplace ${p.name}.`, `🤖 A robot replaces ${p.name}.`);
  Object.assign(p, { name: `Robot (${p.name.split(" ")[0]})`, bot: true, look: null, away: false, token: randomId(24, rng) });
  if (r.players.every((x) => x.bot)) backToLobby(r);
}

/* --------------------------------- vues --------------------------------- */

export type RoomSummary = { id: string; name: string; players: number; maxPlayers: number; phase: Phase; solo: boolean };
export const summarize = (r: Room): RoomSummary => ({ id: r.id, name: r.name, players: r.players.length, maxPlayers: r.maxPlayers, phase: r.phase, solo: !!r.solo });

export function viewFor(r: Room, viewerId: string | null, admin: boolean) {
  const me = find(r, viewerId), cur = currentId(r), mine = !!me && cur === me.id;
  const pts = r.players.map((p) => scoreOf(r, p));
  return {
    id: r.id, name: r.name, maxPlayers: r.maxPlayers, autoStart: r.autoStart, fill: r.fill, solo: !!r.solo, speed: speedOf(r.speed),
    phase: r.phase, current: cur, order: r.order, moved: r.moved, done: r.done, turns: r.turns, event: r.event, winners: r.winners,
    /** quelqu'un choisit une carte à jouer chez ce joueur */
    pestering: r.pending?.target ?? null,
    players: r.players.map((p, i) => ({
      id: p.id, name: p.name, look: p.look ?? null, bot: !!p.bot, away: !!p.away, wins: p.wins, villain: p.villain, coins: p.coins, at: p.at,
      cards: p.hand.length, progress: progress(p), place: r.phase === "end" ? 1 + pts.filter((x) => x > pts[i]).length : null,
      goal: goalText(p),
      spots: p.spots.map((s, k) => ({ ...s, strength: p.villain ? strength(p, k) : 0, controlled: !!p.villain && controlled(p, k) })),
    })),
    actBy: untimed(r) ? null : r.actBy,
    restartAt: restartAt(r as { phase?: unknown; endedAt?: number | null }),
    serverNow: Date.now(), log: r.log.slice(-15),
    hands: admin ? Object.fromEntries(r.players.map((p) => [p.id, p.hand])) : null,
    me: me
      ? {
          id: me.id, name: me.name, hand: me.hand,
          pending: mine ? r.pending : null,
          targets: mine ? pestTargets(r, me.id) : [],
          /** gêneurs que ses sbires peuvent chasser */
          beatable: me.villain ? me.spots.flatMap((s, i) => s.pests.filter((x) => hunters(me, i, x))) : [],
          canLight: mine && r.moved && canLight(me),
          hint: hintFor(r, me.id),
          /** visiteurs que la comtesse peut encore attirer */
          lure: me.villain ? lurable(me).length : 0,
          /** ce que les autres ont fait depuis sa dernière action */
          feed: (r.feed ?? []).slice((r.feed ?? []).findLastIndex((e) => e.by === me.id) + 1),
        }
      : null,
  };
}
export type RoomView = ReturnType<typeof viewFor>;
/** Nombre de cartes de chaque paquet (tests, équilibre). */
export const copiesOf = (v: VillainId) => ({ cards: copies(DATA[v].cards).length, pests: copies(DATA[v].pests).length });
