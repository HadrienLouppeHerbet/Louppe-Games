"use client";
import { useEffect, useState } from "react";
import { api, usePoll } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { MIN_PLAYERS, POINTS, type RankRow, type RoomView } from "@/lib/imposter/logic";

/** Boutons « Classement » et « Règles », disponibles à tout moment dans L'Imposteur. */
export default function ImposterTools({ room, myName }: { room?: RoomView | null; myName?: string | null }) {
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
            {open === "rank" ? <Ranking room={room} myName={myName} /> : <Rules />}
            {open === "rules" && room?.french && (
              <p className="notice small">{t("Dans cette salle créée par un élève, le mot secret et les indices sont en français.", "In this room created by a student, the secret word and the clues are in French.")}</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}

const medal = (i: number) => (i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}`);

function Ranking({ room, myName }: { room?: RoomView | null; myName?: string | null }) {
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
      <div className="rank-tabs">
        <button className={tab === "room" ? "active" : ""} disabled={!room} onClick={() => setTab("room")}>
          {t("Cette salle", "This room")}{room ? ` (${room.name})` : ""}
        </button>
        <button className={tab === "all" ? "active" : ""} onClick={() => setTab("all")}>{t("Toutes les salles", "All rooms")}</button>
      </div>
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
      <p>Tous les joueurs reçoivent le même mot secret en anglais… sauf un : <b>l'imposteur</b>. Les joueurs doivent le démasquer, l'imposteur doit se fondre dans le groupe.</p>
      <p className="small muted">Selon la salle, l'imposteur ne reçoit rien, reçoit seulement la catégorie du mot, ou reçoit un mot proche (dans ce cas, il ne sait même pas qu'il est l'imposteur !).</p>
      <p className="small muted">Le formateur peut mettre <b>plusieurs imposteurs</b> (jusqu'à 7 dans une grande partie) : ils ne savent pas qui sont les autres. Leur nombre est affiché au début de la partie.</p>
      <p className="small muted">Tu ne peux être que dans <b>une seule salle à la fois</b> : en rejoignant une salle, tu quittes celle où tu attendais.</p>
      <h3>🔁 Une manche</h3>
      <ol>
        <li><b>Indices</b> : chacun son tour, dans l'ordre affiché, donne 1 ou 2 mots <b>en anglais</b> en rapport avec le mot secret. Interdit de dire le mot lui-même ou de redonner un indice déjà dit dans la partie !</li>
        <li><b>Vote</b> : quand tout le monde a parlé, chaque joueur vote pour celui qu'il soupçonne. On peut changer son vote tant que tout le monde n'a pas voté.</li>
        <li><b>Résultat</b> : le joueur qui a le plus de voix est éliminé. En cas d'égalité, personne n'est éliminé.</li>
      </ol>
      <h3>🏁 Fin de la partie</h3>
      <ul>
        <li>Si l'imposteur est éliminé (ou <b>tous</b> les imposteurs, s'il y en a plusieurs), <b>les joueurs gagnent</b>.</li>
        <li>S'il ne reste que <b>3 joueurs</b> et que l'imposteur est toujours là, <b>l'imposteur gagne</b>. Avec plusieurs imposteurs : ils gagnent quand il ne reste pas plus d'un joueur de l'équipe de plus qu'eux (par exemple 2 imposteurs contre 3).</li>
        <li>Sinon, une nouvelle manche commence.</li>
        <li><b>À 3 joueurs</b> (1 imposteur contre 2), il n'y a <b>qu'une seule manche</b> : si le vote n'élimine pas l'imposteur, il gagne.</li>
      </ul>
      <h3>⭐ Les points</h3>
      <table className="tally">
        <tbody>
          <tr><td>Tu votes pour un imposteur</td><td className="gold">+{POINTS.goodVote}</td></tr>
          <tr><td>Imposteur : tu survis à un vote</td><td className="gold">+{POINTS.imposterSurvives}</td></tr>
          <tr><td>Les joueurs gagnent (chaque membre de l'équipe, même éliminé)</td><td className="gold">+{POINTS.crewWin}</td></tr>
          <tr><td>L'imposteur gagne (chaque imposteur, même éliminé)</td><td className="gold">+{POINTS.imposterWin}</td></tr>
        </tbody>
      </table>
      <p className="small muted">Les points s'additionnent d'une partie à l'autre dans la même salle. Il faut au moins {MIN_PLAYERS} joueurs pour jouer.</p>
      <h3>💡 Conseils</h3>
      <ul>
        <li>Joueurs : soyez précis pour prouver que vous connaissez le mot… mais pas trop, sinon l'imposteur le devine !</li>
        <li>Imposteur : écoute bien les premiers indices et reste vague.</li>
      </ul>
    </>
  );
}

function RulesEn() {
  return (
    <>
      <h3>🎯 The goal</h3>
      <p>All players get the same secret word in English… except one: <b>the imposter</b>. The players must unmask them, the imposter must blend in.</p>
      <p className="small muted">Depending on the room, the imposter gets nothing, only the category of the word, or a similar word (in that case, they don't even know they are the imposter!).</p>
      <p className="small muted">Your teacher can add <b>several imposters</b> (up to 7 in a big game): they don't know who the others are. Their number is shown at the start of the game.</p>
      <p className="small muted">You can only be in <b>one room at a time</b>: joining a room makes you leave the one you were waiting in.</p>
      <h3>🔁 A round</h3>
      <ol>
        <li><b>Clues</b>: one at a time, in the order shown, each player gives 1 or 2 words <b>in English</b> related to the secret word. Saying the word itself, or repeating a clue already given in the game, is not allowed!</li>
        <li><b>Vote</b>: once everyone has spoken, each player votes for the person they suspect. You can change your vote until everyone has voted.</li>
        <li><b>Result</b>: the player with the most votes is eliminated. If there is a tie, nobody is eliminated.</li>
      </ol>
      <h3>🏁 End of the game</h3>
      <ul>
        <li>If the imposter is eliminated (or <b>all</b> the imposters, if there are several), <b>the players win</b>.</li>
        <li>If only <b>3 players</b> are left and the imposter is still there, <b>the imposter wins</b>. With several imposters: they win when the crew outnumbers them by one player at most (for example 2 imposters against 3).</li>
        <li>Otherwise, a new round starts.</li>
        <li><b>With 3 players</b> (1 imposter against 2), there is <b>only one round</b>: if the vote doesn't eliminate the imposter, the imposter wins.</li>
      </ul>
      <h3>⭐ Points</h3>
      <table className="tally">
        <tbody>
          <tr><td>You vote for an imposter</td><td className="gold">+{POINTS.goodVote}</td></tr>
          <tr><td>Imposter: you survive a vote</td><td className="gold">+{POINTS.imposterSurvives}</td></tr>
          <tr><td>The players win (each team member, even if eliminated)</td><td className="gold">+{POINTS.crewWin}</td></tr>
          <tr><td>The imposter wins (each imposter, even eliminated)</td><td className="gold">+{POINTS.imposterWin}</td></tr>
        </tbody>
      </table>
      <p className="small muted">Points add up from one game to the next in the same room. At least {MIN_PLAYERS} players are needed.</p>
      <h3>💡 Tips</h3>
      <ul>
        <li>Players: be precise enough to prove you know the word… but not too precise, or the imposter will guess it!</li>
        <li>Imposter: listen carefully to the first clues and stay vague.</li>
      </ul>
    </>
  );
}
