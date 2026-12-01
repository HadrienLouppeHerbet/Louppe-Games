"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Lobby, RulesButton, useGameRoom } from "@/components/common";
import StudentBar from "@/components/StudentBar";
import { Who } from "@/components/AvatarView";
import {
  BuildingEffects, BuildingIcon, CommuneCard, CommuneMap, EventCard, IndicatorBars, kEuros, PhaseBar, Profiles, Ranking, RoundResult, RuralRules,
  score1, TeamName, teamById, TerritoryBadge, TerritoryPicker,
} from "@/components/rural/Rural";
import { useSession } from "@/lib/client";
import { BUILDINGS, buildingsFor, RULES, TERRITORIES, type BuildingId } from "@/lib/rural/config";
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
                <Teams room={room} act={act} />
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

/** Les communes, leurs élèves et leur territoire (salle d'attente) : chaque équipe choisit son décor. */
function Teams({ room, act }: { room: RoomView; act: Act }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function pick(team: string, territory: string) {
    setBusy(true);
    setErr(null);
    try {
      await act({ action: "territory", team, territory });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const mine = room.teams.find((t) => t.id === room.me?.teamId);
  return (
    <>
      {mine && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>🗺️ Choisissez votre territoire</h2>
          <p className="small muted" style={{ margin: 0 }}>Toute l'équipe peut le changer jusqu'au début de la partie. Mettez-vous d'accord !</p>
          <TerritoryPicker team={mine} busy={busy} onPick={(land) => pick(mine.id, land)} />
          {err && <div className="error">{err}</div>}
        </div>
      )}
      <div className="re-board">
        {room.teams.map((t) => (
          <div key={t.id} className={`re-commune ${room.me?.teamId === t.id ? "mine" : ""}`} style={{ ["--team" as string]: t.color }}>
            <div className="re-commune-head">
              <TeamName team={t} />
              <TerritoryBadge land={t.territory} />
            </div>
            {room.me?.teamId === t.id && <div className="small gold">C'est ton village !</div>}
            <div className="players">
              {room.players.filter((p) => p.teamId === t.id).map((p) => <span key={p.id} className="chip small"><Who p={p} /></span>)}
              {!t.members.length && <span className="small muted">Personne pour l'instant</span>}
            </div>
          </div>
        ))}
      </div>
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
          {team && room.winners.includes(team.id) && <div className="gold">Bravo, ton village a le meilleur score ! 🌾</div>}
        </div>
        <div className="card"><h3>Classement final</h3><Ranking room={room} final /></div>
        {team && <CommuneCard room={room} team={team} mine />}
      </>
    );
  if (!team)
    return (
      <>
        <PhaseBar room={room} />
        <div className="notice center">Tu regardes la partie : tu n'es dans aucun village.</div>
        {room.event && <EventCard event={room.event} />}
        <div className="re-board">{room.teams.map((t) => <CommuneCard key={t.id} room={room} team={t} />)}</div>
      </>
    );
  return (
    <>
      <PhaseBar room={room} />
      <div className="row between">
        <span className="row" style={{ gap: 10 }}><TeamName team={team} big /> <TerritoryBadge land={team.territory} /></span>
        <span className="row" style={{ gap: 14, fontWeight: 800 }}>
          <span>💶 {kEuros(team.budget)}</span>
          <span>👥 {team.population}/{team.capacity}</span>
          <span className="re-score">⭐ {score1(team.score)}</span>
        </span>
      </div>

      {room.phase === "event" && room.event && (
        <div className="stack">
          <EventCard event={room.event} />
          <Profiles room={room} />
          <p className="muted small center" style={{ margin: 0 }}>Lisez bien : la discussion commence dans un instant.</p>
        </div>
      )}
      {room.phase === "discussion" && <PlanBuilder room={room} team={team} act={act} />}
      {room.phase === "vote" && <VotePanel room={room} team={team} act={act} />}
      {room.phase === "build" && <Building room={room} team={team} />}
      {room.phase === "summary" && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>📊 Bilan de l'année {room.round}</h2>
          <RoundResult room={room} teamId={team.id} />
          <Profiles room={room} result />
        </div>
      )}

      {room.phase !== "discussion" && <CommuneCard room={room} team={team} mine />}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Jauges</h3>
        <IndicatorBars ind={team.ind} />
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Classement</h3>
        <Ranking room={room} />
      </div>
    </>
  );
}

const describe = (purchases: { b: BuildingId }[]) => purchases.map((p) => `${BUILDINGS[p.b].emoji} ${BUILDINGS[p.b].name}`).join(" + ");

/** Concertation : choisir 1 ou 2 bâtiments (placés automatiquement) et voir les propositions de l'équipe. */
function PlanBuilder({ room, team, act }: { room: RoomView; team: TeamView; act: Act }) {
  const mine = room.proposals.find((p) => p.playerId === room.me?.id);
  const [draft, setDraft] = useState<BuildingId[]>(mine?.purchases.map((p) => p.b) ?? []);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  useEffect(() => setSent(false), [draft]);

  const cost = planCost(draft.map((b) => ({ b, slot: 0 })));
  const freeSlots = team.slots.map((b, i) => (b ? -1 : i)).filter((i) => i >= 0);
  const planned: Purchase[] = draft.map((b, i) => ({ b, slot: freeSlots[i] ?? -1 }));
  const blocked = (b: BuildingId) => {
    const B = BUILDINGS[b];
    if (draft.includes(b) && B.unique) return null; // déjà choisi : on peut le retirer
    if (B.unique && team.slots.includes(b)) return "déjà construit";
    if (draft.length >= RULES.maxPurchases) return "2 maximum";
    if (B.cost > team.budget - cost) return "trop cher";
    if (freeSlots.length - draft.length <= 0) return "plus de place";
    return null;
  };
  const toggle = (b: BuildingId) => {
    setErr(null);
    const at = draft.lastIndexOf(b);
    if (at >= 0 && (BUILDINGS[b].unique || blocked(b))) return setDraft(draft.filter((_, i) => i !== at));
    if (!blocked(b)) setDraft([...draft, b]);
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
  const options = buildingsFor(team.territory);

  return (
    <>
      <div className="card stack">
        <h2 style={{ margin: 0 }}>💬 Discutez, puis proposez 1 ou 2 bâtiments</h2>
        <p className="small muted" style={{ margin: 0 }}>Touche un bâtiment du catalogue pour l'ajouter, et touche « retirer » pour l'enlever. Il se place tout seul sur ton village.</p>
        <div style={{ maxWidth: 520, margin: "0 auto", width: "100%" }}>
          <CommuneMap team={team} planned={planned} />
        </div>
        <div className="row between">
          <span className="row" style={{ gap: 6 }}>
            <b>Ma proposition :</b>
            {draft.length ? draft.map((b, i) => (
              <span key={i} className="chip small">{BUILDINGS[b].emoji} {BUILDINGS[b].name} <button className="btn ghost small" onClick={() => setDraft(draft.filter((_, k) => k !== i))} aria-label={`Retirer ${BUILDINGS[b].name}`}>retirer</button></span>
            )) : <span className="muted">rien pour l'instant</span>}
          </span>
          <span className={cost > team.budget ? "error" : ""}>💶 {kEuros(cost)} / {kEuros(team.budget)}</span>
        </div>
        {err && <div className="error">{err}</div>}
        <div className="row">
          <button className="btn" disabled={busy || !draft.length} onClick={() => run({ action: "plan", buildings: draft })}>
            📨 {mine ? "Changer ma proposition" : "Proposer à mon équipe"}
          </button>
          {mine && <button className="btn ghost small" disabled={busy} onClick={() => { setDraft([]); run({ action: "withdraw" }); }}>Retirer ma proposition</button>}
          {sent && <span className="small gold">✅ Envoyé à ton équipe</span>}
        </div>
      </div>

      <div className="card stack">
        <h3 style={{ margin: 0 }}>🏗️ Catalogue</h3>
        <div className="re-catalog">
          {options.map((b) => {
            const B = BUILDINGS[b];
            const why = blocked(b);
            const n = draft.filter((x) => x === b).length;
            return (
              <button key={b} className={`re-build ${n ? "on" : ""} ${B.land ? "exclusive" : ""}`} disabled={!!why} onClick={() => toggle(b)} title={B.hint}>
                <BuildingIcon b={b} size={44} />
                <span className="re-build-name">{n ? `✅ ${n > 1 ? `×${n} ` : ""}` : ""}{B.name}{B.unique ? " ①" : ""}</span>
                {B.land && <span className="re-build-only">{TERRITORIES[B.land].emoji} Seulement en {TERRITORIES[B.land].name.toLowerCase()}</span>}
                <span className="re-build-meta">{kEuros(B.cost)} · {B.income ? `+${kEuros(B.income)}/an` : "pas de revenu"}{why ? ` · ${why}` : ""}</span>
                <BuildingEffects b={b} />
                <span className="re-build-hint">{B.hint}</span>
              </button>
            );
          })}
        </div>
        <p className="small muted" style={{ margin: 0 }}>① : un seul par village.</p>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>📋 Propositions de ton équipe ({teamPlans.length})</h3>
        {!teamPlans.length && <p className="muted small" style={{ margin: 0 }}>Aucune proposition pour l'instant.</p>}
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
      <p className="small muted" style={{ margin: 0 }}>Vote pour ce que ton village doit construire. Tu peux changer d'avis jusqu'à la fin.</p>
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
      {!plans.length && <p className="small muted" style={{ margin: 0 }}>Personne n'a rien proposé : votez « ne rien acheter ».</p>}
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
      {tr && tr.voters > 0 && <div className="small muted">Choisi avec {tr.votes} voix sur {tr.voters}.</div>}
    </div>
  );
}
