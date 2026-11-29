"use client";
import { useEffect, useState } from "react";
import { api, usePoll } from "@/lib/client";
import { MIN_PLAYERS, POINTS, type RankRow, type RoomView } from "@/lib/imposter/logic";

/** Boutons « Classement » et « Règles », disponibles à tout moment dans L'Imposteur. */
export default function ImposterTools({ room, myName }: { room?: RoomView | null; myName?: string | null }) {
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
        <button className="btn ghost small" onClick={() => setOpen("rank")}>🏆 Classement</button>
        <button className="btn ghost small" onClick={() => setOpen("rules")}>📜 Règles</button>
      </div>
      {open && (
        <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && setOpen(null)}>
          <div className="card stack modal-box">
            <div className="row between">
              <h2 style={{ margin: 0 }}>{open === "rank" ? "🏆 Classement" : "📜 Règles du jeu"}</h2>
              <button className="btn ghost small" onClick={() => setOpen(null)} aria-label="Fermer">✕</button>
            </div>
            {open === "rank" ? <Ranking room={room} myName={myName} /> : <Rules />}
          </div>
        </div>
      )}
    </>
  );
}

const medal = (i: number) => (i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}`);

function Ranking({ room, myName }: { room?: RoomView | null; myName?: string | null }) {
  const [tab, setTab] = useState<"room" | "all">(room ? "room" : "all");
  const all = usePoll(tab === "all" ? () => api<{ rows: RankRow[] }>("/api/imposter/leaderboard").then((d) => d.rows) : null, 4000);

  const rows: RankRow[] =
    tab === "room" && room
      ? [...room.players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).map((p) => ({ name: p.name, score: p.score, room: room.name, roomId: room.id }))
      : all.data ?? [];
  const me = (myName ?? "").toLowerCase();

  return (
    <>
      <div className="rank-tabs">
        <button className={tab === "room" ? "active" : ""} disabled={!room} onClick={() => setTab("room")}>
          {room ? `Cette salle (${room.name})` : "Cette salle"}
        </button>
        <button className={tab === "all" ? "active" : ""} onClick={() => setTab("all")}>Toutes les salles</button>
      </div>
      {tab === "all" && !all.data && !all.error && <p className="muted pulse">Chargement…</p>}
      {tab === "all" && all.error && <div className="error">{all.error.message}</div>}
      {rows.length === 0 && (tab === "room" || all.data) && <p className="muted">Personne n'a encore de points.</p>}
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
  return (
    <div className="rules">
      <h3>🎯 Le but</h3>
      <p>Tous les joueurs reçoivent le même mot secret en anglais… sauf un : <b>l'imposteur</b>. Les joueurs doivent le démasquer, l'imposteur doit se fondre dans le groupe.</p>
      <p className="small muted">Selon la salle, l'imposteur ne reçoit rien, reçoit seulement la catégorie du mot, ou reçoit un mot proche (dans ce cas, il ne sait même pas qu'il est l'imposteur !).</p>
      <h3>🔁 Une manche</h3>
      <ol>
        <li><b>Indices</b> : chacun son tour, dans l'ordre affiché, donne un mot ou une courte expression <b>en anglais</b> en rapport avec le mot secret. Interdit de dire le mot lui-même !</li>
        <li><b>Vote</b> : quand tout le monde a parlé, chaque joueur vote pour celui qu'il soupçonne. On peut changer son vote tant que tout le monde n'a pas voté.</li>
        <li><b>Résultat</b> : le joueur qui a le plus de voix est éliminé. En cas d'égalité, personne n'est éliminé.</li>
      </ol>
      <h3>🏁 Fin de la partie</h3>
      <ul>
        <li>Si l'imposteur est éliminé, <b>les joueurs gagnent</b>.</li>
        <li>S'il ne reste que <b>3 joueurs</b> et que l'imposteur est toujours là, <b>l'imposteur gagne</b>.</li>
        <li>Sinon, une nouvelle manche commence.</li>
      </ul>
      <h3>⭐ Les points</h3>
      <table className="tally">
        <tbody>
          <tr><td>Tu votes pour l'imposteur</td><td className="gold">+{POINTS.goodVote}</td></tr>
          <tr><td>Imposteur : tu survis à un vote</td><td className="gold">+{POINTS.imposterSurvives}</td></tr>
          <tr><td>Les joueurs gagnent (chaque membre de l'équipe, même éliminé)</td><td className="gold">+{POINTS.crewWin}</td></tr>
          <tr><td>L'imposteur gagne</td><td className="gold">+{POINTS.imposterWin}</td></tr>
        </tbody>
      </table>
      <p className="small muted">Les points s'additionnent d'une partie à l'autre dans la même salle. Il faut au moins {MIN_PLAYERS} joueurs pour jouer.</p>
      <h3>💡 Conseils</h3>
      <ul>
        <li>Joueurs : soyez précis pour prouver que vous connaissez le mot… mais pas trop, sinon l'imposteur le devine !</li>
        <li>Imposteur : écoute bien les premiers indices et reste vague.</li>
      </ul>
    </div>
  );
}
