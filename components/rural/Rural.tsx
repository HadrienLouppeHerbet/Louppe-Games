"use client";
/**
 * Rural Empire : composants partagés (téléphone, écran projeté, espace formateur).
 * Carte isométrique en SVG ; illustrations (bâtiments, événements, profils) dans /public/games/rural,
 * ART = false pour revenir aux emoji.
 */
import { useEffect, useState } from "react";
import { BUILDINGS, EVENTS, IND_INFO, INDICATORS, PROFILES, RULES, type BuildingId, type EventId, type Ind, type ProfileId } from "@/lib/rural/config";
import { PHASE_NAMES, type Purchase, type RoomView, type TeamView } from "@/lib/rural/logic";

/** Illustrations de /public/games/rural (false : retour aux emoji). */
export const ART = true;
const art = (path: string) => `/games/rural/${path}.webp`;

/** Bâtiment illustré : son socle d'herbe se cale sur le losange de l'emplacement. */
function BuildingArt({ b, x, y, planned }: { b: BuildingId; x: number; y: number; planned?: boolean }) {
  return <image href={art(`batiments/${b}`)} x={x - 42} y={y - 61} width="84" height="84" opacity={planned ? 0.55 : 1}><title>{BUILDINGS[b].name}</title></image>;
}

export const euros = (v: number) => `${Math.round(v).toLocaleString("fr-FR")} €`;
export const kEuros = (v: number) => `${Math.round(v / 1000)} k€`;
export const score1 = (v: number) => v.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const teamById = (room: RoomView, id: string | null | undefined) => room.teams.find((t) => t.id === id);

/** Nom de commune toujours accompagné de son symbole et de sa couleur. */
export function TeamName({ team, big }: { team: Pick<TeamView, "name" | "symbol" | "color">; big?: boolean }) {
  return (
    <span className={`re-team-name ${big ? "big" : ""}`} style={{ ["--team" as string]: team.color }}>
      <span className="re-dot" aria-hidden="true" />
      {team.symbol} {team.name}
    </span>
  );
}

/* ------------------------------ carte isométrique ------------------------------ */

const COLS = 4;
const TW = 84; // largeur d'une case
const TH = 42; // hauteur d'une case
const OX = 186;
const OY = 92;
/** Centre de l'emplacement i (0 → 11) : 4 colonnes × 3 rangées en perspective isométrique. */
const tile = (i: number) => {
  const c = i % COLS;
  const r = Math.floor(i / COLS);
  return { x: OX + ((c - r) * TW) / 2, y: OY + ((c + r) * TH) / 2 };
};
const diamond = (x: number, y: number, w = TW, h = TH) => `${x},${y - h / 2} ${x + w / 2},${y} ${x},${y + h / 2} ${x - w / 2},${y}`;

export type SlotMark = "free" | "pick" | "planned";

/**
 * Plan de la commune : 12 emplacements numérotés, décor rural (champs, bois, rivière, route) sans effet sur le jeu.
 * `planned` : bâtiments d'un plan affichés en transparence ; `onPick` rend les emplacements libres cliquables.
 */
export function CommuneMap({ team, planned = [], onPick, picking, fresh = [] }: {
  team: Pick<TeamView, "slots" | "color" | "id">;
  planned?: Purchase[];
  onPick?: (slot: number) => void;
  /** un bâtiment attend son emplacement : on met en avant les cases libres */
  picking?: boolean;
  /** emplacements construits à l'instant (animation) */
  fresh?: number[];
}) {
  const plannedAt = new Map(planned.map((p) => [p.slot, p.b]));
  const order = Array.from({ length: RULES.slots }, (_, i) => i).sort((a, b) => tile(a).y - tile(b).y || tile(a).x - tile(b).x);
  const gid = `g-${team.id}`;
  return (
    <svg className="re-map" viewBox={ART ? "16 28 384 214" : "16 44 384 198"} role="img" aria-label="Plan de la commune">
      <defs>
        <linearGradient id={`${gid}-grass`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8cc46a" />
          <stop offset="1" stopColor="#5f9e47" />
        </linearGradient>
      </defs>
      {/* terrain */}
      <polygon points="181,53 391,158 233,236 23,131" fill={`url(#${gid}-grass)`} stroke="#3f7a32" strokeWidth="2" strokeLinejoin="round" />
      {/* décor sans effet sur le jeu : champ de blé, bois, rivière, route */}
      <polygon points={diamond(124, 93, 46, 18)} fill="#e0bb5e" />
      <polygon points={diamond(160, 76, 34, 13)} fill="#b98b4e" />
      {[[250, 99], [272, 110], [312, 128], [334, 140], [365, 152]].map(([x, y], i) => (
        <text key={i} x={x} y={y} fontSize="15" textAnchor="middle" aria-hidden="true">🌳</text>
      ))}
      <path d="M246 224 Q 300 196 380 166" fill="none" stroke="#4fa3d9" strokeWidth="7" strokeLinecap="round" />
      <path d="M60 142 L 210 217" fill="none" stroke="#d8c39b" strokeWidth="6" strokeLinecap="round" strokeDasharray="1 0" />

      {order.map((i) => {
        const { x, y } = tile(i);
        const b = team.slots[i] as BuildingId | null;
        const plan = plannedAt.get(i);
        const free = !b && !plan;
        const clickable = !!onPick && !b;
        return (
          <g key={i} className={`re-slot ${clickable ? "clickable" : ""} ${picking && free ? "pick" : ""} ${fresh.includes(i) ? "fresh" : ""}`} onClick={clickable ? () => onPick!(i) : undefined}>
            <polygon points={diamond(x, y, TW - 6, TH - 3)} className="re-tile" style={{ fill: b ? "#c7d9a8" : plan ? "#fff3c4" : undefined }} />
            {b ? (
              ART ? <BuildingArt b={b} x={x} y={y} /> : <text x={x} y={y + 2} fontSize="34" textAnchor="middle" className="re-emoji">{BUILDINGS[b].emoji}</text>
            ) : plan ? (
              ART ? <BuildingArt b={plan} x={x} y={y} planned /> : <text x={x} y={y + 2} fontSize="32" textAnchor="middle" className="re-emoji planned">{BUILDINGS[plan].emoji}</text>
            ) : (
              <text x={x} y={y + 6} fontSize="15" textAnchor="middle" className="re-num">{i + 1}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/* ------------------------------ indicateurs ------------------------------ */

export function IndicatorBars({ ind, compact }: { ind: Record<Ind, number>; compact?: boolean }) {
  return (
    <div className={`re-inds ${compact ? "compact" : ""}`}>
      {INDICATORS.map((k) => (
        <div key={k} className="re-ind" title={`${IND_INFO[k].name} : ${ind[k]}/100`}>
          <span className="re-ind-label">{IND_INFO[k].emoji} {compact ? k : IND_INFO[k].name}</span>
          <span className="re-bar"><span style={{ width: `${ind[k]}%` }} /></span>
          <b>{Math.round(ind[k])}</b>
        </div>
      ))}
    </div>
  );
}

export function BuildingEffects({ b }: { b: BuildingId }) {
  const B = BUILDINGS[b];
  return (
    <span className="re-effects">
      {Object.entries(B.effects).map(([k, v]) => (
        <span key={k} className={`re-eff ${v! < 0 ? "neg" : ""}`} title={IND_INFO[k as Ind].name}>{IND_INFO[k as Ind].emoji} {v! > 0 ? "+" : ""}{v}</span>
      ))}
      {B.capacity && <span className="re-eff">🏠 +{B.capacity} places</span>}
    </span>
  );
}

/* ------------------------------ cartes ------------------------------ */

export function EventCard({ event, big }: { event: EventId; big?: boolean }) {
  const e = EVENTS[event];
  return (
    <div className={`re-event ${big ? "big" : ""}`}>
      <div className="re-event-icon" aria-hidden="true">{ART ? <img src={art(`evenements/${event}`)} alt="" /> : e.emoji}</div>
      <div>
        <div className="re-event-kicker">Événement de l'année</div>
        <div className="re-event-name">{e.name}</div>
        <div className="re-event-text">{e.text}</div>
      </div>
    </div>
  );
}

export function ProfileCard({ profile, to, room }: { profile: ProfileId; to?: string | null; room?: RoomView }) {
  const p = PROFILES[profile];
  const team = to && room ? teamById(room, to) : null;
  return (
    <div className="re-profile">
      <span className="re-profile-icon" aria-hidden="true">{ART ? <img src={art(`profils/${profile}`)} alt="" /> : p.emoji}</span>
      <div>
        <b>{p.name} (+{p.people} hab.)</b> cherche une commune
        <div className="small muted">Conditions : {p.text}, et des places libres.</div>
        {to !== undefined && <div className="small" style={{ marginTop: 2 }}>{team ? <>➡️ s'installe à <TeamName team={team} /></> : "➡️ aucune commune ne convient cette année"}</div>}
      </div>
    </div>
  );
}

/* ------------------------------ chronomètre ------------------------------ */

export function PhaseClock({ room }: { room: RoomView }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  if (room.paused !== null) return <span className="re-clock paused">⏸ Pause</span>;
  if (!room.phaseEndsAt) return null;
  const left = Math.max(0, Math.ceil((room.phaseEndsAt - (now + room.serverNow - Date.now())) / 1000));
  return <span className={`re-clock ${left <= 5 ? "soon" : ""}`}>⏱ {left} s</span>;
}

/** Bandeau : année, phase, chrono, et les 5 étapes de la manche. */
export function PhaseBar({ room }: { room: RoomView }) {
  const steps = ["event", "discussion", "vote", "build", "summary"] as const;
  return (
    <div className="re-phasebar">
      <span className="re-year">Année {room.round} / {room.settings.rounds}</span>
      <ol className="re-steps">
        {steps.map((s, i) => (
          <li key={s} className={room.phase === s ? "on" : steps.indexOf(room.phase as (typeof steps)[number]) > i ? "done" : ""}>{PHASE_NAMES[s]}</li>
        ))}
      </ol>
      <PhaseClock room={room} />
    </div>
  );
}

/* ------------------------------ plateau ------------------------------ */

/** Une commune sur le plateau partagé : nom, couleur, population, budget, score, carte. */
export function CommuneCard({ room, team, mine, children }: { room: RoomView; team: TeamView; mine?: boolean; children?: React.ReactNode }) {
  const built = room.phase === "build" || room.phase === "summary" ? room.pending?.find((x) => x.teamId === team.id)?.bought ?? room.rounds.at(-1)?.teams.find((x) => x.teamId === team.id)?.bought ?? [] : [];
  return (
    <div className={`re-commune ${mine ? "mine" : ""}`} style={{ ["--team" as string]: team.color }}>
      <div className="re-commune-head">
        <TeamName team={team} />
        <span className="re-score" title="Score territorial sur 100">⭐ {score1(team.score)}</span>
      </div>
      <div className="re-stats">
        <span title="Population / places">👥 {team.population}<small>/{team.capacity}</small></span>
        <span title="Budget">💶 {kEuros(team.budget)}</span>
        <span title="Bâtiments">🏗️ {team.slots.filter(Boolean).length}/{RULES.slots}</span>
      </div>
      <CommuneMap team={team} fresh={room.phase === "build" ? built.map((b) => b.slot) : []} />
      {children}
    </div>
  );
}

export function Board({ room, meTeam, extra }: { room: RoomView; meTeam?: string | null; extra?: (t: TeamView) => React.ReactNode }) {
  return (
    <div className={`re-board n${room.teams.length}`}>
      {room.teams.map((t) => (
        <CommuneCard key={t.id} room={room} team={t} mine={t.id === meTeam}>{extra?.(t)}</CommuneCard>
      ))}
    </div>
  );
}

/** Classement (en cours ou final). */
export function Ranking({ room, final }: { room: RoomView; final?: boolean }) {
  const order = final && room.ranking.length ? room.ranking.map((id) => teamById(room, id)!) : [...room.teams].sort((a, b) => b.score - a.score);
  return (
    <ol className="re-ranking">
      {order.map((t, i) => (
        <li key={t.id} className={room.winners.includes(t.id) ? "win" : ""} style={{ ["--team" as string]: t.color }}>
          <span className="re-rank">{room.winners.includes(t.id) ? "🏆" : i + 1}</span>
          <TeamName team={t} />
          <span className="re-rank-stats small">👥 {t.population} · 💶 {kEuros(t.budget)} · 🌿 {t.ind.N} · 😊 {t.ind.Q}</span>
          <b className="re-score">{score1(t.score)}</b>
        </li>
      ))}
    </ol>
  );
}

/** Ce qui s'est passé pour une commune pendant la dernière manche. */
export function RoundResult({ room, teamId }: { room: RoomView; teamId: string }) {
  const last = room.rounds.at(-1);
  const tr = last?.teams.find((x) => x.teamId === teamId);
  if (!last || !tr) return null;
  const prev = room.rounds.at(-2)?.teams.find((x) => x.teamId === teamId);
  const delta = tr.score - (prev?.score ?? 0);
  return (
    <ul className="re-result">
      <li>🏗️ {tr.bought.length ? tr.bought.map((b) => `${BUILDINGS[b.b].emoji} ${BUILDINGS[b.b].name} (empl. ${b.slot + 1})`).join(", ") : "Aucune construction"}</li>
      <li>💶 Revenus : +{euros(tr.income)}{tr.eventMoney ? ` et ${euros(tr.eventMoney)} grâce à l'événement` : ""}</li>
      {tr.popGain > 0 && <li>👥 +{tr.popGain} habitants{tr.welcomed ? ` (${PROFILES[last.profile].name.toLowerCase()} s'installe !)` : ""}</li>}
      {tr.notes.map((n, i) => <li key={i}>{n}</li>)}
      {prev && <li>⭐ Score : {score1(tr.score)} ({delta >= 0 ? "+" : ""}{score1(delta)})</li>}
    </ul>
  );
}

/* ------------------------------ règles ------------------------------ */

export function RuralRules() {
  return (
    <>
      <h3>🎯 Le but</h3>
      <p>Votre équipe dirige une commune rurale pendant plusieurs années (10 en général). Construisez, attirez des habitants, développez l'économie et protégez l'environnement : la commune la plus <b>équilibrée</b> gagne.</p>
      <h3>📅 Une année, en 5 étapes</h3>
      <ol>
        <li><b>Événement</b> : une carte révèle ce qui arrive à toutes les communes.</li>
        <li><b>Concertation</b> : discutez en équipe. Chacun peut proposer un plan d'un ou deux bâtiments, avec leur emplacement.</li>
        <li><b>Vote</b> : chacun vote pour un plan de son équipe ou « ne rien acheter ». On peut changer d'avis jusqu'à la fin.</li>
        <li><b>Construction</b> : le plan qui a le plus de voix est construit (égalité : le moins cher l'emporte).</li>
        <li><b>Bilan</b> : revenus, effets de l'événement, et peut-être de nouveaux habitants.</li>
      </ol>
      <h3>🏘️ Votre commune</h3>
      <p>Départ : 100 000 €, 100 habitants, 120 places, et six indicateurs à 30/100 : qualité de vie 😊, économie 💼, environnement 🌿, services 🏥, accessibilité 🚌, tourisme 🧳. Chaque année : 5 000 € de revenu de base, plus le revenu des bâtiments.</p>
      <h3>🏗️ Les bâtiments</h3>
      <table className="tally"><tbody>
        {(Object.keys(BUILDINGS) as BuildingId[]).map((b) => (
          <tr key={b}>
            <td style={{ whiteSpace: "nowrap" }}>{BUILDINGS[b].emoji} <b>{BUILDINGS[b].name}</b>{BUILDINGS[b].unique ? " ①" : ""}</td>
            <td style={{ whiteSpace: "nowrap" }}>{kEuros(BUILDINGS[b].cost)}{BUILDINGS[b].income ? ` · +${kEuros(BUILDINGS[b].income)}/an` : ""}</td>
            <td><BuildingEffects b={b} /></td>
          </tr>
        ))}
      </tbody></table>
      <p className="small muted">① : un seul par commune. 12 emplacements, 2 constructions au maximum par année, pas de démolition.</p>
      <h3>👥 Les nouveaux habitants</h3>
      <p>Chaque année, un profil cherche à s'installer. Il choisit <b>une seule</b> commune qui remplit ses conditions et qui a des places libres (les logements ajoutent 20 places) :</p>
      <ul>
        {(Object.keys(PROFILES) as ProfileId[]).map((p) => <li key={p}>{PROFILES[p].emoji} <b>{PROFILES[p].name}</b> (+{PROFILES[p].people}) : {PROFILES[p].text}</li>)}
      </ul>
      <h3>⭐ Le score sur 100</h3>
      <p>25 % qualité de vie + 20 % économie + 20 % environnement + 15 % services et accessibilité + 15 % habitants gagnés + 5 % budget. Le tourisme rapporte de l'argent mais ne compte pas directement.</p>
    </>
  );
}
