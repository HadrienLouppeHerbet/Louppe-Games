"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Countdown, Lobby, Modal, RulesButton, useGameRoom } from "@/components/common";
import { CardBack, nameOf, PlayingCard, rankOf, RummyRules } from "@/components/rummy/Cards";
import StudentBar from "@/components/StudentBar";
import { HostBar } from "@/components/HostRoom";
import { useSession } from "@/lib/client";
import { card, CHAT_MAX, lineBlocks, roundName, roundNameLower, wildRankForRound, type RoomView } from "@/lib/rummy/logic";
import { useLang } from "@/lib/i18n";
import { Who } from "@/components/AvatarView";

export default function RummyGame() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const { t, lang } = useLang();
  const { room, error, act, join, forget } = useGameRoom<RoomView>("rummy", id);
  const notFound = (error as { status?: number } | null)?.status === 404;
  const [scores, setScores] = useState(false);

  return (
    <>
      <StudentBar session={session} back={{ href: "/rummy", label: t("← Tables", "← Tables") }} />
      <main className="container stack" style={{ maxWidth: 1100 }}>
        {notFound && <div className="card center"><h2>{t("Cette table n'existe plus.", "This table doesn't exist anymore.")}</h2><Link className="btn" href="/rummy">{t("Retour", "Back")}</Link></div>}
        {error && !notFound && <div className="error">{t("Problème de connexion", "Connection problem")} : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0, fontSize: "clamp(2rem, 6vw, 3rem)" }}>{room.name}</h1>
              <div className="row">
                {room.phase !== "lobby" && (
                  <span className="badge gold">{roundName(room.round, lang)} · {room.round}/{room.rounds}</span>
                )}
                {room.phase !== "lobby" && <button className="btn ghost small" onClick={() => setScores(true)}>📊 Scores</button>}
                <RulesButton><RummyRules /></RulesButton>
              </div>
            </div>
            <HostBar slug="rummy" room={room} session={session} act={act} minPlayers={2} />
            {scores && <Modal title="📊 Scores" onClose={() => setScores(false)}><ScoreTable room={room} /></Modal>}
            {room.phase === "lobby" ? (
              <Lobby
                players={room.players}
                maxPlayers={room.maxPlayers}
                autoStart={room.autoStart}
                host={(room as { host?: string | null }).host}
                meId={room.me?.id ?? null}
                canJoin={!!session?.student}
                onJoin={join}
                onLeave={async () => { await act({ action: "leave" }); forget(); router.push("/rummy"); }}
                extra={<div className="small muted">{t(`Partie en ${room.rounds} manche${room.rounds > 1 ? "s" : ""}`, `${room.rounds}-round game`)}</div>}
              />
            ) : (
              <Table room={room} act={act} />
            )}
            {room.chat && room.me && <Chat room={room} act={act} />}
          </>
        )}
      </main>
    </>
  );
}

function ScoreTable({ room }: { room: RoomView }) {
  const { t, lang } = useLang();
  const sorted = [...room.players].sort((a, b) => a.total - b.total);
  return (
    <div className="scroll">
      <table className="tally score-table">
        <thead>
          <tr><th style={{ textAlign: "left" }}>{t("Joueur", "Player")}</th>{Array.from({ length: room.rounds }, (_, i) => <th key={i} title={roundName(i + 1, lang)}>{rankOf(wildRankForRound(i + 1), lang)}</th>)}<th>Total</th></tr>
        </thead>
        <tbody>
          {sorted.map((p, i) => (
            <tr key={p.id} className={p.id === room.me?.id ? "me" : ""}>
              <td style={{ whiteSpace: "nowrap" }}>{i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`} <Who p={p} /></td>
              {Array.from({ length: room.rounds }, (_, k) => <td key={k} className="num">{p.scores[k] ?? ""}</td>)}
              <td className="num"><b>{p.total}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Table({ room, act }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void> }) {
  const { t, lang } = useLang();
  const me = room.me;
  const myTurn = !!me && room.current === me.id;
  const [selected, setSelected] = useState<number | null>(null);
  // ordre de la main choisi par l'élève (tri automatique puis glisser-déposer)
  const [order, setOrder] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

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

  const handKey = (me?.hand ?? []).join(",");
  // cartes gardées dans l'ordre choisi ; les nouvelles (pioche, nouvelle manche) arrivent à droite, triées par famille
  const hand = useMemo(() => {
    const ids = me?.hand ?? [];
    const inHand = new Set(ids);
    const kept = order.filter((id) => inHand.has(id));
    const keptSet = new Set(kept);
    return [...kept, ...sortCards(ids.filter((id) => !keptSet.has(id)), "suit")];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handKey, order]);
  const { dragId, bind } = useReorder(hand, setOrder);
  // combinaisons que le joueur a lui-même formées côte à côte : légèrement écartées du reste de la main
  const meldEdge = useMemo(() => {
    const edge = new Map<number, string>();
    for (const [a, b] of lineBlocks(hand, room.wildRank)) {
      edge.set(a, "meld-first");
      edge.set(b - 1, edge.has(b - 1) ? "meld-first meld-last" : "meld-last");
      for (let k = a; k < b; k++) if (!edge.has(k)) edge.set(k, "meld-in");
    }
    return edge;
  }, [hand, room.wildRank]);
  // repères des animations de cartes (pioche, défausse, joueur dont c'est le tour, main)
  const deckRef = useRef<HTMLDivElement>(null);
  const pileRef = useRef<HTMLDivElement>(null);
  const turnRef = useRef<HTMLDivElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  useCardFlights(room, hand, { deck: deckRef, pile: pileRef, turn: turnRef, hand: handRef });
  const canDraw = myTurn && room.phase === "draw";
  const canDiscard = myTurn && room.phase === "discard";
  const lastTurn = !!room.outPlayer && room.outPlayer !== me?.id;

  return (
    <>
      {room.phase === "end" && (
        <div className="card center stack">
          <div style={{ fontSize: "3rem" }}>👑</div>
          <div className="big-result">{room.winners.map((w) => nameOf(room, w)).join(t(" et ", " and "))} {room.winners.length > 1 ? t("gagnent", "win") : t("gagne", "wins")}{t(" !", "!")}</div>
          <ScoreTable room={room} />
          {room.solo && me && (
            <button className="btn" disabled={busy} onClick={() => run({ action: "replay" })}>🔁 {t("Rejouer contre les robots", "Play the robots again")}</button>
          )}
          {err && <div className="error">{err}</div>}
        </div>
      )}

      {room.phase === "roundEnd" && <RoundResults room={room} />}

      {(room.phase === "draw" || room.phase === "discard") && (
        <div className="card stack">
          <div className="center" ref={turnRef}>
            {myTurn ? (
              <b className="gold">{canDraw ? t("🎯 À toi ! Prends une carte (pioche ou défausse).", "🎯 Your turn! Take a card (deck or discard pile).") : t("Choisis une carte à défausser.", "Choose a card to discard.")}</b>
            ) : (
              <>{t("C'est au tour de", "It's the turn of")} <b className="gold">{nameOf(room, room.current)}</b>…</>
            )}
            {room.outPlayer && <div className="notice small" style={{ marginTop: 8 }}>👑 {nameOf(room, room.outPlayer)} {t("est sorti·e !", "went out!")} {lastTurn ? t("Dernier tour pour chacun.", "One last turn for everyone.") : ""}</div>}
          </div>
          <div className="row" style={{ justifyContent: "center", gap: 24 }}>
            <div className="center" ref={deckRef}>
              <CardBack count={room.deckCount} onClick={canDraw ? () => run({ action: "draw", from: "deck" }) : undefined} disabled={busy} />
              <div className="small muted">{t("Pioche", "Deck")}</div>
            </div>
            <div className="center" ref={pileRef}>
              {room.discardTop !== null ? (
                <PlayingCard key={room.discardTop} id={room.discardTop} wild={room.wildRank} onClick={canDraw ? () => run({ action: "draw", from: "discard" }) : undefined} />
              ) : (
                <span className="pcard empty" />
              )}
              <div className="small muted">{t("Défausse", "Discard")}</div>
            </div>
          </div>
        </div>
      )}

      {me && room.phase !== "end" && room.phase !== "roundEnd" && (
        <div className="card stack">
          <div className="row between">
            <h3 style={{ margin: 0 }}>{t("Ta main", "Your hand")} ({hand.length})</h3>
            <div className="row">
              <button className="btn ghost small" onClick={() => setOrder(sortCards(hand, "suit"))}>{t("Trier par famille", "Sort by suit")}</button>
              <button className="btn ghost small" onClick={() => setOrder(sortCards(hand, "rank"))}>{t("Trier par valeur", "Sort by value")}</button>
            </div>
          </div>
          <div className="hand" ref={handRef}>
            {hand.map((id, k) => (
              <span key={id} className={`hand-slot ${meldEdge.get(k) ?? ""} ${dragId === id ? "dragging" : ""}`} {...bind(id)}>
                <PlayingCard
                  id={id}
                  wild={room.wildRank}
                  selected={selected === id}
                  onClick={canDiscard ? () => setSelected(selected === id ? null : id) : undefined}
                />
              </span>
            ))}
          </div>
          <div className="small muted center" style={{ marginTop: -4 }}>
            {t("Pour sortir, range toutes tes cartes en combinaisons côte à côte.", "To go out, line up all your cards as combinations side by side.")}
          </div>
          {canDiscard && (
            <div className="row" style={{ justifyContent: "center" }}>
              <button className="btn" disabled={selected === null || busy} onClick={() => run({ action: "discard", card: selected })}>{t("Défausser", "Discard")}</button>
              {!room.outPlayer && (
                <button className="btn secondary" disabled={selected === null || busy} onClick={() => run({ action: "discard", card: selected, goOut: true, order: hand.filter((id) => id !== selected) })}>
                  👑 {t("Défausser et sortir", "Discard and go out")}
                </button>
              )}
            </div>
          )}
          {err && <div className="error">{err}</div>}
        </div>
      )}

      <div className="card">
        <h3>{t("Joueurs", "Players")}</h3>
        {room.order.map((id) => {
          const p = room.players.find((x) => x.id === id)!;
          return (
            <div key={id} className={`row between seat ${room.current === id ? "turn" : ""}`}>
              <span>
                {room.current === id ? "▶ " : ""}<b><Who p={p} /></b>
                {room.outPlayer === id && " 👑"}
                {room.lastTurns.includes(id) && <span className="small muted"> · {t("dernier tour", "last turn")}</span>}
              </span>
              <span className="small">🂠 {p.cards} · <b>{p.total}</b> pts</span>
            </div>
          );
        })}
        <ol className="log" style={{ marginTop: 10 }}>
          {[...room.log].reverse().slice(0, 6).map((l, i) => <li key={i}>{lang === "fr" ? l[0] : l[1]}</li>)}
        </ol>
      </div>
    </>
  );
}

/* ------------------------------ animations ------------------------------ */

const FLY_MS = 650;
const EASE = "cubic-bezier(.2,.75,.25,1)";
const center = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

/** La carte (déjà à sa place) arrive en volant depuis `from`. */
function flyIn(el: HTMLElement | null | undefined, from: DOMRect | undefined, delay = 0) {
  if (!el || !from) return;
  const a = center(from), b = center(el.getBoundingClientRect());
  el.animate(
    [
      { transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) rotate(-10deg) scale(.85)`, opacity: 0 },
      { opacity: 1, offset: 0.15 },
      { transform: "none", opacity: 1 },
    ],
    { duration: FLY_MS, delay, easing: EASE, fill: "backwards" },
  );
}

/** Un dos de carte vole de `from` vers `to` (carte prise par un adversaire). */
function flyBack(from: DOMRect | undefined, to: DOMRect | undefined, delay = 0) {
  if (!from || !to) return;
  const el = document.createElement("div");
  el.className = "pcard back card-flyer";
  el.innerHTML = '<span class="st">👑</span>';
  const r = from;
  Object.assign(el.style, { left: `${r.left + r.width / 2 - 29}px`, top: `${r.top + r.height / 2 - 42}px` });
  document.body.appendChild(el);
  const a = center(from), b = center(to);
  el.animate(
    [
      { transform: "none", opacity: 1 },
      { transform: `translate(${b.x - a.x}px, ${b.y - a.y}px) rotate(12deg) scale(.6)`, opacity: 0 },
    ],
    { duration: FLY_MS, delay, easing: EASE, fill: "both" },
  ).onfinish = () => el.remove();
}

/**
 * Anime les mouvements de cartes en comparant l'état précédent et l'état actuel :
 * mes cartes piochées volent vers ma main, ma défausse vole vers la défausse,
 * les cartes des adversaires partent de / arrivent depuis la ligne « C'est au tour de… ».
 */
function useCardFlights(room: RoomView, hand: number[], refs: { deck: RefObject<HTMLDivElement | null>; pile: RefObject<HTMLDivElement | null>; turn: RefObject<HTMLDivElement | null>; hand: RefObject<HTMLDivElement | null> }) {
  const prev = useRef<{ hand: number[]; top: number | null; deck: number; round: number; phase: string; rects: Map<number, DOMRect>; turn?: DOMRect } | null>(null);
  useLayoutEffect(() => {
    const p = prev.current;
    const box = refs.hand.current;
    const rects = new Map<number, DOMRect>();
    box?.querySelectorAll<HTMLElement>("[data-card]").forEach((el) => rects.set(Number(el.dataset.card), el.getBoundingClientRect()));
    const turnR = refs.turn.current?.getBoundingClientRect();
    prev.current = { hand: [...hand], top: room.discardTop, deck: room.deckCount, round: room.round, phase: room.phase, rects, turn: turnR };
    if (!p || p.phase === "lobby" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (p.hand.join() === hand.join() && p.top === room.discardTop && p.deck === room.deckCount) return;

    const deckR = refs.deck.current?.getBoundingClientRect();
    const pileR = refs.pile.current?.getBoundingClientRect();
    const pileCard = refs.pile.current?.querySelector<HTMLElement>(".pcard");
    const slot = (id: number) => box?.querySelector<HTMLElement>(`[data-card="${id}"]`);
    const before = new Set(p.hand);
    const added = hand.filter((id) => !before.has(id));
    const removed = p.hand.filter((id) => !hand.includes(id));
    const oppFrom = turnR ?? p.turn;

    // nouvelle manche : la donne, carte par carte, puis la première carte de la défausse
    if (room.round !== p.round) {
      added.forEach((id, k) => flyIn(slot(id), deckR, k * 110));
      if (room.discardTop !== null) flyIn(pileCard, deckR, added.length * 110);
      return;
    }
    // mes cartes piochées
    for (const id of added) flyIn(slot(id), id === p.top ? pileR : deckR);
    if (room.discardTop === p.top) {
      // un adversaire pioche (sans défausser encore)
      if (!added.length && room.deckCount < p.deck) flyBack(deckR, oppFrom);
      return;
    }
    if (room.discardTop !== null && removed.includes(room.discardTop)) {
      // ma défausse
      flyIn(pileCard, p.rects.get(room.discardTop));
    } else if (added.includes(p.top ?? -1)) {
      // j'ai pris la défausse : la carte du dessous apparaît simplement
    } else if (!added.length) {
      const drewDeck = room.deckCount < p.deck;
      // un adversaire (ou un robot, qui joue tout son tour d'un coup) pioche puis défausse
      if (drewDeck) flyBack(deckR, oppFrom);
      const tookDiscard = !drewDeck && p.phase === "draw" && room.phase === "discard";
      if (tookDiscard) flyBack(pileR, oppFrom);
      else flyIn(pileCard, oppFrom, drewDeck ? FLY_MS * 0.8 : 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hand.join(), room.discardTop, room.deckCount, room.round, room.phase]);
}

function sortCards(ids: number[], by: "suit" | "rank") {
  return [...ids].sort((a, b) => {
    const A = card(a), B = card(b);
    if (A.joker !== B.joker) return A.joker ? 1 : -1;
    return by === "suit" ? A.suit - B.suit || A.rank - B.rank : A.rank - B.rank || A.suit - B.suit;
  });
}

/**
 * Glisser-déposer des cartes de la main. Souris : on glisse directement ;
 * tactile : appui long (le temps de ne pas gêner le défilement de la page) puis on glisse.
 * Un simple clic/toucher reste un clic (sélection de la carte à défausser).
 */
function useReorder(hand: number[], setOrder: (o: number[]) => void) {
  const [dragId, setDragId] = useState<number | null>(null);
  const handRef = useRef(hand);
  handRef.current = hand;
  const drag = useRef<{ id: number; x: number; y: number; active: boolean; timer: ReturnType<typeof setTimeout> | null } | null>(null);
  const justDragged = useRef(false);

  useEffect(() => {
    const start = () => {
      const d = drag.current;
      if (!d) return;
      d.active = true;
      setDragId(d.id);
      navigator.vibrate?.(20);
    };
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      if (!d.active) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
        // tactile : bouger avant la fin de l'appui long = faire défiler la page
        if (e.pointerType === "touch") return stop();
        start();
      }
      const el = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-card]");
      if (!el) return;
      const target = Number(el.dataset.card);
      const cur = [...handRef.current];
      const from = cur.indexOf(d.id);
      const to = cur.indexOf(target);
      if (from < 0 || to < 0 || from === to) return;
      cur.splice(from, 1);
      cur.splice(to, 0, d.id);
      setOrder(cur);
    };
    const stop = () => {
      const d = drag.current;
      if (!d) return;
      if (d.timer) clearTimeout(d.timer);
      if (d.active) justDragged.current = true;
      drag.current = null;
      setDragId(null);
    };
    // pendant un glissement tactile, la page ne défile pas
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
    "data-card": id,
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

/** Petit tchat, affiché seulement aux tables où ne jouent que des formateurs. */
function Chat({ room, act }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void> }) {
  const { t } = useLang();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const msgs = room.chat ?? [];
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      await act({ action: "chat", text });
      setText("");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card stack">
      <h3 style={{ margin: 0 }}>💬 {t("Tchat", "Chat")} <span className="small muted">· {t("entre formateurs", "teachers only")}</span></h3>
      <div className="chat-list" ref={listRef}>
        {msgs.length === 0 && <div className="small muted">{t("Aucun message pour l'instant.", "No messages yet.")}</div>}
        {msgs.map((m, i) => (
          <div key={i} className={`chat-msg ${m.pid === room.me?.id ? "mine" : ""}`}>
            <b>{m.name}</b> <span className="small muted">{new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
            <div>{m.text}</div>
          </div>
        ))}
      </div>
      <form className="row" onSubmit={send}>
        <input style={{ flex: 1 }} value={text} maxLength={CHAT_MAX} onChange={(e) => setText(e.target.value)} placeholder={t("Écrire un message…", "Write a message…")} />
        <button className="btn small" disabled={busy || !text.trim()}>{t("Envoyer", "Send")}</button>
      </form>
      {err && <div className="error">{err}</div>}
    </div>
  );
}

function RoundResults({ room }: { room: RoomView }) {
  const { t } = useLang();
  return (
    <div className="card stack">
      <div className="row between">
        <h2 style={{ margin: 0 }}>📊 {t(`Fin de la ${roundNameLower(room.round)}`, `End of the ${roundNameLower(room.round, "en")}`)}</h2>
        <span className="small muted">{t("Manche suivante dans", "Next round in")} <Countdown endsAt={room.phaseEndsAt} serverNow={room.serverNow} /></span>
      </div>
      {room.results.map((res) => (
        <div key={res.playerId} className="result-row">
          <div className="row between">
            <b>{nameOf(room, res.playerId)} {room.outPlayer === res.playerId && "👑"}</b>
            <span className={res.penalty === 0 ? "gold" : ""}>+{res.penalty} pts</span>
          </div>
          <div className="melds">
            {res.melds.map((m, i) => <span key={i} className="meld">{m.map((id, k) => <PlayingCard key={k} id={id} wild={room.wildRank} small />)}</span>)}
            {res.leftover.length > 0 && <span className="meld loose">{res.leftover.map((id, k) => <PlayingCard key={k} id={id} wild={room.wildRank} small />)}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}
