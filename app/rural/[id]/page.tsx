"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Lobby, RulesButton, useGameRoom } from "@/components/common";
import StudentBar from "@/components/StudentBar";
import { Who } from "@/components/AvatarView";
import {
  BuildingEffects, CommuneCard, CommuneMap, EventCard, IndicatorBars, kEuros, PhaseBar, ProfileCard, Ranking, RoundResult, RuralRules,
  score1, TeamName, teamById,
} from "@/components/rural/Rural";
import { useSession } from "@/lib/client";
import { BUILDINGS, BUILDING_IDS, RULES, type BuildingId } from "@/lib/rural/config";
import { planCost, type Purchase, type RoomView, type TeamView } from "@/lib/rural/logic";

type Act = (b: Record<string, unknown>) => Promise<void>;

export default function RuralGame() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const { room, error, act, join, forget } = useGameRoom<RoomView>("rural", id);
  const notFound = (error as { status?: number } | null)?.status === 404;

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
            {room.phase === "lobby" ? (
              <>
                <Lobby
                  players={room.players}
                  maxPlayers={room.maxPlayers}
                  autoStart={room.autoStart}
                  meId={room.me?.id ?? null}
                  canJoin={!!session?.student}
                  onJoin={join}
                  onLeave={async () => { await act({ action: "leave" }); forget(); router.push("/rural"); }}
                />
                <Teams room={room} />
              </>
            ) : (
              <Playing room={room} act={act} />
            )}
          </>
        )}
      </main>
    </>
  );
}

/** Les communes et leurs élèves (salle d'attente). */
function Teams({ room }: { room: RoomView }) {
  return (
    <div className="re-board">
      {room.teams.map((t) => (
        <div key={t.id} className={`re-commune ${room.me?.teamId === t.id ? "mine" : ""}`} style={{ ["--team" as string]: t.color }}>
          <TeamName team={t} />
          {room.me?.teamId === t.id && <div className="small gold">C'est ta commune !</div>}
          <div className="players">
            {room.players.filter((p) => p.teamId === t.id).map((p) => <span key={p.id} className="chip small"><Who p={p} /></span>)}
            {!t.members.length && <span className="small muted">Personne pour l'instant</span>}
          </div>
        </div>
      ))}
    </div>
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
          {team && room.winners.includes(team.id) && <div className="gold">Bravo, ta commune est la plus équilibrée ! 🌾</div>}
        </div>
        <div className="card"><h3>Classement final</h3><Ranking room={room} final /></div>
        {team && <CommuneCard room={room} team={team} mine />}
      </>
    );
  if (!team)
    return (
      <>
        <PhaseBar room={room} />
        <div className="notice center">Tu regardes la partie : tu n'es dans aucune commune.</div>
        {room.event && <EventCard event={room.event} />}
        <div className="re-board">{room.teams.map((t) => <CommuneCard key={t.id} room={room} team={t} />)}</div>
      </>
    );
  return (
    <>
      <PhaseBar room={room} />
      <div className="row between">
        <TeamName team={team} big />
        <span className="row" style={{ gap: 14, fontWeight: 800 }}>
          <span>💶 {kEuros(team.budget)}</span>
          <span>👥 {team.population}/{team.capacity}</span>
          <span className="re-score">⭐ {score1(team.score)}</span>
        </span>
      </div>

      {room.phase === "event" && room.event && (
        <div className="stack">
          <EventCard event={room.event} />
          {room.profile && <ProfileCard profile={room.profile} />}
          <p className="muted small center" style={{ margin: 0 }}>Préparez-vous : la concertation commence dans un instant.</p>
        </div>
      )}
      {room.phase === "discussion" && <PlanBuilder room={room} team={team} act={act} />}
      {room.phase === "vote" && <VotePanel room={room} team={team} act={act} />}
      {room.phase === "build" && <Building room={room} team={team} />}
      {room.phase === "summary" && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>📊 Bilan de l'année {room.round}</h2>
          <RoundResult room={room} teamId={team.id} />
          {room.profile && <ProfileCard profile={room.profile} to={room.rounds.at(-1)?.profileTo ?? null} room={room} />}
        </div>
      )}

      {room.phase !== "discussion" && <CommuneCard room={room} team={team} mine />}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Indicateurs</h3>
        <IndicatorBars ind={team.ind} />
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Classement</h3>
        <Ranking room={room} />
      </div>
    </>
  );
}

const describe = (purchases: Purchase[]) => purchases.map((p) => `${BUILDINGS[p.b].emoji} ${BUILDINGS[p.b].name} (empl. ${p.slot + 1})`).join(" + ");

/** Concertation : composer un plan (1 ou 2 bâtiments + emplacements) et voir ceux de l'équipe. */
function PlanBuilder({ room, team, act }: { room: RoomView; team: TeamView; act: Act }) {
  const mine = room.proposals.find((p) => p.playerId === room.me?.id);
  const [draft, setDraft] = useState<Purchase[]>(mine?.purchases ?? []);
  const [picking, setPicking] = useState<BuildingId | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  useEffect(() => setSent(false), [draft]);

  const cost = planCost(draft);
  const free = team.slots.filter((s) => !s).length - draft.length;
  const blocked = (b: BuildingId) => {
    const B = BUILDINGS[b];
    if (B.unique && (team.slots.includes(b) || draft.some((d) => d.b === b))) return "déjà construit";
    if (B.cost > team.budget - cost) return "trop cher";
    if (draft.length >= RULES.maxPurchases) return "2 maximum";
    if (free <= 0) return "plus de place";
    return null;
  };
  const pick = (slot: number) => {
    setErr(null);
    const at = draft.findIndex((d) => d.slot === slot);
    if (at >= 0) return setDraft(draft.filter((_, i) => i !== at)); // toucher un bâtiment prévu le retire
    if (!picking) return setErr("Choisis d'abord un bâtiment dans le catalogue.");
    setDraft([...draft, { b: picking, slot }]);
    setPicking(null);
  };
  async function run(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await act(body);
      setSent(body.action === "plan");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const teamPlans = room.proposals.filter((p) => p.teamId === team.id);

  return (
    <>
      <div className="card stack">
        <h2 style={{ margin: 0 }}>💬 Concertation : proposez un plan</h2>
        <p className="small muted" style={{ margin: 0 }}>Discutez avec ton équipe. Choisis 1 ou 2 bâtiments, puis touche un emplacement libre sur le plan. Toucher un bâtiment prévu le retire.</p>
        {picking && <div className="notice small center">👉 Touche un emplacement libre pour placer : <b>{BUILDINGS[picking].emoji} {BUILDINGS[picking].name}</b> <button className="btn ghost small" onClick={() => setPicking(null)}>Annuler</button></div>}
        <div style={{ maxWidth: 520, margin: "0 auto", width: "100%" }}>
          <CommuneMap team={team} planned={draft} onPick={pick} picking={!!picking} />
        </div>
        <div className="row between">
          <span><b>Mon plan :</b> {draft.length ? describe(draft) : <span className="muted">vide</span>}</span>
          <span className={cost > team.budget ? "error" : ""}>💶 {kEuros(cost)} / {kEuros(team.budget)}</span>
        </div>
        {err && <div className="error">{err}</div>}
        <div className="row">
          <button className="btn" disabled={busy || !draft.length || !!picking} onClick={() => run({ action: "plan", purchases: draft })}>
            📨 {mine ? "Mettre à jour mon plan" : "Proposer ce plan"}
          </button>
          {mine && <button className="btn ghost small" disabled={busy} onClick={() => { setDraft([]); run({ action: "withdraw" }); }}>Retirer mon plan</button>}
          {sent && <span className="small gold">✅ Plan envoyé à ton équipe</span>}
        </div>
      </div>

      <div className="card stack">
        <h3 style={{ margin: 0 }}>🏗️ Catalogue</h3>
        <div className="re-catalog">
          {BUILDING_IDS.map((b) => {
            const B = BUILDINGS[b];
            const why = blocked(b);
            return (
              <button key={b} className={`re-build ${picking === b ? "on" : ""}`} disabled={!!why} onClick={() => { setErr(null); setPicking(b); }} title={B.hint}>
                <span className="re-build-icon" aria-hidden="true">{B.emoji}</span>
                <span className="re-build-name">{B.name}{B.unique ? " ①" : ""}</span>
                <span className="re-build-meta">{kEuros(B.cost)} · {B.income ? `+${kEuros(B.income)}/an` : "pas de revenu"}{why ? ` · ${why}` : ""}</span>
                <BuildingEffects b={b} />
              </button>
            );
          })}
        </div>
        <p className="small muted" style={{ margin: 0 }}>① : un seul par commune.</p>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>📋 Plans de ton équipe ({teamPlans.length})</h3>
        {!teamPlans.length && <p className="muted small" style={{ margin: 0 }}>Aucun plan pour l'instant.</p>}
        {teamPlans.map((p) => (
          <div key={p.id} className="re-plan">
            <span><b>{p.author}</b>{p.playerId === room.me?.id && " (toi)"} : {describe(p.purchases)}</span>
            <span className="re-plan-votes">{kEuros(p.cost)}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/** Vote : un plan de l'équipe ou « ne rien acheter », modifiable jusqu'à la clôture. */
function VotePanel({ room, team, act }: { room: RoomView; team: TeamView; act: Act }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const plans = room.proposals.filter((p) => p.teamId === team.id);
  const myVote = room.me?.vote;
  async function choose(choice: string) {
    setErr(null);
    setBusy(true);
    try {
      await act({ action: "vote", choice });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card stack">
      <div className="row between">
        <h2 style={{ margin: 0 }}>🗳️ Vote</h2>
        <span className="badge">{team.voted} / {team.members.length} ont voté</span>
      </div>
      <p className="small muted" style={{ margin: 0 }}>Choisis le plan que ta commune doit construire. Tu peux changer d'avis jusqu'à la fin du vote.</p>
      <div>
        {plans.map((p) => (
          <button key={p.id} className={`re-plan ${myVote === p.id ? "on" : ""}`} disabled={busy} onClick={() => choose(p.id)}>
            <span>
              {myVote === p.id ? "✅ " : ""}{describe(p.purchases)}
              <span className="small muted"> · {kEuros(p.cost)} · proposé par {p.author}</span>
            </span>
            <span className="re-plan-votes">{p.votes} 🗳️</span>
          </button>
        ))}
        <button className={`re-plan ${myVote === "none" ? "on" : ""}`} disabled={busy} onClick={() => choose("none")}>
          <span>{myVote === "none" ? "✅ " : ""}🚫 Ne rien acheter cette année (on garde l'argent)</span>
          <span className="re-plan-votes">{room.noneVotes[team.id] ?? 0} 🗳️</span>
        </button>
      </div>
      {!plans.length && <p className="small muted" style={{ margin: 0 }}>Personne n'a proposé de plan : votez « ne rien acheter ».</p>}
      {myVote ? <div className="small gold center">Ton vote est enregistré. Attends la fin du vote…</div> : <div className="small center pulse">Tu n'as pas encore voté.</div>}
      {err && <div className="error">{err}</div>}
    </div>
  );
}

function Building({ room, team }: { room: RoomView; team: TeamView }) {
  const tr = room.pending?.find((x) => x.teamId === team.id);
  return (
    <div className="card stack center">
      <h2 style={{ margin: 0 }}>🏗️ Construction</h2>
      {tr?.bought.length ? (
        <div className="big-result" style={{ fontSize: "1.3rem" }}>{describe(tr.bought)}</div>
      ) : (
        <div className="muted">Aucune construction cette année.</div>
      )}
      {tr?.notes.map((n, i) => <div key={i} className="small">{n}</div>)}
      {tr && tr.voters > 0 && <div className="small muted">Plan retenu avec {tr.votes} voix sur {tr.voters}.</div>}
    </div>
  );
}
