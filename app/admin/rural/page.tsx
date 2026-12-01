"use client";
import Link from "next/link";
import { useState } from "react";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import { Board, kEuros, PhaseClock, Ranking, TeamName } from "@/components/rural/Rural";
import { BUILDINGS, DEFAULT_DURATIONS, DEFAULT_ROUNDS, TERRITORIES, TERRITORY_IDS } from "@/lib/rural/config";
import { MAX_PLAYERS, MAX_TEAMS, MIN_PLAYERS, MIN_TEAMS, PHASE_NAMES, type RoomView } from "@/lib/rural/logic";

type Settings = { teams: number; rounds: number; discussion: number; vote: number };
type Act = (b: Record<string, unknown>) => Promise<void>;

const def: AdminDef<RoomView, Settings> = {
  slug: "rural",
  title: "🚜 Rural Empire",
  roomWord: "salle",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultPlayers: 24,
  defaults: { teams: 4, rounds: DEFAULT_ROUNDS, discussion: DEFAULT_DURATIONS.discussion, vote: DEFAULT_DURATIONS.vote },
  fields: (s, set) => (
    <>
      <div className="field">
        <label>Communes / équipes ({s.teams})</label>
        <input type="range" min={MIN_TEAMS} max={MAX_TEAMS} value={s.teams} onChange={(e) => set({ ...s, teams: Number(e.target.value) })} />
      </div>
      <div className="field">
        <label>Années / manches ({s.rounds})</label>
        <input type="range" min={3} max={10} value={s.rounds} onChange={(e) => set({ ...s, rounds: Number(e.target.value) })} />
      </div>
      <div className="field">
        <label>Concertation ({s.discussion} s)</label>
        <input type="range" min={30} max={240} step={10} value={s.discussion} onChange={(e) => set({ ...s, discussion: Number(e.target.value) })} />
      </div>
      <div className="field">
        <label>Vote ({s.vote} s)</label>
        <input type="range" min={15} max={120} step={5} value={s.vote} onChange={(e) => set({ ...s, vote: Number(e.target.value) })} />
      </div>
      <p className="small muted" style={{ margin: "6px 0 0" }}>
        Une année ≈ {Math.round((DEFAULT_DURATIONS.event + s.discussion + s.vote + DEFAULT_DURATIONS.build + DEFAULT_DURATIONS.summary) / 6) / 10} min,
        soit ≈ {Math.round(((DEFAULT_DURATIONS.event + s.discussion + s.vote + DEFAULT_DURATIONS.build + DEFAULT_DURATIONS.summary) * s.rounds) / 60)} min de jeu.
      </p>
    </>
  ),
  phaseLabel: (r) => (r.phase === "lobby" || r.phase === "end" ? PHASE_NAMES[r.phase] : `Année ${r.round} · ${PHASE_NAMES[r.phase]}${r.paused !== null ? " · ⏸" : ""}`),
  summary: (r) => `${r.players.length}/${r.maxPlayers} élèves · ${r.teams.length} communes`,
  panel: (r, act, busy) => <Panel r={r} act={act} busy={busy} />,
};

function Panel({ r, act, busy }: { r: RoomView; act: Act; busy: boolean }) {
  const [confirmEnd, setConfirmEnd] = useState(false);
  const inGame = r.phase !== "lobby" && r.phase !== "end";
  return (
    <>
      <div className="card row between">
        <span className="small">Le plateau à projeter (carte, chronomètre, événements, votes reçus, classement) :</span>
        <Link className="btn" href={`/admin/rural/${r.id}/ecran`} target="_blank">📺 Écran de classe</Link>
      </div>

      {(r.phase === "lobby" || r.phase === "end") && (
        <>
          <TeamsEditor r={r} act={act} busy={busy} />
          <div className="card row between">
            <span className="small">🧪 Partie de test : chaque commune reçoit au moins 2 joueurs (des IA qui proposent et votent au hasard).</span>
            <button className="btn secondary" disabled={busy || !r.players.some((p) => !p.bot)} onClick={() => act({ action: "startBots" })}>🤖 Lancer avec des IA</button>
          </div>
        </>
      )}

      {inGame && (
        <div className="card stack">
          <div className="row between">
            <b>Année {r.round} / {r.settings.rounds} · {PHASE_NAMES[r.phase]}</b>
            <PhaseClock room={r} />
          </div>
          <div className="row">
            {r.paused === null ? (
              <button className="btn secondary" disabled={busy} onClick={() => act({ action: "pause" })}>⏸ Pause</button>
            ) : (
              <button className="btn" disabled={busy} onClick={() => act({ action: "resume" })}>▶ Reprendre</button>
            )}
            <button className="btn secondary" disabled={busy} onClick={() => act({ action: "extend", seconds: 30 })}>+30 s</button>
            <button className="btn secondary" disabled={busy} onClick={() => act({ action: "skip" })}>⏭ Terminer la phase</button>
            {confirmEnd ? (
              <>
                <button className="btn danger" disabled={busy} onClick={() => { setConfirmEnd(false); act({ action: "finish" }); }}>Confirmer la fin</button>
                <button className="btn ghost" onClick={() => setConfirmEnd(false)}>Annuler</button>
              </>
            ) : (
              <button className="btn ghost" disabled={busy} onClick={() => setConfirmEnd(true)}>🏁 Terminer la partie</button>
            )}
          </div>
          {(r.phase === "discussion" || r.phase === "vote") && <Plans r={r} />}
        </div>
      )}

      {r.phase !== "lobby" && (
        <>
          <div className="card"><h3 style={{ marginTop: 0 }}>Classement</h3><Ranking room={r} final={r.phase === "end"} /></div>
          <Board room={r} />
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Journal</h3>
            <ol className="log">{[...r.log].reverse().map((l, i) => <li key={i}>{l.text}</li>)}</ol>
          </div>
        </>
      )}
    </>
  );
}

/** Équipes : renommer les communes, déplacer les élèves, répartir automatiquement. */
function TeamsEditor({ r, act, busy }: { r: RoomView; act: Act; busy: boolean }) {
  const [names, setNames] = useState<Record<string, string>>({});
  return (
    <div className="card stack">
      <div className="row between">
        <h3 style={{ margin: 0 }}>Communes et équipes</h3>
        <button className="btn secondary small" disabled={busy || !r.players.length} onClick={() => act({ action: "autoTeams" })}>🔀 Répartir automatiquement</button>
      </div>
      <p className="small muted" style={{ margin: 0 }}>Chaque élève est placé dans l'équipe la moins nombreuse en arrivant. Vous pouvez le déplacer ici. Les équipes choisissent leur territoire sur leur téléphone ; vous pouvez aussi le changer ici.</p>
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

/** Le formateur voit tous les plans et leurs voix. */
function Plans({ r }: { r: RoomView }) {
  return (
    <div className="stack" style={{ gap: 8 }}>
      {r.teams.map((t) => {
        const plans = r.proposals.filter((p) => p.teamId === t.id);
        return (
          <div key={t.id} className="small">
            <TeamName team={t} /> · {t.voted}/{t.members.length} votes
            {plans.map((p) => (
              <div key={p.id} style={{ paddingLeft: 18 }}>
                • {p.author} : {p.purchases.map((x) => `${BUILDINGS[x.b].emoji} ${BUILDINGS[x.b].name}`).join(" + ")} — {kEuros(p.cost)}
                {r.phase === "vote" && <b> · {p.votes} 🗳️</b>}
              </div>
            ))}
            {r.phase === "vote" && <div style={{ paddingLeft: 18 }}>• Ne rien acheter{" "}<b>· {r.noneVotes[t.id] ?? 0} 🗳️</b></div>}
            {!plans.length && <div style={{ paddingLeft: 18 }} className="muted">aucun plan</div>}
          </div>
        );
      })}
    </div>
  );
}

export default function AdminRural() {
  return <SimpleAdmin def={def} />;
}
