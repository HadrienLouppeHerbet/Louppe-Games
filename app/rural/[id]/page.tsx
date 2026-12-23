"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Lobby, RulesButton, useGameRoom } from "@/components/common";
import StudentBar from "@/components/StudentBar";
import { amHost, HostBar } from "@/components/HostRoom";
import RoomChat from "@/components/RoomChat";
import { StepTimer } from "@/components/StepTimer";
import { Who } from "@/components/AvatarView";
import { Board, CommuneCard, nextPhaseName, PhaseBar, Ranking, RuralRules, TeamName, teamById, TerritoryBadge, TerritoryPicker } from "@/components/rural/Rural";
import { RuralStudentApp } from "@/components/rural/StudentApp";
import { useSession } from "@/lib/client";
import { YEAR_PHASES } from "@/lib/rural/config";
import { gameMinutes, ROUND_OPTIONS, type RoomView } from "@/lib/rural/logic";

type Act = (b: Record<string, unknown>) => Promise<void>;

/** Appelle une action et garde son erreur à afficher. */
function useRun(act: Act) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function run(body: Record<string, unknown>) {
    setBusy(true);
    setErr(null);
    try {
      await act(body);
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, err, run, setErr };
}

function LobbyRules({ room, act, canManage }: { room: RoomView; act: Act; canManage: boolean }) {
  const { busy, err, run } = useRun(act);
  const { rounds, maxPurchases } = room.settings;
  return (
    <section className="card">
      <h3>Règles de la partie</h3>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
        <label>Durée de la partie{" "}
          <select disabled={!canManage || busy} value={rounds} onChange={(e) => run({ action: "lobbyRules", rounds: Number(e.target.value) })}>
            {ROUND_OPTIONS.map(n => <option key={n} value={n}>{n} ans</option>)}
          </select>
        </label>
        <label>Achats maximum par an{" "}
          <select disabled={!canManage || busy} value={maxPurchases} onChange={(e) => run({ action: "lobbyRules", maxPurchases: Number(e.target.value) })}>
            {[1, 2, 3].map(n => <option key={n} value={n}>{n} bâtiment{n > 1 ? "s" : ""}</option>)}
          </select>
        </label>
      </div>
      <p className="small muted">Durée estimée : environ {gameMinutes(rounds, room.settings.speed, room.settings.oneEach)} min (chaque phase dure tout son chrono).</p>
      {!canManage && <small>La personne qui organise la partie peut modifier ces règles.</small>}
      {err && <p role="alert">{err}</p>}
    </section>
  );
}

export default function RuralGame() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const { room, error, act, join, forget } = useGameRoom<RoomView>("rural", id);
  const notFound = (error as { status?: number } | null)?.status === 404;
  const myTeam = room ? teamById(room, room.me?.teamId) : undefined;

  // pendant l'année : écran plein téléphone, sans défilement (components/rural/StudentApp.tsx)
  if (room && myTeam && (YEAR_PHASES as readonly string[]).includes(room.phase))
    return (
      <>
        <RuralStudentApp room={room} team={myTeam} act={act} session={session} canManage={amHost(room, session) || !!session?.staff} />
        <RoomChat game="rural" room={room} act={act} />
      </>
    );

  return (
    <>
      <StudentBar session={session} back={{ href: "/rural", label: "← Salles" }} />
      <main className="container stack" style={{ maxWidth: 960 }}>
        {notFound && <div className="card center"><h2>Cette salle n'existe plus.</h2><Link className="btn" href="/rural">Retour</Link></div>}
        {error && !notFound && <div className="error">Problème de connexion : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">Chargement…</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0, fontSize: "clamp(1.8rem, 6vw, 2.6rem)" }}>{room.name}</h1>
              <RulesButton><RuralRules /></RulesButton>
            </div>
            <RoomChat game="rural" room={room} act={act} />
            <HostBar slug="rural" room={room} session={session} act={act} minPlayers={2} buttons={[
              {
                action: "addTeam",
                label: room.teams.length + 1 > room.maxSharedTeams ? "👤 Une commune par joueur" : `➕ ${room.teams.length + 1} communes`,
                show: room.phase === "lobby" && !room.oneEach,
              },
              {
                action: "removeTeam",
                label: room.oneEach ? `👥 Revenir à ${Math.max(2, Math.min(room.maxSharedTeams, room.teams.length - 1))} communes` : `➖ ${room.teams.length - 1} communes`,
                show: room.phase === "lobby" && (room.oneEach || room.teams.length > 2),
                body: { team: room.teams[room.teams.length - 1]?.id },
              },
              { action: "startBots", label: "🤖 Compléter avec des IA et lancer", show: room.phase === "lobby" },
            ]} />
            {!room.solo && room.phase !== "end" && (
              <StepTimer slug="rural"
                timer={room.timer}
                serverNow={room.serverNow}
                speed={room.settings.speed ?? "normal"}
                lobby={room.phase === "lobby"}
                canManage={amHost(room, session) || !!session?.staff}
                act={act}
                skipLabel="Phase suivante"
              />
            )}
            {room.phase === "lobby" ? (
              <>
                <LobbyRules room={room} act={act} canManage={amHost(room, session) || !!session?.staff} />
                <Lobby
                  players={room.players}
                  maxPlayers={room.maxPlayers}
                  autoStart={room.autoStart}
                host={(room as { host?: string | null }).host}
                  meId={room.me?.id ?? null}
                  canJoin={!!session?.student}
                game="rural"
                  onJoin={join}
                  onLeave={async () => { await act({ action: "leave" }); forget(); router.push("/rural"); }}
                />
                <Teams room={room} act={act} />
              </>
            ) : (
              <>
                {room.solo && room.me && <SoloBar room={room} act={act} />}
                <Playing room={room} act={act} />
                {room.solo && room.phase !== "end" && (
                  <details className="card">
                    <summary><b>🤖 Voir toutes les communes</b></summary>
                    <Board room={room} meTeam={room.me?.teamId} />
                  </details>
                )}
              </>
            )}
          </>
        )}
      </main>
    </>
  );
}

/** Partie de test : passer à la phase suivante, rejouer à la fin. */
function SoloBar({ room, act }: { room: RoomView; act: Act }) {
  const { busy, err, run } = useRun(act);
  return (
    <div className="card row between">
      <span className="small">🧪 Partie de test : votre commune contre {room.teams.length - 1} communes jouées par des IA.</span>
      {room.phase === "end" ? (
        <button className="btn" disabled={busy} onClick={() => run({ action: "soloReplay" })}>🔁 Rejouer</button>
      ) : (
        <button className="btn" disabled={busy} onClick={() => run({ action: "soloNext" })}>⏭ Passer à : {nextPhaseName(room)}</button>
      )}
      {err && <div className="error">{err}</div>}
    </div>
  );
}

/** Salle d'attente : les communes, leurs élèves, le choix du territoire. */
function Teams({ room, act }: { room: RoomView; act: Act }) {
  const { busy, err, run } = useRun(act);
  const mine = room.teams.find((t) => t.id === room.me?.teamId);
  return (
    <>
      <div className="card stack">
        <h2 style={{ margin: 0 }}>👥 {room.me && room.teamChoice ? "Choisis ta commune" : "Les communes"}</h2>
        {room.me && (
          <p className="small muted" style={{ margin: 0 }}>
            {room.teamChoice
              ? `Tu peux en changer jusqu'au début de la partie (${room.teamCap} élèves au plus par commune). Ensuite, choisissez ensemble votre territoire.`
              : "C'est l'enseignant qui compose les équipes."}
          </p>
        )}
        {err && <div className="error">{err}</div>}
      <div className="re-board">
        {room.teams.map((t) => (
          <div key={t.id} className={`re-commune ${room.me?.teamId === t.id ? "mine" : ""}`} style={{ ["--team" as string]: t.color }}>
            <div className="re-commune-head">
              <TeamName team={t} />
              <TerritoryBadge land={t.territory} />
            </div>
            {room.me?.teamId === t.id && <div className="small gold">C'est ta commune !</div>}
            {room.me && room.teamChoice && room.me.teamId !== t.id && (
              <button className="btn secondary small" disabled={busy || t.members.length >= room.teamCap} onClick={() => run({ action: "team", team: t.id })}>
                {t.members.length >= room.teamCap ? "Complète" : "➡️ Rejoindre cette commune"}
              </button>
            )}
            <div className="players">
              {room.players.filter((p) => p.teamId === t.id).map((p) => <span key={p.id} className="chip small"><Who p={p} /></span>)}
              {!t.members.length && <span className="small muted">Personne pour l'instant</span>}
            </div>
          </div>
        ))}
      </div>
      </div>
      {mine && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>🗺️ Choisissez votre territoire</h2>
          <p className="small muted" style={{ margin: 0 }}>Toute l'équipe peut le changer jusqu'au début de la partie. Regardez bien la carte : chaque territoire a ses atouts et ses contraintes.</p>
          <TerritoryPicker team={mine} busy={busy} onPick={(land) => run({ action: "territory", team: mine.id, territory: land })} />
        </div>
      )}
    </>
  );
}

function Playing({ room, act }: { room: RoomView; act: Act }) {
  const team = teamById(room, room.me?.teamId);
  if (room.phase === "end")
    return (
      <>
        <div className="card center stack">
          <div style={{ fontSize: "3rem" }}>🏆</div>
          <div className="big-result">
            {room.winners.map((w) => teamById(room, w)!).map((t) => `${t.symbol} ${t.name}`).join(" et ")} {room.winners.length > 1 ? "remportent" : "remporte"} la partie !
          </div>
          {team && room.winners.includes(team.id) && <div className="gold">Bravo, votre commune a le meilleur score ! 🌾</div>}
        </div>
        <div className="card"><h3 style={{ marginTop: 0 }}>Classement final</h3><Ranking room={room} final /></div>
        {team && <CommuneCard room={room} team={team} mine />}
      </>
    );
  if (!team)
    return (
      <>
        <PhaseBar room={room} />
        <div className="notice center">Tu regardes la partie : tu n'es dans aucune commune.</div>
        <Board room={room} />
      </>
    );
  // l'année elle-même s'affiche dans RuralStudentApp
  return null;
}
