/**
 * Petit moteur d'échecs du robot (lib/chess/logic.ts) : échiquier 0x88, recherche alpha-bêta avec approfondissement
 * progressif, recherche des prises au bout des variantes, évaluation par tables de cases (« simplified evaluation »).
 * Les niveaux (≈ 400, 1200 et 1600 Elo) règlent la profondeur, le hasard et les coups choisis parmi les presque meilleurs.
 */

// pièces : 1 pion, 2 cavalier, 3 fou, 4 tour, 5 dame, 6 roi ; positives pour les blancs, négatives pour les noirs
// case 0x88 : rangée (0 = 8e rangée) × 16 + colonne
const KNIGHT = [-33, -31, -18, -14, 14, 18, 31, 33];
const KING = [-17, -16, -15, -1, 1, 15, 16, 17];
const DIAG = [-17, -15, 15, 17];
const ORTHO = [-16, -1, 1, 16];
const VALUE = [0, 100, 320, 330, 500, 900, 0];
const EP = 1, CASTLE = 2, DOUBLE = 4;
const MATE = 100000;
const INF = 1e9;

const PST: number[][] = [[],
  [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
];
const KING_END = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
const PHASE = [0, 0, 1, 1, 2, 4, 0];

// clés de position (répétitions)
let seed = 0x9e3779b9;
function rnd32() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed >>> 0; }
const ZP = Uint32Array.from({ length: 13 * 128 }, rnd32);
const ZC = Uint32Array.from({ length: 16 }, rnd32);
const ZE = Uint32Array.from({ length: 128 }, rnd32);
const ZS = rnd32();
const z = (piece: number, sq: number) => ZP[(piece + 6) * 128 + sq];
const zep = (ep: number) => ep < 0 ? 0 : ZE[ep];

// droits de roque perdus quand une pièce part de (ou arrive sur) ces cases
const CASTLE_MASK = new Int8Array(128).fill(15);
CASTLE_MASK[116] = 12; CASTLE_MASK[119] = 14; CASTLE_MASK[112] = 13;
CASTLE_MASK[4] = 3; CASTLE_MASK[7] = 11; CASTLE_MASK[0] = 7;

const on = (sq: number) => (sq & 0x88) === 0;
const idx = (sq: number, white: boolean) => white ? (sq >> 4) * 8 + (sq & 7) : (7 - (sq >> 4)) * 8 + (sq & 7);
export const square = (sq: number) => "abcdefgh"[sq & 7] + (8 - (sq >> 4));

// coup : départ | arrivée << 7 | promotion << 14 | drapeaux << 17
const mFrom = (m: number) => m & 127, mTo = (m: number) => (m >> 7) & 127;
const mPromo = (m: number) => (m >> 14) & 7, mFlag = (m: number) => m >> 17;
const mk = (from: number, to: number, promo = 0, flag = 0) => from | to << 7 | promo << 14 | flag << 17;

export class Position {
  b = new Int8Array(128);
  side = 1;
  castle = 0;
  ep = -1;
  kings = [0, 0];
  hash = 0;
  private undo: number[] = [];

  constructor(fen: string) {
    const [board, side, castle, ep] = fen.split(" ");
    let sq = 0;
    for (const ch of board) {
      if (ch === "/") sq += 8;
      else if (ch >= "1" && ch <= "8") sq += Number(ch);
      else {
        const t = "pnbrqk".indexOf(ch.toLowerCase()) + 1;
        const p = ch === ch.toLowerCase() ? -t : t;
        this.b[sq] = p;
        if (t === 6) this.kings[p > 0 ? 0 : 1] = sq;
        sq++;
      }
    }
    this.side = side === "b" ? -1 : 1;
    for (const [ch, bit] of [["K", 1], ["Q", 2], ["k", 4], ["q", 8]] as const) if (castle?.includes(ch)) this.castle |= bit;
    this.ep = ep && ep !== "-" ? (8 - Number(ep[1])) * 16 + ep.charCodeAt(0) - 97 : -1;
    for (let s = 0; s < 128; s++) if (on(s) && this.b[s]) this.hash ^= z(this.b[s], s);
    this.hash ^= ZC[this.castle] ^ zep(this.ep) ^ (this.side < 0 ? ZS : 0);
  }

  king(side: number) { return this.kings[side > 0 ? 0 : 1]; }

  /** la case est-elle attaquée par le camp `by` ? */
  attacked(sq: number, by: number) {
    const b = this.b;
    if (by > 0) { if ((on(sq + 15) && b[sq + 15] === 1) || (on(sq + 17) && b[sq + 17] === 1)) return true; }
    else if ((on(sq - 15) && b[sq - 15] === -1) || (on(sq - 17) && b[sq - 17] === -1)) return true;
    for (const d of KNIGHT) if (on(sq + d) && b[sq + d] === 2 * by) return true;
    for (const d of KING) if (on(sq + d) && b[sq + d] === 6 * by) return true;
    for (const d of DIAG) {
      let s = sq + d;
      while (on(s) && !b[s]) s += d;
      if (on(s) && (b[s] === 3 * by || b[s] === 5 * by)) return true;
    }
    for (const d of ORTHO) {
      let s = sq + d;
      while (on(s) && !b[s]) s += d;
      if (on(s) && (b[s] === 4 * by || b[s] === 5 * by)) return true;
    }
    return false;
  }

  inCheck() { return this.attacked(this.king(this.side), -this.side); }

  /** coups pseudo-légaux (le roi peut rester en échec : vérifié après make) */
  moves(capturesOnly = false) {
    const { b, side } = this, out: number[] = [];
    const dir = side > 0 ? -16 : 16, startRow = side > 0 ? 6 : 1, promoRow = side > 0 ? 0 : 7;
    const pawnTo = (from: number, to: number, flag = 0) => {
      if (to >> 4 === promoRow) {
        out.push(mk(from, to, 5));
        if (!capturesOnly) for (const p of [2, 4, 3]) out.push(mk(from, to, p));
      } else out.push(mk(from, to, 0, flag));
    };
    for (let sq = 0; sq < 128; sq++) {
      if (!on(sq)) { sq += 7; continue; }
      const p = b[sq] * side;
      if (p <= 0) continue;
      if (p === 1) {
        const to = sq + dir;
        if (!b[to] && (!capturesOnly || to >> 4 === promoRow)) {
          pawnTo(sq, to);
          if (!capturesOnly && sq >> 4 === startRow && !b[to + dir]) out.push(mk(sq, to + dir, 0, DOUBLE));
        }
        for (const c of [to - 1, to + 1]) {
          if (!on(c)) continue;
          if (b[c] * side < 0) pawnTo(sq, c);
          else if (c === this.ep) out.push(mk(sq, c, 0, EP));
        }
      } else if (p === 2 || p === 6) {
        for (const d of p === 2 ? KNIGHT : KING) {
          const to = sq + d;
          if (on(to) && b[to] * side <= 0 && (!capturesOnly || b[to])) out.push(mk(sq, to));
        }
      } else {
        for (const d of p === 3 ? DIAG : p === 4 ? ORTHO : KING) {
          let to = sq + d;
          while (on(to)) {
            if (b[to]) { if (b[to] * side < 0) out.push(mk(sq, to)); break; }
            if (!capturesOnly) out.push(mk(sq, to));
            to += d;
          }
        }
      }
    }
    if (!capturesOnly) {
      const c = this.castle;
      if (side > 0) {
        if (c & 1 && !b[117] && !b[118] && b[119] === 4 && !this.attacked(116, -1) && !this.attacked(117, -1) && !this.attacked(118, -1))
          out.push(mk(116, 118, 0, CASTLE));
        if (c & 2 && !b[115] && !b[114] && !b[113] && b[112] === 4 && !this.attacked(116, -1) && !this.attacked(115, -1) && !this.attacked(114, -1))
          out.push(mk(116, 114, 0, CASTLE));
      } else {
        if (c & 4 && !b[5] && !b[6] && b[7] === -4 && !this.attacked(4, 1) && !this.attacked(5, 1) && !this.attacked(6, 1))
          out.push(mk(4, 6, 0, CASTLE));
        if (c & 8 && !b[3] && !b[2] && !b[1] && b[0] === -4 && !this.attacked(4, 1) && !this.attacked(3, 1) && !this.attacked(2, 1))
          out.push(mk(4, 2, 0, CASTLE));
      }
    }
    return out;
  }

  /** joue le coup ; renvoie faux (et annule) s'il laisse le roi en échec */
  make(m: number) {
    const { b } = this, side = this.side;
    const from = mFrom(m), to = mTo(m), promo = mPromo(m), flag = mFlag(m);
    const p = b[from];
    const capSq = flag & EP ? to + 16 * side : to;
    const cap = b[capSq];
    this.undo.push(cap, this.castle, this.ep, this.hash);
    let h = this.hash ^ z(p, from);
    if (cap) h ^= z(cap, capSq);
    b[capSq] = 0;
    b[from] = 0;
    const np = promo ? promo * side : p;
    b[to] = np;
    h ^= z(np, to);
    if (flag & CASTLE) {
      const [rf, rt] = to === 118 ? [119, 117] : to === 114 ? [112, 115] : to === 6 ? [7, 5] : [0, 3];
      b[rt] = b[rf]; b[rf] = 0;
      h ^= z(b[rt], rf) ^ z(b[rt], rt);
    }
    if (p * side === 6) this.kings[side > 0 ? 0 : 1] = to;
    h ^= ZC[this.castle] ^ zep(this.ep);
    this.castle &= CASTLE_MASK[from] & CASTLE_MASK[to];
    this.ep = flag & DOUBLE ? (from + to) >> 1 : -1;
    h ^= ZC[this.castle] ^ zep(this.ep) ^ ZS;
    this.hash = h >>> 0;
    this.side = -side;
    if (this.attacked(this.king(side), -side)) { this.unmake(m); return false; }
    return true;
  }

  unmake(m: number) {
    const { b } = this;
    const side = this.side = -this.side;
    const from = mFrom(m), to = mTo(m), promo = mPromo(m), flag = mFlag(m);
    const u = this.undo;
    this.hash = u.pop()!; this.ep = u.pop()!; this.castle = u.pop()!;
    const cap = u.pop()!;
    const p = promo ? side : b[to];
    b[from] = p;
    b[to] = 0;
    b[flag & EP ? to + 16 * side : to] = cap;
    if (flag & CASTLE) {
      const [rf, rt] = to === 118 ? [119, 117] : to === 114 ? [112, 115] : to === 6 ? [7, 5] : [0, 3];
      b[rf] = b[rt]; b[rt] = 0;
    }
    if (p * side === 6) this.kings[side > 0 ? 0 : 1] = from;
  }

  /** évaluation en centipions, du point de vue du camp qui a le trait */
  evaluate() {
    const { b } = this;
    let mid = 0, phase = 0, wb = 0, bb = 0, wMat = 0, bMat = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (!on(sq)) { sq += 7; continue; }
      const p = b[sq];
      if (!p || p === 6 || p === -6) continue;
      const t = p > 0 ? p : -p, white = p > 0;
      const v = VALUE[t] + PST[t][idx(sq, white)];
      phase += PHASE[t];
      if (white) { mid += v; wMat += VALUE[t]; if (t === 3) wb++; }
      else { mid -= v; bMat += VALUE[t]; if (t === 3) bb++; }
    }
    if (wb >= 2) mid += 30;
    if (bb >= 2) mid -= 30;
    phase = Math.min(phase, 24);
    const wk = this.kings[0], bk = this.kings[1];
    const kw = idx(wk, true), kb = idx(bk, false);
    mid += ((PST[6][kw] - PST[6][kb]) * phase + (KING_END[kw] - KING_END[kb]) * (24 - phase)) / 24;
    // fin de partie gagnée : pousser le roi adverse vers le bord et en approcher le sien (pour savoir mater)
    const diff = wMat - bMat;
    if (phase <= 6 && Math.abs(diff) >= 400) {
      const loser = diff > 0 ? bk : wk;
      const edge = Math.abs((loser & 7) - 3.5) + Math.abs((loser >> 4) - 3.5);
      const near = 14 - Math.abs((wk & 7) - (bk & 7)) - Math.abs((wk >> 4) - (bk >> 4));
      mid += Math.sign(diff) * (edge * 10 + near * 4);
    }
    return Math.round(mid) * this.side;
  }
}

type Settings = { depth: number; ms: number; quiesce: boolean; margin: number };

class Search {
  nodes = 0;
  stop = false;
  killers: number[][] = [];
  pos: Position;
  keys: number[];
  deadline: number;
  quiet: boolean;
  constructor(pos: Position, keys: number[], deadline: number, quiet: boolean) {
    this.pos = pos; this.keys = keys; this.deadline = deadline; this.quiet = quiet;
  }

  private repeated() {
    const k = this.keys, h = this.pos.hash;
    for (let i = k.length - 3; i >= 0; i -= 2) if (k[i] === h) return true;
    return false;
  }

  private order(moves: number[], ply: number, first = -1) {
    const b = this.pos.b, killers = this.killers[ply] ?? [];
    const score = (m: number) => {
      if (m === first) return 1e7;
      const victim = mFlag(m) & EP ? 1 : Math.abs(b[mTo(m)]);
      if (victim) return 1e6 + VALUE[victim] * 10 - VALUE[Math.abs(b[mFrom(m)])] / 10;
      if (mPromo(m)) return 9e5 + VALUE[mPromo(m)];
      if (killers.includes(m)) return 8e5;
      return 0;
    };
    const s = new Map(moves.map(m => [m, score(m)]));
    return moves.sort((a, c) => s.get(c)! - s.get(a)!);
  }

  private tick() {
    if ((++this.nodes & 1023) === 0 && Date.now() > this.deadline) this.stop = true;
    return this.stop;
  }

  quiesce(alpha: number, beta: number, ply: number): number {
    if (this.tick()) return 0;
    const pos = this.pos;
    const stand = pos.evaluate();
    if (!this.quiet || ply > 30) return stand;
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    for (const m of this.order(pos.moves(true), ply)) {
      if (!pos.make(m)) continue;
      const score = -this.quiesce(-beta, -alpha, ply + 1);
      pos.unmake(m);
      if (this.stop) return 0;
      if (score >= beta) return score;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  negamax(depth: number, alpha: number, beta: number, ply: number): number {
    if (this.tick()) return 0;
    const pos = this.pos;
    if (this.repeated()) return 0;
    const check = pos.inCheck();
    if (check && ply < 12) depth++;
    if (depth <= 0) return this.quiesce(alpha, beta, ply);
    let legal = 0, best = -INF;
    for (const m of this.order(pos.moves(), ply)) {
      if (!pos.make(m)) continue;
      legal++;
      this.keys.push(pos.hash);
      const score = -this.negamax(depth - 1, -beta, -alpha, ply + 1);
      this.keys.pop();
      pos.unmake(m);
      if (this.stop) return 0;
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (!pos.b[mTo(m)] && !mPromo(m)) {
          const k = (this.killers[ply] ??= []);
          if (k[0] !== m) { k[1] = k[0]; k[0] = m; }
        }
        break;
      }
    }
    if (!legal) return check ? -MATE + ply : 0;
    return best;
  }

  /**
   * Note exacte de chaque coup qui reste à moins de `margin` du meilleur ; les autres sont seulement « moins bons »
   * (fenêtre alpha-bêta relevée), ce qui garde la recherche rapide.
   */
  root(moves: number[], depth: number, margin: number) {
    const pos = this.pos, scores = new Map<number, number>();
    let best = -INF;
    for (const m of moves) {
      pos.make(m);
      this.keys.push(pos.hash);
      const alpha = best === -INF ? -INF : best - margin - 1;
      const score = -this.negamax(depth - 1, -INF, -alpha, 1);
      this.keys.pop();
      pos.unmake(m);
      if (this.stop) return null;
      scores.set(m, score);
      if (score > best) best = score;
    }
    return scores;
  }
}

/**
 * Coup choisi par le moteur (cases en notation algébrique), ou null s'il n'y en a pas.
 * `history` : positions (FEN) déjà jouées, pour éviter de répéter quand il gagne.
 */
export function engineMove(fen: string, history: string[], s: Settings, rng = Math.random) {
  const pos = new Position(fen);
  const keys = history.map(f => new Position(f).hash);
  keys.push(pos.hash);
  const legal = pos.moves().filter(m => pos.make(m) && (pos.unmake(m), true));
  if (!legal.length) return null;
  const search = new Search(pos, keys, Date.now() + s.ms, s.quiesce);
  // ordre aléatoire au départ : deux coups de même valeur ne sont pas toujours départagés pareil
  let order = legal.map(m => [m, rng()] as const).sort((a, c) => a[1] - c[1]).map(([m]) => m);
  let scores = new Map(order.map(m => [m, 0]));
  for (let depth = 1; depth <= s.depth; depth++) {
    const found = search.root(order, depth, s.margin);
    if (!found) break;
    scores = found;
    order = [...order].sort((a, c) => found.get(c)! - found.get(a)!);
    if (found.get(order[0])! >= MATE - 100) break;
  }
  const best = Math.max(...scores.values());
  const close = order.filter(m => scores.get(m)! >= best - s.margin);
  const m = close[Math.floor(rng() * close.length)];
  return { from: square(mFrom(m)), to: square(mTo(m)), promotion: mPromo(m) ? " pnbrq"[mPromo(m)] : undefined };
}

/** Réglages des trois niveaux du robot : facile ≈ 400 Elo, normal ≈ 1200, difficile ≈ 1600. */
export function levelSettings(level: number, rng = Math.random): Settings | null {
  if (level <= 0) {
    // joue souvent n'importe quoi, prend ce qui se présente sans voir la reprise
    if (rng() < .4) return null;
    return { depth: 1, ms: 300, quiesce: false, margin: 180 };
  }
  if (level === 1) {
    // ne laisse plus de pièce en prise, mais ne voit pas les doubles attaques ; quelques imprécisions
    return { depth: 2, ms: 800, quiesce: true, margin: rng() < .15 ? 220 : 40 };
  }
  return { depth: 4, ms: 1500, quiesce: true, margin: 12 };
}
