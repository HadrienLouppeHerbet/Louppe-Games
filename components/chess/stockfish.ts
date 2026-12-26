/**
 * Stockfish 19 « lite » (public/chess/stockfish, licence GPL : Copying.txt) dans le navigateur de l'élève, à part de la page.
 * Rien n'est envoyé ailleurs. Chargé seulement quand on demande le bilan d'une partie.
 */
import { Chess } from "chess.js";
import { finished, type Line, type Score } from "@/lib/chess/review";

const FILE = "/chess/stockfish/stockfish-19-lite-single.js";
const DEPTH = 14;
/** bilans déjà faits : rouvrir le même est immédiat */
const done = new Map<string, Line[]>();

export async function analyse(sans: string[], onStep: (share: number) => void, signal: AbortSignal): Promise<Line[]> {
  const key = sans.join(" "), known = done.get(key);
  if (known) return known;
  const c = new Chess(), ucis: string[] = [], ends: (Line | null)[] = [finished(c)];
  for (const san of sans) { const m = c.move(san); ucis.push(m.from + m.to + (m.promotion ?? "")); ends.push(finished(c)); }
  const worker = new Worker(FILE);
  try {
    let hear: (line: string) => void = () => {}, broken: (e: Error) => void = () => {};
    worker.onmessage = (e) => { if (typeof e.data === "string") hear(e.data); };
    const fault = new Promise<never>((_, no) => { broken = no; });
    fault.catch(() => {});
    worker.onerror = () => broken(new Error("Stockfish"));
    signal.addEventListener("abort", () => broken(new DOMException("", "AbortError")));
    if (signal.aborted) throw new DOMException("", "AbortError");
    /** envoie des ordres, puis lit les réponses jusqu'à `stop` */
    const ask = (orders: string[], stop: (line: string) => boolean, ms: number) => {
      let timer: ReturnType<typeof setTimeout>;
      const answer = new Promise<void>((yes, no) => { hear = (line) => { if (stop(line)) yes(); }; timer = setTimeout(() => no(new Error("Stockfish ne répond pas")), ms); });
      orders.forEach((o) => worker.postMessage(o));
      return Promise.race([answer, fault]).finally(() => clearTimeout(timer));
    };
    await ask(["uci"], (l) => l === "uciok", 90_000);
    await ask(["setoption name Hash value 32", "ucinewgame", "isready"], (l) => l === "readyok", 30_000);
    // petite limite de temps par position : une longue partie ne prend pas plus d'une trentaine de secondes
    /** meilleure suite après ces coups ; le moteur parle pour celui qui doit jouer : on ramène tout aux blancs */
    const look = async (moves: string[], ms: number): Promise<Line> => {
      let score: Score = { cp: 0 }, pv: string[] = [];
      const sign = moves.length % 2 ? -1 : 1;
      await ask([`position startpos${moves.length ? " moves " + moves.join(" ") : ""}`, `go depth ${DEPTH} movetime ${ms}`], (l) => {
        const s = l.startsWith("info") && !/upperbound|lowerbound/.test(l) ? / score (cp|mate) (-?\d+).* pv (.+)$/.exec(l) : null;
        if (s) { const v = Number(s[2]) * sign; score = s[1] === "cp" ? { cp: v } : { mate: v }; pv = s[3].trim().split(" "); }
        if (l.startsWith("bestmove") && !pv.length) pv = [l.split(" ")[1]];
        return l.startsWith("bestmove");
      }, 30_000);
      return { score, pv };
    };
    const time = Math.round(Math.max(120, Math.min(500, 30_000 / ends.length))), lines: Line[] = [];
    for (let i = 0; i < ends.length; i++) {
      lines.push(ends[i] ?? await look(ucis.slice(0, i), time));
      onStep((i + 1) / ends.length);
    }
    // mat manqué ou laissé : la suite est montrée jusqu'au mat ; si le moteur l'a coupée avant, on la prolonge
    const mating = (n: number) => Math.sign(lines[n]?.score.mate ?? 0);
    for (let i = 0; i < ends.length; i++) {
      if (ends[i] || !mating(i) || (mating(i) === mating(i + 1) && mating(i) === mating(i - 1))) continue;
      const b = new Chess();
      for (const u of [...ucis.slice(0, i), ...lines[i].pv]) b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      for (let left = 6; left && !b.isGameOver(); left--) {
        const more = await look([...ucis.slice(0, i), ...lines[i].pv], time);
        if (mating(i) !== Math.sign(more.score.mate ?? 0)) break;
        for (const u of more.pv) b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
        lines[i] = { ...lines[i], pv: [...lines[i].pv, ...more.pv] };
      }
    }
    done.set(key, lines);
    return lines;
  } finally { worker.terminate(); }
}
