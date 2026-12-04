"use client";
/**
 * Rami : écran du joueur pendant une manche (pioche / défausse), plein téléphone et sans défilement.
 * En haut, la montagne : les joueurs grimpent le sentier, le moins de points au sommet.
 * En bas, dans le pré : pioche et défausse, la main rangée en combinaisons (bacs de couleur),
 * la jauge des points que l'on prendrait si quelqu'un finissait maintenant, et les boutons sur la planche.
 */
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Modal } from "@/components/common";
import AvatarView from "@/components/AvatarView";
import { nameOf, rankOf, RummyRules } from "@/components/rummy/Cards";
import { bestArrangement, card, isWild, roundName, SUITS, type RoomView } from "@/lib/rummy/logic";
import { useLang } from "@/lib/i18n";
import { useCardFlights } from "@/components/rummy/flights";

type Act = (b: Record<string, unknown>) => Promise<void>;
type Tray = { cards: number[]; label: string; kind: "meld" | "loose"; color: string };

export const TRAY_COLORS = ["#2f6fd6", "#e0a400", "#c2257a", "#13917a", "#7048e8"];
// mise en page des bacs (px)
const GAP = 8, PAD = 5, BORDER = 3, CGAP = 3, HEAD = 20, MAX_CW = 84;

/* ------------------------------- la main ------------------------------- */

/** Range une combinaison pour l'affichage (suite dans l'ordre, jokers dans les trous) et la nomme. */
export function describe(meld: number[], wild: number, lang: "fr" | "en") {
  const nat = meld.filter((id) => !isWild(id, wild)).sort((a, b) => card(a).rank - card(b).rank);
  const wilds = meld.filter((id) => isWild(id, wild));
  const ranks = new Set(nat.map((id) => card(id).rank));
  if (nat.length === 0) return { cards: meld, label: lang === "fr" ? "Combinaison" : "Combination" };
  if (ranks.size === 1) {
    const r = rankOf(card(nat[0]).rank, lang);
    return { cards: [...nat, ...wilds], label: lang === "fr" ? `Groupe de ${r}` : `Set of ${r}` };
  }
  const out: number[] = [];
  const pool = [...wilds];
  nat.forEach((id, i) => {
    if (i > 0) for (let g = card(nat[i - 1]).rank + 1; g < card(id).rank && pool.length; g++) out.push(pool.shift()!);
    out.push(id);
  });
  // jokers restants : au bout, ou devant si la suite arrive au Roi
  const tail = card(nat[nat.length - 1]).rank + pool.length <= 13;
  const cards = tail ? [...out, ...pool] : [...pool, ...out];
  return { cards, label: `${lang === "fr" ? "Suite" : "Run"} ${SUITS[card(nat[0]).suit].symbol}` };
}

function traysFor(hand: number[], wild: number, lang: "fr" | "en"): { trays: Tray[]; pen: number } {
  const a = bestArrangement(hand, wild);
  const trays: Tray[] = a.melds.map((m, i) => ({ ...describe(m, wild, lang), kind: "meld", color: TRAY_COLORS[i % TRAY_COLORS.length] }));
  if (a.leftover.length) {
    const loose = [...a.leftover].sort((x, y) => card(x).rank - card(y).rank || card(x).suit - card(y).suit);
    trays.push({ cards: loose, label: `${a.penalty}`, kind: "loose", color: "#e8740c" });
  }
  return { trays, pen: a.penalty };
}

/* ------------------------------- tri à la main ------------------------------- */

type SortMode = "auto" | "rank" | "suit";
const SORT_KEY = "rm-sort";

function sortCards(ids: number[], by: "suit" | "rank") {
  return [...ids].sort((a, b) => {
    const A = card(a), B = card(b);
    if (A.joker !== B.joker) return A.joker ? 1 : -1;
    return by === "suit" ? A.suit - B.suit || A.rank - B.rank : A.rank - B.rank || A.suit - B.suit;
  });
}

/** Cartes en rangées régulières (mode trié) : 1 à 3 rangées, la plus grande carte possible. */
function freeLayout(n: number, W: number, H: number) {
  let best = { cw: 0, perRow: n || 1 };
  if (!n || W <= 0 || H <= 0) return best;
  for (let r = 1; r <= 3; r++) {
    const perRow = Math.ceil(n / r);
    const cw = Math.floor(Math.min(MAX_CW, (W - (perRow - 1) * 4) / perRow, (H - (r - 1) * GAP) / r / 1.4));
    if (cw > best.cw) best = { cw, perRow };
  }
  return best;
}

/**
 * Glisser-déposer des cartes de la main. Souris : on glisse directement ;
 * tactile : appui long puis on glisse. Un simple clic ou toucher reste une sélection.
 */
function useReorder(hand: number[], setOrder: (o: number[]) => void) {
  const [dragId, setDragId] = useState<number | null>(null);
  const handRef = useRef(hand);
  handRef.current = hand;
  const drag = useRef<{ id: number; x: number; y: number; active: boolean; timer: ReturnType<typeof setTimeout> | null } | null>(null);
  const justDragged = useRef(false);

  useEffect(() => {
    const stop = () => {
      const d = drag.current;
      if (!d) return;
      if (d.timer) clearTimeout(d.timer);
      if (d.active) {
        // le clic qui suit tout de suite le relâchement est ignoré, pas les suivants
        justDragged.current = true;
        setTimeout(() => (justDragged.current = false), 0);
      }
      drag.current = null;
      setDragId(null);
    };
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      if (!d.active) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
        // tactile : bouger avant la fin de l'appui long annule le glisser
        if (e.pointerType === "touch") return stop();
        d.active = true;
        setDragId(d.id);
      }
      const el = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-slot]");
      if (!el) return;
      const target = Number(el.dataset.slot);
      const cur = [...handRef.current];
      const from = cur.indexOf(d.id), to = cur.indexOf(target);
      if (from < 0 || to < 0 || from === to) return;
      cur.splice(from, 1);
      cur.splice(to, 0, d.id);
      setOrder(cur);
    };
    const touchMove = (e: TouchEvent) => drag.current?.active && e.cancelable && e.preventDefault();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("touchmove", touchMove, { passive: false });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("touchmove", touchMove);
    };
  }, [setOrder]);

  const bind = (id: number) => ({
    "data-slot": id,
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      const d = { id, x: e.clientX, y: e.clientY, active: false, timer: null as ReturnType<typeof setTimeout> | null };
      if (e.pointerType === "touch")
        d.timer = setTimeout(() => {
          if (drag.current !== d) return;
          d.active = true;
          setDragId(id);
          navigator.vibrate?.(20);
        }, 280);
      drag.current = d;
      justDragged.current = false;
    },
    // après un glissement, le « clic » de fin ne sélectionne pas la carte
    onClickCapture: (e: React.MouseEvent) => {
      if (justDragged.current) {
        e.stopPropagation();
        e.preventDefault();
        justDragged.current = false;
      }
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  return { dragId, bind };
}

/** Pénalité restante après avoir retiré une carte. */
const without = (hand: number[], id: number, wild: number) => {
  const rest = [...hand];
  rest.splice(rest.indexOf(id), 1);
  return bestArrangement(rest, wild).penalty;
};

/**
 * Taille des cartes : on essaie 1 à 3 rangées de bacs et on garde la plus grande carte possible.
 * Si la largeur manque, les cartes d'un bac se chevauchent (le coin reste lisible) jusqu'à 60 %.
 */
function layout(trays: Tray[], W: number, H: number) {
  let best = { cw: 0, rows: [] as { trays: Tray[]; v: number }[] };
  if (!trays.length || W <= 0 || H <= 0) return best;
  const total = trays.reduce((s, t) => s + t.cards.length, 0);
  for (let r = 1; r <= Math.min(3, trays.length); r++) {
    const rows: Tray[][] = [[]];
    let acc = 0;
    for (const t of trays) {
      const cur = rows[rows.length - 1];
      if (cur.length && rows.length < r && acc + t.cards.length / 2 > (total / r) * rows.length) rows.push([]);
      rows[rows.length - 1].push(t);
      acc += t.cards.length;
    }
    const hCw = Math.min(MAX_CW, (H - (rows.length - 1) * GAP - rows.length * (HEAD + 2 * PAD + 2 * BORDER + 4)) / rows.length / 1.4);
    // largeur de carte permise par chaque rangée, sans puis avec chevauchement
    const avail = rows.map((row) => W - (row.length - 1) * GAP - row.length * 2 * (PAD + BORDER));
    const fit = rows.map((row, i) => {
      const n = row.reduce((s, t) => s + t.cards.length, 0), k = row.length;
      const flat = (avail[i] - (n - k) * CGAP) / n;
      if (flat >= hCw) return hCw;
      return Math.min(hCw, avail[i] / (k + (n - k) * 0.6));
    });
    const cw = Math.floor(Math.min(hCw, ...fit));
    if (cw > best.cw) {
      best = {
        cw,
        rows: rows.map((row, i) => {
          const n = row.reduce((s, t) => s + t.cards.length, 0), k = row.length;
          const flat = (avail[i] - (n - k) * CGAP) / n;
          return { trays: row, v: flat >= cw || n === k ? 1 : Math.min(0.97, Math.max(0.6, (avail[i] / cw - k) / (n - k))) };
        }),
      };
    }
  }
  return best;
}

export function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/* ------------------------------- cartes ------------------------------- */

export function RmCard({ id, wild, cw, selected, onClick, style }: { id: number; wild: number; cw: number; selected?: boolean; onClick?: () => void; style?: React.CSSProperties }) {
  const { lang, t } = useLang();
  const c = card(id);
  const w = isWild(id, wild);
  const sym = c.joker ? "🃏" : SUITS[c.suit].symbol;
  const title = c.joker ? "Joker" : `${rankOf(c.rank, lang)} ${t("de", "of")} ${lang === "fr" ? SUITS[c.suit].name : SUITS[c.suit].en}${w ? t(" (joker de la manche)", " (wild this round)") : ""}`;
  return (
    <button
      type="button"
      className={`rm-card ${c.joker ? "jk" : `s${c.suit}`} ${w ? "wild" : ""} ${selected ? "sel" : ""}`}
      style={{ ["--cw" as string]: `${cw}px`, ...style }}
      onClick={onClick}
      disabled={!onClick}
      title={title}
      aria-pressed={selected}
      data-card={id}
    >
      <span className="rk">{c.joker ? "★" : rankOf(c.rank, lang)}</span>
      <span className="st">{sym}</span>
    </button>
  );
}

/* ------------------------------ montagne ------------------------------ */

/* Décor : public/rummy/decor-montagne.webp (560 × 1080, portrait). On en montre la bande du sommet et des lacets. */
const DECOR = { w: 560, h: 1080, summit: 262 };
/** Sentier du décor, du pied (0 pt) au sommet (SUMMIT pts et plus), en pixels de l'image. */
const TRAIL: [number, number][] = [[505, 470], [470, 450], [400, 437], [330, 425], [262, 412], [228, 400], [245, 380], [300, 362], [372, 345], [392, 330], [362, 305], [338, 285], [323, 263]];
export const SUMMIT = 200;
const SPREAD = 64; // px entre deux grimpeurs côte à côte

/** Point du sentier à la fraction t (0 = pied, 1 = sommet), en pixels de l'image. */
function along(t: number): [number, number] {
  const seg = TRAIL.slice(1).map((p, i) => Math.hypot(p[0] - TRAIL[i][0], p[1] - TRAIL[i][1]));
  let d = Math.max(0, Math.min(1, t)) * seg.reduce((x, y) => x + y, 0);
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) {
      const k = Math.min(1, d / seg[i]);
      return [TRAIL[i][0] + (TRAIL[i + 1][0] - TRAIL[i][0]) * k, TRAIL[i][1] + (TRAIL[i + 1][1] - TRAIL[i][1]) * k];
    }
    d -= seg[i];
  }
  return TRAIL[TRAIL.length - 1];
}

/** Cadrage du décor dans une zone W × H : largeur pleine, sommet à 58 px du haut. */
function framing(W: number, H: number) {
  const s = W / DECOR.w;
  const off = Math.max(0, Math.min(DECOR.summit * s - 58, DECOR.h * s - H));
  return { s, off, at: ([x, y]: [number, number]): [number, number] => [x * s, y * s - off] };
}

/**
 * Position de chaque joueur, en pixels de la zone : on grimpe avec ses points
 * (50 pts = 25 % du sentier, 200 pts et plus = sommet). Les joueurs au même endroit se rangent côte à côte.
 */
export function climbSpots(totals: number[], W: number, H: number): [number, number][] {
  const f = framing(W, H);
  const spots = totals.map((v) => f.at(along(v / SUMMIT)));
  const groups: number[][] = [];
  totals.map((v, i) => ({ v, i })).sort((p, q) => p.v - q.v).forEach(({ v, i }) => {
    const g = groups[groups.length - 1];
    if (g && Math.abs(totals[g[0]] - v) <= 6) g.push(i);
    else groups.push([i]);
  });
  for (const g of groups) {
    const [x, y] = spots[g[0]];
    const left = Math.min(Math.max(x - ((g.length - 1) * SPREAD) / 2, 36), W - 36 - (g.length - 1) * SPREAD);
    g.forEach((i, k) => (spots[i] = [g.length > 1 ? left + k * SPREAD : x, Math.min(y, H - 14)]));
  }
  return spots;
}

export const CLIMB_COLORS = ["#e4572e", "#0ca678", "#4c6ef5", "#c2850a", "#d6336c", "#1098ad", "#7048e8"];

function Mountain({ room, turnRef }: { room: RoomView; turnRef: RefObject<HTMLDivElement | null> }) {
  const { t } = useLang();
  const ref = useRef<HTMLElement>(null);
  const { w, h } = useSize(ref);
  const ranked = [...room.players].sort((a, b) => a.total - b.total || room.order.indexOf(a.id) - room.order.indexOf(b.id));
  const spots = climbSpots(ranked.map((p) => p.total), w, h);
  const f = framing(w, h);
  const [fx, fy] = f.at(TRAIL[TRAIL.length - 1]);
  return (
    <section className="rm-mountain" ref={ref} aria-label={t("Classement", "Ranking")}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="rm-decor" src="/rummy/decor-montagne.webp" alt="" style={{ width: w || "100%", top: -f.off }} />
      <span className="rm-hint">⛰ {t(`Chaque point fait grimper · sommet à ${SUMMIT} pts`, `Every point climbs · summit at ${SUMMIT} pts`)}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {w > 0 && <img className="rm-flag" src="/rummy/drapeau-sommet.webp" alt="" style={{ left: fx + 6, top: fy }} />}
      {w > 0 && ranked.map((p, i) => {
        const [x, y] = spots[i];
        const me = p.id === room.me?.id;
        const turn = p.id === room.current;
        return (
          <div
            key={p.id}
            ref={turn ? turnRef : undefined}
            className={`rm-climber ${me ? "me" : ""} ${turn ? "turn" : ""}`}
            style={{ left: x, top: y, ["--pc" as string]: CLIMB_COLORS[room.order.indexOf(p.id) % CLIMB_COLORS.length] }}
          >
            <span className="rm-head">
              {p.look ? (
                <AvatarView avatar={p.look} size="100%" crop="tete" />
              ) : p.bot ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src="/rummy/grimpeur-robot.webp" alt="" />
              ) : (
                <span className="rm-initial">{p.name.charAt(0).toUpperCase()}</span>
              )}
            </span>
            <span className="rm-tag">
              {room.outPlayer === p.id && "👑 "}
              {me ? t("Toi", "You") : p.name.split(" ")[0]} · {p.total}
            </span>
          </div>
        );
      })}
      <span className="rm-flowers" aria-hidden />
    </section>
  );
}

/* ------------------------------ l'écran ------------------------------ */

export function RummyTableApp({ room, act }: { room: RoomView; act: Act }) {
  const { t, lang } = useLang();
  const me = room.me!;
  const wild = room.wildRank;
  const myTurn = room.current === me.id;
  const canDraw = myTurn && room.phase === "draw";
  const canDiscard = myTurn && room.phase === "discard";
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [modal, setModal] = useState<"rules" | "scores" | null>(null);

  const handKey = me.hand.join(",");
  const { trays, pen } = useMemo(() => traysFor(me.hand, wild, lang), [handKey, wild, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (selected !== null && !me.hand.includes(selected)) setSelected(null); }, [handKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!canDiscard && selected !== null) setSelected(null);

  // ce qu'on prendrait après la défausse choisie / au mieux / en prenant la carte de la défausse
  const after = canDiscard && selected !== null ? without(me.hand, selected, wild) : null;
  const bestAfter = useMemo(() => (canDiscard ? Math.min(...me.hand.map((id) => without(me.hand, id, wild))) : null), [canDiscard, handKey, wild]); // eslint-disable-line react-hooks/exhaustive-deps
  const withTop = useMemo(() => {
    if (!canDraw || room.discardTop === null) return null;
    const h = [...me.hand, room.discardTop];
    return Math.min(...me.hand.map((id) => without(h, id, wild)));
  }, [canDraw, handKey, room.discardTop, wild]); // eslint-disable-line react-hooks/exhaustive-deps
  const canGoOut = canDiscard && after === 0 && !room.outPlayer;

  async function run(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await act(body);
      setSelected(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function goOut() {
    if (selected === null) return;
    const rest = [...me.hand];
    rest.splice(rest.indexOf(selected), 1);
    run({ action: "discard", card: selected, goOut: true, order: bestArrangement(rest, wild).melds.flat() });
  }

  const deckRef = useRef<HTMLDivElement>(null);
  const pileRef = useRef<HTMLDivElement>(null);
  const turnRef = useRef<HTMLDivElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  useCardFlights(room, me.hand, { deck: deckRef, pile: pileRef, turn: turnRef, hand: handRef });
  const box = useSize(handRef);
  const lay = useMemo(() => layout(trays, box.w, box.h), [trays, box.w, box.h]);

  // tri : rangement automatique en combinaisons, ou main triée (valeur / famille) que l'on peut réordonner à la main
  const [mode, setMode] = useState<SortMode>("auto");
  useEffect(() => {
    try {
      const m = localStorage.getItem(SORT_KEY);
      if (m === "rank" || m === "suit") setMode(m);
    } catch {}
  }, []);
  const [order, setOrder] = useState<number[]>([]);
  const freeHand = useMemo(() => {
    const inHand = new Set(me.hand);
    const kept = order.filter((id) => inHand.has(id));
    const keptSet = new Set(kept);
    // les nouvelles cartes (pioche, nouvelle manche) arrivent à droite, triées
    return [...kept, ...sortCards(me.hand.filter((id) => !keptSet.has(id)), mode === "rank" ? "rank" : "suit")];
  }, [handKey, order, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const { dragId, bind } = useReorder(freeHand, setOrder);
  const free = useMemo(() => freeLayout(freeHand.length, box.w, box.h), [freeHand.length, box.w, box.h]);
  function pickMode(m: SortMode) {
    setMode(m);
    if (m !== "auto") setOrder(sortCards(me.hand, m));
    try {
      localStorage.setItem(SORT_KEY, m);
    } catch {}
  }

  const wildName = lang === "fr" ? (wild === 11 ? "Valet" : wild === 12 ? "Dame" : wild === 13 ? "Roi" : String(wild)) : wild === 11 ? "Jack" : wild === 12 ? "Queen" : wild === 13 ? "King" : String(wild);
  const topName = room.discardTop === null ? "" : (() => { const c = card(room.discardTop); return c.joker ? "joker" : `${rankOf(c.rank, lang)} ${SUITS[c.suit].symbol}`; })();
  const selName = selected === null ? "" : (() => { const c = card(selected); return c.joker ? "joker" : `${rankOf(c.rank, lang)} ${SUITS[c.suit].symbol}`; })();
  const lastTurn = !!room.outPlayer && room.outPlayer !== me.id;
  const prompt = canDraw
    ? t("À toi : pioche ou prends la défausse", "Your turn: draw or take the discard")
    : canDiscard
      ? t("À toi : défausse une carte", "Your turn: discard a card")
      : room.outPlayer === me.id
        ? t("Tu es sorti·e ! Les autres jouent leur dernier tour.", "You went out! The others play one last turn.")
        : `${t("Au tour de", "Turn of")} ${nameOf(room, room.current)}…`;

  // jauge : échelle de 30 pts, agrandie si la main coûte plus
  const max = Math.max(30, Math.ceil(Math.max(pen, withTop ?? 0) / 10) * 10);
  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  const second = after ?? withTop ?? bestAfter;

  return (
    <div className="rm-app">
      <header className="rm-top">
        <Link href="/rummy" className="rm-back" aria-label={t("Retour aux tables", "Back to tables")}>‹</Link>
        <h1>{roundName(room.round, lang)}</h1>
        <button className="rm-pill" onClick={() => setModal("scores")} title={t("Voir les scores", "See the scores")}>{room.round}/{room.rounds}</button>
        <button className="rm-round" onClick={() => setModal("rules")} aria-label={t("Règles", "Rules")}>?</button>
      </header>

      <Mountain room={room} turnRef={turnRef} />

      <main className="rm-meadow">
        <div className="rm-play">
          <div className="rm-piles">
          <div ref={deckRef} className="rm-deckwrap">
            <button className="rm-deck" disabled={!canDraw || busy} onClick={() => run({ action: "draw", from: "deck" })} title={t("Pioche", "Deck")}>
                            <span className="rm-count">{room.deckCount}</span>
            </button>
          </div>
          <div ref={pileRef} className="rm-pile">
            {room.discardTop !== null ? (
              <RmCard key={room.discardTop} id={room.discardTop} wild={wild} cw={54} onClick={canDraw && !busy ? () => run({ action: "draw", from: "discard" }) : undefined} />
            ) : (
              <span className="rm-empty" />
            )}
          </div>
          </div>
          <div className="rm-say">
            <div className={`rm-bubble ${myTurn ? "go" : ""}`}>
              {lastTurn && <b className="rm-last">👑 {nameOf(room, room.outPlayer)} {t("est sorti·e : dernier tour !", "went out: last turn!")}</b>}
              {prompt}
            </div>
            <span className="rm-wild">★ {wildName} = joker</span>
          </div>
        </div>

        <div className="rm-sort" role="group" aria-label={t("Ranger ma main", "Arrange my hand")}>
          {([["auto", t("Combinaisons", "Combinations")], ["rank", t("Par valeur", "By value")], ["suit", t("Par famille", "By suit")]] as [SortMode, string][]).map(([m, label]) => (
            <button key={m} type="button" className={mode === m ? "on" : ""} aria-pressed={mode === m} onClick={() => pickMode(m)}>{label}</button>
          ))}
        </div>

        <div className="rm-hand" ref={handRef}>
          {mode !== "auto" && Array.from({ length: Math.ceil(freeHand.length / free.perRow) }, (_, ri) => (
            <div key={ri} className="rm-row rm-free">
              {freeHand.slice(ri * free.perRow, (ri + 1) * free.perRow).map((id) => (
                <span key={id} className={`rm-slot ${dragId === id ? "dragging" : ""}`} {...bind(id)}>
                  <RmCard
                    id={id}
                    wild={wild}
                    cw={free.cw}
                    selected={selected === id}
                    onClick={canDiscard && !busy ? () => setSelected(selected === id ? null : id) : undefined}
                  />
                </span>
              ))}
            </div>
          ))}
          {mode === "auto" && lay.rows.map((row, ri) => (
            <div key={ri} className="rm-row">
              {row.trays.map((tr, ti) => {
                const w = tr.cards.length * lay.cw - (tr.cards.length - 1) * (row.v < 1 ? lay.cw * (1 - row.v) : -CGAP);
                const label = tr.kind === "loose" ? (w >= 150 ? t(`Cartes seules : ${tr.label} pts`, `Loose cards: ${tr.label} pts`) : t(`Seules : ${tr.label} pts`, `Loose: ${tr.label} pts`)) : tr.label;
                return (
                  <div key={ti} className={`rm-tray ${tr.kind}`} style={{ ["--tc" as string]: tr.color }}>
                    <div className="rm-tray-h" style={{ maxWidth: Math.max(w, 60) }}>{label}</div>
                    <div className="rm-tray-c">
                      {tr.cards.map((id, k) => (
                        <RmCard
                          key={id}
                          id={id}
                          wild={wild}
                          cw={lay.cw}
                          selected={selected === id}
                          onClick={canDiscard && !busy ? () => setSelected(selected === id ? null : id) : undefined}
                          style={k ? { marginLeft: row.v < 1 ? -lay.cw * (1 - row.v) : CGAP } : undefined}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className="rm-gauge">
          <div className="rm-gauge-t">{room.outPlayer ? t("Fin de la manche : tu prendras", "End of the round: you will take") : t("Si quelqu'un finit maintenant, tu prends :", "If someone goes out now, you take:")}</div>
          <div className="rm-gauge-v">
            <span className="now">{t("Main actuelle", "Current hand")} <b>{pen} pts</b></span>
            {after !== null && <span className="after">{t("Après défausse du", "After discarding")} {selName} : <b>{after} pts</b></span>}
            {after === null && canDiscard && bestAfter !== null && <span className="after soft">{t("Touche une carte · au mieux", "Tap a card · at best")} <b>{bestAfter} pts</b></span>}
            {withTop !== null && <span className="after soft">{t("En prenant le", "Taking the")} {topName} : <b>{withTop} pts</b></span>}
          </div>
          <div className="rm-bar">
            <span className="rm-mark now" style={{ left: pct(pen) }} />
            {second !== null && second !== undefined && <span className={`rm-mark after ${after === null ? "soft" : ""}`} style={{ left: pct(second) }} />}
          </div>
          <div className="rm-scale"><span>0</span><span>{max / 2}</span><span>{max} pts</span></div>
        </div>
      </main>

      <footer className="rm-plank">
        {err && <div className="rm-err" onClick={() => setErr(null)}>{err}</div>}
        {canDiscard ? (
          <>
            <button className={`rm-btn light ${canGoOut ? "ready" : ""}`} disabled={!canGoOut || busy} onClick={goOut} title={t("Défausser cette carte et sortir : toutes les autres sont en combinaisons", "Discard this card and go out: all the others are in combinations")}>
              👑 {t("Finir", "Go out")}
            </button>
            <button className="rm-btn go" disabled={selected === null || busy} onClick={() => run({ action: "discard", card: selected })}>
              {selected === null ? t("Choisis une carte", "Pick a card") : `${t("Défausser", "Discard")} ${selName}`}
            </button>
          </>
        ) : canDraw ? (
          <>
            <button className="rm-btn light" disabled={busy || room.discardTop === null} onClick={() => run({ action: "draw", from: "discard" })}>{t("Prendre le", "Take the")} {topName}</button>
            <button className="rm-btn go" disabled={busy} onClick={() => run({ action: "draw", from: "deck" })}>{t("Piocher", "Draw")}</button>
          </>
        ) : (
          <div className="rm-wait">{prompt}</div>
        )}
      </footer>

      {modal === "rules" && <Modal title={`📜 ${t("Règles du jeu", "Game rules")}`} onClose={() => setModal(null)}><div className="rules"><RummyRules /></div></Modal>}
      {modal === "scores" && (
        <Modal title="📊 Scores" onClose={() => setModal(null)}>
          <ol className="rm-scores">
            {[...room.players].sort((a, b) => a.total - b.total).map((p) => (
              <li key={p.id} className={p.id === me.id ? "me" : ""}><span>{p.name}</span><span>{p.scores.join(" · ") || "—"}</span><b>{p.total} pts</b></li>
            ))}
          </ol>
        </Modal>
      )}
    </div>
  );
}
