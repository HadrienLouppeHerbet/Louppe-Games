"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Lobby, RulesButton, useGameRoom } from "@/components/common";
import StudentBar from "@/components/StudentBar";
import { amHost, HostBar } from "@/components/HostRoom";
import RoomChat from "@/components/RoomChat";
import { StepTimer } from "@/components/StepTimer";
import { Who } from "@/components/AvatarView";
import {
  Arrivals, Board, BuildingCard, BuildingIcon, CommuneCard, EventCard, ForecastLine, Indicators, IsoMap, kEuros, nextPhaseName, PhaseBar, PhaseHint,
  HelpBadge, PreviewInfo, ProfileCard, ProfilesReminder, Ranking, Resources, RuralRules, TeamName, teamById, TerrainLegend, TerritoryBadge, TerritoryPicker, TONE_INFO, YearReport,
} from "@/components/rural2/Rural";
import { useSession } from "@/lib/client";
import { BUILDINGS, buildingsFor, type BuildingId } from "@/lib/rural2/config";
import { bestSpot, cellsFor, type Dir, type Placed } from "@/lib/rural2/board";
import { available, planCost, priceOf, type ProposalView, type RoomView, type TeamView } from "@/lib/rural2/logic";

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

export default function RuralGame() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const { room, error, act, join, forget } = useGameRoom<RoomView>("rural2", id);
  const notFound = (error as { status?: number } | null)?.status === 404;

  return (
    <>
      <StudentBar session={session} back={{ href: "/rural2", label: "← Salles" }} />
      <main className="container stack" style={{ maxWidth: 960 }}>
        {notFound && <div className="card center"><h2>Cette salle n'existe plus.</h2><Link className="btn" href="/rural2">Retour</Link></div>}
        {error && !notFound && <div className="error">Problème de connexion : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">Chargement…</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0, fontSize: "clamp(1.8rem, 6vw, 2.6rem)" }}>{room.name}</h1>
              <RulesButton><RuralRules /></RulesButton>
            </div>
            <RoomChat game="rural2" room={room} act={act} />
            <HostBar slug="rural2" room={room} session={session} act={act} minPlayers={2} buttons={[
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
              <StepTimer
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
                <Lobby
                  players={room.players}
                  maxPlayers={room.maxPlayers}
                  autoStart={room.autoStart}
                host={(room as { host?: string | null }).host}
                  meId={room.me?.id ?? null}
                  canJoin={!!session?.student}
                  onJoin={join}
                  onLeave={async () => { await act({ action: "leave" }); forget(); router.push("/rural2"); }}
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
  return (
    <>
      <PhaseBar room={room} />
      <div className="row between">
        <span className="row" style={{ gap: 10 }}><TeamName team={team} big /> <TerritoryBadge land={team.territory} /></span>
        <Resources team={team} />
      </div>
      <PhaseHint room={room} />
      {team.placerName && room.phase !== "settle" && room.phase !== "summary" && (
        <div className="small center">
          🏗️ Architecte de l'année (place les bâtiments) : <b>{team.placer === room.me?.id ? "toi !" : team.placerName}</b>
        </div>
      )}
      {room.paused && <div className="notice center">⏸ L'enseignant a mis le jeu en pause.</div>}

      {room.phase === "event" && room.event && (
        <>
          <EventCard event={room.event} team={team} />
          <MapCard team={team} />
        </>
      )}
      {room.phase === "profiles" && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>👥 Qui veut venir habiter chez vous ?</h2>
          {room.profiles.map((p, i) => <ProfileCard key={p} profile={p} check={team.checks[i]} />)}
          <Indicators ind={team.stats.ind} />
        </div>
      )}
      {["proposals", "discussion", "vote", "placement"].includes(room.phase) && <ProfilesReminder room={room} team={team} open={room.phase !== "placement"} />}
      {(room.phase === "proposals" || room.phase === "discussion") && <Ideas room={room} team={team} act={act} />}
      {room.phase === "vote" && <VotePanel room={room} team={team} act={act} />}
      {room.phase === "placement" && <Placement room={room} team={team} act={act} />}
      {room.phase === "settle" && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>🏠 Installation des habitants</h2>
          <Arrivals room={room} teamId={team.id} />
          <Indicators ind={team.stats.ind} before={room.pending?.find((x) => x.teamId === team.id)?.before.ind} mods={team.mods} />
        </div>
      )}
      {room.phase === "summary" && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>📊 Bilan de l'année {room.round}</h2>
          <YearReport room={room} teamId={team.id} />
        </div>
      )}
      {(room.phase === "settle" || room.phase === "summary") && <MapCard team={team} />}
    </>
  );
}

function MapCard({ team }: { team: TeamView }) {
  return (
    <div className="card stack">
      <IsoMap territory={team.territory} variant={team.variant} buildings={team.buildings} />
      <TerrainLegend territory={team.territory} variant={team.variant} />
    </div>
  );
}

const describe = (list: BuildingId[]) => list.map((b) => `${BUILDINGS[b].emoji} ${BUILDINGS[b].name}`).join(" + ");

/** Phases 3 et 4 : mon idée (1 ou 2 bâtiments), puis les idées de l'équipe en direct. */
function Ideas({ room, team, act }: { room: RoomView; team: TeamView; act: Act }) {
  const mine = room.proposals.find((p) => p.playerId === room.me?.id);
  const [draft, setDraft] = useState<BuildingId[]>(mine?.buildings ?? []);
  const { busy, err, run, setErr } = useRun(act);
  const max = room.settings.maxPurchases;
  const cost = planCost(room, draft);
  const changed = JSON.stringify(draft) !== JSON.stringify(mine?.buildings ?? []);
  const saving = !!mine && !mine.buildings.length;
  const owned = (b: BuildingId) => team.buildings.some((x) => x.b === b);
  const blocked = (b: BuildingId) => {
    const B = BUILDINGS[b];
    if (draft.includes(b)) return null;
    if (B.unique && owned(b)) return "déjà construit";
    if (draft.length >= max) return `${max} maximum`;
    if (priceOf(room, b) > team.budget - cost) return "trop cher";
    return null;
  };
  const save = () => {
    setDraft([]);
    run({ action: "plan", buildings: [] });
  };
  const toggle = (b: BuildingId) => {
    setErr(null);
    if (draft.includes(b)) setDraft(draft.filter((x) => x !== b));
    else if (!blocked(b)) setDraft([...draft, b]);
  };
  const unlocked = available(team.territory, room.round);
  const later = buildingsFor(team.territory).filter((b) => !unlocked.includes(b));
  const newThisYear = unlocked.filter((b) => BUILDINGS[b].from === room.round && room.round > 1);
  const teamPlans = room.proposals.filter((p) => p.teamId === team.id);

  return (
    <>
      {room.phase === "discussion" && <TeamIdeas room={room} team={team} plans={teamPlans} />}
      <div className="card stack">
        <div className="row between">
          <h2 style={{ margin: 0 }}>💡 {room.phase === "proposals" ? "Ton idée" : "Modifier ton idée"}</h2>
          <span className={cost > team.budget ? "error" : "badge"}>💶 {kEuros(cost)} / {kEuros(team.budget)}</span>
        </div>
        <div className="row" style={{ gap: 6 }}>
          {draft.length ? draft.map((b) => (
            <span key={b} className="chip"><BuildingIcon b={b} size={24} /> {BUILDINGS[b].name} <button className="btn ghost small" onClick={() => toggle(b)} aria-label={`Retirer ${BUILDINGS[b].name}`}>✕</button></span>
          )) : saving ? <span className="chip">💰 Économiser : ne rien acheter cette année</span>
            : <span className="muted small">Touche jusqu'à {max} bâtiment{max > 1 ? "s" : ""} dans le catalogue ci-dessous, ou propose d'économiser.</span>}
        </div>
        <ForecastLine team={team} list={draft} profiles={room.profiles} />
        {err && <div className="error">{err}</div>}
        <div className="row">
          <button className="btn" disabled={busy || !draft.length || !changed} onClick={() => run({ action: "plan", buildings: draft })}>
            📨 {mine ? "Changer mon idée" : room.phase === "proposals" ? "Je propose" : "Proposer à mon équipe"}
          </button>
          {!saving && <button className="btn ghost" disabled={busy} onClick={save}>💰 Je propose d'économiser</button>}
          {mine && !changed && <span className="small gold">✅ Idée enregistrée{room.phase === "proposals" ? " (personne ne la voit encore)" : ""}</span>}
          {mine && <button className="btn ghost small" disabled={busy} onClick={() => { setDraft([]); run({ action: "withdraw" }); }}>Retirer mon idée</button>}
        </div>
      </div>

      <div className="card stack">
        <h3 style={{ margin: 0 }}>🏗️ Catalogue{newThisYear.length ? <span className="badge gold" style={{ marginLeft: 8 }}>🆕 {newThisYear.length} nouveau{newThisYear.length > 1 ? "x" : ""}</span> : null}</h3>
        <p className="small muted" style={{ margin: 0 }}>Touche une carte pour l'ajouter à ton idée. Rien n'est acheté ni placé maintenant.</p>
        <div className="re-catalog">
          {unlocked.map((b) => (
            <BuildingCard key={b} b={b} price={priceOf(room, b)} selected={draft.includes(b)} disabled={!!blocked(b)} why={blocked(b)} onClick={() => toggle(b)}>
              {BUILDINGS[b].from === room.round && room.round > 1 && <span className="badge gold">🆕 Nouveau</span>}
              <HelpBadge team={team} b={b} profiles={room.profiles} extra={draft.filter((x) => x !== b)} />
            </BuildingCard>
          ))}
        </div>
        {later.length > 0 && (
          <details>
            <summary className="small muted">🔒 Bientôt disponibles ({later.length})</summary>
            <div className="re-catalog" style={{ marginTop: 8 }}>
              {later.map((b) => <BuildingCard key={b} b={b} why={`disponible en année ${BUILDINGS[b].from}`} />)}
            </div>
          </details>
        )}
      </div>
    </>
  );
}

/** Concertation : les idées de l'équipe en direct (prénom, bâtiments, prix, effets, habitants attirés). */
function TeamIdeas({ room, team, plans }: { room: RoomView; team: TeamView; plans: ProposalView[] }) {
  const silent = room.players.filter((p) => p.teamId === team.id && !plans.some((x) => x.playerId === p.id));
  return (
    <div className="card stack">
      <h2 style={{ margin: 0 }}>💬 Les idées de ton équipe ({plans.length})</h2>
      {plans.map((p) => (
        <div key={p.id} className={`re-idea ${p.playerId === room.me?.id ? "mine" : ""}`}>
          <div className="row between">
            <b>{p.author}{p.playerId === room.me?.id && " (toi)"}</b>
            <span className="badge">💶 {kEuros(p.cost)}</span>
          </div>
          <div className="row" style={{ gap: 6 }}>
            {p.buildings.length ? p.buildings.map((b) => <span key={b} className="chip small"><BuildingIcon b={b} size={22} /> {BUILDINGS[b].name}</span>)
              : <span className="chip small">💰 Économiser : ne rien acheter, garder l'argent pour plus tard</span>}
          </div>
          <ForecastLine team={team} list={p.buildings} profiles={room.profiles} />
        </div>
      ))}
      {!plans.length && <p className="muted small" style={{ margin: 0 }}>Aucune idée pour l'instant.</p>}
      {silent.length > 0 && <p className="small muted" style={{ margin: 0 }}>Pas encore d'idée : {silent.map((p) => p.name).join(", ")}</p>}
    </div>
  );
}

/** Vote : une idée de l'équipe ou « ne rien acheter », modifiable jusqu'à ce que l'enseignant passe à la suite. */
function VotePanel({ room, team, act }: { room: RoomView; team: TeamView; act: Act }) {
  const { busy, err, run } = useRun(act);
  const ideas = room.proposals.filter((p) => p.teamId === team.id);
  const plans = ideas.filter((p) => p.buildings.length);
  const savers = ideas.filter((p) => !p.buildings.length).map((p) => p.author);
  const myVote = room.me?.vote;
  return (
    <div className="card stack">
      <div className="row between">
        <h2 style={{ margin: 0 }}>🗳️ Que construit votre commune ?</h2>
        <span className="badge">{team.voted} / {team.members.length} ont voté</span>
      </div>
      <div>
        {plans.map((p) => (
          <button key={p.id} className={`re-plan ${myVote === p.id ? "on" : ""}`} disabled={busy} onClick={() => run({ action: "vote", choice: p.id })}>
            <span>
              {myVote === p.id ? "✅ " : ""}{describe(p.buildings)}
              <span className="small muted"> · {kEuros(p.cost)} · idée de {p.author}</span>
              <ForecastLine team={team} list={p.buildings} profiles={room.profiles} />
            </span>
            <span className="re-plan-votes">{p.votes} 🗳️</span>
          </button>
        ))}
        <button className={`re-plan ${myVote === "none" ? "on" : ""}`} disabled={busy} onClick={() => run({ action: "vote", choice: "none" })}>
          <span>
            {myVote === "none" ? "✅ " : ""}💰 Ne rien acheter cette année (on garde les {kEuros(team.budget)} pour plus tard)
            {savers.length > 0 && <span className="small muted"> · idée de {savers.join(", ")}</span>}
          </span>
          <span className="re-plan-votes">{room.noneVotes[team.id] ?? 0} 🗳️</span>
        </button>
      </div>
      {myVote ? <div className="small gold center">Ton vote est enregistré. Tu peux encore changer d'avis.</div> : <div className="small center pulse">Tu n'as pas encore voté.</div>}
      {err && <div className="error">{err}</div>}
    </div>
  );
}

/** Phase 6 : l'architecte de l'année place les bâtiments achetés et valide ; les autres suivent la carte en direct. */
function Placement({ room, team, act }: { room: RoomView; team: TeamView; act: Act }) {
  const { busy, err, run, setErr } = useRun(act);
  const [sel, setSel] = useState<string | null>(null);
  // bâtiment de 2 parcelles : 4 orientations (0° ↘, 90° ↙, 180° ↖, 270° ↗) ; l'axe donne les parcelles, le demi-tour retourne la façade
  const [rot, setRot] = useState(0);
  const dir: Dir = rot % 2 ? "y" : "x";
  const flip = rot >= 2;
  const [cursor, setCursor] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const zoomBox = useRef<HTMLDivElement>(null);
  // carte agrandie : on la centre (elle s'ouvrirait sinon sur son coin gauche, vide)
  useEffect(() => {
    const el = zoomBox.current;
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, [zoom]);
  const item = team.reserve.find((x) => x.id === sel) ?? null;
  // le premier bâtiment pas encore placé est sélectionné d'office
  useEffect(() => {
    if (!item && team.reserve.length) setSel((team.reserve.find((x) => !team.drafts[x.id]) ?? team.reserve[0]).id);
  }, [item, team.reserve, team.drafts]);
  // tourner garde la parcelle choisie : le bâtiment pivote sur place
  useEffect(() => setCursor(null), [sel]);
  const drafts = Object.entries(team.drafts).map(([id, d]) => ({ id, b: team.reserve.find((x) => x.id === id)?.b ?? ("parc" as BuildingId), cells: d.cells, flip: d.flip, label: d.byName }));
  // les autres bâtiments (construits + brouillons, sauf celui qu'on déplace)
  const others: Placed[] = useMemo(() => [...team.buildings, ...drafts.filter((d) => d.id !== sel)], [team.buildings, drafts, sel]);
  const cells = item && cursor !== null ? cellsFor(item.b, cursor, dir) : null;
  const allPlaced = team.reserve.length > 0 && team.reserve.every((x) => team.drafts[x.id]);
  const isPlacer = team.placer === room.me?.id;

  if (!team.reserve.length)
    return (
      <div className="card stack center">
        <h2 style={{ margin: 0 }}>📍 Placement</h2>
        <p className="muted" style={{ margin: 0 }}>{room.pending?.find((x) => x.teamId === team.id)?.bought.length ? "✅ Vos bâtiments sont construits ! Attendez la suite." : "Rien à placer cette année."}</p>
        <IsoMap territory={team.territory} variant={team.variant} buildings={team.buildings} />
      </div>
    );

  if (!isPlacer)
    return (
      <div className="card stack">
        <h2 style={{ margin: 0 }}>📍 {team.placerName ?? "L'architecte"} place les bâtiments</h2>
        <p className="small" style={{ margin: 0 }}>
          Cette année, c'est <b>{team.placerName}</b> qui décide où construire. Regarde la carte en direct et conseille-le à voix haute !
          L'année prochaine, ce sera peut-être toi.
        </p>
        <div className="re-reserve">
          {team.reserve.map((x) => (
            <div key={x.id} className="re-reserve-item">
              <BuildingIcon b={x.b} size={36} />
              <span>
                <b>{BUILDINGS[x.b].name}</b>
                <span className="small">{team.drafts[x.id] ? "📍 placé (pas encore validé)" : "⏳ à placer"}{BUILDINGS[x.b].size === 2 ? " · 2 parcelles" : ""}</span>
              </span>
            </div>
          ))}
        </div>
        <IsoMap territory={team.territory} variant={team.variant} buildings={team.buildings} drafts={drafts} />
        <TerrainLegend territory={team.territory} variant={team.variant} />
        <details>
          <summary className="small muted">Indicateurs actuels</summary>
          <Indicators ind={team.stats.ind} />
        </details>
      </div>
    );

  return (
    <div className="card stack">
      <h2 style={{ margin: 0 }}>📍 Où construire ? <span className="badge gold">🏗️ Tu es l'architecte de l'année</span></h2>
      <div className="re-reserve">
        {team.reserve.map((x) => (
          <button key={x.id} className={`re-reserve-item ${sel === x.id ? "on" : ""}`} onClick={() => setSel(x.id)}>
            <BuildingIcon b={x.b} size={36} />
            <span>
              <b>{BUILDINGS[x.b].name}</b>
              <span className="small">{team.drafts[x.id] ? "📍 placé" : "⏳ à placer"}{BUILDINGS[x.b].size === 2 ? " · 2 parcelles" : ""}</span>
            </span>
          </button>
        ))}
      </div>
      {item && (
        <div className="row small">
          <span>Touche une parcelle de la carte pour voir l'effet de <b>{BUILDINGS[item.b].emoji} {BUILDINGS[item.b].name}</b>.</span>
          {BUILDINGS[item.b].size === 2 && <button className="btn secondary small" onClick={() => setRot((rot + 1) % 4)}>↻ Tourner ({["↘", "↙", "↖", "↗"][rot]} {rot * 90}°)</button>}
          <button className="btn secondary small" onClick={() => {
            const s = bestSpot({ territory: team.territory, variant: team.variant, population: team.population, buildings: others }, item.b, others);
            if (!s) return setErr("Plus aucune place possible pour ce bâtiment.");
            setErr(null);
            setRot(s.dir === "y" ? 1 : 0);
            // le changement de sens remet le curseur à zéro : on le pose juste après
            setTimeout(() => setCursor(s.anchor), 0);
          }}>💡 Meilleure place</button>
        </div>
      )}
      <div className="re-tones small">{(["good", "neutral", "bad", "no"] as const).map((t) => <span key={t}>{TONE_INFO[t].emoji} {TONE_INFO[t].text}</span>)}</div>
      <div className="row small re-zoom-bar">
        <span>🔍 Taille de la carte :</span>
        {[1, 1.5, 2].map((z) => <button key={z} className={`btn small ${zoom === z ? "" : "ghost"}`} onClick={() => setZoom(z)}>{z === 1 ? "normale" : `×${z}`}</button>)}
      </div>
      <div className="re-zoom" ref={zoomBox}>
        <IsoMap
          territory={team.territory}
          variant={team.variant}
          buildings={team.buildings}
          drafts={drafts.filter((d) => !(item && d.id === item.id && cursor !== null))}
          placing={item ? { b: item.b, dir, flip, others, population: team.population } : null}
          cursor={cells}
          onCell={(i) => { setErr(null); setCursor(i); }}
          style={zoom > 1 ? { width: `${zoom * 100}%`, maxWidth: "none" } : undefined}
        />
      </div>
      <TerrainLegend territory={team.territory} variant={team.variant} />
      {item && cursor !== null && (
        <div className="re-place-bar">
          <PreviewInfo team={team} b={item.b} cells={cells} others={others} profiles={room.profiles} mods={team.mods} />
          <div className="row">
            <button className="btn" disabled={busy || !cells} onClick={async () => {
              if (!(await run({ action: "place", item: item.id, cell: cursor, dir, flip }))) return;
              setCursor(null);
              // on passe au bâtiment suivant qui reste à placer
              const next = team.reserve.find((x) => x.id !== item.id && !team.drafts[x.id]);
              if (next) setSel(next.id);
            }}>📍 Placer ici</button>
            <button className="btn ghost small" onClick={() => setCursor(null)}>Annuler</button>
          </div>
        </div>
      )}
      {item && team.drafts[item.id] && cursor === null && (
        <button className="btn ghost small" disabled={busy} onClick={() => run({ action: "unplace", item: item.id })}>↩ Remettre {BUILDINGS[item.b].name} dans la réserve</button>
      )}
      {err && <div className="error">{err}</div>}
      <div className="re-approve">
        <button className="btn" disabled={busy || !allPlaced} onClick={() => run({ action: "approve" })}>
          ✅ Valider le placement
        </button>
        <span className="small">
          {allPlaced ? "Ton équipe voit la carte : écoute ses conseils, puis valide. Les bâtiments seront construits." : "Place tous les bâtiments avant de valider."}
        </span>
      </div>
      <details>
        <summary className="small muted">Indicateurs actuels</summary>
        <Indicators ind={team.stats.ind} />
      </details>
    </div>
  );
}
