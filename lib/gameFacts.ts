/**
 * Ce qu'on retient d'une partie pour « Stats par jeu » : jamais de nom, seulement des faits (durée, rôle, score…).
 * `readDetail` lit la ligne de l'historique d'un joueur (elle sert aussi aux parties d'avant ce suivi) ;
 * `roomFacts` ajoute ce que seule la salle sait à la fin de la partie. Aucun import de jeu ici : ce fichier est lu par tous.
 */
export type Fact = number | string | boolean | string[];
export type Facts = Record<string, Fact>;
/** un joueur : `k` rôle, camp ou personnage ; `w` 1 gagné, 0,5 nul, 0 perdu ; `s` score ; `v` deuxième nombre du jeu */
export type Who = { k?: string; w: number; s?: number; v?: number };
/** une partie : `n` vrais joueurs, `ms` durée (absente si on ne la connaît pas), `solo` seul (contre les robots ou jeu solo) */
export type Rec = { at: number; ms?: number; n: number; solo?: true; f: Facts; p: Who[] };

/** « 1:05.3 » (minutes, secondes) → millisecondes */
const clock = (s: string) => { const m = /(\d+):(\d\d)[.](\d+)/.exec(s); return m ? (Number(m[1]) * 60 + Number(`${m[2]}.${m[3]}`)) * 1000 : undefined; };
const int = (re: RegExp, s: string) => { const m = re.exec(s); return m ? Number(m[1]) : undefined; };
/** retire ce qu'on n'a pas pu lire */
const known = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as { [K in keyof T]: Exclude<T[K], undefined> };

/** La ligne de l'historique d'un joueur → son rôle, son score, et les faits de la partie (`room` : nom de la salle). */
export function readDetail(game: string, detail = "", room = ""): Omit<Who, "w"> & { f?: Facts; ms?: number } {
  const part = detail.split(" · "), pts = int(/(-?\d+) pts?\b/, detail);
  switch (game) {
    case "imposter": case "werewolf": case "codes": return known({ k: detail || undefined });
    case "affreux": return known({ k: part[0] || undefined });
    case "veilleurs": return known({ k: part[0] || undefined, f: known({ level: part[1], beaten: int(/(\d+)\/\d+ créatures/, detail), total: int(/\d+\/(\d+) créatures/, detail) }) as Facts });
    case "alerte": return known({ k: part[0] || undefined, f: known({ level: part[1], solved: int(/(\d+)\/\d+ solutions/, detail) }) as Facts });
    case "chess": return known({ s: int(/cote (\d+)/, detail), f: known({ reason: part[0] || undefined }) as Facts });
    case "sillons": return known({ s: pts, v: int(/^(\d+) sillons/, detail) });
    case "train": return known({ s: int(/(\d+) \$/, detail) });
    case "tarot": return known({ s: int(/^(\d+) vies?/, detail), v: int(/manche (\d+)/, detail) });
    case "tag-tag": return known({ s: pts, f: known({ rounds: int(/(\d+) manches?/, detail) }) as Facts });
    case "kart": {
      const m = /· (\d+)(?:er|e) sur (\d+) \(([^)]+)\)/.exec(detail), level = m?.[3];
      return known({ v: m ? Number(m[1]) : undefined, ms: clock(detail), f: known({ circuit: room.split(" · ").at(-1), level: level && level[0].toUpperCase() + level.slice(1), record: detail.includes("record battu") }) as Facts });
    }
    case "dog-shepherd": {
      const [mode, map] = room.split(" · ");
      return known({ ms: clock(detail), f: known({ mode, map, saved: int(/🐑 (\d+)\//, detail), total: int(/🐑 \d+\/(\d+)/, detail), stars: int(/⭐ (\d+)/, detail) }) as Facts });
    }
    default: return known({ s: pts });
  }
}

/** Les salles des jeux ont des formes différentes : on ne lit que ce qui existe. */
type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const len = (x: unknown) => (Array.isArray(x) ? x.length : 0);
const sum = (l: Any[], f: (x: Any) => number) => l.reduce((n, x) => n + (f(x) || 0), 0);

/** Ce que la salle sait à la fin de la partie. */
export function roomFacts(game: string, r: Any): Facts {
  const ps: Any[] = r.players ?? [], speed = r.speed ?? r.settings?.speed;
  const own = (): Facts => {
    switch (game) {
      case "imposter": return { rounds: r.round, mode: r.gameImposterMode, clue: r.clueMode, imposters: len(r.imposterIds), first: !!r.history?.[0]?.wasImposter };
      case "werewolf": return { rounds: r.round, wolves: ps.filter((p) => p.role === "wolf").length, deaths: (r.deaths ?? []).map((d: Any) => d.cause) };
      case "gribouille": return { drawings: len(r.gallery), packs: r.packs ?? [] };
      case "petitbac": return { rounds: r.round, cats: r.cats ?? [] };
      case "codes": {
        const log: Any[] = r.log ?? [], clues = log.filter((l) => l.clue !== undefined), words = log.filter((l) => l.word !== undefined);
        return { reason: r.reason, clues: clues.length, asked: sum(clues, (c) => c.n), words: words.length, good: words.filter((w) => w.kind === w.team).length };
      }
      case "train": return { rounds: r.round, level: r.level, draw: !!r.draw, out: ps.filter((p) => p.status === "eliminated").length };
      case "rummy": case "president": return { rounds: r.rounds };
      case "sillons": return { goal: r.goal, moves: r.moves, reached: ps.some((p) => p.km >= r.goal), safeties: sum(ps, (p) => len(p.safeties)), ripostes: sum(ps, (p) => p.ripostes) };
      case "affreux": return { turns: r.turns };
      case "veilleurs": return { turns: r.turns, lamps: r.lamps };
      case "alerte": return { turns: r.turns, why: r.why };
      case "tarot": return { rounds: r.round, timeUp: !!r.timeUp };
      case "alpage": return { turns: r.turn, target: r.target, timeUp: !!r.timeUp };
      case "rural": return { rounds: r.settings?.rounds, teams: len(r.teams), bought: (r.rounds ?? []).flatMap((y: Any) => (y.teams ?? []).flatMap((t: Any) => t.bought ?? [])) };
      case "chess": return { win: !r.winner ? "" : r.winner === ps[0]?.id ? "w" : "b", plies: len(r.moves), first: r.moves?.[0], ...(r.solo ? { level: r.level } : {}) };
      default: return {};
    }
  };
  const all = { ...own(), speed };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => (typeof v === "number" ? Number.isFinite(v) : typeof v === "string" || typeof v === "boolean" || Array.isArray(v)))) as Facts;
}
