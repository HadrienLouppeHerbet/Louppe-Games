"use client";
import { useEffect, useState } from "react";
import { Modal } from "@/components/common";
import { api, usePoll } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { MIN_PLAYERS, POINTS, type RankRow, type RoomView } from "@/lib/imposter/logic";

/** Boutons « Classement » et « Règles », disponibles à tout moment dans L'Imposteur. */
export default function ImposterTools({ room, myName, roomOnly }: { room?: RoomView | null; myName?: string | null; /** invité : les points de sa salle, pas le classement général */ roomOnly?: boolean }) {
  const { t } = useLang();
  const [open, setOpen] = useState<"rank" | "rules" | null>(null);

  // Échap ferme la fenêtre
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <div className="row tools">
        <button className="btn ghost small" onClick={() => setOpen("rank")}>🏆 {t("Classement", "Leaderboard")}</button>
        <button className="btn ghost small" onClick={() => setOpen("rules")}>📜 {t("Règles", "Rules")}</button>
      </div>
      {open && (
        <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && setOpen(null)}>
          <div className="card stack modal-box">
            <div className="row between">
              <h2 style={{ margin: 0 }}>{open === "rank" ? `🏆 ${t("Classement", "Leaderboard")}` : `📜 ${t("Règles du jeu", "Game rules")}`}</h2>
              <button className="btn ghost small" onClick={() => setOpen(null)} aria-label={t("Fermer", "Close")}>✕</button>
            </div>
            {open === "rank" ? <Ranking room={room} myName={myName} roomOnly={roomOnly} /> : <Rules />}
            {open === "rules" && room?.french && (
              <p className="notice small">{t("Dans cette salle créée par un élève, le mot secret et les indices sont en français.", "In this room created by a student, the secret word and the clues are in French.")}</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/** Page du jeu : bouton « Classement » seul (les règles sont dans le bandeau commun). */
export function RankButton({ myName }: { myName?: string | null }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn ghost small" onClick={() => setOpen(true)}>🏆 {t("Classement", "Leaderboard")}</button>
      {open && <Modal title={`🏆 ${t("Classement", "Leaderboard")}`} onClose={() => setOpen(false)}><Ranking myName={myName} /></Modal>}
    </>
  );
}

const medal = (i: number) => (i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}`);

export function Ranking({ room, myName, roomOnly }: { room?: RoomView | null; myName?: string | null; roomOnly?: boolean }) {
  const { t } = useLang();
  const [tab, setTab] = useState<"room" | "all">(room ? "room" : "all");
  const all = usePoll(tab === "all" ? () => api<{ rows: RankRow[] }>("/api/imposter/leaderboard").then((d) => d.rows) : null, 4000);

  const rows: RankRow[] =
    tab === "room" && room
      ? [...room.players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).map((p) => ({ name: p.name, score: p.score, room: room.name, roomId: room.id }))
      : all.data ?? [];
  const me = (myName ?? "").toLowerCase();

  return (
    <>
      {!roomOnly && <div className="rank-tabs">
        <button className={tab === "room" ? "active" : ""} disabled={!room} onClick={() => setTab("room")}>
          {t("Cette salle", "This room")}{room ? ` (${room.name})` : ""}
        </button>
        <button className={tab === "all" ? "active" : ""} onClick={() => setTab("all")}>{t("Toutes les salles", "All rooms")}</button>
      </div>}
      {tab === "all" && !all.data && !all.error && <p className="muted pulse">{t("Chargement…", "Loading…")}</p>}
      {tab === "all" && all.error && <div className="error">{all.error.message}</div>}
      {rows.length === 0 && (tab === "room" || all.data) && <p className="muted">{t("Personne n'a encore de points.", "Nobody has any points yet.")}</p>}
      <ol className="rank">
        {rows.map((r, i) => (
          <li key={r.roomId + r.name} className={r.name.toLowerCase() === me ? "me" : ""}>
            <span className="pos">{medal(i)}</span>
            <span className="who">
              {r.name}
              {tab === "all" && <span className="small muted"> · {r.room}</span>}
            </span>
            <span className="pts">{r.score} pt{r.score > 1 ? "s" : ""}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

export function Rules() {
  const { lang } = useLang();
  return <div className="rules">{lang === "fr" ? <RulesFr /> : <RulesEn />}</div>;
}

function RulesFr() {
  return (
    <>
      <h3>🎯 Le but</h3>
      <p>Tout le monde reçoit le même mot anglais, <b>sauf l'imposteur</b>. Les joueurs doivent le trouver ; l'imposteur doit passer inaperçu.</p>
      <h3>🔁 Une manche</h3>
      <ol>
        <li><b>Indice</b> : chacun son tour, dis 1 ou 2 mots <b>en anglais</b> liés au mot secret (pas le mot lui-même, pas un indice déjà dit).</li>
        <li><b>Vote</b> : vote pour le joueur que tu soupçonnes.</li>
        <li>Le plus désigné est éliminé. Égalité : personne.</li>
      </ol>
      <h3>🏁 Qui gagne ?</h3>
      <ul>
        <li>Tous les imposteurs éliminés → <b>les joueurs gagnent</b>.</li>
        <li>Plus que 3 joueurs (ou presque autant de joueurs que d'imposteurs) → <b>l'imposteur gagne</b>.</li>
      </ul>
      <p className="small muted">Selon la salle, l'imposteur ne reçoit rien, la catégorie, ou un mot proche (il ne sait alors pas qu'il est l'imposteur). Il peut y avoir plusieurs imposteurs.</p>
      <h3>⭐ Les points</h3>
      <table className="tally">
        <tbody>
          <tr><td>Tu votes pour un imposteur</td><td className="gold">+{POINTS.goodVote}</td></tr>
          <tr><td>Imposteur : tu survis à un vote</td><td className="gold">+{POINTS.imposterSurvives}</td></tr>
          <tr><td>Ton équipe gagne (même éliminé)</td><td className="gold">+{POINTS.crewWin}</td></tr>
          <tr><td>Imposteur : tu gagnes (même éliminé)</td><td className="gold">+{POINTS.imposterWin}</td></tr>
        </tbody>
      </table>
      <p className="small muted">💡 Sois assez précis pour prouver que tu connais le mot, mais pas trop ! {MIN_PLAYERS} joueurs minimum.</p>
    </>
  );
}

function RulesEn() {
  return (
    <>
      <h3>🎯 The goal</h3>
      <p>Everyone gets the same English word, <b>except the imposter</b>. The players must find them; the imposter must blend in.</p>
      <h3>🔁 A round</h3>
      <ol>
        <li><b>Clue</b>: one at a time, say 1 or 2 words <b>in English</b> linked to the secret word (not the word itself, not a clue already given).</li>
        <li><b>Vote</b>: vote for the player you suspect.</li>
        <li>The player with the most votes is out. Tie: nobody.</li>
      </ol>
      <h3>🏁 Who wins?</h3>
      <ul>
        <li>All imposters out → <b>the players win</b>.</li>
        <li>Only 3 players left (or almost as many players as imposters) → <b>the imposter wins</b>.</li>
      </ul>
      <p className="small muted">Depending on the room, the imposter gets nothing, the category, or a similar word (then they don't know they are the imposter). There can be several imposters.</p>
      <h3>⭐ Points</h3>
      <table className="tally">
        <tbody>
          <tr><td>You vote for an imposter</td><td className="gold">+{POINTS.goodVote}</td></tr>
          <tr><td>Imposter: you survive a vote</td><td className="gold">+{POINTS.imposterSurvives}</td></tr>
          <tr><td>Your team wins (even if out)</td><td className="gold">+{POINTS.crewWin}</td></tr>
          <tr><td>Imposter: you win (even if out)</td><td className="gold">+{POINTS.imposterWin}</td></tr>
        </tbody>
      </table>
      <p className="small muted">💡 Be precise enough to prove you know the word, but not too much! At least {MIN_PLAYERS} players.</p>
    </>
  );
}
