"use client";
import { useEffect, useState } from "react";
import type { RoomView } from "@/lib/imposter/logic";

export const nameOf = (room: RoomView, id: string | null | undefined) =>
  room.players.find((p) => p.id === id)?.name ?? "?";

/** Ordre de passage de la manche en cours, avec les indices déjà donnés. */
export function OrderPanel({ room }: { room: RoomView }) {
  const clues = room.clues.filter((c) => c.round === room.round);
  const idx = room.currentSpeaker ? room.order.indexOf(room.currentSpeaker) : room.order.length;
  return (
    <ol className="order">
      {room.order.map((id, i) => {
        const clue = clues.find((c) => c.playerId === id);
        const cls = id === room.currentSpeaker ? "current" : i < idx ? "done" : "";
        return (
          <li key={id} className={cls}>
            <span style={{ fontWeight: 700 }}>
              {nameOf(room, id)}
              {room.me?.id === id && <span className="muted small"> (toi)</span>}
            </span>
            {clue && <span className="clue">{clue.text ?? "✓"}</span>}
            {!clue && id === room.currentSpeaker && <span className="clue pulse">en train de jouer…</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** Indices des manches précédentes + résultats des votes. */
export function History({ room }: { room: RoomView }) {
  const rounds = Array.from({ length: Math.max(0, room.round) }, (_, i) => i + 1).reverse();
  const past = rounds.filter((r) => r < room.round || room.phase === "end" || room.phase === "reveal");
  if (past.length === 0) return null;
  return (
    <div className="card stack">
      {past.map((r) => {
        const clues = room.clues.filter((c) => c.round === r);
        const elim = room.history.find((h) => h.round === r && !h.kicked);
        return (
          <div key={r}>
            <h3>Manche {r}</h3>
            {room.clueMode === "written" && (
              <div className="players" style={{ marginBottom: 8 }}>
                {clues.map((c) => (
                  <span key={c.playerId} className="chip">
                    <span className="muted small">{nameOf(room, c.playerId)} :</span> {c.text}
                  </span>
                ))}
              </div>
            )}
            {elim && (
              <div className="small muted">
                {elim.tie
                  ? "Égalité — personne n'a été éliminé."
                  : `${nameOf(room, elim.playerId)} a été éliminé·e (${elim.wasImposter ? "c'était l'imposteur !" : "ce n'était pas l'imposteur"}).`}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function Tally({ room, votes }: { room: RoomView; votes: Record<string, string> }) {
  const entries = Object.entries(votes);
  if (!entries.length) return <p className="muted small">Aucun vote.</p>;
  return (
    <table className="tally small">
      <tbody>
        {entries.map(([v, t]) => (
          <tr key={v}>
            <td>{nameOf(room, v)}</td>
            <td className="muted">a voté contre</td>
            <td style={{ fontWeight: 800 }}>{nameOf(room, t)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Points gagnés à la dernière manche. */
export function Gains({ room }: { room: RoomView }) {
  const last = room.history[room.history.length - 1];
  const entries = Object.entries(last?.gains ?? {}).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return <p className="small muted" style={{ margin: 0 }}>Personne ne gagne de point cette manche.</p>;
  return (
    <div className="players" style={{ justifyContent: "center" }}>
      {entries.map(([id, n]) => (
        <span key={id} className="chip gain">
          {nameOf(room, id)} <b className="gold">+{n}</b>
        </span>
      ))}
    </div>
  );
}

export function Countdown({ room }: { room: RoomView }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  if (!room.phaseEndsAt) return null;
  // compense le décalage d'horloge entre le serveur et l'appareil
  const offset = room.serverNow - Date.now();
  const left = Math.max(0, Math.ceil((room.phaseEndsAt - (now + offset)) / 1000));
  return <span>{left} s</span>;
}

/** Résultat du dernier vote. */
export function RevealPanel({ room }: { room: RoomView }) {
  const last = room.history[room.history.length - 1];
  if (!last) return null;
  return (
    <div className="card center stack">
      <div className="muted">Manche {last.round} — résultat du vote</div>
      {last.tie ? (
        <div className="big-result">Égalité ! Personne n'est éliminé.</div>
      ) : (
        <>
          <div className="big-result">{nameOf(room, last.playerId)} est éliminé·e…</div>
          <div className="big-result" style={{ color: "var(--red)" }}>…et ce n'était PAS l'imposteur 😱</div>
        </>
      )}
      <Tally room={room} votes={last.votes} />
      <Gains room={room} />
      <div className="muted">
        Manche suivante dans <Countdown room={room} />
      </div>
    </div>
  );
}

export function EndPanel({ room }: { room: RoomView }) {
  const crew = room.winner === "crew";
  const imposter = nameOf(room, room.reveal?.imposterId);
  const last = room.history[room.history.length - 1];
  return (
    <div className="card center stack">
      <div>
        <span
          className="stamp-in"
          style={{
            fontFamily: "var(--type)",
            fontSize: "1.6rem",
            letterSpacing: ".12em",
            color: crew ? "var(--green)" : "var(--red)",
            border: `3px solid ${crew ? "var(--green)" : "var(--red)"}`,
            padding: "4px 16px",
            rotate: "-6deg",
          }}
        >
          {crew ? "AFFAIRE RÉSOLUE" : "AFFAIRE NON RÉSOLUE"}
        </span>
      </div>
      <div className="big-result" style={{ color: crew ? "var(--green)" : "var(--red)" }}>
        {crew ? "Les joueurs ont gagné !" : "L'imposteur a gagné !"}
      </div>
      <div className="muted">{room.endReason}</div>
      <div>
        L'imposteur était <b className="gold">{imposter}</b>.
      </div>
      <div>
        Le mot secret était <b className="gold">{room.reveal?.word}</b>
        {room.reveal?.decoy && (
          <>
            {" "}
            (l'imposteur avait <b className="gold">{room.reveal.decoy}</b>)
          </>
        )}
        .
      </div>
      {last && !last.kicked && Object.keys(last.votes).length > 0 && <Tally room={room} votes={last.votes} />}
      <Gains room={room} />
    </div>
  );
}
