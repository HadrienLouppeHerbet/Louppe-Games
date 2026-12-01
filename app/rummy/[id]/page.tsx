"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Countdown, Lobby, Modal, RulesButton, useGameRoom } from "@/components/common";
import { CardBack, nameOf, PlayingCard, rankOf, RummyRules } from "@/components/rummy/Cards";
import StudentBar from "@/components/StudentBar";
import { useSession } from "@/lib/client";
import { card, type RoomView } from "@/lib/rummy/logic";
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
                  <span className="badge gold">{t("Manche", "Round")} {room.round}/{room.rounds} · {t("joker", "wild")} : {rankOf(room.wildRank, lang)}</span>
                )}
                {room.phase !== "lobby" && <button className="btn ghost small" onClick={() => setScores(true)}>📊 Scores</button>}
                <RulesButton><RummyRules /></RulesButton>
              </div>
            </div>
            {scores && <Modal title="📊 Scores" onClose={() => setScores(false)}><ScoreTable room={room} /></Modal>}
            {room.phase === "lobby" ? (
              <Lobby
                players={room.players}
                maxPlayers={room.maxPlayers}
                autoStart={room.autoStart}
                meId={room.me?.id ?? null}
                canJoin={!!session?.student}
                onJoin={join}
                onLeave={async () => { await act({ action: "leave" }); forget(); router.push("/rummy"); }}
                extra={<div className="small muted">{t(`Partie en ${room.rounds} manche${room.rounds > 1 ? "s" : ""}`, `${room.rounds}-round game`)}</div>}
              />
            ) : (
              <Table room={room} act={act} />
            )}
          </>
        )}
      </main>
    </>
  );
}

function ScoreTable({ room }: { room: RoomView }) {
  const { t } = useLang();
  const sorted = [...room.players].sort((a, b) => a.total - b.total);
  return (
    <div className="scroll">
      <table className="tally score-table">
        <thead>
          <tr><th style={{ textAlign: "left" }}>{t("Joueur", "Player")}</th>{Array.from({ length: room.rounds }, (_, i) => <th key={i}>{t("M", "R")}{i + 1}</th>)}<th>Total</th></tr>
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
  const [sort, setSort] = useState<"suit" | "rank">("suit");
  const [showHelp, setShowHelp] = useState(true);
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

  const hand = [...(me?.hand ?? [])].sort((a, b) => {
    const A = card(a), B = card(b);
    if (A.joker !== B.joker) return A.joker ? 1 : -1;
    return sort === "suit" ? A.suit - B.suit || A.rank - B.rank : A.rank - B.rank || A.suit - B.suit;
  });
  const help = me?.help;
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
          <div className="center">
            {myTurn ? (
              <b className="gold">{canDraw ? t("🎯 À toi ! Prends une carte (pioche ou défausse).", "🎯 Your turn! Take a card (deck or discard pile).") : t("Choisis une carte à défausser.", "Choose a card to discard.")}</b>
            ) : (
              <>{t("C'est au tour de", "It's the turn of")} <b className="gold">{nameOf(room, room.current)}</b>…</>
            )}
            {room.outPlayer && <div className="notice small" style={{ marginTop: 8 }}>👑 {nameOf(room, room.outPlayer)} {t("est sorti·e !", "went out!")} {lastTurn ? t("Dernier tour pour chacun.", "One last turn for everyone.") : ""}</div>}
          </div>
          <div className="row" style={{ justifyContent: "center", gap: 24 }}>
            <div className="center">
              <CardBack count={room.deckCount} onClick={canDraw ? () => run({ action: "draw", from: "deck" }) : undefined} disabled={busy} />
              <div className="small muted">{t("Pioche", "Deck")}</div>
            </div>
            <div className="center">
              {room.discardTop !== null ? (
                <PlayingCard id={room.discardTop} wild={room.wildRank} onClick={canDraw ? () => run({ action: "draw", from: "discard" }) : undefined} />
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
              <button className="btn ghost small" onClick={() => setSort(sort === "suit" ? "rank" : "suit")}>{sort === "suit" ? t("Trier par valeur", "Sort by value") : t("Trier par famille", "Sort by suit")}</button>
              <button className="btn ghost small" onClick={() => setShowHelp(!showHelp)}>{showHelp ? t("Masquer l'aide", "Hide help") : t("Afficher l'aide", "Show help")}</button>
            </div>
          </div>
          <div className="hand">
            {hand.map((id, i) => (
              <PlayingCard
                key={`${id}-${i}`}
                id={id}
                wild={room.wildRank}
                selected={selected === id}
                hint={showHelp && canDiscard && help?.bestDiscard === id}
                onClick={canDiscard ? () => setSelected(selected === id ? null : id) : undefined}
              />
            ))}
          </div>
          {canDiscard && (
            <div className="row" style={{ justifyContent: "center" }}>
              <button className="btn" disabled={selected === null || busy} onClick={() => run({ action: "discard", card: selected })}>{t("Défausser", "Discard")}</button>
              {!room.outPlayer && (
                <button className="btn secondary" disabled={selected === null || busy} onClick={() => run({ action: "discard", card: selected, goOut: true })}>
                  👑 {t("Défausser et sortir", "Discard and go out")}
                </button>
              )}
            </div>
          )}
          {err && <div className="error">{err}</div>}
          {showHelp && help && (
            <div className="help-box">
              {canDiscard && help.canGoOut && <div className="gold"><b>👑 {t("Tu peux sortir !", "You can go out!")}</b> {t("Défausse la carte en surbrillance et clique sur « Défausser et sortir ».", "Discard the highlighted card and click \"Discard and go out\".")}</div>}
              {canDiscard && !help.canGoOut && help.bestDiscard !== null && (
                <div className="small">💡 {t("Conseil : défausser la carte en surbrillance te laisse", "Tip: discarding the highlighted card leaves you with")} <b>{help.penalty}</b> {t("point(s) de pénalité.", "penalty point(s).")}</div>
              )}
              {!canDiscard && <div className="small">{t("Si la manche s'arrêtait maintenant", "If the round ended now")} : <b>{help.penalty}</b> {t("point(s)", "point(s)")}.</div>}
              <div className="melds">
                {help.melds.map((m, i) => (
                  <span key={i} className="meld">{m.map((id, k) => <PlayingCard key={k} id={id} wild={room.wildRank} small />)}</span>
                ))}
                {help.leftover.length > 0 && (
                  <span className="meld loose">{help.leftover.map((id, k) => <PlayingCard key={k} id={id} wild={room.wildRank} small />)}</span>
                )}
              </div>
            </div>
          )}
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

function RoundResults({ room }: { room: RoomView }) {
  const { t } = useLang();
  return (
    <div className="card stack">
      <div className="row between">
        <h2 style={{ margin: 0 }}>📊 {t(`Fin de la manche ${room.round}`, `End of round ${room.round}`)}</h2>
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
