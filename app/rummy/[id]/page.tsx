"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Countdown, Lobby, Modal, RulesButton, useGameRoom } from "@/components/common";
import { CardBack, nameOf, PlayingCard, rankOf, RummyRules } from "@/components/rummy/Cards";
import { RummyTableApp } from "@/components/rummy/TableApp";
import { RummyGameEnd, RummyRoundEnd } from "@/components/rummy/EndScreens";
import { useCardFlights } from "@/components/rummy/flights";
import StudentBar from "@/components/StudentBar";
import { HostBar } from "@/components/HostRoom";
import RoomChat from "@/components/RoomChat";
import Confetti from "@/components/Confetti";
import { useSession } from "@/lib/client";
import { roundName, roundNameLower, wildRankForRound, type RoomView } from "@/lib/rummy/logic";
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

  // pendant une manche, le joueur a l'écran plein téléphone (components/rummy/TableApp.tsx)
  if (room?.me && (room.phase === "draw" || room.phase === "discard"))
    return (
      <>
        {/* barre du bas du site (téléphone), sous l'écran de jeu */}
        <StudentBar session={session} />
        <RummyTableApp room={room} act={act} />
        <RoomChat game="rummy" room={room} act={act} />
      </>
    );
  // fin de manche et fin de partie : écrans plein téléphone aussi (components/rummy/EndScreens.tsx)
  if (room?.me && (room.phase === "roundEnd" || room.phase === "end"))
    return (
      <>
        <StudentBar session={session} />
        {room.phase === "roundEnd" ? <RummyRoundEnd room={room} /> : <RummyGameEnd room={room} act={act} />}
        <RoomChat game="rummy" room={room} act={act} />
      </>
    );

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
                game="rummy"
                onJoin={join}
                onLeave={async () => { await act({ action: "leave" }); forget(); router.push("/rummy"); }}
                extra={<div className="small muted">{t(`Partie en ${room.rounds} manche${room.rounds > 1 ? "s" : ""}`, `${room.rounds}-round game`)}</div>}
              />
            ) : (
              <Table room={room} act={act} />
            )}
            <RoomChat game="rummy" room={room} act={act} />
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

/** Vue hors manche (fin de manche, fin de partie) et vue des spectateurs ; les joueurs jouent leur manche dans RummyTableApp. */
function Table({ room, act }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void> }) {
  const { t, lang } = useLang();
  const me = room.me;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await act(body);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // fin de partie : les confettis partent de la couronne
  const crownRef = useRef<HTMLDivElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const pileRef = useRef<HTMLDivElement>(null);
  const turnRef = useRef<HTMLDivElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  useCardFlights(room, [], { deck: deckRef, pile: pileRef, turn: turnRef, hand: handRef });

  return (
    <>
      {room.phase === "end" && (
        <div className="card center stack">
          <Confetti origin={crownRef} />
          <div ref={crownRef} style={{ fontSize: "3rem" }}>👑</div>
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
            {t("C'est au tour de", "It's the turn of")} <b className="gold">{nameOf(room, room.current)}</b>…
            {room.outPlayer && <div className="notice small" style={{ marginTop: 8 }}>👑 {nameOf(room, room.outPlayer)} {t("est sorti·e ! Dernier tour pour chacun.", "went out! One last turn for everyone.")}</div>}
          </div>
          <div className="row" style={{ justifyContent: "center", gap: 24 }}>
            <div className="center" ref={deckRef}>
              <CardBack count={room.deckCount} />
              <div className="small muted">{t("Pioche", "Deck")}</div>
            </div>
            <div className="center" ref={pileRef}>
              {room.discardTop !== null ? <PlayingCard key={room.discardTop} id={room.discardTop} wild={room.wildRank} /> : <span className="pcard empty" />}
              <div className="small muted">{t("Défausse", "Discard")}</div>
            </div>
          </div>
          <div ref={handRef} />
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
