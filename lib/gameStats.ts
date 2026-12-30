/**
 * « Stats par jeu » du formateur (/admin/jeux) : pour chaque jeu, les chiffres qui ont un sens pour lui.
 * Sources : le journal sans nom des parties (lib/gameLog.ts) et, pour les parties d'avant ce journal, l'historique des élèves
 * (sans durée pour les jeux en salle : elle n'était pas notée) et les parties d'échecs gardées. Les formateurs ne sont pas comptés.
 */
import { boards as petBoards } from "./animalerie/saves.ts";
import { allAvis } from "./avis.ts";
import { QUESTIONS, type Avis } from "./avisForm.ts";
import { listIndex, type Meta } from "./chess/replays.ts";
import { MODE_INFO } from "./dogshepherd/sim.ts";
import { readDetail, type Facts, type Rec } from "./gameFacts.ts";
import { getLog } from "./gameLog.ts";
import { PLAYED_GAMES } from "./games.ts";
import { getHistory, type HistoryEntry } from "./history.ts";
import { PACKS } from "./party/words.ts";
import { CATS } from "./petitbac/logic.ts";
import { BUILDINGS } from "./rural/config.ts";
import { getSchool, staffIds } from "./school.ts";
import { isSolo } from "./soloGame.ts";
import { SPEEDS } from "./timer.ts";
import { MAPS as SLIDES, SKINS } from "./toboggan/game.ts";
import { boards as slideBoards } from "./toboggan/saves.ts";

export type Tile = { icon: string; label: string; value: string; sub?: string };
/** `part` : longueur de la barre, de 0 à 1 */
export type Line = { name: string; value: string; sub?: string; part: number };
export type Panel = { title: string; note?: string; lines: Line[] };
export type GameStats = { slug: string; games: number; since: number | null; tiles: Tile[]; panels: Panel[] };

/* ---------------------------------- petits calculs ---------------------------------- */

const avg = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return !s.length ? null : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const nb = (n: number, digits = 0) => n.toLocaleString("fr-FR", { maximumFractionDigits: digits });
const pct = (x: number) => `${Math.round(x * 100)} %`;
const many = (n: number, one: string, more = one.endsWith("s") ? one : one + "s") => `${nb(n)} ${n > 1 ? more : one}`;
/** 45 s · 3 min 20 s · 18 min · 1 h 05 */
export function dur(ms: number) {
  const s = Math.round(ms / 1000), min = Math.round(s / 60);
  if (s < 60) return `${s} s`;
  if (s < 600) return `${Math.floor(s / 60)} min${s % 60 ? ` ${String(s % 60).padStart(2, "0")} s` : ""}`;
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}
const num = (r: Rec, k: string) => (typeof r.f[k] === "number" ? (r.f[k] as number) : undefined);
const nums = (l: Rec[], k: string) => l.map((r) => num(r, k)).filter((x): x is number => x !== undefined);
const timed = (l: Rec[]) => l.map((r) => r.ms).filter((x): x is number => x !== undefined);
const who = (l: Rec[]) => l.flatMap((r) => r.p);
const scores = (l: Rec[]) => who(l).map((p) => p.s).filter((x): x is number => x !== undefined);
const seconds = (l: Rec[]) => who(l).map((p) => p.v).filter((x): x is number => x !== undefined);
const winRate = (l: { w: number }[]) => avg(l.map((p) => p.w)) ?? 0;
/** meilleur score de chaque partie dont on connaît au moins un score */
const best = (l: Rec[]) => l.map((r) => r.p.map((p) => p.s).filter((x): x is number => x !== undefined)).filter((s) => s.length).map((s) => Math.max(...s));

/** Moyenne affichée ; null s'il n'y a rien à montrer. */
const mean = (icon: string, label: string, l: number[], o: { unit?: string; digits?: number; sub?: string } = {}): Tile | null =>
  l.length ? { icon, label, value: nb(avg(l)!, o.digits ?? 0) + (o.unit ? ` ${o.unit}` : ""), ...(o.sub ? { sub: o.sub } : {}) } : null;
const share = (icon: string, label: string, yes: number, of: number, sub?: string): Tile | null => (of ? { icon, label, value: pct(yes / of), sub: sub ?? `sur ${nb(of)}` } : null);

/** Regroupe : clé → éléments, les plus nombreux d'abord. */
function group<T>(l: T[], key: (x: T) => string | undefined): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const x of l) { const k = key(x); if (k) m.set(k, [...(m.get(k) ?? []), x]); }
  return [...m].sort((a, b) => b[1].length - a[1].length);
}
const text = (names: Record<string, string>) => (v: string) => names[v] ?? v;
/** Répartition d'un fait (« comment ça finit », cartes jouées…). */
function split(title: string, values: (string | undefined)[], o: { names?: Record<string, string>; unit?: string; max?: number; note?: string } = {}): Panel | null {
  const rows = group(values.filter((v): v is string => !!v), text(o.names ?? {})), total = rows.reduce((n, [, l]) => n + l.length, 0);
  return total ? { title, note: o.note, lines: rows.slice(0, o.max ?? 10).map(([name, l]) => ({ name, value: pct(l.length / total), sub: many(l.length, o.unit ?? "partie"), part: l.length / total })) } : null;
}
const fact = (l: Rec[], k: string) => l.map((r) => (r.f[k] === undefined || Array.isArray(r.f[k]) ? undefined : String(r.f[k])));
const lists = (l: Rec[], k: string) => l.flatMap((r) => (Array.isArray(r.f[k]) ? (r.f[k] as string[]) : []));
/** Qui gagne le plus souvent, par rôle ou personnage. */
function byRole(title: string, l: Rec[], note?: string): Panel | null {
  const rows = group(who(l), (p) => p.k);
  return rows.length ? { title, note, lines: rows.map(([name, ps]) => ({ name, value: pct(winRate(ps)), sub: `joué ${nb(ps.length)} fois`, part: winRate(ps) })).sort((a, b) => b.part - a.part) } : null;
}
/** Une ligne par valeur d'un fait, avec un chiffre choisi. */
function each(title: string, l: Rec[], k: string, line: (list: Rec[]) => { value: string; sub?: string; part: number } | null, note?: string): Panel | null {
  const lines = group(l, (r) => (r.f[k] === undefined ? undefined : String(r.f[k]))).flatMap(([name, list]) => { const x = line(list); return x ? [{ name, ...x }] : []; });
  return lines.length ? { title, note, lines } : null;
}
/** Barres proportionnelles à la plus grande valeur. */
const scale = (p: Panel | null): Panel | null => { const max = Math.max(...(p?.lines ?? []).map((x) => x.part), 0); return p && { ...p, lines: p.lines.map((x) => ({ ...x, part: max ? x.part / max : 0 })) }; };
/** Camp gagnant d'une partie, même si on ne connaît qu'un des joueurs. */
const camp = (r: Rec, one: string, a: string, b: string) => { const p = r.p.find((x) => x.k); return p ? ((p.w === 1) === p.k!.includes(one) ? a : b) : undefined; };

/* ---------------------------------- chiffres de chaque jeu ---------------------------------- */

type Own = { tiles?: (Tile | null)[]; panels?: (Panel | null)[] };
const rounds = (l: Rec[], label = "Manches par partie") => mean("🔁", label, nums(l, "rounds"), { digits: 1 });
const winners = (l: Rec[]) => mean("🥇", "Score du vainqueur", best(l), { sub: "en moyenne" });
const ROBOT = ["Facile", "Normal", "Difficile"];

const OWN: Record<string, (l: Rec[]) => Own> = {
  chess: (l) => {
    const duo = l.filter((r) => !r.solo), robot = l.filter((r) => r.solo), known = duo.filter((r) => typeof r.f.win === "string"), won = (c: string) => known.filter((r) => r.f.win === c).length;
    const rated = duo.filter((r) => r.p.length === 2 && r.p.every((p) => p.s !== undefined)), gaps = rated.map((r) => Math.abs(r.p[0].s! - r.p[1].s!));
    const uneven = rated.filter((r) => r.p[0].s !== r.p[1].s && r.p[0].w !== 0.5), fav = uneven.filter((r) => (r.p[0].s! > r.p[1].s!) === (r.p[0].w === 1)).length;
    const color = won("w") === won("b") ? "Égalité" : won("w") > won("b") ? "Les blancs" : "Les noirs";
    return {
      tiles: [
        known.length ? { icon: "♟️", label: "Couleur qui gagne le plus", value: color, sub: `blancs ${pct(won("w") / known.length)}, noirs ${pct(won("b") / known.length)}` } : null,
        mean("⚖️", "Écart de niveau", gaps, { unit: "points", sub: "différence de cote entre les deux joueurs" }),
        share("🎯", "Le mieux classé gagne", fav, uneven.length, `sur ${many(uneven.length, "partie")} avec un gagnant`),
        mean("👣", "Coups par partie", nums(duo, "plies").map((n) => n / 2), { sub: "par joueur, parties à deux" }),
      ],
      panels: [
        split("Qui gagne ?", known.map((r) => r.f.win === "w" ? "⚪ Blancs" : r.f.win === "b" ? "⚫ Noirs" : "🤝 Match nul")),
        split("Comment la partie finit", fact(duo, "reason")),
        split("Premier coup des blancs", fact(duo, "first"), { max: 6 }),
        each("Contre le robot : parties gagnées", robot.map((r) => ({ ...r, f: { ...r.f, level: ROBOT[num(r, "level") ?? -1] ?? "Niveau inconnu" } })), "level", (x) => ({ value: pct(winRate(who(x))), sub: many(x.length, "partie"), part: winRate(who(x)) })),
      ],
    };
  },
  imposter: (l) => ({
    tiles: [
      share("🕵️", "L'imposteur gagne", l.filter((r) => camp(r, "Imposteur", "i", "e") === "i").length, l.filter((r) => camp(r, "Imposteur", "i", "e")).length, "des parties"),
      rounds(l),
      share("🗳️", "Trouvé dès le premier vote", l.filter((r) => r.f.first === true).length, l.filter((r) => r.f.first !== undefined).length),
    ],
    panels: [
      split("Qui gagne ?", l.map((r) => camp(r, "Imposteur", "🕵️ Les imposteurs", "🧑‍🤝‍🧑 L'équipage"))),
      each("L'imposteur gagne selon ce qu'il reçoit", l.map((r) => ({ ...r, f: { ...r.f, mode: { nothing: "Aucun mot", category: "La catégorie", decoy: "Un mot proche" }[String(r.f.mode)] ?? "Pas noté" } })).filter((r) => r.f.mode !== "Pas noté"), "mode", (x) => {
        const w = x.filter((r) => camp(r, "Imposteur", "i", "e") === "i").length / x.length;
        return { value: pct(w), sub: many(x.length, "partie"), part: w };
      }),
      split("Indices", fact(l, "clue"), { names: { written: "✍️ Écrits", oral: "🗣️ À voix haute" } }),
    ],
  }),
  werewolf: (l) => {
    const side = (r: Rec) => camp(r, "Loup", "🐺 Les loups", "🧑‍🌾 Le village"), known = l.filter(side);
    return {
      tiles: [
        share("🐺", "Les loups gagnent", known.filter((r) => side(r) === "🐺 Les loups").length, known.length, "des parties"),
        mean("🌙", "Nuits par partie", nums(l, "rounds"), { digits: 1 }),
        mean("👥", "Loups par partie", nums(l, "wolves"), { digits: 1 }),
      ],
      panels: [
        split("Qui gagne ?", l.map(side)), byRole("Chances de gagner selon le rôle", l),
        split("Comment on meurt", lists(l, "deaths"), { unit: "mort", names: { wolves: "🐺 Mangé par les loups", vote: "🗳️ Vote du village", poison: "🧪 Poison de la sorcière", hunter: "🏹 Flèche du chasseur", kicked: "🚪 Parti de la partie" } }),
      ],
    };
  },
  gribouille: (l) => ({
    tiles: [mean("🖼️", "Dessins par partie", nums(l, "drawings"), { digits: 1 }), mean("⭐", "Points par joueur", scores(l)), winners(l)],
    panels: [split("Listes de mots choisies", lists(l, "packs"), { unit: "fois", names: Object.fromEntries(Object.entries(PACKS).map(([k, p]) => [k, `${p.emoji} ${p.fr}`])) })],
  }),
  petitbac: (l) => ({
    tiles: [rounds(l), mean("⭐", "Points par joueur", scores(l)), winners(l)],
    panels: [split("Catégories les plus jouées", lists(l, "cats").map((c) => (Object.hasOwn(CATS, c) ? c : "✏️ Inventée")), { unit: "partie", max: 12, names: Object.fromEntries(Object.entries(CATS).map(([k, c]) => [k, `${c[2]} ${c[0]}`])) })],
  }),
  codes: (l) => {
    const clues = nums(l, "clues").reduce((a, b) => a + b, 0), asked = nums(l, "asked").reduce((a, b) => a + b, 0), words = nums(l, "words").reduce((a, b) => a + b, 0), good = nums(l, "good").reduce((a, b) => a + b, 0);
    return {
      tiles: [
        mean("💬", "Indices par partie", nums(l, "clues"), { digits: 1 }),
        clues ? { icon: "🔢", label: "Mots par indice", value: nb(asked / clues, 1), sub: "nombre annoncé par le chef" } : null,
        share("🎯", "Bons mots touchés", good, words, `sur ${many(words, "mot")}`),
        share("💣", "Fini sur le mot piégé", l.filter((r) => r.f.reason === "trap").length, l.filter((r) => r.f.reason !== undefined).length, "des parties"),
      ],
      panels: [
        split("Qui gagne ?", l.map((r) => camp(r, "Renards", "🦊 Renards", "🦉 Hiboux"))),
        split("Comment la partie finit", fact(l, "reason"), { names: { words: "✅ Tous les mots trouvés", trap: "💣 Mot piégé", left: "🚪 Équipe partie", stop: "✋ Arrêtée" } }),
      ],
    };
  },
  train: (l) => ({
    tiles: [mean("💰", "Butin par joueur", scores(l), { unit: "$" }), mean("🥇", "Butin du vainqueur", best(l), { unit: "$" }), rounds(l), mean("💀", "Bandits éliminés", nums(l, "out"), { digits: 1, sub: "par partie" })],
    panels: [split("Niveau choisi", fact(l, "level")), split("Fin de partie", fact(l, "draw"), { names: { true: "🤝 Égalité", false: "🏆 Un vainqueur" } })],
  }),
  rummy: (l) => {
    const low = l.map((r) => r.p.map((p) => p.s).filter((x): x is number => x !== undefined)).filter((s) => s.length).map((s) => Math.min(...s));
    return { tiles: [mean("⭐", "Points par joueur", scores(l), { sub: "le moins de points gagne" }), mean("🥇", "Score du premier", low), rounds(l)], panels: [split("Longueur choisie", fact(l, "rounds").map((x) => x && many(Number(x), "manche")))] };
  },
  president: (l) => ({ tiles: [rounds(l), mean("⭐", "Points par joueur", scores(l), { digits: 1 }), winners(l)], panels: [split("Longueur choisie", fact(l, "rounds").map((x) => x && many(Number(x), "manche")))] }),
  sillons: (l) => ({
    tiles: [
      mean("🚜", "Sillons par joueur", seconds(l)), mean("⭐", "Points par joueur", scores(l)),
      share("🏁", "Un tracteur arrive au bout", l.filter((r) => r.f.reached === true).length, l.filter((r) => r.f.reached !== undefined).length, "des parties"),
      mean("🃏", "Cartes jouées par partie", nums(l, "moves")), mean("⚡", "Ripostes éclair par partie", nums(l, "ripostes"), { digits: 1 }),
    ],
    panels: [split("Distance choisie", fact(l, "goal").map((x) => x && `${nb(Number(x))} sillons`))],
  }),
  affreux: (l) => ({ tiles: [mean("🔄", "Tours par partie", nums(l, "turns"))], panels: [byRole("Quel affreux gagne le plus ?", l), split("Affreux les plus choisis", who(l).map((p) => p.k), { unit: "fois" })] }),
  veilleurs: (l) => {
    const total = nums(l, "total").reduce((a, b) => a + b, 0);
    return {
      tiles: [share("🏮", "Village sauvé", l.filter((r) => r.p[0]?.w === 1).length, l.length, "des parties"), share("👻", "Créatures chassées", nums(l, "beaten").reduce((a, b) => a + b, 0), total, `sur ${nb(total)}`), mean("🔄", "Tours par partie", nums(l, "turns")), mean("💡", "Lanternes encore allumées", nums(l, "lamps"), { digits: 1, sub: "à la fin de la partie" })],
      panels: [levels(l), split("Héros les plus choisis", who(l).map((p) => p.k), { unit: "fois" }), byRole("Parties gagnées selon le héros", l)],
    };
  },
  alerte: (l) => ({
    tiles: [share("📻", "Vallée sauvée", l.filter((r) => r.p[0]?.w === 1).length, l.length, "des parties"), mean("💡", "Solutions trouvées", nums(l, "solved"), { digits: 1, unit: "sur 4" }), mean("🔄", "Tours par partie", nums(l, "turns"))],
    panels: [levels(l), split("Comment la partie finit", fact(l, "why"), { names: { solved: "✅ Les 4 solutions trouvées", hearts: "💔 Trop de débordements", deck: "🃏 Plus de cartes" } }), split("Métiers les plus choisis", who(l).map((p) => p.k), { unit: "fois" }), byRole("Parties gagnées selon le métier", l)],
  }),
  tarot: (l) => ({
    tiles: [rounds(l), mean("❤️", "Vies du vainqueur à la fin", who(l).filter((p) => p.w === 1 && p.s !== undefined).map((p) => p.s!), { digits: 1 }), mean("💀", "Manche d'élimination", seconds(l), { digits: 1, sub: "quand un joueur perd toutes ses vies" })],
    panels: [split("Fin de partie", fact(l, "timeUp"), { names: { true: "⏰ Temps écoulé", false: "🏆 Jusqu'au bout" } })],
  }),
  alpage: (l) => ({
    tiles: [mean("🔄", "Tours par partie", nums(l, "turns")), mean("⭐", "Points par joueur", scores(l), { digits: 1 }), winners(l)],
    panels: [split("Fin de partie", fact(l, "timeUp"), { names: { true: "⏰ Temps écoulé", false: "🏆 Objectif atteint" } }), split("Objectif choisi", fact(l, "target").map((x) => x && `${x} points`))],
  }),
  rural: (l) => ({
    tiles: [mean("⭐", "Score des communes", scores(l)), winners(l), mean("📅", "Années par partie", nums(l, "rounds"), { digits: 1 }), mean("🏘️", "Communes par partie", nums(l, "teams"), { digits: 1 })],
    panels: [split("Bâtiments les plus achetés", lists(l, "bought"), { unit: "achat", max: 12, names: Object.fromEntries(Object.entries(BUILDINGS).map(([k, b]) => [k, `${b.emoji} ${b.name}`])) })],
  }),
  "tag-tag": (l) => ({
    tiles: [rounds(l), mean("⭐", "Points par joueur", scores(l), { digits: 1 }), winners(l)],
    panels: [split("Cartes les plus jouées", fact(l, "map")), split("Longueur choisie", fact(l, "rounds").map((x) => x && many(Number(x), "manche"))), split("Durée d'une manche", fact(l, "seconds").map((x) => x && dur(Number(x) * 1000)))],
  }),
  "dog-shepherd": (l) => {
    const flock = l.filter((r) => num(r, "total")), kept = (x: Rec[]) => { const t = nums(x, "total").reduce((a, b) => a + b, 0); return t ? nums(x.filter((r) => num(r, "total")), "saved").reduce((a, b) => a + b, 0) / t : 0; };
    const game = flock.filter((r) => r.f.mode !== MODE_INFO.duel.fr), perfect = game.filter((r) => r.f.saved === r.f.total).length;
    const time = (x: Rec[]) => { const t = avg(timed(x)); return t === null ? null : dur(t); };
    return {
      tiles: [
        game.length ? { icon: "🐑", label: "Brebis rentrées par partie", value: `${nb(avg(nums(game, "saved"))!, 1)} sur ${nb(avg(nums(game, "total"))!, 1)}`, sub: `${pct(kept(game))} du troupeau` } : null,
        share("🏆", "Troupeau au complet", perfect, game.length, "des parties, sans perdre une brebis"),
        mean("🐾", "Brebis perdues par partie", game.map((r) => num(r, "total")! - num(r, "saved")!), { digits: 1 }),
        mean("⭐", "Points au concours", nums(l, "stars")),
      ],
      panels: [
        each("Modes de jeu", l, "mode", (x) => ({ value: many(x.length, "partie"), sub: [time(x) && `${time(x)} en moyenne`, x.some((r) => num(r, "total")) && x[0].f.mode !== MODE_INFO.duel.fr && `${pct(kept(x))} des brebis rentrées`].filter(Boolean).join(", "), part: x.length / l.length })),
        sortBy(each("Brebis rentrées selon la carte", game, "map", (x) => ({ value: pct(kept(x)), sub: [many(x.length, "partie"), time(x)].filter(Boolean).join(", "), part: kept(x) }), "Les cartes les plus difficiles d'abord.")),
        split("Chiens les plus choisis", lists(l, "dogs"), { unit: "fois" }),
      ],
    };
  },
  kart: (l) => {
    const place = (x: Rec[]) => avg(seconds(x)), laps = (x: Rec[]) => timed(x);
    return {
      tiles: [
        mean("🏁", "Place à l'arrivée", seconds(l), { digits: 1, sub: "en moyenne, sur 6 karts en solo" }), share("🥇", "Courses gagnées", who(l).filter((p) => p.w === 1).length, who(l).length, "des arrivées"),
        share("👥", "Courses à plusieurs", l.filter((r) => r.f.level === "À plusieurs").length, l.length, "des arrivées"),
      ],
      panels: [
        each("Circuits", l, "circuit", (x) => ({ value: many(x.length, "course"), sub: laps(x).length ? `${dur(avg(laps(x))!)} en moyenne, record ${dur(Math.min(...laps(x)))}` : undefined, part: x.length / l.length })),
        each("Courses gagnées selon le niveau", l, "level", (x) => ({ value: pct(winRate(who(x))), sub: many(x.length, "course") + (place(x) ? `, place moyenne ${nb(place(x)!, 1)}` : ""), part: winRate(who(x)) })),
        split("Karts les plus choisis", fact(l, "car"), { unit: "course" }),
        sortBy(each("Place moyenne selon le kart", l, "car", (x) => (place(x) ? { value: nb(place(x)!, 1), sub: many(x.length, "course"), part: place(x)! / 6 } : null), "Plus la place est petite, mieux c'est.")),
      ],
    };
  },
  toboggan: (l) => ({
    tiles: [mean("📏", "Distance par descente", scores(l), { unit: "m" }), mean("🪙", "Pièces par descente", seconds(l), { digits: 1 }), share("🚀", "Records battus", l.filter((r) => r.f.record === true).length, l.length, "des descentes")],
    panels: [scale(each("Distance selon la carte", l, "map", (x) => ({ value: `${nb(avg(scores(x)) ?? 0)} m`, sub: many(x.length, "descente"), part: avg(scores(x)) ?? 0 })))],
  }),
};
/** Barres les plus courtes d'abord. */
function sortBy(p: Panel | null): Panel | null { return p && { ...p, lines: [...p.lines].sort((a, b) => a.part - b.part) }; }
function levels(l: Rec[]) { return each("Parties gagnées selon le niveau", l, "level", (x) => { const w = x.filter((r) => r.p[0]?.w === 1).length / x.length; return { value: pct(w), sub: many(x.length, "partie"), part: w }; }); }

/** Chiffres d'un jeu à partir de ses parties (calcul pur, testé). `players` : élèves inscrits différents. */
export function gameStats(slug: string, list: Rec[], players = 0): GameStats {
  const own = list.length ? OWN[slug]?.(list) : undefined, ms = timed(list), multi = list.filter((r) => !r.solo), alone = list.length - multi.length;
  const always = ["dog-shepherd", "kart", "toboggan"].includes(slug), info = PLAYED_GAMES.find((g) => g.slug === slug);
  const duo = slug === "chess" ? timed(multi) : ms, shown = duo.length ? duo : ms;
  const tiles: (Tile | null)[] = [
    { icon: "🎮", label: slug === "kart" ? "Courses terminées" : slug === "toboggan" ? "Descentes" : "Parties terminées", value: nb(list.length), ...(alone && multi.length ? { sub: `dont ${nb(alone)} en solo` } : {}) },
    players ? { icon: "🧑‍🎓", label: "Élèves inscrits", value: nb(players), sub: "y ont déjà joué" } : null,
    list.length ? { icon: "⏱️", label: "Durée moyenne", ...(shown.length ? { value: dur(avg(shown)!), sub: `la moitié dure moins de ${dur(median(shown)!)}${shown.length < list.length ? ` (${many(shown.length, "partie mesurée", "parties mesurées")})` : ""}` } : { value: "—", sub: "mesurée à partir des prochaines parties" }) } : null,
    !always && info && info.players[1] > 2 ? mean("👥", "Joueurs par partie", multi.map((r) => r.n), { digits: 1, sub: alone ? "parties à plusieurs" : undefined }) : null,
    ...(own?.tiles ?? []),
  ];
  const time = (l: Rec[]) => (timed(l).length ? `${dur(avg(timed(l))!)} en moyenne` : undefined), solo = list.filter((r) => r.solo);
  const panels: (Panel | null)[] = [
    ...(own?.panels ?? []),
    alone && multi.length ? { title: "Seul ou à plusieurs", lines: [{ name: always ? "Seul" : "Seul contre les robots", l: solo }, { name: "À plusieurs", l: multi }].map(({ name, l }) => ({ name, value: pct(l.length / list.length), sub: [many(l.length, "partie"), time(l)].filter(Boolean).join(", "), part: l.length / list.length })) } : null,
    split("Rythme choisi", fact(multi, "speed"), { names: Object.fromEntries(Object.entries(SPEEDS).map(([k, s]) => [k, s.label])) }),
  ];
  return { slug, games: list.length, since: list.length ? Math.min(...list.map((r) => r.at)) : null, tiles: tiles.filter((t) => !!t), panels: panels.filter((p) => !!p) };
}

/* ---------------------------------- parties d'avant le journal ---------------------------------- */

/** marge entre l'heure du journal et celle de l'historique d'une même partie */
const SAME = 10_000;

/** Parties retrouvées dans l'historique des élèves (`hist` : un tableau par élève, hors formateurs), avant l'heure `until`. */
export function pastGames(slug: string, hist: HistoryEntry[][], until: number, chess: Meta[] = []): Rec[] {
  const entries = hist.flat().filter((e) => e.game === slug && e.at < until), games = new Map<string, HistoryEntry[]>();
  // une partie = même salle, même heure (chaque élève l'a dans son historique)
  for (const e of entries) { const k = e.replay ? `r:${e.replay}` : `${e.room}|${e.at}`; games.set(k, [...(games.get(k) ?? []), e]); }
  const index = new Map(chess.map((g) => [g.id, g]));
  return [...games.values()].map((es) => {
    const rows = es.map((e) => ({ ...readDetail(slug, e.detail, e.room), w: { win: 1, draw: 0.5, lose: 0 }[e.result] })), g = es[0].replay ? index.get(es[0].replay) : undefined;
    const f: Facts = Object.assign({}, ...rows.map((r) => r.f), g ? { win: g.winner ?? "", plies: g.plies } : {}), solo = isSolo(es[0]), ms = rows.find((r) => r.ms)?.ms;
    return { at: es[0].at, n: solo ? 1 : es[0].players, ...(solo ? { solo: true as const } : {}), ...(ms ? { ms } : {}), f, p: rows.map(({ f: _, ms: __, ...p }) => p) };
  });
}

/* ---------------------------------- tout ensemble ---------------------------------- */

const opinions = (avis: Avis[]): (Panel | null)[] => QUESTIONS.map((q) => split(q.fr, avis.map((a) => a[q.key]), { unit: "avis", names: Object.fromEntries(q.choices.map((c) => [c.id, `${c.emoji} ${c.fr}`])) }));

/** La rue des animaux : une longue partie par élève, lue dans les sauvegardes. */
async function petStreet(staff: Set<string>): Promise<GameStats> {
  const rows = (await petBoards()).filter((r) => !staff.has(r.id));
  const step = (p: number) => (p >= 100 ? "Tout débloqué" : p >= 75 ? "75 à 99 %" : p >= 50 ? "50 à 74 %" : p >= 25 ? "25 à 49 %" : "Moins de 25 %");
  return {
    slug: "animalerie", games: rows.length, since: null,
    tiles: [
      { icon: "🧑‍🎓", label: "Élèves qui y jouent", value: nb(rows.length) },
      ...[mean("⏱️", "Temps de jeu par élève", rows.map((r) => r.minutes), { unit: "min", sub: "meilleure partie de chacun" }), mean("🏪", "Rue débloquée", rows.map((r) => r.progress), { unit: "%" }), mean("🛒", "Clients servis", rows.map((r) => r.served), { sub: "par élève" }), mean("🪙", "Pièces gagnées", rows.map((r) => r.coins), { sub: "par élève" })].filter((t) => !!t),
    ],
    panels: [split("Où en sont les élèves ?", rows.map((r) => step(r.progress)), { unit: "élève" })].filter((p) => !!p),
  };
}

/** Splash Toboggan : ce que disent les cagnottes, en plus des descentes. */
async function slides(staff: Set<string>): Promise<{ players: number; panels: (Panel | null)[] }> {
  const maps = await Promise.all(SLIDES.map(async (m) => ({ name: m.name[0], rows: (await slideBoards(m.id)).filter((r) => !staff.has(r.id)) }))), all = new Map(maps.flatMap((m) => m.rows.map((r) => [r.id, r.skin] as const)));
  return {
    players: all.size,
    panels: [
      scale({ title: "Record de chaque carte", lines: maps.filter((m) => m.rows.length).map((m) => ({ name: m.name, value: `${nb(m.rows[0].meters)} m`, sub: `${many(m.rows.length, "élève")}, ${nb(avg(m.rows.map((r) => r.meters))!)} m en moyenne`, part: m.rows[0].meters })) }),
      split("Nageurs choisis", [...all.values()], { unit: "élève", names: Object.fromEntries(SKINS.map((s) => [s.id, s.name[0]])) }),
    ],
  };
}

/** Les chiffres de tous les jeux, dans l'ordre du catalogue. */
export async function allGameStats(): Promise<GameStats[]> {
  const school = await getSchool(), staff = staffIds(school), pupils = school.students.filter((s) => !staff.has(s.id));
  const [hist, chess, avis] = await Promise.all([Promise.all(pupils.map((s) => getHistory(s.id))), listIndex(), allAvis()]);
  return Promise.all(PLAYED_GAMES.map(async ({ slug }) => {
    const views = opinions(avis.games.find((g) => g.slug === slug)?.avis ?? []);
    let out: GameStats;
    if (slug === "animalerie") out = await petStreet(staff);
    else {
      const log = await getLog(slug), until = log.length ? log.at(-1)!.at - SAME : Infinity;
      const extra = slug === "toboggan" ? await slides(staff) : null;
      out = gameStats(slug, [...log, ...pastGames(slug, hist, until, chess)], extra?.players ?? hist.filter((h) => h.some((e) => e.game === slug)).length);
      if (extra) out.panels.push(...extra.panels.filter((p): p is Panel => !!p && p.lines.length > 0));
    }
    out.panels.push(...views.filter((p) => !!p).map((p) => ({ ...p, title: `Avis : ${p.title}` })));
    return out;
  }));
}
