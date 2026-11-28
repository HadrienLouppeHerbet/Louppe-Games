"use client";
import { useEffect, useState } from "react";
import type { RoomView } from "@/lib/imposter/logic";

export const nameOf = (room: RoomView, id: string | null | undefined) =>
  room.players.find((p) => p.id === id)?.name ?? "?";

/** Speaking order for the current round, with the clues already given. */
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
              {room.me?.id === id && <span className="muted small"> (you)</span>}
            </span>
            {clue && <span className="clue">{clue.text ?? "✓"}</span>}
            {!clue && id === room.currentSpeaker && <span className="clue pulse">speaking…</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** Clues from previous rounds + vote results. */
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
            <h3>Round {r}</h3>
            {room.clueMode === "written" && (
              <div className="players" style={{ marginBottom: 8 }}>
                {clues.map((c) => (
                  <span key={c.playerId} className="chip">
                    <span className="muted small">{nameOf(room, c.playerId)}:</span> {c.text}
                  </span>
                ))}
              </div>
            )}
            {elim && (
              <div className="small muted">
                {elim.tie
                  ? "Tie — nobody was eliminated."
                  : `${nameOf(room, elim.playerId)} was voted out (${elim.wasImposter ? "the imposter!" : "not the imposter"}).`}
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
  if (!entries.length) return <p className="muted small">No votes.</p>;
  return (
    <table className="tally small">
      <tbody>
        {entries.map(([v, t]) => (
          <tr key={v}>
            <td>{nameOf(room, v)}</td>
            <td className="muted">voted for</td>
            <td style={{ fontWeight: 800 }}>{nameOf(room, t)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Countdown({ room }: { room: RoomView }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  if (!room.phaseEndsAt) return null;
  // compensate clock difference between server and device
  const offset = room.serverNow - Date.now();
  const left = Math.max(0, Math.ceil((room.phaseEndsAt - (now + offset)) / 1000));
  return <span>{left}s</span>;
}

/** Result of the last vote (reveal phase). */
export function RevealPanel({ room }: { room: RoomView }) {
  const last = room.history[room.history.length - 1];
  if (!last) return null;
  return (
    <div className="card center stack">
      <div className="muted">Round {last.round} — vote result</div>
      {last.tie ? (
        <div className="big-result">It's a tie! Nobody is eliminated.</div>
      ) : (
        <>
          <div className="big-result">{nameOf(room, last.playerId)} is eliminated…</div>
          <div className="big-result" style={{ color: "var(--red)" }}>…and was NOT the imposter 😱</div>
        </>
      )}
      <Tally room={room} votes={last.votes} />
      <div className="muted">
        Next round in <Countdown room={room} />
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
      <div style={{ fontSize: "3rem" }}>{crew ? "🎉" : "🕵️"}</div>
      <div className="big-result" style={{ color: crew ? "var(--green)" : "var(--red)" }}>
        {crew ? "The players win!" : "The imposter wins!"}
      </div>
      <div className="muted">{room.endReason}</div>
      <div>
        The imposter was <b className="gold">{imposter}</b>.
      </div>
      <div>
        The secret word was <b className="gold">{room.reveal?.word}</b>
        {room.reveal?.decoy && (
          <>
            {" "}
            (the imposter had <b className="gold">{room.reveal.decoy}</b>)
          </>
        )}
        .
      </div>
      {last && !last.kicked && Object.keys(last.votes).length > 0 && <Tally room={room} votes={last.votes} />}
    </div>
  );
}
