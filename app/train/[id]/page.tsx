"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Countdown, Lobby, RulesButton, useGameRoom } from "@/components/common";
import StudentBar from "@/components/StudentBar";
import { CardChip, colorOf, nameOf, TrainBoard, TrainRules } from "@/components/train/Train";
import { useSession } from "@/lib/client";
import { CARDS, type Card, type RoomView } from "@/lib/train/logic";
import { useLang } from "@/lib/i18n";

export default function TrainGame() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const { room, error, act, join, forget } = useGameRoom<RoomView>("train", id);
  const notFound = (error as { status?: number } | null)?.status === 404;

  return (
    <>
      <StudentBar session={session} back={{ href: "/train", label: "← Salles" }} />
      <main className="container stack" style={{ maxWidth: 1100 }}>
        {notFound && <div className="card center"><h2>Cette salle n'existe plus.</h2><Link className="btn" href="/train">Retour</Link></div>}
        {error && !notFound && <div className="error">Problème de connexion : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">Chargement…</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0, fontSize: "clamp(2rem, 6vw, 3rem)" }}>{room.name}</h1>
              <div className="row">
                {room.phase !== "lobby" && room.phase !== "end" && <span className="badge gold">Manche {room.round}</span>}
                <RulesButton><TrainRules /></RulesButton>
              </div>
            </div>
            {room.phase === "lobby" ? (
              <Lobby
                players={room.players}
                maxPlayers={room.maxPlayers}
                autoStart={room.autoStart}
                meId={room.me?.id ?? null}
                canJoin={!!session?.student}
                onJoin={join}
                onLeave={async () => { await act({ action: "leave" }); forget(); router.push("/train"); }}
                extra={<div className="small muted">Cartes en jeu : {room.hand.map((c) => CARDS[c].emoji).join(" ")}</div>}
              />
            ) : (
              <Playing room={room} act={act} />
            )}
          </>
        )}
      </main>
    </>
  );
}

function Playing({ room, act }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void> }) {
  const { lang } = useLang();
  const me = room.me;
  const myPlayer = room.players.find((p) => p.id === me?.id);
  return (
    <>
      {room.phase === "end" && (
        <div className="card center stack">
          <div style={{ fontSize: "3rem" }}>{room.draw ? "🏜️" : "🏆"}</div>
          <div className="big-result">{room.draw ? "Partie nulle : plus personne à bord !" : `${room.winners.map((w) => nameOf(room, w)).join(" et ")} ${room.winners.length > 1 ? "gagnent" : "gagne"} !`}</div>
          {room.winners.includes(me?.id ?? "") && <div className="gold">Bravo, tu es le dernier bandit du train ! 🤠</div>}
        </div>
      )}
      {me && myPlayer?.status === "eliminated" && room.phase !== "end" && <div className="notice center">☠️ Tu es éliminé·e. Regarde la fin de la course !</div>}
      <TrainBoard room={room} meId={me?.id} />

      {room.phase === "planning" && me && myPlayer?.status !== "eliminated" && <Planner room={room} act={act} />}
      {room.phase === "planning" && (
        <div className="small muted center">
          Prêts : {room.players.filter((p) => p.status !== "eliminated" && p.ready).length} / {room.players.filter((p) => p.status !== "eliminated").length}
          {" · "}
          {room.players.filter((p) => p.status !== "eliminated").map((p) => `${p.name} ${p.ready ? "✅" : "⏳"}`).join(" · ")}
        </div>
      )}

      {room.phase === "resolving" && <Reveal room={room} />}
      {room.phase === "roundEnd" && (
        <div className="notice center">Prochaine manche dans <Countdown endsAt={room.phaseEndsAt} serverNow={room.serverNow} /> — programme tes 3 cartes dès qu'elle commence.</div>
      )}

      <div className="split-even">
        <div className="card">
          <h3>Bandits</h3>
          {room.order.map((id) => {
            const p = room.players.find((x) => x.id === id)!;
            return (
              <div key={id} className="row between" style={{ padding: "6px 0", borderBottom: "1px solid var(--navy-600)", opacity: p.status === "eliminated" ? 0.5 : 1 }}>
                <span>
                  <span className="dot" style={{ background: colorOf(room, id) }} /> <b>{p.name}</b>
                  {room.firstPlayer === id && room.phase !== "end" && <span className="badge gold" style={{ marginLeft: 6 }}>1er joueur</span>}
                  {p.status === "eliminated" && " ☠️"}
                </span>
                <span className="small">💰 {p.loot.length ? p.loot.map((l) => `${l}$`).join(" + ") : "—"} {p.wins > 0 && `· 🏆 ${p.wins}`}</span>
              </div>
            );
          })}
        </div>
        <div className="card">
          <h3>Journal</h3>
          <ol className="log">
            {[...room.log].reverse().map((l, i) => (
              <li key={room.log.length - i}>{l.text}</li>
            ))}
          </ol>
        </div>
      </div>
    </>
  );
}

function Planner({ room, act }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void> }) {
  const [plan, setPlan] = useState<Card[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = room.me?.plan;

  if (locked)
    return (
      <div className="card center stack">
        <div>Ton programme est verrouillé 🔒</div>
        <div className="row" style={{ justifyContent: "center" }}>{locked.map((c, i) => <span key={i} className="slot-wrap"><b>{i + 1}</b><CardChip card={c} /></span>)}</div>
        <div className="muted small pulse">En attente des autres bandits…</div>
      </div>
    );

  const toggle = (c: Card) => setPlan((p) => (p.includes(c) ? p.filter((x) => x !== c) : p.length < 3 ? [...p, c] : p));
  async function submit() {
    setErr(null);
    setBusy(true);
    try {
      await act({ action: "program", plan });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card stack">
      <h2 style={{ margin: 0 }}>🃏 Programme tes 3 actions</h2>
      <p className="muted small" style={{ margin: 0 }}>Touche 3 cartes différentes dans l'ordre où tu veux les jouer. Touche une carte choisie pour la retirer.</p>
      <div className="hand-row">
        {room.hand.map((c) => {
          const pos = plan.indexOf(c);
          return (
            <button key={c} className={`tcard big ${pos >= 0 ? "picked" : ""}`} onClick={() => toggle(c)} title={CARDS[c].text}>
              {pos >= 0 && <span className="order-badge">{pos + 1}</span>}
              <span className="e">{CARDS[c].emoji}</span>
              <span>{CARDS[c].name}</span>
            </button>
          );
        })}
      </div>
      <div className="row" style={{ justifyContent: "center" }}>
        {[0, 1, 2].map((i) => <span key={i} className="slot-wrap"><b>{i + 1}</b><CardChip card={plan[i] ?? null} /></span>)}
      </div>
      {err && <div className="error">{err}</div>}
      <button className="btn" disabled={plan.length !== 3 || busy} onClick={submit}>🔒 Valider mon programme</button>
    </div>
  );
}

function Reveal({ room }: { room: RoomView }) {
  const cur = room.current;
  return (
    <div className="card stack">
      <div className="row between">
        <h2 style={{ margin: 0 }}>🎬 Révélation</h2>
        {room.phase === "resolving" && <span className="small muted">Carte {room.stepIndex} / {room.stepCount}</span>}
      </div>
      {cur && (
        <div className="center big-result" style={{ fontSize: "1.4rem" }}>
          <span className="dot" style={{ background: colorOf(room, cur.playerId) }} /> {nameOf(room, cur.playerId)} joue sa carte {cur.pass + 1}
        </div>
      )}
      <div className="reveal-grid">
        {room.order.map((id) => {
          const p = room.players.find((x) => x.id === id)!;
          return (
            <div key={id} className="reveal-row">
              <span className="who"><span className="dot" style={{ background: colorOf(room, id) }} /> {p.name}</span>
              {[0, 1, 2].map((i) => <CardChip key={i} card={p.shown?.[i] ?? null} dim={cur?.playerId !== id || cur?.pass !== i} />)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
