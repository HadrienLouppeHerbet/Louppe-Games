"use client";
import { useState } from "react";
import { ROLES, type Role, type RoomView } from "@/lib/werewolf/logic";

export const nameOf = (room: RoomView, id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? "?";
export const roleLabel = (role: Role | null | undefined) => (role ? `${ROLES[role].emoji} ${ROLES[role].name}` : "?");

const CAUSE: Record<string, string> = {
  wolves: "dévoré·e par les loups",
  poison: "empoisonné·e par la sorcière",
  vote: "éliminé·e par le village",
  hunter: "abattu·e par le chasseur",
  kicked: "retiré·e de la partie",
};

/** Carte de rôle d'un joueur (touchable pour la cacher). */
export function RoleCard({ role, dead }: { role: Role; dead?: boolean }) {
  const [hidden, setHidden] = useState(false);
  const info = ROLES[role];
  return (
    <button type="button" className={`role-card ${info.team} ${hidden ? "hidden" : ""} ${dead ? "dead" : ""}`} onClick={() => setHidden(!hidden)}>
      <div className="small muted">Ton rôle {dead && "· tu es mort·e"}</div>
      <div className="role-emoji">{hidden ? "❔" : info.emoji}</div>
      <div className="role-name">{hidden ? "Rôle caché" : info.name}</div>
      {!hidden && <div className="role-text">{info.text}</div>}
      <div className="small muted" style={{ marginTop: 8 }}>Touche pour {hidden ? "afficher" : "cacher"}</div>
    </button>
  );
}

/** Annonce des morts du dernier lever du jour / vote. */
export function DeathNews({ room }: { room: RoomView }) {
  const news = room.deaths.filter((d) => room.lastDeaths.includes(d.playerId));
  if (room.phase === "lobby") return null;
  if (news.length === 0)
    return room.round > 0 && room.phase === "day" ? <div className="notice center">☀️ Le village se réveille… personne n'est mort cette nuit !</div> : null;
  return (
    <div className="card center stack">
      {news.map((d) => (
        <div key={d.playerId + d.cause}>
          <div className="big-result">💀 {nameOf(room, d.playerId)}</div>
          <div>
            {CAUSE[d.cause]} — c'était : <b className="gold">{roleLabel(d.role)}</b>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Cimetière : tous les morts et leur rôle. */
export function Graveyard({ room }: { room: RoomView }) {
  if (room.deaths.length === 0) return null;
  return (
    <div className="card">
      <h3>🪦 Cimetière</h3>
      <div className="players">
        {room.deaths.map((d) => (
          <span key={d.playerId} className="chip out-soft">
            {nameOf(room, d.playerId)} · {roleLabel(d.role)}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Winner({ room }: { room: RoomView }) {
  if (room.phase !== "end") return null;
  const wolves = room.winner === "wolves";
  return (
    <div className="card center stack">
      <div style={{ fontSize: "3.4rem" }}>{wolves ? "🐺🌕" : "🏡🎉"}</div>
      <div className="big-result" style={{ color: wolves ? "var(--red)" : "var(--green)" }}>
        {wolves ? "Les loups-garous ont gagné !" : "Le village a gagné !"}
      </div>
      <div className="players" style={{ justifyContent: "center" }}>
        {room.players.map((p) => (
          <span key={p.id} className={`chip ${p.alive ? "" : "out-soft"}`}>
            {p.name} · {roleLabel(p.role)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Tableau des votes du jour. */
export function VoteBoard({ room }: { room: RoomView }) {
  const rows = Object.entries(room.tally).sort((a, b) => b[1] - a[1]);
  const voters = room.players.filter((p) => p.alive);
  return (
    <div className="stack">
      <div className="small muted">
        Votes : {Object.keys(room.votes).length} / {voters.length}
      </div>
      {rows.length === 0 && <div className="muted small">Personne n'a encore voté.</div>}
      {rows.map(([id, n]) => (
        <div key={id}>
          <div className="row between">
            <b>{nameOf(room, id)}</b>
            <span className="gold">{n} vote{n > 1 ? "s" : ""}</span>
          </div>
          <div className="vote-bar"><i style={{ width: `${(n / Math.max(1, voters.length)) * 100}%` }} /></div>
          <div className="small muted">
            {Object.entries(room.votes)
              .filter(([, t]) => t === id)
              .map(([v]) => nameOf(room, v))
              .join(", ")}
          </div>
        </div>
      ))}
    </div>
  );
}
