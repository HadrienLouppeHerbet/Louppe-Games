"use client";
/**
 * Rural Empire : composants partagés (téléphone, écran projeté, espace formateur).
 * Carte vue de dessus en SVG, décor selon le territoire (montagne, campagne, bord de mer) ;
 * illustrations dans /public/games/rural quand elles existent (sinon emoji), ART = false pour tout passer en emoji.
 */
import { useEffect, useState } from "react";
import {
  BUILDINGS, buildingsFor, EVENTS, IND_INFO, INDICATORS, needsText, PROFILES, PROFILE_IDS, RULES, TERRITORIES, TERRITORY_IDS,
  type BuildingId, type EventId, type Ind, type ProfileId, type Territory,
} from "@/lib/rural/config";
import { PHASE_NAMES, type Purchase, type RoomView, type TeamView } from "@/lib/rural/logic";

/** Illustrations de /public/games/rural (false : tout en emoji). */
export const ART = true;
const art = (path: string) => `/games/rural/${path}.webp`;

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

export function TerritoryBadge({ land }: { land: Territory }) {
  return <span className={`re-land ${land}`}>{TERRITORIES[land].emoji} {TERRITORIES[land].name}</span>;
}

/** Icône d'un bâtiment : illustration si elle existe, sinon emoji. */
export function BuildingIcon({ b, size = 40 }: { b: BuildingId; size?: number }) {
  const B = BUILDINGS[b];
  // eslint-disable-next-line @next/next/no-img-element
  if (ART && B.art) return <img className="re-bicon" src={art(`batiments/${b}`)} alt="" width={size} height={size} />;
  return <span className="re-bicon emoji" style={{ fontSize: size * 0.7, width: size, height: size }} aria-hidden="true">{B.emoji}</span>;
}

/* ------------------------------ carte vue de dessus ------------------------------ */

const COLS = 4;
const CW = 78; // pas horizontal d'une case
const CH = 58; // pas vertical
const TWD = 68; // taille d'une case
const THT = 50;
const GX = (400 - COLS * CW) / 2 + (CW - TWD) / 2;
const GY = 40;
const cell = (i: number) => ({ x: GX + (i % COLS) * CW, y: GY + Math.floor(i / COLS) * CH });

const LAND_COLORS: Record<Territory, { ground: string; tile: string; built: string }> = {
  campagne: { ground: "#8cc46a", tile: "#b7da98", built: "#d9ecc4" },
  montagne: { ground: "#93b979", tile: "#bcd6a6", built: "#e3eedb" },
  plage: { ground: "#e8d6a0", tile: "#f3e6bf", built: "#fbf3dc" },
};

/** Décor sans effet sur le jeu : champs et rivière, sommets enneigés, ou plage et mer. */
function Scenery({ land }: { land: Territory }) {
  if (land === "montagne")
    return (
      <g aria-hidden="true">
        {[[0, 70], [60, 120], [140, 90], [210, 130], [290, 100], [350, 80]].map(([x, w], i) => {
          const top = i % 2 ? 2 : 8;
          return (
            <g key={i}>
              <polygon points={`${x},36 ${x + w / 2},${top} ${x + w},36`} fill="#7c8a99" />
              <polygon points={`${x + w / 2 - 11},${top + 10} ${x + w / 2},${top} ${x + w / 2 + 11},${top + 10}`} fill="#fff" />
            </g>
          );
        })}
        <path d="M0 232 Q 90 214 180 230 T 400 226" fill="none" stroke="#5fb4e3" strokeWidth="6" strokeLinecap="round" />
        {[[16, 70], [16, 160], [384, 110], [384, 190], [120, 248], [300, 250]].map(([x, y], i) => <text key={i} x={x} y={y} fontSize="16" textAnchor="middle">🌲</text>)}
      </g>
    );
  if (land === "plage")
    return (
      <g aria-hidden="true">
        <rect x="0" y="0" width="400" height="34" fill="#9cc77e" />
        {[[30, 26], [110, 24], [250, 26], [360, 24]].map(([x, y], i) => <text key={i} x={x} y={y} fontSize="16" textAnchor="middle">🌳</text>)}
        <rect x="0" y="214" width="400" height="40" fill="#4fa3d9" />
        <path d="M0 222 q 20 -6 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0" fill="none" stroke="#bfe6fb" strokeWidth="2.5" />
        <path d="M0 238 q 20 -6 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0" fill="none" stroke="#bfe6fb" strokeWidth="2" opacity=".7" />
        {[[16, 90], [384, 150], [16, 190]].map(([x, y], i) => <text key={i} x={x} y={y} fontSize="16" textAnchor="middle">🌴</text>)}
        <text x="352" y="246" fontSize="15" textAnchor="middle">⛵</text>
      </g>
    );
  return (
    <g aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={i * 79 + 6} y="6" width="72" height="24" rx="3" fill={i % 2 ? "#e2c062" : "#c9a44e"} />)}
      {[0, 1, 2, 3, 4].map((i) => <line key={`l${i}`} x1={i * 79 + 10} y1="18" x2={i * 79 + 74} y2="18" stroke="#b88f3c" strokeWidth="1.5" />)}
      <path d="M0 236 Q 100 216 200 234 T 400 228" fill="none" stroke="#4fa3d9" strokeWidth="7" strokeLinecap="round" />
      {[[16, 80], [384, 120], [16, 180], [384, 200], [110, 250], [290, 252]].map(([x, y], i) => <text key={i} x={x} y={y} fontSize="16" textAnchor="middle">🌳</text>)}
    </g>
  );
}

/**
 * Plan de la commune vu de dessus : 12 emplacements, décor du territoire.
 * `planned` : bâtiments d'un plan affichés en transparence.
 */
export function CommuneMap({ team, planned = [], fresh = [] }: {
  team: Pick<TeamView, "slots" | "id" | "territory">;
  planned?: Purchase[];
  /** emplacements construits à l'instant (animation) */
  fresh?: number[];
}) {
  const plannedAt = new Map(planned.map((p) => [p.slot, p.b]));
  const c = LAND_COLORS[team.territory];
  return (
    <svg className="re-map" viewBox="0 0 400 254" role="img" aria-label={`Plan de la commune (${TERRITORIES[team.territory].name})`}>
      <rect x="0" y="0" width="400" height="254" rx="10" fill={c.ground} />
      <Scenery land={team.territory} />
      {Array.from({ length: RULES.slots }, (_, i) => {
        const { x, y } = cell(i);
        const b = team.slots[i] as BuildingId | null;
        const plan = plannedAt.get(i);
        const shown = b ?? plan;
        const B = shown ? BUILDINGS[shown] : null;
        return (
          <g key={i} className={`re-slot ${fresh.includes(i) ? "fresh" : ""}`}>
            <rect x={x} y={y} width={TWD} height={THT} rx="7" className="re-tile" style={{ fill: b ? c.built : plan ? "#fff3c4" : c.tile }} />
            {B && shown ? (
              <g opacity={plan && !b ? 0.6 : 1}>
                {ART && B.art ? (
                  <image href={art(`batiments/${shown}`)} x={x + TWD / 2 - 27} y={y - 6} width="54" height="54"><title>{B.name}</title></image>
                ) : (
                  <text x={x + TWD / 2} y={y + THT / 2 + 2} fontSize="30" textAnchor="middle" className="re-emoji"><title>{B.name}</title>{B.emoji}</text>
                )}
              </g>
            ) : (
              <text x={x + TWD / 2} y={y + THT / 2 + 5} fontSize="14" textAnchor="middle" className="re-num">{i + 1}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/* ------------------------------ jauges ------------------------------ */

export function IndicatorBars({ ind, compact }: { ind: Record<Ind, number>; compact?: boolean }) {
  return (
    <div className={`re-inds ${compact ? "compact" : ""}`}>
      {INDICATORS.map((k) => (
        <div key={k} className="re-ind" title={`${IND_INFO[k].name} : ${ind[k]}/100`}>
          <span className="re-ind-label">{IND_INFO[k].emoji} {IND_INFO[k].name}</span>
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

/* ------------------------------ territoires ------------------------------ */

/** Choix du territoire d'une commune (salle d'attente) : avantage, inconvénient, bâtiments exclusifs. */
export function TerritoryPicker({ team, onPick, busy }: { team: Pick<TeamView, "territory">; onPick?: (land: Territory) => void; busy?: boolean }) {
  return (
    <div className="re-lands">
      {TERRITORY_IDS.map((land) => {
        const T = TERRITORIES[land];
        const only = buildingsFor(land).filter((b) => BUILDINGS[b].land);
        return (
          <button key={land} type="button" className={`re-land-card ${land} ${team.territory === land ? "on" : ""}`} disabled={!onPick || busy} onClick={() => onPick?.(land)}>
            <span className="re-land-title">{team.territory === land ? "✅ " : ""}{T.emoji} {T.name}</span>
            <span className="small">👍 {T.plus}</span>
            <span className="small">👎 {T.minus}</span>
            <span className="small muted">Bâtiments en plus : {only.map((b) => `${BUILDINGS[b].emoji} ${BUILDINGS[b].name}`).join(", ")}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------ cartes ------------------------------ */

export function EventCard({ event, big }: { event: EventId; big?: boolean }) {
  const e = EVENTS[event];
  return (
    <div className={`re-event ${big ? "big" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div className="re-event-icon" aria-hidden="true">{ART && e.art ? <img src={art(`evenements/${event}`)} alt="" /> : <span className="re-event-emoji">{e.emoji}</span>}</div>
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
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <span className="re-profile-icon" aria-hidden="true">{ART && p.art ? <img src={art(`profils/${profile}`)} alt="" /> : <span className="re-profile-emoji">{p.emoji}</span>}</span>
      <div>
        <b>{p.name} (+{p.people} hab.)</b> cherche un village
        <div className="small muted">Veut : {needsText(p.needs)}, et des places libres.</div>
        {to !== undefined && <div className="small" style={{ marginTop: 2 }}>{team ? <>➡️ s'installe à <TeamName team={team} /></> : "➡️ aucun village ne convient"}</div>}
      </div>
    </div>
  );
}

/** Les habitants qui cherchent un village cette année (avec, au bilan, où ils s'installent). */
export function Profiles({ room, result }: { room: RoomView; result?: boolean }) {
  const last = room.rounds.at(-1);
  const settled = result && last?.round === room.round ? last.settled : null;
  return (
    <div className="stack" style={{ gap: 8 }}>
      {room.profiles.map((p, i) => <ProfileCard key={p + i} profile={p} to={settled ? settled[i] ?? null : undefined} room={room} />)}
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

/** Bandeau : année, phase, chrono, et les 5 étapes de l'année. */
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

/** Une commune sur le plateau partagé : nom, territoire, population, budget, score, carte. */
export function CommuneCard({ room, team, mine, children }: { room: RoomView; team: TeamView; mine?: boolean; children?: React.ReactNode }) {
  const built = room.phase === "build" || room.phase === "summary" ? room.pending?.find((x) => x.teamId === team.id)?.bought ?? room.rounds.at(-1)?.teams.find((x) => x.teamId === team.id)?.bought ?? [] : [];
  return (
    <div className={`re-commune ${mine ? "mine" : ""}`} style={{ ["--team" as string]: team.color }}>
      <div className="re-commune-head">
        <TeamName team={team} />
        <TerritoryBadge land={team.territory} />
        <span className="re-score" title="Score">⭐ {score1(team.score)}</span>
      </div>
      <div className="re-stats">
        <span title="Habitants / places">👥 {team.population}<small>/{team.capacity}</small></span>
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
          <span className="re-rank-stats small">{TERRITORIES[t.territory].emoji} · 👥 {t.population} · 😊 {t.ind.Q} · 🌿 {t.ind.N}</span>
          <b className="re-score">{score1(t.score)}</b>
        </li>
      ))}
    </ol>
  );
}

/** Ce qui s'est passé pour une commune pendant la dernière année. */
export function RoundResult({ room, teamId }: { room: RoomView; teamId: string }) {
  const last = room.rounds.at(-1);
  const tr = last?.teams.find((x) => x.teamId === teamId);
  if (!last || !tr) return null;
  const prev = room.rounds.at(-2)?.teams.find((x) => x.teamId === teamId);
  const delta = tr.score - (prev?.score ?? 0);
  return (
    <ul className="re-result">
      <li>🏗️ {tr.bought.length ? tr.bought.map((b) => `${BUILDINGS[b.b].emoji} ${BUILDINGS[b.b].name}`).join(", ") : "Aucune construction"}</li>
      <li>💶 Revenus : +{euros(tr.income)}</li>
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
      <p>Ton équipe dirige un village pendant 10 ans. Construisez des bâtiments pour rendre le village agréable et attirer des habitants. Le meilleur score gagne.</p>
      <h3>🗺️ Votre territoire</h3>
      <p>Avant la partie, chaque équipe choisit son décor. Chacun a un avantage, un inconvénient et des bâtiments qu'on ne trouve que là :</p>
      <ul>
        {TERRITORY_IDS.map((l) => (
          <li key={l}><b>{TERRITORIES[l].emoji} {TERRITORIES[l].name}</b> : 👍 {TERRITORIES[l].plus} 👎 {TERRITORIES[l].minus}</li>
        ))}
      </ul>
      <h3>📅 Chaque année</h3>
      <ol>
        <li><b>Événement</b> : une surprise pour tous les villages.</li>
        <li><b>Concertation</b> : chacun propose 1 ou 2 bâtiments.</li>
        <li><b>Vote</b> : l'équipe vote pour une proposition (ou « ne rien acheter »).</li>
        <li><b>Construction</b> : la proposition qui a le plus de voix est construite.</li>
        <li><b>Bilan</b> : on gagne de l'argent, et de nouveaux habitants arrivent peut-être.</li>
      </ol>
      <h3>📊 Les 4 jauges</h3>
      <p>{INDICATORS.map((k) => `${IND_INFO[k].emoji} ${IND_INFO[k].name}`).join(" · ")}. Chaque bâtiment les fait monter (ou parfois descendre).</p>
      <h3>👥 Les nouveaux habitants</h3>
      <p>Chaque année, 2 nouveaux habitants cherchent un village. Ils vont dans celui qui a <b>ce qu'ils veulent</b> et des <b>places libres</b> (les logements ajoutent 20 places). S'il y en a plusieurs, ils choisissent le meilleur 😊 bien-être.</p>
      <ul>
        {PROFILE_IDS.map((p) => <li key={p}>{PROFILES[p].emoji} <b>{PROFILES[p].name}</b> (+{PROFILES[p].people}) veut : {needsText(PROFILES[p].needs)}</li>)}
      </ul>
      <h3>⭐ Le score</h3>
      <p>La moyenne des 4 jauges, plus 1 point tous les {RULES.newcomersPerPoint} nouveaux habitants.</p>
      <h3>🏗️ Les bâtiments</h3>
      <table className="tally"><tbody>
        {(Object.keys(BUILDINGS) as BuildingId[]).map((b) => (
          <tr key={b}>
            <td style={{ whiteSpace: "nowrap" }}>{BUILDINGS[b].emoji} <b>{BUILDINGS[b].name}</b>{BUILDINGS[b].unique ? " ①" : ""}{BUILDINGS[b].land ? ` ${TERRITORIES[BUILDINGS[b].land!].emoji}` : ""}</td>
            <td style={{ whiteSpace: "nowrap" }}>{kEuros(BUILDINGS[b].cost)}{BUILDINGS[b].income ? ` · +${kEuros(BUILDINGS[b].income)}/an` : ""}</td>
            <td><BuildingEffects b={b} /></td>
          </tr>
        ))}
      </tbody></table>
      <p className="small muted">① : un seul par village. ⛰️ 🌾 🏖️ : seulement dans ce territoire. 12 places de construction, 2 bâtiments au maximum par an.</p>
    </>
  );
}
