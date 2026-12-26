/**
 * Bilan d'une partie d'échecs, à partir de l'avis de Stockfish sur chaque position (components/chess/stockfish.ts) :
 * nom de chaque coup, précision des joueurs, explications simples et conseils. Calcul pur, sans affichage (tests/chessReview.test.ts).
 */
import { Chess, type Move, type PieceSymbol } from "chess.js";
import { material, VALUES } from "./material.ts";
import { opening } from "./openings.ts";

export type Side = "w" | "b";
/** Avis du moteur, vu des blancs : centièmes de pion, ou mat en n coups (négatif : pour les noirs). */
export type Score = { cp: number; mate?: undefined } | { mate: number; cp?: undefined };
/** `pv` : la meilleure suite, en coups « e2e4 » ; le premier est le meilleur coup. */
export type Line = { score: Score; pv: string[] };
export type Kind = "book" | "great" | "best" | "excellent" | "good" | "forced" | "inaccuracy" | "mistake" | "blunder";
export type Text = { fr: string; en: string };
export type Tag = "missedMate" | "letMate" | "stalemate" | "hang" | "lose" | "missGain" | "opening" | "endgame" | "other";
/** Mat manqué ou laissé, joué jusqu'au bout. `skip` : 0 si la suite part d'avant le coup joué (mat manqué), 1 si elle part d'après. */
export type MateLine = { skip: 0 | 1; n: number; moves: { san: string; text: Text }[] };
export type Reviewed = { san: string; side: Side; kind: Kind; to: string; /** chances de gagner perdues (0 à 100) */ loss: number; tag: Tag | null; best: { from: string; to: string; text: Text } | null; mate: MateLine | null; you: Text; other: Text };
export type Advice = { title: Text; text: Text; plies: number[] };
export type Review = { moves: Reviewed[]; /** chances des blancs après chaque demi-coup (0 à 100) */ graph: number[]; accuracy: Record<Side, number>; opening: Text | null; advice: Record<Side, Advice[]>; strengths: Record<Side, Text[]> };

export const KINDS: Record<Kind, { fr: string; en: string; sign: string }> = {
  great: { fr: "Bien vu", en: "Great", sign: "!" },
  best: { fr: "Meilleur coup", en: "Best", sign: "★" },
  excellent: { fr: "Excellent", en: "Excellent", sign: "✓" },
  good: { fr: "Bon", en: "Good", sign: "✓" },
  book: { fr: "Ouverture connue", en: "Book", sign: "♟" },
  forced: { fr: "Seul coup possible", en: "Forced", sign: "→" },
  inaccuracy: { fr: "Imprécision", en: "Inaccuracy", sign: "?!" },
  mistake: { fr: "Erreur", en: "Mistake", sign: "?" },
  blunder: { fr: "Gaffe", en: "Blunder", sign: "??" },
};
export const isBad = (k: Kind) => k === "inaccuracy" || k === "mistake" || k === "blunder";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Chances de gagner des blancs, de 0 à 100 (courbe utilisée par Lichess). */
export const chances = (s: Score) => (s.mate !== undefined ? (s.mate > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamp(s.cp, -2000, 2000))) - 1));

/** Position finie : pas besoin du moteur. Mat : gagné ou perdu ; sinon partie nulle. */
export function finished(c: Chess): Line | null {
  if (c.isCheckmate()) return { score: { mate: c.turn() === "w" ? -1 : 1 }, pv: [] };
  return c.isDraw() ? { score: { cp: 0 }, pv: [] } : null;
}

const PIECES: Record<PieceSymbol, { fr: string; en: string; f?: boolean }> = { p: { fr: "pion", en: "pawn" }, n: { fr: "cavalier", en: "knight" }, b: { fr: "fou", en: "bishop" }, r: { fr: "tour", en: "rook", f: true }, q: { fr: "dame", en: "queen", f: true }, k: { fr: "roi", en: "king" } };
const le = (p: PieceSymbol) => (PIECES[p].f ? "la " : "le ") + PIECES[p].fr, ta = (p: PieceSymbol) => (PIECES[p].f ? "ta " : "ton ") + PIECES[p].fr, sa = (p: PieceSymbol) => (PIECES[p].f ? "sa " : "son ") + PIECES[p].fr;
/** « cavalier g1 → f3 » */
const say = (m: Move): Text => m.isKingsideCastle() ? { fr: "petit roque", en: "short castling" } : m.isQueensideCastle() ? { fr: "grand roque", en: "long castling" }
  : { fr: `${PIECES[m.piece].fr} ${m.from} → ${m.to}`, en: `${PIECES[m.piece].en} ${m.from} → ${m.to}` };

function tryMove(c: Chess, uci: string | undefined): Move | null {
  if (!uci) return null;
  try { return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return null; }
}
const balance = (c: Chess, side: Side) => { const m = material(c.fen()); return side === "w" ? m.w - m.b : m.b - m.w; };
/** Matériel gagné (ou perdu) par `side` au bout de la suite, compté quand les échanges sont finis. */
function gain(fen: string, pv: string[], side: Side, from: number) {
  const c = new Chess(fen);
  let value = balance(c, side), pending = value;
  for (const uci of pv.slice(0, 7)) {
    const m = tryMove(c, uci);
    if (!m) break;
    if (!m.captured && !m.promotion) value = pending; // coup calme : les échanges d'avant sont finis
    pending = balance(c, side);
  }
  // suite trop courte pour savoir : on garde le moins spectaculaire des deux
  return (Math.abs(value - from) < Math.abs(pending - from) && pv.length >= 7 ? value : pending) - from;
}

/** La suite du moteur jusqu'au mat donné par `by` ; null si elle s'arrête avant ou ne va pas au mat. */
export function mateLine(fen: string, pv: string[], by: Side, skip: 0 | 1): MateLine | null {
  const c = new Chess(fen), moves: MateLine["moves"] = [];
  for (const uci of pv) {
    const m = tryMove(c, uci);
    if (!m) return null;
    moves.push({ san: m.san, text: say(m) });
    if (c.isCheckmate()) return m.color === by ? { skip, n: Math.ceil(moves.length / 2), moves } : null;
  }
  return null;
}

type Said = { tag: Tag; you: Text; other: Text; mate?: MateLine | null };
/** Pourquoi ce coup est moins bon : une phrase simple, pour son auteur (`you`) et pour les autres (`other`, à la suite de son nom). */
function why(fen: string, played: Move, before: Line, after: Line, loss: number, ply: number): Said {
  const side = played.color, sign = side === "w" ? 1 : -1, was = balance(new Chess(fen), side);
  const mateFor = (s: Score) => (s.mate !== undefined && s.mate * sign > 0 ? Math.abs(s.mate) : 0), mateAgainst = (s: Score) => (s.mate !== undefined && s.mate * sign < 0 ? Math.abs(s.mate) : 0);
  const next = new Chess(fen); next.move(played.san);
  if (next.isStalemate()) return { tag: "stalemate", you: { fr: "L'adversaire n'a plus aucun coup possible sans être en échec : c'est pat, donc partie nulle.", en: "The opponent has no legal move and is not in check: stalemate, so a draw." }, other: { fr: "fait pat : partie nulle.", en: "gives stalemate: a draw." } };
  let n = mateFor(before.score);
  if (n && n <= 5 && !mateFor(after.score)) {
    const mate = mateLine(fen, before.pv, side, 0);
    n = mate?.n ?? n;
    return { tag: "missedMate", mate, you: { fr: `Il y avait échec et mat en ${n} coup${n > 1 ? "s" : ""} !`, en: `There was checkmate in ${n}!` }, other: { fr: `avait échec et mat en ${n} coup${n > 1 ? "s" : ""}.`, en: `had checkmate in ${n}.` } };
  }
  let m = mateAgainst(after.score);
  if (m && !mateAgainst(before.score)) {
    const mate = mateLine(next.fen(), after.pv, side === "w" ? "b" : "w", 1);
    m = mate?.n ?? m;
    return { tag: "letMate", mate, you: { fr: `Attention à ton roi : l'adversaire peut faire mat en ${m} coup${m > 1 ? "s" : ""}.`, en: `Watch your king: the opponent can checkmate in ${m}.` }, other: { fr: `laisse un mat en ${m} coup${m > 1 ? "s" : ""}.`, en: `allows checkmate in ${m}.` } };
  }
  // ce que l'adversaire gagne ensuite
  const lost = -gain(next.fen(), after.pv, side, was), reply = tryMove(new Chess(next.fen()), after.pv[0]);
  if (lost >= 1 && reply?.captured && VALUES[reply.captured] >= Math.min(3, lost)) {
    const p = reply.captured, by = reply.piece, moved = reply.to === played.to;
    return { tag: "hang", you: moved ? { fr: `Tu mets ${ta(p)} sur une case attaquée : ${le(by)} adverse peut ${PIECES[p].f ? "la" : "le"} prendre.`, en: `You put your ${PIECES[p].en} on an attacked square: the enemy ${PIECES[by].en} can take it.` } : { fr: `Tu laisses ${ta(p)} en prise en ${reply.to} : ${le(by)} adverse peut ${PIECES[p].f ? "la" : "le"} prendre.`, en: `You leave your ${PIECES[p].en} on ${reply.to} hanging: the enemy ${PIECES[by].en} can take it.` },
      other: { fr: `laisse ${sa(p)} en prise en ${reply.to}.`, en: `leaves the ${PIECES[p].en} on ${reply.to} hanging.` } };
  }
  const target = tryMove(new Chess(fen), before.pv[0]), won = gain(fen, before.pv, side, was);
  if (won >= 1 && won + lost >= 1 && target?.captured) return { tag: "missGain", you: { fr: `Tu pouvais prendre ${le(target.captured)} en ${target.to} et gagner du matériel.`, en: `You could take the ${PIECES[target.captured].en} on ${target.to} and win material.` }, other: { fr: `pouvait prendre ${le(target.captured)} en ${target.to}.`, en: `could take the ${PIECES[target.captured].en} on ${target.to}.` } };
  if (lost >= 2 && reply) { const r = say(reply); return { tag: "lose", you: { fr: `La réponse ${r.fr} te fait perdre du matériel dans les coups suivants.`, en: `The reply ${r.en} makes you lose material in the next moves.` }, other: { fr: `va perdre du matériel après ${r.fr}.`, en: `will lose material after ${r.en}.` } }; }
  if (won >= 2 && won + lost >= 2) return { tag: "missGain", you: { fr: "Un autre coup te faisait gagner du matériel un peu plus tard.", en: "Another move would have won material a little later." }, other: { fr: "pouvait gagner du matériel avec un autre coup.", en: "could win material with another move." } };
  const pieces = [...fen.split(" ")[0]].filter((x) => /[nbrq]/i.test(x)).length;
  if (ply < 20) return { tag: "opening", you: { fr: "En début de partie, un autre coup aidait mieux tes pièces à sortir ou ton roi à se mettre à l'abri.", en: "Early in the game, another move was better for bringing out your pieces or keeping your king safe." }, other: { fr: "avait mieux pour son début de partie.", en: "had a better opening move." } };
  if (pieces <= 6) return { tag: "endgame", you: { fr: "En fin de partie, chaque coup compte : un autre coup gardait de meilleures chances.", en: "In the endgame every move counts: another move kept better chances." }, other: { fr: "avait mieux pour sa fin de partie.", en: "had a better endgame move." } };
  return { tag: "other", you: loss >= 10 ? { fr: "Ce coup laisse l'adversaire prendre l'avantage.", en: "This move lets the opponent take over." } : { fr: "Il y avait un peu mieux.", en: "There was something slightly better." }, other: { fr: "avait mieux à jouer.", en: "had a better move." } };
}

const PRAISE: Partial<Record<Kind, Text>> = {
  book: { fr: "Un coup d'ouverture bien connu.", en: "A well-known opening move." }, great: { fr: "Bien vu : l'adversaire s'est trompé, et tu en profites !", en: "Well spotted: the opponent slipped and you make the most of it!" },
  best: { fr: "C'est le meilleur coup, celui que Stockfish aurait joué.", en: "The best move, the one Stockfish would play." }, excellent: { fr: "Presque parfait.", en: "Nearly perfect." },
  good: { fr: "Un bon coup, qui garde ta position solide.", en: "A good move that keeps your position solid." }, forced: { fr: "Il n'y avait qu'un seul coup possible.", en: "It was the only legal move." },
};
const PRAISE_OTHER: Partial<Record<Kind, Text>> = {
  book: { fr: "joue un coup d'ouverture bien connu.", en: "plays a well-known opening move." }, great: { fr: "profite bien de l'erreur d'avant.", en: "makes the most of the previous slip." }, best: { fr: "trouve le meilleur coup.", en: "finds the best move." },
  excellent: { fr: "joue un coup presque parfait.", en: "plays a nearly perfect move." }, good: { fr: "joue un bon coup.", en: "plays a good move." }, forced: { fr: "n'avait qu'un seul coup possible.", en: "had only one legal move." },
};

const DECIDED: Text = { fr: "La partie est déjà presque décidée : ce coup n'y change pas grand-chose.", en: "The game is almost decided: this move doesn't change much." };
const DECIDED_OTHER: Text = { fr: "joue, mais la partie est déjà presque décidée.", en: "moves, but the game is almost decided." };

/** Précision de 0 à 100 : même calcul que Lichess (les moments tendus comptent plus, une gaffe pèse plus qu'une moyenne simple). */
function accuracy(graph: number[], side: Side) {
  const each: number[] = [], weights: number[] = [], size = clamp(Math.round((graph.length - 1) / 10), 2, 8);
  for (let i = side === "w" ? 0 : 1; i < graph.length - 1; i += 2) {
    const drop = Math.max(0, side === "w" ? graph[i] - graph[i + 1] : graph[i + 1] - graph[i]);
    each.push(clamp(103.1668 * Math.exp(-0.04354 * drop) - 3.1669, 0, 100));
    const w = graph.slice(Math.max(0, i + 2 - size), i + 2), mean = w.reduce((a, b) => a + b, 0) / w.length;
    weights.push(clamp(Math.sqrt(w.reduce((a, b) => a + (b - mean) ** 2, 0) / w.length), 0.5, 12));
  }
  if (!each.length) return 100;
  const weighted = each.reduce((a, v, i) => a + v * weights[i], 0) / weights.reduce((a, b) => a + b, 0), harmonic = each.length / each.reduce((a, v) => a + 1 / Math.max(v, 1), 0);
  return Math.round((weighted + harmonic) / 2);
}

const TIPS: [Tag[], Text, Text][] = [
  [["hang", "lose"], { fr: "Protège tes pièces", en: "Protect your pieces" }, { fr: "Avant de lâcher ta pièce, regarde ce que l'adversaire pourra prendre au coup suivant.", en: "Before you move, check what the opponent could take next." }],
  [["letMate"], { fr: "Surveille ton roi", en: "Watch your king" }, { fr: "Regarde tous les échecs que l'adversaire peut faire, et laisse une case de fuite à ton roi.", en: "Look at every check the opponent has, and keep an escape square for your king." }],
  [["missedMate"], { fr: "Cherche le mat", en: "Look for checkmate" }, { fr: "Quand le roi adverse est exposé, essaie dans ta tête tous les coups qui font échec.", en: "When the enemy king is exposed, go through every checking move in your head." }],
  [["missGain"], { fr: "Prends ce qui est gratuit", en: "Take what is free" }, { fr: "À chaque tour, regarde si une pièce adverse est mal protégée.", en: "Every turn, check whether an enemy piece is poorly protected." }],
  [["stalemate"], { fr: "Attention au pat", en: "Beware of stalemate" }, { fr: "Quand tu gagnes largement, vérifie que l'adversaire a encore un coup possible.", en: "When you are far ahead, make sure the opponent still has a legal move." }],
  [["opening"], { fr: "Soigne ton début de partie", en: "Improve your opening" }, { fr: "Occupe le centre avec tes pions, sors tes cavaliers et tes fous, puis roque.", en: "Take the centre with pawns, bring out knights and bishops, then castle." }],
  [["endgame"], { fr: "Travaille tes fins de partie", en: "Work on your endgames" }, { fr: "Quand il reste peu de pièces, fais avancer ton roi et pousse tes pions vers la promotion.", en: "With few pieces left, bring your king forward and push your pawns to promotion." }],
  [["other"], { fr: "Prends ton temps", en: "Take your time" }, { fr: "Avant de jouer, compare deux ou trois coups et choisis celui qui aide le plus tes pièces.", en: "Before moving, compare two or three moves and pick the one that helps your pieces most." }],
];

/** `lines[n]` : avis du moteur après n demi-coups (donc un de plus que de coups). */
export function review(sans: string[], lines: Line[]): Review {
  const c = new Chess(), book = opening(sans), graph = lines.map((l) => chances(l.score)), moves: Reviewed[] = [];
  const castled: Record<Side, number> = { w: 0, b: 0 };
  sans.forEach((san, i) => {
    const fen = c.fen(), legal = c.moves().length, target = tryMove(new Chess(fen), lines[i].pv[0]), m = c.move(san), side = m.color, sign = side === "w" ? 1 : -1;
    if (m.isKingsideCastle() || m.isQueensideCastle()) castled[side] = i + 1;
    const loss = Math.max(0, (graph[i] - graph[i + 1]) * sign), same = c.isCheckmate() || (!!target && target.from === m.from && target.to === m.to && target.promotion === m.promotion);
    const prev = moves[i - 1], before = lines[i].score, after = lines[i + 1].score;
    let kind: Kind = legal === 1 ? "forced" : i < book.plies && loss < 10 ? "book" : same ? "best" : loss < 2 ? "excellent" : loss < 5 ? "good" : loss < 10 ? "inaccuracy" : loss < 20 ? "mistake" : "blunder";
    // un mat court manqué se dit, même si la partie reste gagnée
    if (!same && legal > 1 && before.mate !== undefined && before.mate * sign > 0 && before.mate * sign <= 3 && !(after.mate !== undefined && after.mate * sign > 0) && !isBad(kind)) kind = "inaccuracy";
    // partie déjà gagnée ou perdue : presque plus rien ne change le résultat, on ne félicite pas pour autant
    const decided = (kind === "excellent" || kind === "good") && (graph[i] < 5 || graph[i] > 95);
    if (decided) kind = "good";
    // meilleur coup juste après une faute adverse, sauf simple reprise
    if (kind === "best" && prev && (prev.kind === "mistake" || prev.kind === "blunder") && !(m.captured && prev.to === m.to && sans[i - 1].includes("x"))) kind = "great";
    const bad = isBad(kind), said = bad ? why(fen, m, lines[i], lines[i + 1], loss, i) : null;
    moves.push({ san, side, kind, to: m.to, loss, tag: said?.tag ?? null, best: bad && target && !same ? { from: target.from, to: target.to, text: say(target) } : null, mate: said?.mate ?? null,
      you: said?.you ?? (c.isCheckmate() ? { fr: "Échec et mat, bravo !", en: "Checkmate, well done!" } : decided ? DECIDED : PRAISE[kind]!), other: said?.other ?? (c.isCheckmate() ? { fr: "fait échec et mat.", en: "gives checkmate." } : decided ? DECIDED_OTHER : PRAISE_OTHER[kind]!) });
  });
  const advise = (side: Side): Advice[] => {
    const bad = moves.map((m, i) => ({ m, ply: i + 1 })).filter((x) => x.m.side === side && x.m.tag);
    const list = TIPS.map(([tags, title, text]) => { const hits = bad.filter((x) => tags.includes(x.m.tag!)); return { title, text, plies: [...hits].sort((a, b) => b.m.loss - a.m.loss).map((x) => x.ply), weight: hits.reduce((n, x) => n + Math.max(5, x.m.loss), 0), worst: Math.max(0, ...hits.map((x) => x.m.loss)) }; });
    if (!castled[side] && moves.length >= 40) list.push({ title: { fr: "Pense à roquer", en: "Remember to castle" }, text: { fr: "Tu n'as pas roqué. Le roque met ton roi à l'abri et fait sortir ta tour : essaie de le faire dans les 10 premiers coups.", en: "You didn't castle. Castling keeps your king safe and brings out your rook: try to do it in the first 10 moves." }, plies: [], weight: 8, worst: 8 });
    return list.filter((x) => x.weight > 0).sort((a, b) => b.weight + b.worst - a.weight - a.worst).slice(0, 3).map(({ title, text, plies }) => ({ title, text, plies }));
  };
  const praise = (side: Side): Text[] => {
    const mine = moves.filter((m) => m.side === side), n = (...k: Kind[]) => mine.filter((m) => k.includes(m.kind)).length, out: Text[] = [], best = n("best", "great"), great = n("great");
    if (sans[sans.length - 1]?.endsWith("#") && moves[moves.length - 1].side === side) out.push({ fr: "Tu as fini par un échec et mat", en: "You finished with checkmate" });
    if (great) out.push({ fr: `Tu as profité de ${great} erreur${great > 1 ? "s" : ""} adverse${great > 1 ? "s" : ""}`, en: `You punished ${great} mistake${great > 1 ? "s" : ""}` });
    if (best) out.push({ fr: `Tu as trouvé ${best} fois le meilleur coup`, en: `You found the best move ${best} time${best > 1 ? "s" : ""}` });
    if (castled[side] && castled[side] <= 20) out.push({ fr: "Tu as roqué tôt : ton roi était à l'abri", en: "You castled early: your king was safe" });
    if (mine.length >= 8 && !n("blunder")) out.push({ fr: "Tu n'as fait aucune gaffe", en: "You made no blunder" });
    return out.slice(0, 3);
  };
  return { moves, graph, accuracy: { w: accuracy(graph, "w"), b: accuracy(graph, "b") }, opening: book.name, advice: { w: advise("w"), b: advise("b") }, strengths: { w: praise("w"), b: praise("b") } };
}
