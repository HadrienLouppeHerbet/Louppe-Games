"use client";
import { useState } from "react";
import { useLang, type Lang } from "@/lib/i18n";
import { ROLES, type Role, type RoomView } from "@/lib/werewolf/logic";

export const nameOf = (room: RoomView, id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? "?";
export const roleName = (role: Role, lang: Lang = "fr") => (lang === "fr" ? ROLES[role].name : ROLES[role].en);
export const roleLabel = (role: Role | null | undefined, lang: Lang = "fr") => (role ? `${ROLES[role].emoji} ${roleName(role, lang)}` : "?");

const CAUSE: Record<string, [string, string]> = {
  wolves: ["dévoré·e par les loups", "eaten by the werewolves"],
  poison: ["empoisonné·e par la sorcière", "poisoned by the witch"],
  vote: ["éliminé·e par le village", "voted out by the village"],
  hunter: ["abattu·e par le chasseur", "shot by the hunter"],
  kicked: ["retiré·e de la partie", "removed from the game"],
};

/** Carte de rôle d'un joueur (touchable pour la cacher). */
export function RoleCard({ role, dead }: { role: Role; dead?: boolean }) {
  const { t, lang } = useLang();
  const [hidden, setHidden] = useState(false);
  const info = ROLES[role];
  return (
    <button type="button" className={`role-card ${info.team} ${hidden ? "hidden" : ""} ${dead ? "dead" : ""}`} onClick={() => setHidden(!hidden)}>
      <div className="small muted">{t("Ton rôle", "Your role")} {dead && t("· tu es mort·e", "· you are dead")}</div>
      <div className="role-emoji">{hidden ? "❔" : info.emoji}</div>
      <div className="role-name">{hidden ? t("Rôle caché", "Hidden role") : roleName(role, lang)}</div>
      {!hidden && <div className="role-text">{lang === "fr" ? info.text : info.textEn}</div>}
      <div className="small muted" style={{ marginTop: 8 }}>{hidden ? t("Touche pour afficher", "Tap to show") : t("Touche pour cacher", "Tap to hide")}</div>
    </button>
  );
}

/** Annonce des morts du dernier lever du jour / vote. */
export function DeathNews({ room }: { room: RoomView }) {
  const { t, lang } = useLang();
  const news = room.deaths.filter((d) => room.lastDeaths.includes(d.playerId));
  if (room.phase === "lobby") return null;
  if (news.length === 0)
    return room.round > 0 && room.phase === "day" ? (
      <div className="notice center">☀️ {t("Le village se réveille… personne n'est mort cette nuit !", "The village wakes up… nobody died tonight!")}</div>
    ) : null;
  return (
    <div className="card center stack">
      {news.map((d) => (
        <div key={d.playerId + d.cause}>
          <div className="big-result">💀 {nameOf(room, d.playerId)}</div>
          <div>
            {t(CAUSE[d.cause][0], CAUSE[d.cause][1])} — {t("c'était", "they were")} : <b className="gold">{roleLabel(d.role, lang)}</b>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Cimetière : tous les morts et leur rôle. */
export function Graveyard({ room }: { room: RoomView }) {
  const { t, lang } = useLang();
  if (room.deaths.length === 0) return null;
  return (
    <div className="card">
      <h3>🪦 {t("Cimetière", "Graveyard")}</h3>
      <div className="players">
        {room.deaths.map((d) => (
          <span key={d.playerId} className="chip out-soft">
            {nameOf(room, d.playerId)} · {roleLabel(d.role, lang)}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Winner({ room }: { room: RoomView }) {
  const { t, lang } = useLang();
  if (room.phase !== "end") return null;
  const wolves = room.winner === "wolves";
  return (
    <div className="card center stack">
      <div style={{ fontSize: "3.4rem" }}>{wolves ? "🐺🌕" : "🏡🎉"}</div>
      <div className="big-result" style={{ color: wolves ? "var(--red)" : "var(--green)" }}>
        {wolves ? t("Les loups-garous ont gagné !", "The werewolves win!") : t("Le village a gagné !", "The village wins!")}
      </div>
      <div className="players" style={{ justifyContent: "center" }}>
        {room.players.map((p) => (
          <span key={p.id} className={`chip ${p.alive ? "" : "out-soft"}`}>
            {p.name} · {roleLabel(p.role, lang)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Tableau des votes du jour. */
export function VoteBoard({ room }: { room: RoomView }) {
  const { t } = useLang();
  const rows = Object.entries(room.tally).sort((a, b) => b[1] - a[1]);
  const voters = room.players.filter((p) => p.alive);
  return (
    <div className="stack">
      <div className="small muted">
        {t("Votes", "Votes")} : {Object.keys(room.votes).length} / {voters.length}
      </div>
      {rows.length === 0 && <div className="muted small">{t("Personne n'a encore voté.", "Nobody has voted yet.")}</div>}
      {rows.map(([id, n]) => (
        <div key={id}>
          <div className="row between">
            <b>{nameOf(room, id)}</b>
            <span className="gold">{n} vote{n > 1 ? "s" : ""}</span>
          </div>
          <div className="vote-bar"><i style={{ width: `${(n / Math.max(1, voters.length)) * 100}%` }} /></div>
          <div className="small muted">
            {Object.entries(room.votes)
              .filter(([, target]) => target === id)
              .map(([v]) => nameOf(room, v))
              .join(", ")}
          </div>
        </div>
      ))}
    </div>
  );
}
