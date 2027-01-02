"use client";
/**
 * Tarot africain : écran du joueur, plein téléphone et sans défilement, pour toute la partie.
 * En haut les autres joueurs (vies, plis faits / annoncés) ; au centre le pli ou le bilan ; en bas sa main et ses boutons.
 */
import { seatName } from "@/lib/firstName";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AvatarView from "@/components/AvatarView";
import Confetti from "@/components/Confetti";
import { SoundButton } from "@/components/Sound";
import { Countdown, Modal, RestartIn } from "@/components/common";
import { Heart, TarotCard, TarotRules } from "@/components/tarot/Cards";
import { EXCUSE, type RoomView } from "@/lib/tarot/logic";
import { useLang } from "@/lib/i18n";

type Act = (b: Record<string, unknown>) => Promise<void>;
type Player = RoomView["players"][number];

const COLORS = ["#e8590c", "#1c7ed6", "#2b8a3e", "#c2255c", "#7048e8", "#0b7285", "#946200"];
const colorOf = (room: RoomView, id: string) => COLORS[Math.max(0, room.players.findIndex((p) => p.id === id)) % COLORS.length];
/** prénom (« Ada » pour « Robot Ada » : sa tête montre déjà que c'est un robot) */
const short = (p: Player | undefined) => (!p ? "?" : p.bot ? p.name.replace(/^Robot /, "") : seatName(p.name));

function Head({ room, p }: { room: RoomView; p: Player }) {
  return (
    <span className="ta-head" style={{ background: colorOf(room, p.id) }}>
      {p.look ? <AvatarView avatar={p.look} size="100%" crop="tete" /> : <span className="ta-initial" aria-hidden="true">{p.bot ? "🤖" : p.name.charAt(0).toUpperCase()}</span>}
    </span>
  );
}

/** Plis faits / annoncés, coloré selon où on en est. */
function Score({ p }: { p: Player }) {
  const { t } = useLang();
  if (p.bid === null) return <span className="ta-score wait">…</span>;
  const state = p.tricks === p.bid ? "ok" : p.tricks > p.bid ? "over" : "";
  return <span className={`ta-score ${state}`} title={t("Plis faits / annoncés", "Tricks won / bid")}>{p.tricks}/{p.bid}</span>;
}

/** Temps restant de la partie (min:s). */
function Clock({ endsAt, serverNow }: { endsAt: number; serverNow: number }) {
  const { t } = useLang();
  const [now, setNow] = useState(Date.now());
  const [offset] = useState(() => serverNow - Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  const s = Math.max(0, Math.ceil((endsAt - now - offset) / 1000));
  return <span className={`ta-clock ${s <= 60 ? "low" : ""}`} title={t("Temps restant de la partie", "Time left in the game")}>⏱ {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>;
}

function Lives({ n }: { n: number }) {
  const { t } = useLang();
  return <span className="ta-lives" aria-label={t(`${n} vies`, `${n} lives`)}><Heart /> {n}</span>;
}

export function TarotTableApp({ room, act }: { room: RoomView; act: Act }) {
  const { t } = useLang();
  const me = room.me!;
  const mine = room.players.find((p) => p.id === me.id)!;
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rules, setRules] = useState(false);
  const crown = useRef<HTMLSpanElement>(null);

  const myTurn = room.current === me.id;
  const sel = picked !== null && me.hand.includes(picked) ? picked : null;
  // les autres, dans l'ordre de la table à partir de moi ; les éliminés à la fin
  const i = room.order.indexOf(me.id);
  const seated = [...room.order.slice(i + 1), ...room.order.slice(0, Math.max(0, i))];
  const others = [...seated, ...room.players.map((p) => p.id).filter((id) => id !== me.id && !seated.includes(id))].map((id) => room.players.find((p) => p.id === id)!).filter(Boolean);
  const total = room.players.reduce((s, p) => s + (room.order.includes(p.id) ? (p.bid ?? 0) : 0), 0);
  const cardsWord = (n: number) => t(`${n} carte${n > 1 ? "s" : ""}`, `${n} card${n > 1 ? "s" : ""}`);

  async function run(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await act(body);
      setPicked(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const turnName = short(room.players.find((p) => p.id === room.current));
  const status =
    room.phase === "bid"
      ? myTurn ? t("Combien de plis vas-tu faire ?", "How many tricks will you win?") : t(`${turnName} réfléchit à son annonce…`, `${turnName} is choosing a bid…`)
      : room.phase === "play"
        ? myTurn ? (me.excuse ? t("Ta carte était l'Excuse ! 0 ou 22 ?", "Your card was the Fool! 0 or 22?") : t("À toi de jouer !", "Your turn!")) : t(`Au tour de ${turnName}…`, `${turnName}'s turn…`)
        : room.phase === "trickEnd"
          ? room.trickWinner === me.id ? t("Tu prends le pli !", "You take the trick!") : t(`${short(room.players.find((p) => p.id === room.trickWinner))} prend le pli`, `${short(room.players.find((p) => p.id === room.trickWinner))} takes the trick`)
          : "";

  const header = (
    <header className="ta-top">
      <Link className="ta-back" href="/tarot" aria-label={t("Retour aux tables", "Back to tables")}>‹</Link>
      <h1>{room.phase === "end" ? t("Partie terminée", "Game over") : <>{t("Manche", "Round")} {room.round} <small>{cardsWord(room.cards)}</small></>}</h1>
      {room.phase !== "end" && room.deadline !== null && <Clock endsAt={room.deadline} serverNow={room.serverNow} />}
      <SoundButton className="ta-help" />
      <button className="ta-help" onClick={() => setRules(true)} aria-label={t("Règles du jeu", "Game rules")}>?</button>
    </header>
  );
  const rulesModal = rules && <Modal title={`📜 ${t("Règles du jeu", "Game rules")}`} onClose={() => setRules(false)}><div className="rules"><TarotRules /></div></Modal>;
  const errBox = err && <button className="ta-err" onClick={() => setErr(null)}>{err}</button>;

  if (room.phase === "end") {
    const ranked = [...room.players].sort((a, b) => a.place! - b.place!);
    const iWon = room.winners.includes(me.id);
    const winnerNames = room.winners.map((id) => (id === me.id ? t("toi", "you") : short(room.players.find((p) => p.id === id)))).join(t(" et ", " and "));
    return (
      <div className="ta-app">
        <Confetti origin={crown} />
        {header}
        <div className="ta-board">
        <main className="ta-main ta-scroll">
          <span ref={crown} className="ta-crown" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/tarot/couronne.webp" alt="" />
          </span>
          <h2 className="ta-big">{iWon && room.winners.length === 1 ? t("Tu as gagné !", "You win!") : `${t("Victoire", "Winner")} : ${winnerNames}`}</h2>
          {room.timeUp && <p className="ta-dim">{t("Temps écoulé : le plus de vies gagne.", "Time's up: the most lives wins.")}</p>}
          <ol className="ta-table">
            {ranked.map((p) => (
              <li key={p.id} className={p.id === me.id ? "me" : ""}>
                <b className="ta-place">{p.place}</b>
                <Head room={room} p={p} />
                <span className="ta-name">{p.id === me.id ? t("Toi", "You") : short(p)}</span>
                {p.out ? <span className="ta-dim">{t("éliminé", "out")}</span> : <Lives n={p.lives} />}
              </li>
            ))}
          </ol>
        </main>
        <footer className="ta-foot">
          {errBox}
          <RestartIn at={room.restartAt} serverNow={room.serverNow} />
          <div className="ta-btns">
            <Link className="ta-btn light" href="/tarot">{t("Tables", "Tables")}</Link>
            {room.solo && <button className="ta-btn" disabled={busy} onClick={() => run({ action: "replay" })}>{t("Rejouer", "Play again")}</button>}
          </div>
        </footer>
        </div>
        {rulesModal}
      </div>
    );
  }

  if (room.phase === "roundEnd") {
    const voters = room.players.filter((p) => !p.bot && !p.out && room.order.includes(p.id));
    const voted = room.skipVotes.includes(me.id);
    return (
      <div className="ta-app">
        {header}
        <div className="ta-board">
        <main className="ta-main ta-scroll">
          <h2 className="ta-big">{t("Bilan de la manche", "Round results")}</h2>
          <table className="ta-results">
            <thead><tr><th>{t("Joueur", "Player")}</th><th>{t("Annoncé", "Bid")}</th><th>{t("Fait", "Won")}</th><th>{t("Vies", "Lives")}</th></tr></thead>
            <tbody>
              {[...room.results].sort((a, b) => a.lost - b.lost || b.lives - a.lives).map((x) => (
                <tr key={x.playerId} className={x.playerId === me.id ? "me" : ""}>
                  <td>{x.playerId === me.id ? t("Toi", "You") : short(room.players.find((p) => p.id === x.playerId))}</td>
                  <td>{x.bid}</td>
                  <td>{x.tricks}</td>
                  <td>{x.lost ? <b className="ta-lost">−{x.lost}</b> : <b className="ta-ok">✓</b>} {x.lives ? <Lives n={x.lives} /> : <>💀 {t("éliminé", "out")}</>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </main>
        <footer className="ta-foot">
          {errBox}
          <p className="ta-status">{t("Manche suivante dans", "Next round in")} <Countdown endsAt={room.phaseEndsAt} serverNow={room.serverNow} /></p>
          {!mine.out && (
            <div className="ta-btns">
              <button className="ta-btn" disabled={busy || voted} onClick={() => run({ action: "skip" })}>
                {voted ? t(`On attend les autres (${room.skipVotes.length}/${voters.length})`, `Waiting for the others (${room.skipVotes.length}/${voters.length})`) : t("Continuer", "Continue")}
              </button>
            </div>
          )}
        </footer>
        </div>
        {rulesModal}
      </div>
    );
  }

  const playable = myTurn && room.phase === "play";
  return (
    <div className="ta-app">
      {header}
      <section className={`ta-others n${others.length}`} aria-label={t("Les autres joueurs", "Other players")}>
        {others.map((p) => (
          <div key={p.id} className={`ta-player ${room.current === p.id ? "turn" : ""} ${p.out ? "out" : ""}`}>
            {/* manche à 1 carte : sa carte à la place de sa tête */}
            {room.blind && !p.out && p.hand?.length ? <TarotCard card={p.hand[0]} className="mini" /> : <Head room={room} p={p} />}
            <span className="ta-name">{short(p)}{room.dealer === p.id && <abbr title={t("Donneur : parle en dernier", "Dealer: speaks last")}> 🎴</abbr>}</span>
            {p.out ? <span className="ta-dim">{t("éliminé", "out")}</span> : <span className="ta-line"><Lives n={p.lives} /> <Score p={p} /></span>}
          </div>
        ))}
      </section>

      {/* le tableau africain, derrière le pli et la main */}
      <div className="ta-board">
      <main className="ta-main">
        <p className={`ta-status ${myTurn ? "mine" : ""}`} role="status">{status}{myTurn && <> <Countdown endsAt={room.turnEndsAt} serverNow={room.serverNow} /></>}</p>
        <div className={`ta-trick ${room.order.length > 4 ? "many" : ""}`}>
          {room.trick.map((x) => (
            <div key={x.playerId} className={`ta-played ${room.trickWinner === x.playerId ? "win" : ""}`}>
              <TarotCard card={x.card} power={x.power} />
              <span>{x.playerId === me.id ? t("Toi", "You") : short(room.players.find((p) => p.id === x.playerId))}</span>
            </div>
          ))}
          {room.trick.length === 0 && room.phase === "bid" && <p className="ta-dim">{t("Annonces", "Bids")} : <b>{total}</b> {t(`pour ${cardsWord(room.cards)}`, `for ${cardsWord(room.cards)}`)}</p>}
        </div>
      </main>

      <footer className="ta-foot">
        {errBox}
        <div className="ta-me">
          <b>{t("Toi", "You")}{room.dealer === me.id && " 🎴"}</b> {mine.out ? <span className="ta-dim">{t("éliminé : tu regardes la fin", "out: watching the end")}</span> : <><Lives n={mine.lives} /> <span>{t("Plis", "Tricks")} <Score p={mine} /></span></>}
        </div>
        {!mine.out && (
          <div className="ta-hand">
            {room.blind
              ? me.cards > 0 && <TarotCard card={me.excuse ? EXCUSE : null} down={!me.excuse} />
              : me.hand.map((c) => (
                  <button key={c} className={`ta-pick ${sel === c ? "on" : ""}`} aria-pressed={sel === c} disabled={!playable || busy} onClick={() => setPicked(sel === c ? null : c)}>
                    <TarotCard card={c} />
                  </button>
                ))}
            {room.blind && me.cards > 0 && !me.excuse && <span className="ta-dim">{t("Tu ne vois pas ta carte, mais les autres la voient !", "You can't see your card, but the others can!")}</span>}
          </div>
        )}
        {myTurn && room.phase === "bid" && (
          <>
            <div className="ta-btns bids">
              {Array.from({ length: room.cards + 1 }, (_, n) => (
                <button key={n} className="ta-btn" disabled={busy || room.forbidden === n} onClick={() => run({ action: "bid", bid: n })}>{n}</button>
              ))}
            </div>
            {room.forbidden !== null && <p className="ta-note">{t(`Tu parles en dernier : ${room.forbidden} est interdit, le total ferait ${room.cards}.`, `You speak last: ${room.forbidden} is not allowed, the total would be ${room.cards}.`)}</p>}
          </>
        )}
        {playable && (
          <div className="ta-btns">
            {me.excuse || sel === EXCUSE ? (
              <>
                <button className="ta-btn" disabled={busy} onClick={() => run({ action: "play", card: EXCUSE, high: false })}>{t("Elle vaut 0", "Worth 0")}</button>
                <button className="ta-btn" disabled={busy} onClick={() => run({ action: "play", card: EXCUSE, high: true })}>{t("Elle vaut 22", "Worth 22")}</button>
              </>
            ) : room.blind ? (
              <button className="ta-btn" disabled={busy} onClick={() => run({ action: "play" })}>{t("Retourner ma carte", "Flip my card")}</button>
            ) : (
              <button className="ta-btn" disabled={busy || sel === null} onClick={() => run({ action: "play", card: sel })}>{sel === null ? t("Choisis une carte", "Pick a card") : t(`Jouer le ${sel}`, `Play the ${sel}`)}</button>
            )}
          </div>
        )}
      </footer>
      </div>
      {rulesModal}
    </div>
  );
}

