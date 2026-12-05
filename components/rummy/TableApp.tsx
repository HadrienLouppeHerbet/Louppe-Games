"use client";
/**
 * Rami : écran du joueur pendant une manche (pioche / défausse), plein téléphone et sans défilement.
 * En haut, la montagne : les joueurs grimpent le sentier, le moins de points au sommet.
 * En bas, dans le pré : pioche et défausse, la main rangée en combinaisons (bacs de couleur),
 * la jauge des points que l'on prendrait si quelqu'un finissait maintenant, et les boutons du tour en bas (sur le pré).
 */
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Modal } from "@/components/common";
import AvatarView from "@/components/AvatarView";
import { nameOf, rankOf, RummyRules } from "@/components/rummy/Cards";
import { card, isLinedUp, isWild, lineBlocks, penalty, roundName, SUITS, type RoomView } from "@/lib/rummy/logic";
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

/**
 * Ce que le joueur a lui-même rangé : les combinaisons qu'il a formées en mettant des cartes côte à côte
 * (rien n'est calculé à sa place) et les points des cartes restées seules.
 */
function arranged(order: number[], wild: number) {
  const blocks = lineBlocks(order, wild);
  const blockOf = new Map<number, number>();
  blocks.forEach(([s, e], b) => { for (let i = s; i < e; i++) blockOf.set(i, b); });
  const pen = order.reduce((sum, id, i) => (blockOf.has(i) ? sum : sum + penalty(id, wild)), 0);
  return { blocks, blockOf, pen };
}

/* ------------------------------- tri à la main ------------------------------- */

type SortMode = "rank" | "suit";
const SORT_KEY = "rm-sort";

function sortCards(ids: number[], by: "suit" | "rank") {
  return [...ids].sort((a, b) => {
    const A = card(a), B = card(b);
    if (A.joker !== B.joker) return A.joker ? 1 : -1;
    return by === "suit" ? A.suit - B.suit || A.rank - B.rank : A.rank - B.rank || A.suit - B.suit;
  });
}

/**
 * Cartes en rangées régulières : 1 à 3 rangées, la plus grande carte possible.
 * `framed` : des combinaisons sont encadrées (bandeau du nom + bordure à prévoir dans chaque rangée).
 */
function freeLayout(n: number, W: number, H: number, framed = false) {
  let best = { cw: 0, perRow: n || 1 };
  if (!n || W <= 0 || H <= 0) return best;
  const extraH = framed ? HEAD + 2 * (PAD + BORDER) : 0;
  const extraW = framed ? 4 * (PAD + BORDER) : 0;
  // une seule rangée jusqu'à 6 cartes ; 3 rangées seulement pour une grosse main
  const maxRows = n <= 6 ? 1 : n <= 10 ? 2 : 3;
  for (let r = 1; r <= maxRows; r++) {
    const perRow = Math.ceil(n / r);
    const cw = Math.floor(Math.min(MAX_CW, (W - extraW - (perRow - 1) * 4) / perRow, (H - (r - 1) * GAP - r * extraH) / r / 1.4));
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

/** La main rangée sans une carte (celle qu'on va défausser). */
const minus = (order: number[], id: number) => order.filter((x) => x !== id);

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

function Mountain({ room, turnRef, children }: { room: RoomView; turnRef: RefObject<HTMLDivElement | null>; children?: React.ReactNode }) {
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
      {/* à qui de jouer (remplace l'ancienne phrase sur le sommet) */}
      <span className={`rm-hint ${room.current === room.me?.id ? "mine" : ""}`}>
        {room.current === room.me?.id ? t("À toi !", "Your turn!") : t(`${nameOf(room, room.current).split(" ")[0]} joue`, `${nameOf(room, room.current).split(" ")[0]} is playing`)}
        {room.outPlayer && <> · {t("dernier tour", "last turn")}</>}
      </span>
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
            {/* plus de nom ni de score sous les grimpeurs (on les voit au récap de la manche) ; la couronne reste pour celui qui est sorti */}
            {room.outPlayer === p.id && <span className="rm-crown" aria-label={t("Sorti", "Out")}>👑</span>}
          </div>
        );
      })}
      <span className="rm-flowers" aria-hidden />
      {/* en bas à gauche de la montagne : joker de la manche et tri de la main */}
      {children && <div className="rm-mtools">{children}</div>}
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
  useEffect(() => { if (selected !== null && !me.hand.includes(selected)) setSelected(null); }, [handKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!canDiscard && selected !== null) setSelected(null);

  // la main est rangée par le joueur : tri par valeur / par famille, puis glisser-déposer
  const [mode, setMode] = useState<SortMode>("suit");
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
    return [...kept, ...sortCards(me.hand.filter((id) => !keptSet.has(id)), mode)];
  }, [handKey, order, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  function sortBy(m: SortMode) {
    setMode(m);
    setOrder(sortCards(me.hand, m));
    try {
      localStorage.setItem(SORT_KEY, m);
    } catch {}
  }

  // combinaisons repérées dans l'ordre choisi par le joueur (rien n'est rangé à sa place)
  const mine = useMemo(() => arranged(freeHand, wild), [freeHand, wild]);
  const pen = mine.pen;
  const after = canDiscard && selected !== null ? arranged(minus(freeHand, selected), wild).pen : null;
  const canGoOut = canDiscard && selected !== null && !room.outPlayer && isLinedUp(minus(freeHand, selected), wild);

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
    run({ action: "discard", card: selected, goOut: true, order: minus(freeHand, selected) });
  }

  const deckRef = useRef<HTMLDivElement>(null);
  const pileRef = useRef<HTMLDivElement>(null);
  const turnRef = useRef<HTMLDivElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  useCardFlights(room, me.hand, { deck: deckRef, pile: pileRef, turn: turnRef, hand: handRef });
  const box = useSize(handRef);
  const { dragId, bind } = useReorder(freeHand, setOrder);
  const framed = mine.blocks.length > 0;
  const free = useMemo(() => freeLayout(freeHand.length, box.w, box.h, framed), [freeHand.length, box.w, box.h, framed]);

  // chaque rangée découpée en morceaux : une combinaison formée par le joueur (encadrée) ou des cartes seules
  const rows = useMemo(() => {
    const out: { cards: number[]; block: number | null; first: boolean }[][] = [];
    for (let s = 0; s < freeHand.length; s += free.perRow) {
      const row: { cards: number[]; block: number | null; first: boolean }[] = [];
      for (let i = s; i < Math.min(s + free.perRow, freeHand.length); i++) {
        const b = mine.blockOf.get(i) ?? null;
        const last = row[row.length - 1];
        if (last && last.block === b) last.cards.push(freeHand[i]);
        else row.push({ cards: [freeHand[i]], block: b, first: b !== null && mine.blocks[b][0] === i });
      }
      out.push(row);
    }
    return out;
  }, [freeHand, free.perRow, mine]);

  // largeur réelle de chaque rangée (cadres des combinaisons, espaces) : si ça déborde, les cartes rapetissent
  const cw = useMemo(() => {
    if (!box.w) return free.cw;
    let c = free.cw;
    for (const row of rows) {
      const n = row.reduce((s, p) => s + p.cards.length, 0);
      if (!n) continue;
      let fixed = (row.length - 1) * 4; // espace entre les morceaux de la rangée
      for (const p of row) fixed += (p.cards.length - 1) * (p.block === null ? 4 : 3) + (p.block === null ? 0 : 2 * (4 + BORDER));
      c = Math.min(c, (box.w - 6 - fixed) / n);
    }
    return Math.max(16, Math.floor(c));
  }, [rows, free.cw, box.w]);

  const wildName = lang === "fr" ? (wild === 11 ? "Valet" : wild === 12 ? "Dame" : wild === 13 ? "Roi" : String(wild)) : wild === 11 ? "Jack" : wild === 12 ? "Queen" : wild === 13 ? "King" : String(wild);
  const selName = selected === null ? "" : (() => { const c = card(selected); return c.joker ? "joker" : `${rankOf(c.rank, lang)} ${SUITS[c.suit].symbol}`; })();

  // jauge : échelle de 30 pts, agrandie si la main coûte plus
  const max = Math.max(30, Math.ceil(pen / 10) * 10);
  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  const second = after;

  return (
    <div className="rm-app">
      <header className="rm-top">
        <Link href="/rummy" className="rm-back" aria-label={t("Retour aux tables", "Back to tables")}>‹</Link>
        <h1>{roundName(room.round, lang)}</h1>
        <button className="rm-pill" onClick={() => setModal("scores")} title={t("Voir les scores", "See the scores")}>{room.round}/{room.rounds}</button>
        <button className="rm-round" onClick={() => setModal("rules")} aria-label={t("Règles", "Rules")}>?</button>
      </header>

      <Mountain room={room} turnRef={turnRef}>
        <span className="rm-wild">★ {wildName} = joker</span>
        <div className="rm-sort" role="group" aria-label={t("Trier ma main", "Sort my hand")}>
          {([["rank", t("Valeur", "Value"), t("Trier par valeur", "Sort by value")], ["suit", t("Famille", "Suit"), t("Trier par famille", "Sort by suit")]] as [SortMode, string, string][]).map(([m, label, full]) => (
            <button key={m} type="button" onClick={() => sortBy(m)} title={full} aria-label={full}>{label}</button>
          ))}
        </div>
      </Mountain>

      <main className="rm-meadow">
        {err && <div className="rm-err rm-err-float" onClick={() => setErr(null)}>{err}</div>}
        <div className="rm-play">
          <div className="rm-piles">
          {/* à gauche de la pioche : Finir (grisé tant qu'on ne peut pas sortir) */}
          <button
            type="button"
            className={`rm-side ${canGoOut ? "ready" : ""}`}
            disabled={!canGoOut || busy}
            onClick={goOut}
            title={t("Défausser la carte choisie et sortir : range d'abord toutes les autres en combinaisons côte à côte", "Discard the chosen card and go out: first line up all the others in combinations")}
          >
            <span className="rm-side-ic" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" /></svg>
            </span>
            {t("Finir", "Go out")}
          </button>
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
          {/* à droite de la défausse : fin de tour = défausser la carte choisie */}
          <button
            type="button"
            className="rm-side end"
            disabled={!canDiscard || selected === null || busy}
            onClick={() => run({ action: "discard", card: selected })}
            title={selected === null ? t("Choisis une carte de ta main à défausser", "Pick a card from your hand to discard") : `${t("Défausser le", "Discard the")} ${selName} ${t("et finir ton tour", "and end your turn")}`}
          >
            <span className="rm-side-ic" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M5 12h11" /><path d="M12 7l5 5-5 5" /><path d="M20 4v16" /></svg>
            </span>
            {t("Fin de tour", "End turn")}
          </button>
          </div>
        </div>

        <div className="rm-hand" ref={handRef}>
          {rows.map((row, ri) => (
            <div key={ri} className="rm-row rm-free">
              {row.map((part, pi) => {
                const cards = part.cards.map((id) => (
                  <span key={id} className={`rm-slot ${dragId === id ? "dragging" : ""}`} {...bind(id)}>
                    <RmCard
                      id={id}
                      wild={wild}
                      cw={cw}
                      selected={selected === id}
                      onClick={canDiscard && !busy ? () => setSelected(selected === id ? null : id) : undefined}
                    />
                  </span>
                ));
                if (part.block === null) return <span key={pi} className="rm-loose">{cards}</span>;
                const [s, e] = mine.blocks[part.block];
                return (
                  <div key={pi} className="rm-tray meld" style={{ ["--tc" as string]: TRAY_COLORS[part.block % TRAY_COLORS.length] }}>
                    <div className="rm-tray-h">{part.first ? describe(freeHand.slice(s, e), wild, lang).label : "…"}</div>
                    <div className="rm-tray-c">{cards}</div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* jauge seule (sans texte) : les points des cartes restées seules, et après la défausse choisie */}
        <div
          className="rm-gauge bar-only"
          title={`${t("Cartes seules", "Loose cards")} : ${pen} pts${after !== null ? ` · ${t("après défausse", "after discard")} : ${after} pts` : ""}`}
          aria-label={`${t("Cartes seules", "Loose cards")} : ${pen} pts`}
        >
          <div className="rm-bar">
            <span className="rm-mark now" style={{ left: pct(pen) }}>{pen}</span>
            {second !== null && second !== undefined && <span className={`rm-mark after ${after === null ? "soft" : ""}`} style={{ left: pct(second) }}>{second}</span>}
          </div>
        </div>
      </main>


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
