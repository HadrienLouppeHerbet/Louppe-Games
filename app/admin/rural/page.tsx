"use client";
import Link from "next/link";
import { useState } from "react";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import { StepTimer } from "@/components/StepTimer";
import { TempoPick } from "@/components/Tempo";
import type { Speed } from "@/lib/timer";
import { Arrivals, Board, BuildingIcon, EventCard, kEuros, nextPhaseName, PhaseBar, ProfileCard, Ranking, TeamName, TerritoryComparison, YearReport } from "@/components/rural/Rural";
import { BUILDINGS, DEFAULT_ROUNDS, EVENTS, EVENT_IDS, MAP_VARIANTS, mapName, PHASE_INFO, RULES, TERRITORIES, TERRITORY_IDS } from "@/lib/rural/config";
import { gameMinutes, MAX_PLAYERS, MAX_ROUNDS, MIN_ROUNDS, ROUND_OPTIONS, MIN_PLAYERS, MIN_TEAMS, PHASE_NAMES, type RoomView, type TeamView } from "@/lib/rural/logic";

type Settings = { teams: number; rounds: number; maxPurchases: number; speed: Speed };
type Act = (b: Record<string, unknown>) => Promise<void>;

const def: AdminDef<RoomView, Settings> = {
  slug: "rural",
  title: "🚜 Rural Empire",
  roomWord: "salle",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultPlayers: 24,
  defaults: { teams: 3, rounds: DEFAULT_ROUNDS, maxPurchases: RULES.maxPurchases, speed: "normal" },
  fields: (s, set) => (
    <>
      <div className="field">
        <label>Communes / équipes ({s.teams}) — 3 ou 6 pour comparer les trois territoires</label>
        <input type="range" min={MIN_TEAMS} max={6} value={s.teams} onChange={(e) => set({ ...s, teams: Number(e.target.value) })} />
      </div>
      <div className="field">
        <label>Années ({s.rounds}) — environ {gameMinutes(s.rounds, s.speed)} min de jeu</label>
        <input type="range" min={MIN_ROUNDS} max={MAX_ROUNDS} value={s.rounds} onChange={(e) => set({ ...s, rounds: Number(e.target.value) })} />
      </div>
      <div className="field">
        <label>Bâtiments achetés au maximum par an ({s.maxPurchases})</label>
        <input type="range" min={1} max={3} value={s.maxPurchases} onChange={(e) => set({ ...s, maxPurchases: Number(e.target.value) })} />
      </div>
      <div className="field">
        <TempoPick slug="rural" value={s.speed} onChange={(v) => set({ ...s, speed: v })} />
      </div>
      <p className="small muted" style={{ margin: "6px 0 0" }}>
        Chaque phase est chronométrée (environ 9 min par année au tempo normal, 6 en rapide, 14 en tranquille) et dure tout son chrono, même si tout le monde a fini ; à la fin du temps, la partie passe à la phase suivante.
        Vous pouvez mettre le chrono en pause, ajouter 30 s ou passer la phase. Dans la salle d'attente, le nombre de communes va de 2 à la moitié des élèves, puis une commune par élève.
      </p>
    </>
  ),
  phaseLabel: (r) => (r.phase === "lobby" || r.phase === "end" ? PHASE_NAMES[r.phase] : `Année ${r.round} · ${PHASE_NAMES[r.phase]}${r.paused ? " · ⏸" : ""}`),
  summary: (r) => `${r.players.length}/${r.maxPlayers} élèves · ${r.teams.length} communes`,
  panel: (r, act, busy) => <Panel r={r} act={act} busy={busy} />,
};

function Panel({ r, act, busy }: { r: RoomView; act: Act; busy: boolean }) {
  const [confirmEnd, setConfirmEnd] = useState(false);
  const inGame = r.phase !== "lobby" && r.phase !== "end";
  return (
    <>
      {!r.solo && r.phase !== "end" && (
        <StepTimer slug="rural" timer={r.timer} serverNow={r.serverNow} speed={r.settings.speed ?? "normal"} lobby={r.phase === "lobby"} canManage act={act} skipLabel="Phase suivante" />
      )}
      <div className="card row between">
        <span className="small">Le plateau à projeter (événement, habitants, cartes des communes, bilans, classement) :</span>
        <Link className="btn" href={`/admin/rural/${r.id}/ecran`} target="_blank">📺 Écran de classe</Link>
      </div>

      {(r.phase === "lobby" || r.phase === "end") && (
        <>
          <TeamsEditor r={r} act={act} busy={busy} />
          <div className="card stack">
            <h3 style={{ margin: 0 }}>⚙️ Paramètres</h3>
            <div className="row">
              <label className="small">Années{" "}
                <select value={r.settings.rounds} disabled={busy} onChange={(e) => act({ action: "settings", rounds: Number(e.target.value) })}>
                  {ROUND_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className="small">Achats par an{" "}
                <select value={r.settings.maxPurchases} disabled={busy} onChange={(e) => act({ action: "settings", maxPurchases: Number(e.target.value) })}>
                  {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
            </div>
          </div>
          <div className="card row between">
            <span className="small">🧪 Partie de test : chaque commune reçoit au moins 2 joueurs (des IA qui proposent, votent et placent).</span>
            <button className="btn secondary" disabled={busy || !r.players.some((p) => !p.bot)} onClick={() => act({ action: "startBots" })}>🤖 Lancer avec des IA</button>
          </div>
        </>
      )}

      {inGame && (
        <>
          <PhaseBar room={r} />
          <div className="card stack">
            <div className="row between">
              <b>{PHASE_INFO[r.phase as keyof typeof PHASE_INFO].emoji} {PHASE_NAMES[r.phase]} — {PHASE_INFO[r.phase as keyof typeof PHASE_INFO].todo}</b>
            </div>
            <div className="row">
              <button className="btn" disabled={busy} onClick={() => act({ action: "next" })}>▶ Passer à : {nextPhaseName(r)}</button>
              {r.paused ? (
                <button className="btn secondary" disabled={busy} onClick={() => act({ action: "resume" })}>▶ Reprendre</button>
              ) : (
                <button className="btn secondary" disabled={busy} onClick={() => act({ action: "pause" })}>⏸ Pause (bloque les téléphones)</button>
              )}
              <label className="small">Années{" "}
                <select value={r.settings.rounds} disabled={busy} onChange={(e) => act({ action: "settings", rounds: Number(e.target.value) })}>
                  {ROUND_OPTIONS.filter((n) => n >= r.round).map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              {confirmEnd ? (
                <>
                  <button className="btn danger" disabled={busy} onClick={() => { setConfirmEnd(false); act({ action: "finish" }); }}>Confirmer la fin</button>
                  <button className="btn ghost" onClick={() => setConfirmEnd(false)}>Annuler</button>
                </>
              ) : (
                <button className="btn ghost" disabled={busy} onClick={() => setConfirmEnd(true)}>🏁 Terminer la partie</button>
              )}
            </div>
            <PhaseStatus r={r} act={act} busy={busy} />
          </div>
          {!r.solo && <MoveDuringGame r={r} act={act} busy={busy} />}
        </>
      )}

      {r.phase === "end" && (
        <div className="card stack">
          <h3 style={{ margin: 0 }}>🏁 Bilan final</h3>
          <Ranking room={r} final />
          <h4 style={{ margin: "8px 0 0" }}>Comparaison des territoires</h4>
          <TerritoryComparison room={r} />
        </div>
      )}

      {r.phase !== "lobby" && (
        <>
          <div className="card"><h3 style={{ marginTop: 0 }}>Classement</h3><Ranking room={r} final={r.phase === "end"} /></div>
          <Board room={r} showDrafts />
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Journal</h3>
            <ol className="log">{[...r.log].reverse().map((l, i) => <li key={i}>{l.text}</li>)}</ol>
          </div>
        </>
      )}
    </>
  );
}

/** Ce que l'enseignant a besoin de voir pendant la phase en cours. */
function PhaseStatus({ r, act, busy }: { r: RoomView; act: Act; busy: boolean }) {
  if (r.phase === "event" || r.phase === "profiles")
    return (
      <div className="stack">
        {r.event && <EventCard event={r.event} />}
        <label className="small">🔁 Changer l'événement de l'année{" "}
          <select value={r.event ?? ""} disabled={busy} onChange={(e) => act({ action: "event", event: e.target.value })}>
            {EVENT_IDS.map((e) => <option key={e} value={e}>{EVENTS[e].emoji} {EVENTS[e].name}{EVENTS[e].land ? ` (${TERRITORIES[EVENTS[e].land!].name})` : ""}</option>)}
          </select>
        </label>
        {r.phase === "profiles" && (
          <div className="stack" style={{ gap: 6 }}>
            {r.profiles.map((p, i) => (
              <div key={p}>
                <ProfileCard profile={p} />
                <div className="small" style={{ paddingLeft: 12 }}>{r.teams.map((t) => <span key={t.id} style={{ marginRight: 12 }}><TeamName team={t} /> {t.checks[i]?.ok ? "✅" : "❌"}</span>)}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  if (r.phase === "proposals" || r.phase === "discussion" || r.phase === "vote") return <Plans r={r} />;
  if (r.phase === "placement")
    return (
      <div className="stack" style={{ gap: 6 }}>
        {r.teams.map((t) => <PlacementStatus key={t.id} t={t} r={r} />)}
        <p className="small muted" style={{ margin: 0 }}>Si vous passez à la suite avant la fin, les bâtiments non placés le sont automatiquement au meilleur endroit.</p>
      </div>
    );
  if (r.phase === "settle")
    return <div className="re-board">{r.teams.map((t) => <div key={t.id} className="re-commune" style={{ ["--team" as string]: t.color }}><TeamName team={t} /><Arrivals room={r} teamId={t.id} /></div>)}</div>;
  if (r.phase === "summary")
    return <div className="re-board">{r.teams.map((t) => <div key={t.id} className="re-commune" style={{ ["--team" as string]: t.color }}><TeamName team={t} /><YearReport room={r} teamId={t.id} /></div>)}</div>;
  return null;
}

function PlacementStatus({ t, r }: { t: TeamView; r: RoomView }) {
  const bought = r.pending?.find((x) => x.teamId === t.id)?.bought ?? [];
  const placed = Object.keys(t.drafts).length;
  return (
    <div className="small">
      <TeamName team={t} /> ·{" "}
      {!bought.length ? "rien acheté" : !t.reserveCount ? "✅ construit" : `📍 ${placed}/${t.reserveCount} placés`}
      {t.placerName && <> · 🏗️ architecte : <b>{t.placerName}</b></>}
    </div>
  );
}

/** Changer un élève de commune pendant la partie (absent, équipe déséquilibrée…). */
function MoveDuringGame({ r, act, busy }: { r: RoomView; act: Act; busy: boolean }) {
  return (
    <details className="card">
      <summary><b>👥 Modifier les équipes</b></summary>
      <p className="small muted">L'élève déplacé perd son idée et son vote de l'année en cours ; il rejoint sa nouvelle commune tout de suite. S'il était l'architecte de l'année, l'élève suivant prend la main. Une commune ne peut pas rester vide.</p>
      <div className="stack" style={{ gap: 4 }}>
        {r.players.filter((p) => !p.bot).map((p) => (
          <div key={p.id} className="row between small">
            <span>{p.name}</span>
            <select value={p.teamId ?? ""} disabled={busy} onChange={(e) => act({ action: "move", target: p.id, team: e.target.value })} aria-label={`Équipe de ${p.name}`}>
              {r.teams.map((o) => <option key={o.id} value={o.id}>{o.symbol} {o.name}</option>)}
            </select>
          </div>
        ))}
      </div>
    </details>
  );
}

/** Équipes : ajouter / retirer des communes, les renommer, territoires, déplacer les élèves, choix libre des élèves. */
function TeamsEditor({ r, act, busy }: { r: RoomView; act: Act; busy: boolean }) {
  const [names, setNames] = useState<Record<string, string>>({});
  const free = r.settings.teamChoice !== false;
  return (
    <div className="card stack">
      <div className="row between">
        <h3 style={{ margin: 0 }}>Communes et équipes</h3>
        <span className="row">
          {r.oneEach ? (
            <button className="btn secondary small" disabled={busy} onClick={() => act({ action: "removeTeam", team: r.teams[r.teams.length - 1]?.id })}>👥 Communes partagées</button>
          ) : (
            <button className="btn secondary small" disabled={busy} onClick={() => act({ action: "addTeam" })} title="De 2 communes jusqu'à une commune par élève">
              {r.teams.length + 1 > r.maxSharedTeams ? "👤 Une commune par élève" : "➕ Ajouter une commune"}
            </button>
          )}
          <button className="btn secondary small" disabled={busy} onClick={() => act({ action: "spread" })}>🗺️ Un territoire de chaque</button>
          <button className="btn secondary small" disabled={busy || !r.players.length} onClick={() => act({ action: "autoTeams" })}>🔀 Répartir les élèves</button>
        </span>
      </div>
      <label className="check small">
        <input type="checkbox" checked={free} disabled={busy} onChange={(e) => act({ action: "settings", teamChoice: e.target.checked })} />
        {" "}Les élèves choisissent eux-mêmes leur commune (au plus {r.teamCap} par commune) — vous pouvez toujours les déplacer ici.
      </label>
      <p className="small muted" style={{ margin: 0 }}>Les équipes choisissent leur territoire sur leur téléphone ; vous pouvez l'imposer ici. Avec au moins un territoire de chaque sorte, le bilan final compare campagne, montagne et littoral.</p>
      {r.teams.map((t) => (
        <div key={t.id} className="re-commune" style={{ ["--team" as string]: t.color }}>
          <div className="row">
            <TeamName team={t} />
            <input
              value={names[t.id] ?? t.name}
              maxLength={30}
              style={{ flex: 1, minWidth: 140 }}
              aria-label={`Nom de la commune ${t.name}`}
              onChange={(e) => setNames({ ...names, [t.id]: e.target.value })}
              onBlur={() => names[t.id] !== undefined && names[t.id] !== t.name && act({ action: "rename", team: t.id, name: names[t.id] })}
            />
            <select value={t.territory} disabled={busy} onChange={(e) => act({ action: "territory", team: t.id, territory: e.target.value })} aria-label={`Territoire de ${t.name}`}>
              {TERRITORY_IDS.map((l) => <option key={l} value={l}>{TERRITORIES[l].emoji} {TERRITORIES[l].name}</option>)}
            </select>
            <select value={t.variant} disabled={busy} onChange={(e) => act({ action: "map", team: t.id, variant: Number(e.target.value) })} aria-label={`Carte de ${t.name}`}>
              {Array.from({ length: MAP_VARIANTS }, (_, v) => <option key={v} value={v}>🗺️ Carte {v + 1} : {mapName(t.territory, v)}</option>)}
            </select>
            <button
              className="btn ghost small"
              disabled={busy || r.teams.length <= MIN_TEAMS}
              title={t.members.length ? "Retirer la commune (ses élèves vont dans les autres)" : "Retirer la commune"}
              aria-label={`Retirer la commune ${t.name}`}
              onClick={() => act({ action: "removeTeam", team: t.id })}
            >🗑️</button>
          </div>
          <div className="stack" style={{ gap: 4 }}>
            {r.players.filter((p) => p.teamId === t.id).map((p) => (
              <div key={p.id} className="row between small">
                <span>{p.name}</span>
                <select value={t.id} disabled={busy} onChange={(e) => act({ action: "move", target: p.id, team: e.target.value })} aria-label={`Équipe de ${p.name}`}>
                  {r.teams.map((o) => <option key={o.id} value={o.id}>{o.symbol} {o.name}</option>)}
                </select>
              </div>
            ))}
            {!t.members.length && <span className="small muted">Aucun élève</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

/** L'enseignant voit toutes les idées et leurs voix. */
function Plans({ r }: { r: RoomView }) {
  return (
    <div className="stack" style={{ gap: 8 }}>
      {r.teams.map((t) => {
        const plans = r.proposals.filter((p) => p.teamId === t.id);
        return (
          <div key={t.id} className="small">
            <TeamName team={t} /> · {plans.length} idée{plans.length > 1 ? "s" : ""}{r.phase === "vote" ? ` · ${t.voted}/${t.members.length} votes` : ""}
            {plans.map((p) => (
              <div key={p.id} style={{ paddingLeft: 18 }}>
                • {p.author} : {p.buildings.length ? <>{p.buildings.map((b) => <span key={b}><BuildingIcon b={b} size={18} /> {BUILDINGS[b].name} </span>)} — {kEuros(p.cost)}</> : "💰 économiser (ne rien acheter)"}
                {r.phase === "vote" && p.buildings.length > 0 && <b> · {p.votes} 🗳️</b>}
              </div>
            ))}
            {r.phase === "vote" && <div style={{ paddingLeft: 18 }}>• Ne rien acheter <b>· {r.noneVotes[t.id] ?? 0} 🗳️</b></div>}
          </div>
        );
      })}
    </div>
  );
}

export default function AdminRural() {
  return <SimpleAdmin def={def} />;
}
