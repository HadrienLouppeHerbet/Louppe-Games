/**
 * Splash Toboggan : règles du jeu, sans affichage ni serveur (testées dans tests/toboggan.test.ts).
 *
 * Le nageur glisse dans un demi-tube. `a` est sa position sur la paroi (radians, 0 = au fond, + = à droite).
 * Un virage le pousse vers l'extérieur ; l'élève penche le corps (`lean`, de -1 à 1) pour compenser.
 * Passé le bord (EDGE), il tombe : la descente est finie.
 * L'eau part elle aussi à l'extérieur des virages (`Track.flow`). Dans l'eau et sans choc, l'élan (`pace`) monte vite au début, puis de moins en moins vite, jusqu'à v1 ;
 * hors de l'eau, le tube freine. La première minute, les obstacles sont rares et sur les côtés ; ensuite ils se resserrent peu à peu et arrivent parfois par deux.
 *
 * La piste est tirée d'une graine (`seed`) donnée par le serveur, qui peut donc recompter les pièces possibles (lib/toboggan/saves.ts).
 */
export type MapId = "piscine" | "jungle" | "pirates" | "banquise" | "volcan" | "neon" | "espace";
export type MapDef = {
  id: MapId; name: [string, string]; price: number;
  /** vitesse au départ, vitesse maximale (m/s), gain de vitesse moyen (m/s par seconde) : RISE fois plus au départ, presque rien à la fin */
  v0: number; v1: number; ramp: number;
  /** courbure des virages (1/m) */
  bend: number;
  /** écart moyen (m) entre deux obstacles au départ ; écart moyen entre deux rangées de pièces : règle le gain par heure */
  rock: number; gap: number;
  /** freinage sur les côtés : plus c'est bas, plus ça glisse */
  grip: number;
};
/**
 * Prix : environ 40 min de jeu pour la première carte à acheter, 2 h pour la dernière, sans acheter de nageur.
 * `gap` est réglé avec le joueur automatique des tests (tests/tobogganBot.ts) ; à revoir avec de vraies parties.
 */
export const MAPS: MapDef[] = [
  { id: "piscine", name: ["Piscine municipale", "City pool"], price: 0, v0: 12, v1: 28, ramp: 0.2, bend: 0.024, rock: 59, gap: 177, grip: 1.25 },
  { id: "jungle", name: ["Jungle perdue", "Lost jungle"], price: 600, v0: 12.5, v1: 29, ramp: 0.21, bend: 0.0245, rock: 55, gap: 139, grip: 1.22 },
  { id: "pirates", name: ["Île aux pirates", "Pirate island"], price: 1000, v0: 13, v1: 30, ramp: 0.22, bend: 0.025, rock: 53, gap: 115, grip: 1.2 },
  { id: "banquise", name: ["Banquise", "Ice floe"], price: 1600, v0: 13, v1: 30, ramp: 0.22, bend: 0.0245, rock: 53, gap: 87, grip: 0.95 },
  { id: "volcan", name: ["Volcan", "Volcano"], price: 2200, v0: 13.5, v1: 31, ramp: 0.23, bend: 0.026, rock: 48, gap: 84, grip: 1.15 },
  { id: "neon", name: ["Ville néon", "Neon city"], price: 3000, v0: 14, v1: 32, ramp: 0.24, bend: 0.0265, rock: 45, gap: 71, grip: 1.12 },
  { id: "espace", name: ["Espace", "Space"], price: 3800, v0: 14.5, v1: 33, ramp: 0.25, bend: 0.027, rock: 43, gap: 54, grip: 1.02 },
];
export const mapOf = (id: unknown) => MAPS.find((m) => m.id === id);

export type SkinGroup = "hommes" | "femmes" | "animaux";
export type Skin = { id: string; group: SkinGroup; name: [string, string]; price: number };
const skins = (group: SkinGroup, list: [string, string, string, number][]): Skin[] => list.map(([id, fr, en, price]) => ({ id, group, name: [fr, en], price }));
export const SKINS: Skin[] = [
  ...skins("hommes", [["h1", "Bleu", "Blue", 0], ["h2", "Rayures", "Stripes", 100], ["h3", "Ananas", "Pineapple", 200], ["h4", "Psychédélique", "Psychedelic", 350], ["h5", "Manga", "Manga", 600], ["h6", "Galaxie", "Galaxy", 900]]),
  ...skins("femmes", [["f1", "Corail", "Coral", 0], ["f2", "Pois", "Dots", 100], ["f3", "Tropical", "Tropical", 200], ["f4", "Psychédélique", "Psychedelic", 350], ["f5", "Manga", "Manga", 600], ["f6", "Galaxie", "Galaxy", 900]]),
  ...skins("animaux", [["canard", "Canard", "Duck", 300], ["grenouille", "Grenouille", "Frog", 500], ["labrador", "Labrador", "Labrador", 600], ["chat", "Chat grincheux", "Grumpy cat", 700], ["loutre", "Loutre", "Otter", 800], ["manchot", "Manchot", "Penguin", 900], ["capybara", "Capybara", "Capybara", 1000], ["crocodile", "Crocodile", "Crocodile", 1300], ["vache", "Vache", "Cow", 1600], ["requin", "Requin", "Shark", 2000], ["axolotl", "Axolotl", "Axolotl", 3000], ["dragon", "Dragon doré", "Golden dragon", 5000]]),
];
export const skinOf = (id: unknown) => SKINS.find((s) => s.id === id);

/* ---------------------------------- la piste ---------------------------------- */

/** rayon du tube (m) et bord (radians) */
export const R = 3, EDGE = 1.3;
/** demi-largeur de l'eau (radians) : plus large que TOUCH, pour qu'on puisse contourner un obstacle sans sortir de l'eau */
export const WET = 0.75;
/**
 * Contacts, réglés sur la taille des dessins (components/toboggan/view.ts) : le nageur fait SWIMMER m d'une main à l'autre, un obstacle ROCK m.
 * TOUCH : écart (radians) sous lequel les deux dessins se touchent vraiment ; FACE : en dessous, c'est en pleine face, sinon sur le côté.
 */
export const SWIMMER = 2, ROCK = 1.6, FACE = 0.24, TOUCH = (SWIMMER * 0.46 + ROCK * 0.46) / (R - 0.4) * 0.8;
/** hors de l'eau : part de l'élan qui reste, et rapidité du freinage */
export const DRAG = { KEEP: 0.75, RATE: 1.1 };
/** une pièce est ramassée à moins de GRAB (radians) : dès que les bras la touchent */
export const GRAB = 0.5;
/** pièces en plus quand on ramasse une rangée entière */
export const LINE_BONUS = 1;
export type Item = { n: number; s: number; a: number; kind: "coin" | "rock"; line: number; of: number };
type Piece = { from: number; len: number; k: number };

function rng(seed: number) {
  let t = seed >>> 0;
  return () => { t = (t + 0x6d2b79f5) >>> 0; let x = Math.imul(t ^ (t >>> 15), 1 | t); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** L'élan gagne vite au départ, puis de moins en moins : RISE fois `ramp` au début, et il s'approche de v1 sans la dépasser. */
export const RISE = 3.6;
/** secondes pour gagner environ les deux tiers de la vitesse */
const settle = (m: MapDef) => (m.v1 - m.v0) / (m.ramp * RISE);
/** mètres parcourus en `t` secondes sans aucune faute */
export const reach = (m: MapDef, t: number) => m.v1 * t - (m.v1 - m.v0) * settle(m) * (1 - Math.exp(-t / settle(m)));

/** Piste sans fin, fabriquée au fur et à mesure ; la même graine donne toujours la même piste. */
export class Track {
  readonly map: MapDef;
  readonly items: Item[] = [];
  private pieces: Piece[] = [{ from: 0, len: 45, k: 0 }];
  private rp: () => number;
  private ri: () => number;
  private turn = 0;
  private coinAt = 22;
  private rockAt = 180;
  /** distance (m) parcourue en une minute par quelqu'un qui ne fait aucune faute : avant, la piste est facile */
  readonly calm: number;
  private lines = 0;
  /** déjà tirés, pas encore rangés dans `items` : une rangée de pièces peut chevaucher un obstacle */
  private wait: Omit<Item, "n">[] = [];
  private row = { from: -99, to: -99, a0: 0, a1: 0 };
  constructor(map: MapDef, seed: number) { this.map = map; this.calm = reach(map, 60); this.rp = rng(seed); this.ri = rng(seed ^ 0x5bd1e995); }

  ensure(s: number) {
    this.lay(s);
    while (Math.min(this.coinAt, this.rockAt) < s) this.spawn();
  }
  private lay(s: number) {
    for (let last = this.pieces[this.pieces.length - 1]; last.from + last.len < s; last = this.pieces[this.pieces.length - 1]) {
      const r = this.rp, from = last.from + last.len;
      if (last.k) { this.pieces.push({ from, len: 8 + r() * 26, k: 0 }); continue; }
      // on revient plutôt vers le sens opposé, pour ne pas tourner en rond
      const len = 34 + r() * 46, side = r() < 0.5 + clamp(this.turn * 0.25, -0.4, 0.4) ? -1 : 1, k = side * this.map.bend * (0.55 + r() * 0.45) * (1 + Math.min(0.7, from / 2600));
      this.turn += k * (len - 12);
      this.pieces.push({ from, len, k });
    }
  }
  private spawn() {
    const r = this.ri, m = this.map;
    if (this.coinAt <= this.rockAt) {
      // deux rangées sur trois dans l'eau ; les autres sur le tube sec, d'un côté ou de l'autre : y aller fait ralentir
      const s = this.coinAt, of = 3 + Math.floor(r() * 3), len = (of - 1) * 3.5, dry = s > 60 && r() < 0.35 ? (r() < 0.5 ? -1 : 1) : 0, line = this.lines++;
      const put = (x: number, off: number) => { const w = this.flow(x), side = dry && Math.abs(w + dry * (WET + 0.2)) > 0.98 ? -dry : dry; return clamp(w + (side ? side * (WET + 0.2) : off), -0.98, 0.98); };
      const a0 = put(s, (r() * 2 - 1) * 0.3), a1 = put(s + len, (r() * 2 - 1) * 0.3);
      for (let i = 0; i < of; i++) this.wait.push({ s: s + i * 3.5, a: a0 + ((a1 - a0) * i) / (of - 1), kind: "coin", line, of });
      this.row = { from: s - 7, to: s + len + 7, a0, a1 };
      this.coinAt += len + m.gap * (1 + Math.min(1.2, s / 1300)) * (0.7 + r() * 0.6);
    } else {
      // pendant la première minute : rares, et toujours sur un côté, à l'opposé de l'eau dans un virage ; ensuite de plus en plus serrés, parfois au milieu, puis par deux avec un passage
      const s = this.rockAt, early = s < this.calm, hard = clamp((s - this.calm) / 2500, 0, 1), w = this.flow(s), row = this.row;
      const edge = (Math.abs(w) > 0.12 ? -Math.sign(w) : r() < 0.5 ? -1 : 1) * (0.78 + r() * 0.17), mid = clamp(w + (r() * 2 - 1) * 0.4, -0.95, 0.95);
      let a = !early && r() < 0.25 + hard * 0.4 ? mid : edge, keep = !early || this.coinAt - s > 7;
      const twin = !early && r() < hard * 0.3;
      if (s > row.from && s < row.to) {
        const c = row.a0 + (row.a1 - row.a0) * clamp((s - row.from - 7) / (row.to - row.from - 14), 0, 1), near = Math.abs(a - c) < 0.8;
        // au début, jamais d'obstacle à côté des pièces : on le saute
        if (near && early) keep = false; else if (near) a = c > 0 ? c - 0.8 : c + 0.8;
      } else if (twin) { const c = clamp(w, -0.3, 0.3); this.wait.push({ s: s + 0.3, a: c - 0.69, kind: "rock", line: -1, of: 0 }); a = c + 0.69; }
      if (keep) this.wait.push({ s, a, kind: "rock", line: -1, of: 0 });
      this.rockAt += m.rock * (early ? 2.4 : 1.8 - hard * 0.9) * (0.65 + r() * 0.7);
    }
    const sure = Math.min(this.coinAt, this.rockAt);
    this.wait.sort((x, y) => x.s - y.s);
    while (this.wait.length && this.wait[0].s < sure) this.items.push({ n: this.items.length, ...this.wait.shift()! });
  }
  /** où est le milieu de l'eau au point s (radians) : elle monte du côté extérieur du virage, avec un peu de retard */
  flow(s: number) {
    const k = (this.bend(s) + this.bend(Math.max(0, s - 4)) + this.bend(Math.max(0, s - 8))) / 3;
    return 0.8 * Math.tanh(k * 24);
  }
  /** courbure au point s : + tourne à gauche (le nageur est poussé à droite) ; entrée et sortie progressives sur 12 m */
  bend(s: number) {
    this.lay(s + 1);
    let lo = 0, hi = this.pieces.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.pieces[mid].from <= s) lo = mid; else hi = mid - 1; }
    const p = this.pieces[lo], x = clamp(Math.min(s - p.from, p.from + p.len - s) / 12, 0, 1);
    return p.k * x * x * (3 - 2 * x);
  }
}

/* ---------------------------------- la descente ---------------------------------- */

/** `from` : où l'obstacle a touché le nageur, 0 en pleine face, -1 à sa gauche, 1 à sa droite */
export type GameEvent = { k: "coin" | "line" | "hit" | "fall"; item?: Item; from?: -1 | 0 | 1 };
export type Game = {
  map: MapDef; track: Track; time: number; s: number; v: number; pace: number; a: number; w: number; lean: number; coins: number;
  /** secondes restantes : étourdi par un obstacle, puis protégé */
  stun: number; safe: number;
  /** hors de l'eau : le tube freine */
  dry: boolean;
  /** dernier geste, et secondes depuis */
  hand: number; idle: number;
  over: boolean; from: number; got: Map<number, number>; taken: Set<number>; events: GameEvent[];
};
export const newGame = (map: MapDef, seed: number): Game =>
  ({ map, track: new Track(map, seed), time: 0, s: 0, v: map.v0, pace: map.v0, a: 0, w: 0, lean: 0, coins: 0, stun: 0, safe: 0, dry: false, hand: 0, idle: 0, over: false, from: 0, got: new Map(), taken: new Set(), events: [] });

export const GRAVITY = 2.3, PUSH = 4.2, LEAN = 6;
/**
 * Inertie : plus on va vite, plus le virage emporte vers l'extérieur (SWING), plus le corps met de temps à basculer (HEAVY),
 * plus il continue sur sa lancée (GLIDE) et, près du bord, plus il est dur à ramener vers le milieu (STUCK).
 * MOST : poussée la plus forte, pour qu'on puisse toujours se rattraper en penchant à fond, même au pire virage.
 */
export const INERTIA = { SWING: 0.45, HEAVY: 1.4, GLIDE: 0.45, STUCK: 0.3, MOST: 6.3 };
/** vitesse ressentie : 0 à 12 m/s et en dessous, 1 à 32 m/s, la même échelle sur toutes les cartes */
export const rush = (v: number) => clamp((v - 12) / 20, 0, 1);
/** poussée du virage vers l'extérieur */
export const swing = (bend: number, v: number) => clamp(bend * v * PUSH * (1 + INERTIA.SWING * rush(v)), -INERTIA.MOST, INERTIA.MOST);
/**
 * Apprentissage : 0 au départ, 0,6 au bout de la première minute (`Track.calm`), 1 au double. Les virages attirent de plus en plus fort (PULL au départ),
 * et le nageur, d'abord plus stable (STEADY), balance de plus en plus. OUT : au départ, un geste trop fort vers le bord compte moins ; revenir vers le milieu reste à pleine force.
 */
export const EASE = { PULL: 0.35, STEADY: 1.8, OUT: 0.55 };
export const learn = (t: Track, s: number) => { const x = clamp(s / t.calm, 0, 2); return x < 1 ? 0.6 * x : 0.6 + 0.4 * (x - 1); };
export const pull = (t: Track, s: number) => EASE.PULL + (1 - EASE.PULL) * learn(t, s);
/**
 * Sans geste (la même consigne, au doigt près) : après WAIT secondes (HOLD si on reste penché), la glissade s'emballe pendant GROW secondes,
 * les virages attirent jusqu'à MORE fois plus et le fond du tube ne retient presque plus (LOOSE). Au premier geste, tout redevient normal.
 */
export const IDLE = { WAIT: 1.5, HOLD: 4, GROW: 6, MORE: 3, LOOSE: 0.85 };
export const slack = (g: Pick<Game, "idle" | "hand">) => clamp((g.idle - (Math.abs(g.hand) > 0.1 ? IDLE.HOLD : IDLE.WAIT)) / IDLE.GROW, 0, 1);
/** force du corps penché : réduite quand on veut revenir du bord à pleine vitesse, jamais quand on s'en approche */
export const grab = (lean: number, a: number, v: number) => lean * LEAN * (lean * a < 0 ? 1 - INERTIA.STUCK * rush(v) * Math.min(1, Math.abs(a) / EDGE) : 1);

/** Avance d'un petit pas (dt ≤ 1/30 s). `want` : où l'élève veut pencher, de -1 (gauche) à 1 (droite). */
export function step(g: Game, want: number, dt: number) {
  g.events = [];
  if (g.over) return;
  const m = g.map;
  g.time += dt;
  g.stun = Math.max(0, g.stun - dt);
  g.safe = Math.max(0, g.safe - dt);
  g.lean += (clamp(want || 0, -1, 1) - g.lean) * Math.min(1, (dt * 11) / (1 + INERTIA.HEAVY * rush(g.v)));
  g.dry = Math.abs(g.a - g.track.flow(g.s)) > WET;
  if (!g.dry && !g.stun) g.pace += (m.v1 - g.pace) * (dt / settle(m));
  g.v += (g.pace * (g.dry ? DRAG.KEEP : 1) - g.v) * Math.min(1, dt * (g.dry ? DRAG.RATE : 0.9));
  g.s += g.v * dt;
  g.track.ensure(g.s + 220);
  if (Math.abs((want || 0) - g.hand) > 0.02) { g.hand = want || 0; g.idle = 0; } else g.idle += dt;
  const easy = learn(g.track, g.s), loose = slack(g);
  const force = swing(g.track.bend(g.s), g.v) * pull(g.track, g.s) * (1 + (IDLE.MORE - 1) * loose) + grab(g.lean, g.a, g.v) * (g.stun ? 0.55 : 1) * (g.lean * g.a > 0 ? EASE.OUT + (1 - EASE.OUT) * easy : 1) - GRAVITY * (1 - IDLE.LOOSE * loose) * Math.sin(g.a);
  g.w += (force - g.w * m.grip * (EASE.STEADY + (1 - EASE.STEADY) * easy) * (1 - INERTIA.GLIDE * rush(g.v))) * dt;
  g.a += g.w * dt;
  const items = g.track.items;
  while (g.from < items.length && items[g.from].s < g.s - 3) g.from++;
  for (let i = g.from; i < items.length && items[i].s < g.s + 1.1; i++) {
    const it = items[i], off = g.a - it.a;
    if (g.taken.has(it.n) || Math.abs(it.s - g.s) > 1.1) continue;
    if (it.kind === "coin") {
      if (Math.abs(off) > GRAB) continue;
      g.taken.add(it.n);
      g.coins++;
      const n = (g.got.get(it.line) ?? 0) + 1;
      g.got.set(it.line, n);
      g.events.push({ k: "coin", item: it });
      if (n === it.of) { g.coins += LINE_BONUS; g.events.push({ k: "line", item: it }); }
    } else if (!g.safe && Math.abs(off) < TOUCH && Math.abs(it.s - g.s) < 0.5) {
      // de face : gros choc ; sur le côté : l'obstacle nous repousse, mais on perd moins d'élan
      const full = Math.abs(off) < FACE;
      g.taken.add(it.n);
      g.stun = full ? 0.5 : 0.3;
      g.safe = 1.3;
      g.v *= full ? 0.68 : 0.86;
      g.pace = m.v0 + (g.pace - m.v0) * (full ? 0.6 : 0.82);
      g.w += (off < 0 ? -1 : 1) * (full ? 1.4 : 1.9);
      g.events.push({ k: "hit", item: it, from: full ? 0 : off > 0 ? -1 : 1 });
    }
  }
  if (Math.abs(g.a) > EDGE) { g.over = true; g.events.push({ k: "fall" }); }
}

/** Le plus de pièces possible jusqu'à `dist`, et le temps minimal pour y arriver : le serveur refuse au-delà. */
export function limits(map: MapDef, seed: number, dist: number) {
  const t = new Track(map, seed);
  t.ensure(dist + 40);
  let coins = 0;
  const lines = new Map<number, number>();
  for (const it of t.items) if (it.kind === "coin" && it.s <= dist + 1.2) {
    const n = (lines.get(it.line) ?? 0) + 1;
    lines.set(it.line, n);
    coins += 1 + (n === it.of ? LINE_BONUS : 0);
  }
  let seconds = 0, hi = dist / map.v0;
  for (let i = 0; i < 40; i++) { const mid = (seconds + hi) / 2; if (reach(map, mid) < dist) seconds = mid; else hi = mid; }
  return { coins, seconds };
}

/* ---------------------------------- la cagnotte ---------------------------------- */

/** `coins` : cagnotte à dépenser (nageurs et cartes) ; `earned` : tout ce qui a été gagné ; `best` : record en mètres par carte. */
export type Save = { coins: number; earned: number; skins: string[]; maps: MapId[]; skin: string; map: MapId; best: Partial<Record<MapId, number>>; runs: number; meters: number };
export const newSave = (): Save => ({ coins: 0, earned: 0, skins: ["h1", "f1"], maps: ["piscine"], skin: "h1", map: "piscine", best: {}, runs: 0, meters: 0 });

const count = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? Math.min(1e9, Math.floor(x)) : 0);
/** Relit une sauvegarde : tout ce qui n'est pas reconnu est ignoré. */
export function cleanSave(raw: unknown): Save {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>, base = newSave();
  const has = (x: unknown) => (Array.isArray(x) ? x : []) as unknown[];
  const skinsOwned = SKINS.filter((s) => !s.price || has(r.skins).includes(s.id)).map((s) => s.id), maps = MAPS.filter((m) => !m.price || has(r.maps).includes(m.id)).map((m) => m.id);
  const best: Save["best"] = {}, b = (r.best && typeof r.best === "object" ? r.best : {}) as Record<string, unknown>;
  for (const m of maps) if (count(b[m])) best[m] = count(b[m]);
  return {
    coins: count(r.coins), earned: count(r.earned), skins: skinsOwned, maps,
    skin: skinsOwned.includes(r.skin as string) ? (r.skin as string) : base.skin, map: maps.includes(r.map as MapId) ? (r.map as MapId) : base.map,
    best, runs: count(r.runs), meters: count(r.meters),
  };
}
export function bank(s: Save, map: MapId, dist: number, coins: number): Save {
  const d = Math.floor(dist);
  return { ...s, coins: s.coins + coins, earned: s.earned + coins, best: { ...s.best, [map]: Math.max(s.best[map] ?? 0, d) }, runs: s.runs + 1, meters: s.meters + d };
}
/** Achète un nageur ou une carte et le choisit. Déjà acheté : on le choisit seulement, sans repayer. */
export function pick(s: Save, kind: "skin" | "map", id: unknown, buy: boolean): Save {
  const it = kind === "skin" ? skinOf(id) : mapOf(id);
  if (!it) throw new Error("Achat inconnu.");
  const owned = (kind === "skin" ? s.skins : (s.maps as string[])).includes(it.id);
  if (!owned && !buy) throw new Error("Pas encore débloqué.");
  if (!owned && s.coins < it.price) throw new Error("Pas assez de pièces.");
  const coins = owned ? s.coins : s.coins - it.price;
  return kind === "skin" ? { ...s, coins, skin: it.id, skins: owned ? s.skins : [...s.skins, it.id] } : { ...s, coins, map: it.id as MapId, maps: owned ? s.maps : [...s.maps, it.id as MapId] };
}
/** La prochaine carte à acheter, dans l'ordre. */
export const nextMap = (s: Save) => MAPS.find((m) => !s.maps.includes(m.id));
