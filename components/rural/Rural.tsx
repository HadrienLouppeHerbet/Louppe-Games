"use client";
/**
 * Rural Empire V2 : composants partagés (téléphone, écran projeté, espace enseignant).
 * Carte isométrique en SVG (7 × 7 parcelles typées) ; illustrations dans /public/games/rural quand elles existent (sinon emoji).
 * ART = false pour tout passer en emoji.
 */
import { useEffect, useState } from "react";
import {
  BUILDINGS, EVENTS, GRID, IND_INFO, IND_MAX, INDICATORS, PHASE_INFO, PROFILES, RISKS, SCORE, TERRAINS, TERRITORIES, TERRITORY_IDS, YEAR_PHASES,
  type BuildingId, type EventId, type Ind, type ProfileId, type Terrain, type Territory,
} from "@/lib/rural/config";
import { mapTiles, tilePath, type Sprite } from "@/lib/rural/tiles";
import { fitOf, type Fit } from "@/lib/rural/tile-fit";
import { cellsFor, checkProfile, computeStats, indSum, preview, profileGap, terrainOf, xy, type Dir, type Placed, type ProfileCheck, type Stats, type Tone } from "@/lib/rural/board";
import { concerned, PHASE_NAMES, type RoomView, type Team, type TeamView } from "@/lib/rural/logic";

/** Illustrations de /public/games/rural (false : tout en emoji). */
export const ART = true;
/** Illustrations des parcelles (/public/games/rural/terrains) ; false : losanges de couleur. */
export const TERRAIN_ART = true;
/** Tuiles raccordées (rivières, côtes, massifs : /public/games/rural/terrains/v2) ; false : tuiles d'origine, une par terrain. */
export const TILES_V2 = true;
const art = (path: string) => `/games/rural/${path}.webp`;

export const euros = (v: number) => `${Math.round(v).toLocaleString("fr-FR")} €`;
export const kEuros = (v: number) => `${Math.round(v / 1000)} k€`;
export const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v)}`;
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

/* ------------------------------ indicateurs et ressources ------------------------------ */

const IND_ICON: Record<Ind, string> = { mob: "mobilite", san: "sante", tou: "tourisme", tec: "technologie", vie: "vie" };
const RES_ICON = { money: { file: "argent", emoji: "💶" }, people: { file: "habitants", emoji: "👥" }, land: { file: "terrain", emoji: "🧱" } };

/** Icône illustrée d'un indicateur (emoji si les illustrations sont désactivées). */
export function IndIcon({ k, size = 20 }: { k: Ind; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (ART) return <img className="re-icon" src={art(`icones/${IND_ICON[k]}`)} alt="" width={size} height={size} />;
  return <span aria-hidden="true">{IND_INFO[k].emoji}</span>;
}

export function ResIcon({ r, size = 20 }: { r: keyof typeof RES_ICON; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (ART) return <img className="re-icon" src={art(`icones/${RES_ICON[r].file}`)} alt="" width={size} height={size} />;
  return <span aria-hidden="true">{RES_ICON[r].emoji}</span>;
}

/** Les 5 indicateurs (icône + nom + valeur sur 20), avec la variation éventuelle. */
export function Indicators({ ind, before, mods, compact }: { ind: Record<Ind, number>; before?: Record<Ind, number>; mods?: Partial<Record<Ind, number>>; compact?: boolean }) {
  return (
    <div className={`re-inds ${compact ? "compact" : ""}`}>
      {INDICATORS.map((k) => {
        const d = before ? ind[k] - before[k] : 0;
        return (
          <div key={k} className="re-ind" title={`${IND_INFO[k].name} : ${IND_INFO[k].hint}`}>
            <span className="re-ind-label"><IndIcon k={k} /><span className="re-ind-name"> {IND_INFO[k].name}</span></span>
            <span className="re-bar"><span style={{ width: `${(ind[k] / IND_MAX) * 100}%` }} /></span>
            <b className="re-ind-val">
              {ind[k]}
              {d !== 0 && <small className={d > 0 ? "up" : "down"}> {signed(d)}</small>}
              {mods?.[k] ? <small className="down" title="Effet de l'événement, cette année seulement"> ({signed(mods[k]!)} cette année)</small> : null}
            </b>
          </div>
        );
      })}
    </div>
  );
}

/** Argent, habitants, terrain à bâtir libre. */
export function Resources({ team }: { team: TeamView }) {
  return (
    <span className="re-res">
      <span title="Argent disponible"><ResIcon r="money" /> {kEuros(team.budget)}</span>
      <span title="Habitants / logements"><ResIcon r="people" /> {team.population}<small>/{team.stats.capacity}</small></span>
      <span title="Terrain à bâtir libre"><ResIcon r="land" /> {team.stats.freeLand} parcelles</span>
      <span className="re-score" title="Score">⭐ {team.score}</span>
    </span>
  );
}

export function EffectChips({ effects, capacity, income }: { effects: Partial<Record<Ind, number>>; capacity?: number; income?: number }) {
  return (
    <span className="re-effects">
      {Object.entries(effects).map(([k, v]) => (
        <span key={k} className={`re-eff ${v! < 0 ? "neg" : ""}`} title={IND_INFO[k as Ind].name}><IndIcon k={k as Ind} size={16} /> {IND_INFO[k as Ind].name} {signed(v!)}</span>
      ))}
      {capacity ? <span className="re-eff">🏘️ +{capacity} logements</span> : null}
      {income ? <span className="re-eff money">💶 +{kEuros(income)}/an</span> : null}
    </span>
  );
}

/* ------------------------------ fiche bâtiment ------------------------------ */

/** Fiche complète : illustration, nom, prix, revenu, parcelles, effets, voisinage, terrains. */
export function BuildingCard({ b, price, selected, disabled, why, onClick, children }: {
  b: BuildingId; price?: number; selected?: boolean; disabled?: boolean; why?: string | null; onClick?: () => void; children?: React.ReactNode;
}) {
  const B = BUILDINGS[b];
  const cost = price ?? B.cost;
  const Tag = onClick ? "button" : "div";
  return (
    <Tag className={`re-bcard ${selected ? "on" : ""} ${B.land ? "exclusive" : ""}`} disabled={onClick ? disabled : undefined} onClick={onClick} type={onClick ? "button" : undefined}>
      <span className="re-bcard-head">
        <BuildingIcon b={b} size={56} />
        <span className="re-bcard-title">
          <span className="re-bcard-name">{selected ? "✅ " : ""}{B.name}</span>
          <span className="re-bcard-meta">
            <b>{kEuros(cost)}</b>{cost < B.cost && <s className="muted"> {kEuros(B.cost)}</s>} · {B.income ? `+${kEuros(B.income)}/an` : "pas de revenu"} · {B.size === 2 ? "▦ 2 parcelles" : "▢ 1 parcelle"}
          </span>
          {B.land && <span className="re-bcard-only">{TERRITORIES[B.land].emoji} Seulement {B.land === "littoral" ? "sur le littoral" : `en ${TERRITORIES[B.land].name.toLowerCase()}`}</span>}
        </span>
      </span>
      <EffectChips effects={B.effects} capacity={B.capacity} />
      {!!B.neighbors?.length && (
        <span className="re-bcard-rules">
          {B.neighbors.map((n, i) => {
            const v = Object.values(n.ind ?? {}).reduce((s, x) => s + x!, 0) + (n.money ?? 0);
            return (
              <span key={i} className={v >= 0 ? "good" : "bad"}>
                {v >= 0 ? "🟩" : "🟧"} {n.text} : {Object.entries(n.ind ?? {}).map(([k, x]) => `${IND_INFO[k as Ind].emoji} ${signed(x!)}`).join(" ")}{n.money ? ` 💶 ${n.money > 0 ? "+" : "−"}${kEuros(Math.abs(n.money))}/an` : ""}
              </span>
            );
          })}
        </span>
      )}
      <span className="re-bcard-where">📍 {B.on.map((t) => `${TERRAINS[t].emoji} ${TERRAINS[t].name}`).join(", ")}{B.touch ? ` · doit toucher ${B.touch.map((t) => `${TERRAINS[t].emoji} ${TERRAINS[t].name.toLowerCase()}`).join(" ou ")}` : ""}{B.unique ? " · un seul par commune" : ""}</span>
      <span className="re-bcard-hint">{B.hint}</span>
      {why && <span className="re-bcard-why">⛔ {why}</span>}
      {children}
    </Tag>
  );
}

/* ------------------------------ carte isométrique ------------------------------ */

const W = 64; // largeur d'une parcelle (losange)
/** proportions des illustrations livrées : losange 1024 × 468, centré en (512, 788) dans l'image 1024 × 1024 */
const H = (W * 468) / 1024;
const CY = 788 / 1024;
type Pt = readonly [number, number];
/**
 * Transformation qui pose une illustration sur son emprise : les coins gauche, bas et droit de la surface dessinée
 * (mesurés dans tile-fit.ts) tombent exactement sur ceux de la (des) parcelle(s). Les illustrations n'ont pas toutes
 * le même angle ni le même socle : sans cela, les surfaces ne sont pas à la même hauteur et les montagnes débordent.
 */
function fitMatrix(fit: Fit, L: Pt, B: Pt, R: Pt) {
  const [, , lx, ly, bx, by, rx, ry] = fit;
  const u = [bx - lx, by - ly], v = [rx - bx, ry - by];
  const U = [B[0] - L[0], B[1] - L[1]], V = [R[0] - B[0], R[1] - B[1]];
  const det = u[0] * v[1] - u[1] * v[0];
  const i00 = v[1] / det, i01 = -v[0] / det, i10 = -u[1] / det, i11 = u[0] / det;
  const a = U[0] * i00 + V[0] * i10, c = U[0] * i01 + V[0] * i11;
  const b = U[1] * i00 + V[1] * i10, d = U[1] * i01 + V[1] * i11;
  const r = (n: number) => Math.round(n * 10000) / 10000;
  return `matrix(${r(a)} ${r(b)} ${r(c)} ${r(d)} ${r(L[0] - (a * lx + c * ly))} ${r(L[1] - (b * lx + d * ly))})`;
}
/** Coins gauche, bas et droit de l'emprise d'une ou plusieurs parcelles (losange ou parallélogramme). */
function footprint(cells: number[]): [Pt, Pt, Pt] {
  const ps = cells.map(pos);
  const left = ps.reduce((m, q) => (q.sx < m.sx ? q : m)), right = ps.reduce((m, q) => (q.sx > m.sx ? q : m)), low = ps.reduce((m, q) => (q.sy > m.sy ? q : m));
  return [[left.sx - W / 2, left.sy], [low.sx, low.sy + H / 2], [right.sx + W / 2, right.sy]];
}
/** Illustration de parcelle posée sur son emprise (ou, sans mesure, centrée comme les tuiles d'origine). */
function TileImage({ file, cells, clip }: { file: string; cells: number[]; clip?: string }) {
  const fit = fitOf(file);
  const [L, B, R] = footprint(cells);
  if (!fit) {
    const { sx, sy } = pos(cells[0]);
    // eslint-disable-next-line jsx-a11y/alt-text
    return <image href={art(`terrains/${file}`)} x={sx - W * 0.51} y={sy - CY * W * 1.02} width={W * 1.02} height={W * 1.02} clipPath={clip} />;
  }
  return (
    <g clipPath={clip}>
      {/* eslint-disable-next-line jsx-a11y/alt-text */}
      <image href={art(`terrains/${file}`)} width={fit[0]} height={fit[1]} transform={fitMatrix(fit, L, B, R)} />
    </g>
  );
}
/** sens dans lequel chaque bâtiment de 2 parcelles est dessiné (« x » : ↘, « y » : ↙) ; l'autre sens = image retournée */
const ART_DIR: Partial<Record<BuildingId, Dir>> = { gare: "y", ski: "y", exploitation: "y", amphi: "x", port: "x", equestre: "x" };
const DEPTH = 7; // épaisseur du socle
const pos = (i: number) => {
  const { x, y } = xy(i);
  return { sx: ((x - y) * W) / 2, sy: ((x + y) * H) / 2 };
};
const diamond = (sx: number, sy: number) => `${sx},${sy - H / 2} ${sx + W / 2},${sy} ${sx},${sy + H / 2} ${sx - W / 2},${sy}`;
const TONE_FILL: Record<Tone, string> = { good: "#3fbf4a", neutral: "#f4f1e6", bad: "#f39a1e", no: "#b3261e" };
export const TONE_INFO: Record<Tone, { emoji: string; text: string }> = {
  good: { emoji: "🟩", text: "Bonus de voisinage" },
  neutral: { emoji: "⬜", text: "Pas d'effet particulier" },
  bad: { emoji: "🟧", text: "Nuisance ou risque" },
  no: { emoji: "🟥", text: "Impossible" },
};

function TerrainDecor({ t, sx, sy }: { t: Terrain; sx: number; sy: number }) {
  if (t === "foret") return <g aria-hidden="true">{[[-10, -2], [8, -4], [0, 5]].map(([dx, dy], i) => <text key={i} x={sx + dx} y={sy + dy + 4} fontSize="13" textAnchor="middle">🌲</text>)}</g>;
  if (t === "pente") return <polygon points={`${sx - 16},${sy + 6} ${sx - 2},${sy - 14} ${sx + 4},${sy - 6} ${sx + 9},${sy - 11} ${sx + 18},${sy + 6}`} fill="#7d8774" stroke="#5d6656" strokeWidth="1"><title>Montagne</title></polygon>;
  if (t === "rocher") return <text x={sx} y={sy + 5} fontSize="15" textAnchor="middle" aria-hidden="true">🪨</text>;
  if (t === "protege") {
    const flowers: [number, number, string][] = [[-9, -2, "#fff"], [6, -5, "#f6d7f2"], [2, 5, "#fff6a8"], [-2, 1, "#f6d7f2"], [11, 3, "#fff"]];
    return <g aria-hidden="true">{flowers.map(([dx, dy, c], i) => <circle key={i} cx={sx + dx} cy={sy + dy} r="1.8" fill={c} />)}</g>;
  }
  if (t === "agricole")
    return <g aria-hidden="true" stroke="#b89a35" strokeWidth="1.2">{[-8, 0, 8].map((d) => <line key={d} x1={sx - 14 + d} y1={sy - 7 + d / 2} x2={sx + 14 + d} y2={sy + 7 + d / 2} transform={`translate(${-d} ${-d / 2})`} />)}</g>;
  if (t === "riviere" || t === "mer")
    return <path d={`M${sx - 14} ${sy} q 7 -4 14 0 t 14 0`} fill="none" stroke="#cfeefe" strokeWidth="1.6" aria-hidden="true" />;
  return null;
}

/** Un bâtiment posé (illustration ou emoji), ancré au bas de sa (ses) parcelle(s). */
function MapBuilding({ p, ghost, label, fresh }: { p: Placed; ghost?: boolean; label?: string; fresh?: boolean }) {
  const B = BUILDINGS[p.b];
  const ps = p.cells.map(pos);
  const mid = ps.reduce((s, q) => s + q.sx, 0) / ps.length;
  const bottom = Math.max(...ps.map((q) => q.sy)) + H / 2;
  const centerY = ps.reduce((s, q) => s + q.sy, 0) / ps.length;
  const two = p.cells.length === 2;
  const dir: Dir = two && p.cells[1] - p.cells[0] === GRID ? "y" : "x";
  const mirrored = two && dir !== (ART_DIR[p.b] ?? "x");
  const w = two ? W * 1.5 : W * 1.04;
  // 1 parcelle : centre du losange de l'image sur le centre de la parcelle ; 2 parcelles : bas de l'image sur le bas de l'emprise
  const top = two ? bottom - w * 0.99 : centerY - CY * w;
  return (
    <g className={`re-mb ${ghost ? "ghost" : ""} ${fresh ? "fresh" : ""}`}>
      <title>{`${B.name}${label ? ` (${label})` : ""}`}</title>
      {p.cells.map((c) => {
        const q = pos(c);
        return <polygon key={c} points={diamond(q.sx, q.sy)} className="re-foot" />;
      })}
      {ART && B.art ? (
        // eslint-disable-next-line jsx-a11y/alt-text
        <image href={art(`batiments/${p.b}`)} x={mid - w / 2} y={top} width={w} height={w} transform={mirrored ? `translate(${2 * mid} 0) scale(-1 1)` : undefined} />
      ) : (
        <text x={mid} y={centerY + 2} fontSize={two ? 30 : 24} textAnchor="middle" dominantBaseline="middle" className="re-emoji">{B.emoji}</text>
      )}
      {label && <text x={mid} y={bottom + 9} fontSize="9" textAnchor="middle" className="re-mb-label">{label}</text>}
    </g>
  );
}

/** Montagne dessinée sur plusieurs parcelles (massif 2 × 2, crête de 2 parcelles) ou pic isolé. */
function MapSprite({ s, dim }: { s: Sprite; dim: boolean }) {
  const ps = s.cells.map(pos);
  // découpe : tout ce qui est au-dessus de ses parcelles reste visible, mais son socle ne déborde pas sur les parcelles de devant
  const id = `re-clip-${s.cells.join("-")}`;
  return (
    <g className={`re-sprite ${dim ? "dim" : ""}`}>
      <clipPath id={id}>
        {ps.map((q, k) => <polygon key={k} points={`${q.sx - W / 2},${q.sy} ${q.sx - W / 2},-2000 ${q.sx + W / 2},-2000 ${q.sx + W / 2},${q.sy} ${q.sx},${q.sy + H / 2}`} />)}
      </clipPath>
      {s.kind === "massif" ? (
        <TileImage file={`v2/${s.file}`} cells={s.cells} clip={`url(#${id})`} />
      ) : (
        // crête : la même arête sur chacune de ses parcelles, alignées dans son sens (de l'arrière vers l'avant)
        s.cells.map((c) => <TileImage key={c} file={`v2/${s.file}`} cells={[c]} clip={`url(#${id})`} />)
      )}
    </g>
  );
}

/**
 * Carte isométrique d'une commune.
 *  - `drafts` : bâtiments placés mais pas encore validés (en transparence, avec le prénom de qui les a placés) ;
 *  - `placing` : bâtiment en cours de placement → chaque parcelle est colorée selon la prévisualisation ;
 *  - `cursor` : position choisie (bâtiment fantôme) ; `onCell` : parcelle touchée.
 */
export function IsoMap({ territory, variant = 0, buildings, drafts = [], placing, cursor, onCell, fresh = [], small, style }: {
  territory: Territory;
  /** configuration de la carte (0, 1 ou 2) */
  variant?: number;
  buildings: Placed[];
  drafts?: (Placed & { label?: string })[];
  placing?: { b: BuildingId; dir: Dir; others: Placed[]; population: number } | null;
  cursor?: number[] | null;
  onCell?: (i: number) => void;
  fresh?: string[];
  small?: boolean;
  style?: React.CSSProperties;
}) {
  const land = terrainOf(territory, variant);
  const tiles = mapTiles(land, variant);
  const tones = placing
    ? land.map((_, i) => preview({ territory, variant, buildings: placing.others, population: placing.population }, placing.b, cellsFor(placing.b, i, placing.dir), placing.others).tone)
    : null;
  // bâtiments et montagnes sur plusieurs parcelles, dessinés de l'arrière vers l'avant
  type Item = { p: Placed; ghost: boolean; label?: string; sprite?: Sprite };
  const all: Item[] = [...buildings.map((p) => ({ p, ghost: false })), ...drafts.map((p) => ({ p, ghost: true, label: p.label }))];
  if (placing && cursor) all.push({ p: { id: "?cursor", b: placing.b, cells: cursor }, ghost: true, label: "ici ?" });
  if (TILES_V2) for (const s of tiles.sprites) all.push({ p: { id: `?${s.kind}${s.cells[0]}`, b: "parc", cells: s.cells }, ghost: false, sprite: s });
  const depth = (it: Item) => Math.max(...it.p.cells.map((c) => xy(c).x + xy(c).y)) - (it.sprite ? 0.5 : 0);
  all.sort((a, b) => depth(a) - depth(b));
  const order = land.map((_, i) => i).sort((a, b) => xy(a).x + xy(a).y - (xy(b).x + xy(b).y));
  return (
    <svg className={`re-iso ${small ? "small" : ""} ${onCell ? "interactive" : ""} ${territory}`} style={style} viewBox={`${-GRID * W / 2 - 4} ${-H / 2 - 52} ${GRID * W + 8} ${GRID * H + 52 + DEPTH + 18}`} role="img" aria-label={`Carte de la commune (${TERRITORIES[territory].name})`}>
      {order.map((i) => {
        const { sx, sy } = pos(i);
        const T = TERRAINS[land[i]];
        const { x, y } = xy(i);
        return (
          <g key={i} className="re-cell">
            {!TERRAIN_ART && (x === GRID - 1 || y === GRID - 1) && (
              <>
                <polygon points={`${sx - W / 2},${sy} ${sx},${sy + H / 2} ${sx},${sy + H / 2 + DEPTH} ${sx - W / 2},${sy + DEPTH}`} fill={T.side} />
                <polygon points={`${sx + W / 2},${sy} ${sx},${sy + H / 2} ${sx},${sy + H / 2 + DEPTH} ${sx + W / 2},${sy + DEPTH}`} fill={T.side} opacity=".8" />
              </>
            )}
            {TERRAIN_ART ? (
              <TileImage file={tilePath(tiles.base[i], TILES_V2).replace(/^terrains\//, "")} cells={[i]} />
            ) : (
              <>
                <polygon points={diamond(sx, sy)} style={{ fill: T.color }} className="re-tile" />
                <TerrainDecor t={land[i]} sx={sx} sy={sy} />
              </>
            )}
            {tones && <polygon points={diamond(sx, sy)} fill={TONE_FILL[tones[i]]} className={`re-tone ${tones[i]}`} />}
            <title>{`${T.name}${RISKS[land[i]] ? ` — ${RISKS[land[i]]} à côté` : ""}`}</title>
          </g>
        );
      })}
      {all.map(({ p, ghost, label, sprite }) =>
        sprite ? <MapSprite key={p.id} s={sprite} dim={!!placing} /> : <MapBuilding key={p.id} p={p} ghost={ghost} label={label} fresh={fresh.includes(p.id)} />,
      )}
      {/* parcelle choisie : contour bien visible */}
      {cursor?.map((c) => {
        const { sx, sy } = pos(c);
        return <polygon key={`sel${c}`} points={diamond(sx, sy)} className="re-selected" />;
      })}
      {/* zones de toucher : exactement le losange de chaque parcelle, au-dessus de tout (les images, plus grandes, ne captent rien) */}
      {onCell && land.map((_, i) => {
        const { sx, sy } = pos(i);
        return (
          <polygon key={`hit${i}`} points={diamond(sx, sy)} className="re-hit" onClick={() => onCell(i)}>
            <title>{`${TERRAINS[land[i]].name}${RISKS[land[i]] ? ` — ${RISKS[land[i]]} à côté` : ""}`}</title>
          </polygon>
        );
      })}
    </svg>
  );
}


/** Légende des terrains présents sur une carte. */
export function TerrainLegend({ territory, variant = 0 }: { territory: Territory; variant?: number }) {
  const present = [...new Set(terrainOf(territory, variant))];
  return (
    <div className="re-legend small">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {present.map((t) => <span key={t} title={TERRAINS[t].hint}>{TERRAIN_ART ? <img src={art(`terrains/${t}`)} alt="" width={28} height={28} className="re-legend-img" /> : <i style={{ background: TERRAINS[t].color }} />} {TERRAINS[t].name}</span>)}
    </div>
  );
}

/** Explication d'une prévisualisation de placement. */
export function PreviewInfo({ team, b, cells, others, profiles = [], mods = {} }: {
  team: { territory: Territory; variant?: number; population: number }; b: BuildingId; cells: number[] | null; others: Placed[]; profiles?: ProfileId[]; mods?: Partial<Record<Ind, number>>;
}) {
  const p = preview({ ...team, buildings: others }, b, cells, others);
  const deltas = INDICATORS.filter((k) => p.delta[k]);
  // habitants de l'année : ce que ce placement change pour eux
  const t0 = { ...team, buildings: others }, t1 = { ...team, buildings: [...others, { id: "?p", b, cells: cells ?? [] }] };
  const s0 = computeStats(t0, mods), s1 = computeStats(t1, mods);
  const come = p.ok ? profiles.filter((x) => !checkProfile(x, t0, s0).ok && checkProfile(x, t1, s1).ok) : [];
  const lost = p.ok ? profiles.filter((x) => checkProfile(x, t0, s0).ok && !checkProfile(x, t1, s1).ok) : [];
  return (
    <div className={`re-preview ${p.tone}`}>
      <b>{TONE_INFO[p.tone].emoji} {p.ok ? TONE_INFO[p.tone].text : p.reason}</b>
      {p.ok && (
        <>
          {p.gained.map((g, i) => (
            <div key={i} className="small">
              {g.good ? "✅" : "⚠️"} {BUILDINGS[g.b].emoji} {BUILDINGS[g.b].name} — {g.text} : {Object.entries(g.ind).map(([k, v]) => `${IND_INFO[k as Ind].emoji} ${signed(v!)}`).join(" ")}{g.money ? ` 💶 ${g.money > 0 ? "+" : "−"}${kEuros(Math.abs(g.money))}/an` : ""}
            </div>
          ))}
          {p.risk && <div className="small">⚠️ Parcelle à risque : {p.risk}</div>}
          <div className="small">
            Au total : {deltas.length ? deltas.map((k) => `${IND_INFO[k].emoji} ${signed(p.delta[k])}`).join("  ") : "aucun changement d'indicateur"}
            {p.money ? `  💶 ${p.money > 0 ? "+" : "−"}${kEuros(Math.abs(p.money))}/an` : ""}
          </div>
          {come.length > 0 && <div className="small gold">👥 Grâce à ce bâtiment ici : {come.map((x) => PROFILES[x].name).join(", ")} pourrai{come.length > 1 ? "en" : ""}t venir !</div>}
          {lost.length > 0 && <div className="small down">👥 Attention : {lost.map((x) => PROFILES[x].name).join(", ")} ne viendrai{lost.length > 1 ? "en" : ""}t plus.</div>}
        </>
      )}
    </div>
  );
}

/* ------------------------------ territoires ------------------------------ */

export function TerritoryPicker({ team, onPick, busy }: { team: Pick<TeamView, "territory" | "variant">; onPick?: (land: Territory) => void; busy?: boolean }) {
  return (
    <div className="re-lands">
      {TERRITORY_IDS.map((land) => {
        const T = TERRITORIES[land];
        return (
          <button key={land} type="button" className={`re-land-card ${land} ${team.territory === land ? "on" : ""}`} disabled={!onPick || busy} onClick={() => onPick?.(land)}>
            <span className="re-land-title">{team.territory === land ? "✅ " : ""}{T.emoji} {T.name}</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {ART && <img className="re-land-art" src={art(`territoires/${land}`)} alt={`Village : ${T.name.toLowerCase()}`} />}
            <IsoMap territory={land} variant={team.territory === land ? team.variant : 0} buildings={[]} small />
            {T.plus.map((s) => <span key={s} className="small">👍 {s}</span>)}
            {T.minus.map((s) => <span key={s} className="small">👎 {s}</span>)}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------ événements et habitants ------------------------------ */

export function EventCard({ event, big, team }: { event: EventId; big?: boolean; team?: TeamView }) {
  const e = EVENTS[event];
  const hit = team ? concerned(team as unknown as Team, event) : null;
  return (
    <div className={`re-event ${big ? "big" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div className="re-event-icon" aria-hidden="true">{ART && e.art ? <img src={art(`evenements/${event}`)} alt="" /> : <span className="re-event-emoji">{e.emoji}</span>}</div>
      <div>
        <div className="re-event-kicker">Événement de l'année{e.land ? ` · ${TERRITORIES[e.land].emoji} ${TERRITORIES[e.land].name} seulement` : " · toutes les communes"}</div>
        <div className="re-event-name">{e.name}</div>
        <div className="re-event-text">{e.text}</div>
        {hit !== null && (
          <div className={`re-event-me ${hit ? "hit" : ""}`}>
            {hit ? "⚠️ Votre commune est concernée (si rien ne change d'ici la fin de l'année)." : "✅ Votre commune n'est pas concernée pour l'instant."}
          </div>
        )}
      </div>
    </div>
  );
}

/** Un habitant potentiel, avec ses conditions (✅ / ❌ pour une commune). */
export function ProfileCard({ profile, check, result }: { profile: ProfileId; check?: ProfileCheck; result?: "in" | "out" }) {
  const p = PROFILES[profile];
  return (
    <div className={`re-profile ${result ?? ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <span className="re-profile-icon" aria-hidden="true">{ART && p.art ? <img src={art(`profils/${profile}`)} alt="" /> : <span className="re-profile-emoji">{p.emoji}</span>}</span>
      <div>
        <b>{p.name}</b> <span className="small muted">(+{p.people} habitant{p.people > 1 ? "s" : ""})</span>
        {result === "in" && <div className="gold">🏠 S'installe chez vous !</div>}
        {check ? (
          <ul className="re-conds">
            {check.conditions.map((c, i) => <li key={i} className={c.ok ? "ok" : "ko"}>{c.ok ? "✅" : "❌"} {c.label}</li>)}
          </ul>
        ) : (
          <div className="small muted">
            Veut : {Object.entries(p.min).map(([k, v]) => `${IND_INFO[k as Ind].emoji} ${IND_INFO[k as Ind].name} ${v}+`).join(", ")}
            {p.needs ? `, ${p.needs.map((b) => BUILDINGS[b].name).join(" ou ")}` : ""}, des logements libres.
          </div>
        )}
      </div>
    </div>
  );
}

/** Petite image (ou emoji) d'un habitant. */
export function ProfileIcon({ p, size = 32 }: { p: ProfileId; size?: number }) {
  const P = PROFILES[p];
  // eslint-disable-next-line @next/next/no-img-element
  if (ART && P.art) return <img className="re-icon" src={art(`profils/${p}`)} alt="" width={size} height={size} />;
  return <span aria-hidden="true" style={{ fontSize: size * 0.7 }}>{P.emoji}</span>;
}

/** Rappel des habitants de l'année, avec ce qu'il manque encore, pendant les phases où l'on choisit et place. */
export function ProfilesReminder({ room, team, open = true }: { room: RoomView; team: TeamView; open?: boolean }) {
  const ready = team.checks.filter((c) => c?.ok).length;
  return (
    <details className="card re-reminder" open={open}>
      <summary>
        <b>👥 Qui veut venir cette année ?</b> <span className="small muted">{ready} / {room.profiles.length} pourraient s'installer</span>
      </summary>
      <div className="re-reminder-list">
        {room.profiles.map((p, i) => {
          const c = team.checks[i];
          const P = PROFILES[p];
          return (
            <div key={p} className={`re-reminder-item ${c?.ok ? "ok" : ""}`}>
              <ProfileIcon p={p} size={36} />
              <span>
                <b>{P.name}</b> <span className="small muted">(+{P.people})</span>
                <span className="re-reminder-need small">
                  {c?.ok ? "✅ Tout est prêt : ils viendront à la fin de l'année." : c?.conditions.filter((x) => !x.ok).map((x) => `❌ ${x.label}`).join(" · ")}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </details>
  );
}

/** Habitants de l'année que ce bâtiment rapproche (sans compter le voisinage), et ceux qu'il suffirait à faire venir. */
export function profileHelp(team: TeamView, b: BuildingId, profiles: ProfileId[], extra: BuildingId[] = []) {
  const t0 = { territory: team.territory, variant: team.variant, population: team.population, buildings: [...team.buildings, ...extra.map((x, i) => ({ id: `?e${i}`, b: x, cells: [] as number[] }))] };
  const t1 = { ...t0, buildings: [...t0.buildings, { id: "?h", b, cells: [] as number[] }] };
  const s0 = computeStats(t0, team.mods), s1 = computeStats(t1, team.mods);
  const helps: ProfileId[] = [], unlocks: ProfileId[] = [];
  for (const p of profiles) {
    if (checkProfile(p, t0, s0).ok) continue;
    if (checkProfile(p, t1, s1).ok) unlocks.push(p);
    else if (profileGap(p, t1, s1) < profileGap(p, t0, s0)) helps.push(p);
  }
  return { helps, unlocks };
}

/** Badge d'une carte bâtiment : les habitants de l'année qu'il aide à attirer. */
export function HelpBadge({ team, b, profiles, extra }: { team: TeamView; b: BuildingId; profiles: ProfileId[]; extra?: BuildingId[] }) {
  const { helps, unlocks } = profileHelp(team, b, profiles, extra);
  if (!helps.length && !unlocks.length) return null;
  return (
    <span className="re-helps">
      {unlocks.length > 0 && <span>👥 Ferait venir : {unlocks.map((p) => PROFILES[p].name).join(", ")}</span>}
      {helps.length > 0 && <span>👥 Utile pour : {helps.map((p) => PROFILES[p].name).join(", ")}</span>}
    </span>
  );
}

/* ------------------------------ phases ------------------------------ */

/** Bandeau : année, les 8 étapes de l'année, pause. */
export function PhaseBar({ room }: { room: RoomView }) {
  const idx = YEAR_PHASES.indexOf(room.phase as (typeof YEAR_PHASES)[number]);
  return (
    <div className="re-phasebar">
      <span className="re-year">Année {room.round} / {room.settings.rounds}</span>
      <ol className="re-steps">
        {YEAR_PHASES.map((s, i) => (
          <li key={s} className={i === idx ? "on" : i < idx ? "done" : ""} title={PHASE_INFO[s].name}>
            <span aria-hidden="true">{PHASE_INFO[s].emoji}</span><span className="re-step-name"> {PHASE_INFO[s].name}</span>
          </li>
        ))}
      </ol>
      {room.paused && <span className="re-paused">⏸ Pause</span>}
    </div>
  );
}

/** Consigne courte de la phase (et explication détaillée la première année : tutoriel). */
export function PhaseHint({ room }: { room: RoomView }) {
  const [open, setOpen] = useState(room.round === 1);
  useEffect(() => setOpen(room.round === 1), [room.phase, room.round]);
  if (!YEAR_PHASES.includes(room.phase as (typeof YEAR_PHASES)[number])) return null;
  const info = PHASE_INFO[room.phase as (typeof YEAR_PHASES)[number]];
  return (
    <div className="re-hint">
      <div className="re-hint-todo"><span aria-hidden="true">{info.emoji}</span> <b>{info.name}</b> — {info.todo}</div>
      {open ? (
        <div className="re-hint-tuto">
          🎓 {info.tuto} <button className="btn ghost small" onClick={() => setOpen(false)}>Compris</button>
        </div>
      ) : (
        <button className="btn ghost small re-hint-more" onClick={() => setOpen(true)}>❔ Comment ça marche ?</button>
      )}
    </div>
  );
}

export const nextPhaseName = (room: RoomView) => {
  if (room.phase === "summary") return room.round >= room.settings.rounds ? "Résultats" : `Année ${room.round + 1}`;
  const i = YEAR_PHASES.indexOf(room.phase as (typeof YEAR_PHASES)[number]);
  return i >= 0 ? PHASE_NAMES[YEAR_PHASES[i + 1]] : "";
};

/* ------------------------------ commune et plateau ------------------------------ */

/** Une commune sur le plateau partagé (bâtiments construits uniquement). */
export function CommuneCard({ room, team, mine, children, showDrafts }: { room: RoomView; team: TeamView; mine?: boolean; children?: React.ReactNode; showDrafts?: boolean }) {
  const pend = room.pending?.find((x) => x.teamId === team.id);
  const fresh = room.phase === "settle" || room.phase === "placement" ? team.buildings.filter((b) => pend?.bought.includes(b.b)).map((b) => b.id) : [];
  const drafts = showDrafts ? Object.entries(team.drafts).map(([id, d]) => ({ id, b: team.reserve.find((x) => x.id === id)?.b ?? "parc", cells: d.cells, label: d.byName })) : [];
  return (
    <div className={`re-commune ${mine ? "mine" : ""}`} style={{ ["--team" as string]: team.color }}>
      <div className="re-commune-head">
        <TeamName team={team} />
        <TerritoryBadge land={team.territory} />
      </div>
      <Resources team={team} />
      <IsoMap territory={team.territory} variant={team.variant} buildings={team.buildings} drafts={drafts as never} fresh={fresh} />
      <Indicators ind={team.stats.ind} compact />
      {children}
    </div>
  );
}

export function Board({ room, meTeam, extra, showDrafts }: { room: RoomView; meTeam?: string | null; extra?: (t: TeamView) => React.ReactNode; showDrafts?: boolean }) {
  return (
    <div className={`re-board n${room.teams.length}`}>
      {room.teams.map((t) => <CommuneCard key={t.id} room={room} team={t} mine={t.id === meTeam} showDrafts={showDrafts}>{extra?.(t)}</CommuneCard>)}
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
          <span className="re-rank-stats small">{TERRITORIES[t.territory].emoji} · 👥 {t.population} · {INDICATORS.map((k) => `${IND_INFO[k].emoji}${t.stats.ind[k]}`).join(" ")}</span>
          <b className="re-score">{t.score}</b>
        </li>
      ))}
    </ol>
  );
}

/** Installation des habitants (phase 7) pour une commune. */
export function Arrivals({ room, teamId }: { room: RoomView; teamId: string }) {
  const tr = room.pending?.find((x) => x.teamId === teamId) ?? room.rounds.at(-1)?.teams.find((x) => x.teamId === teamId);
  if (!tr) return null;
  return (
    <div className="stack" style={{ gap: 8 }}>
      {tr.eventNotes.length > 0 && <div className="notice small">{tr.eventNotes.join(" · ")}</div>}
      {tr.arrivals.filter((a) => !a.profile).map((a, i) => <div key={i} className="re-arrival">🚚 +{a.people} habitants (événement)</div>)}
      {room.profiles.map((p) => {
        const came = tr.arrivals.some((a) => a.profile === p);
        const miss = tr.missed.find((m) => m.profile === p);
        return (
          <div key={p}>
            <ProfileCard profile={p} result={came ? "in" : "out"} />
            {miss && <div className="small re-missed">Pas encore : {miss.reasons.join(" · ")}</div>}
          </div>
        );
      })}
    </div>
  );
}

/** Bilan annuel d'une commune (phase 8). */
export function YearReport({ room, teamId }: { room: RoomView; teamId: string }) {
  const tr = room.rounds.at(-1)?.round === room.round ? room.rounds.at(-1)!.teams.find((x) => x.teamId === teamId) : null;
  if (!tr || !tr.after) return null;
  const good = tr.rules.filter((r) => r.good);
  const bad = tr.rules.filter((r) => !r.good);
  const newcomers = tr.after.population - tr.before.population;
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="re-report">
        <div><span>💶 Revenus</span><b>+{euros(tr.income)}</b></div>
        {tr.eventMoney !== 0 && <div><span>{EVENTS[room.rounds.at(-1)!.event].emoji} Événement</span><b className={tr.eventMoney < 0 ? "down" : "up"}>{tr.eventMoney > 0 ? "+" : "−"}{euros(Math.abs(tr.eventMoney))}</b></div>}
        <div><span>🏦 Budget restant</span><b>{euros(tr.after.budget)}</b></div>
        <div><span>👥 Nouveaux habitants</span><b>+{newcomers}</b></div>
        <div><span>⭐ Score</span><b>{tr.after.score} <small className={tr.after.score >= tr.before.score ? "up" : "down"}>({signed(tr.after.score - tr.before.score)})</small></b></div>
      </div>
      <Indicators ind={tr.after.ind} before={tr.before.ind} />
      {tr.bought.length > 0 && <div className="small">🏗️ Construit : {tr.bought.map((b) => `${BUILDINGS[b].emoji} ${BUILDINGS[b].name}`).join(", ")}{tr.autoPlaced.length ? ` (placé automatiquement : ${tr.autoPlaced.map((b) => BUILDINGS[b].name).join(", ")})` : ""}</div>}
      {tr.notes.map((n, i) => <div key={i} className="small muted">{n}</div>)}
      {good.length > 0 && <div className="small"><b>🟩 Avantages de placement :</b> {good.map((r) => `${BUILDINGS[r.b].emoji} ${r.text}`).join(" · ")}</div>}
      {bad.length > 0 && <div className="small"><b>🟧 Nuisances :</b> {bad.map((r) => `${BUILDINGS[r.b].emoji} ${r.text}`).join(" · ")}</div>}
    </div>
  );
}

/* ------------------------------ prévisions (concertation) ------------------------------ */

/** Effets d'une idée (sans le voisinage, qui dépend du placement) et habitants qu'elle permettrait d'accueillir. */
export function forecast(team: TeamView, list: BuildingId[], profiles: ProfileId[]) {
  const t0 = { territory: team.territory, variant: team.variant, population: team.population, buildings: team.buildings };
  const t1 = { ...t0, buildings: [...team.buildings, ...list.map((b, i) => ({ id: `?f${i}`, b, cells: [] as number[] }))] };
  const s0: Stats = computeStats(t0, team.mods);
  const s1: Stats = computeStats(t1, team.mods);
  const delta = Object.fromEntries(INDICATORS.map((k) => [k, s1.ind[k] - s0.ind[k]])) as Record<Ind, number>;
  const unlocked = profiles.filter((p) => !checkProfile(p, t0, s0).ok && checkProfile(p, t1, s1).ok);
  return { delta, capacity: s1.capacity - s0.capacity, income: s1.income - s0.income, unlocked, scoreGain: indSum(s1.ind) - indSum(s0.ind) };
}

export function ForecastLine({ team, list, profiles }: { team: TeamView; list: BuildingId[]; profiles: ProfileId[] }) {
  if (!list.length) return null;
  const f = forecast(team, list, profiles);
  const deltas = INDICATORS.filter((k) => f.delta[k]);
  return (
    <div className="re-forecast small">
      <span>📈 {deltas.length ? deltas.map((k) => `${IND_INFO[k].emoji} ${signed(f.delta[k])}`).join("  ") : "aucun indicateur"}</span>
      {f.capacity > 0 && <span>🏘️ +{f.capacity} logements</span>}
      {f.income > 0 && <span>💶 +{kEuros(f.income)}/an</span>}
      <span className="muted">(+ bonus de voisinage selon le placement)</span>
      {f.unlocked.length > 0 && <span className="gold">👥 attirerait : {f.unlocked.map((p) => `${PROFILES[p].emoji} ${PROFILES[p].name}`).join(", ")}</span>}
    </div>
  );
}

/* ------------------------------ bilan final ------------------------------ */

/** Comparaison des trois territoires (support de cours) : moyennes par territoire. */
export function TerritoryComparison({ room }: { room: RoomView }) {
  const lands = TERRITORY_IDS.filter((l) => room.teams.some((t) => t.territory === l));
  const avg = (l: Territory, f: (t: TeamView) => number) => {
    const ts = room.teams.filter((t) => t.territory === l);
    return Math.round((ts.reduce((s, t) => s + f(t), 0) / ts.length) * 10) / 10;
  };
  const topBuildings = (l: Territory) => {
    const n = new Map<BuildingId, number>();
    for (const t of room.teams.filter((x) => x.territory === l)) for (const b of t.buildings) n.set(b.b, (n.get(b.b) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([b]) => `${BUILDINGS[b].emoji} ${BUILDINGS[b].name}`).join(", ") || "—";
  };
  const hits = (l: Territory) => room.rounds.map((r) => r.event).filter((e) => EVENTS[e].land === l).map((e) => `${EVENTS[e].emoji} ${EVENTS[e].name}`).join(", ") || "aucun";
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="re-evolution re-compare">
        <thead>
          <tr><th></th>{lands.map((l) => <th key={l}>{TERRITORIES[l].emoji} {TERRITORIES[l].name}</th>)}</tr>
        </thead>
        <tbody>
          <tr><td>⭐ Score moyen</td>{lands.map((l) => <td key={l}><b>{avg(l, (t) => t.score)}</b></td>)}</tr>
          <tr><td>👥 Habitants</td>{lands.map((l) => <td key={l}>{avg(l, (t) => t.population)}</td>)}</tr>
          {INDICATORS.map((k) => <tr key={k}><td>{IND_INFO[k].emoji} {IND_INFO[k].name}</td>{lands.map((l) => <td key={l}>{avg(l, (t) => t.stats.ind[k])}</td>)}</tr>)}
          <tr><td>🧱 Terrain libre</td>{lands.map((l) => <td key={l}>{avg(l, (t) => t.stats.freeLand)}</td>)}</tr>
          <tr><td>🏗️ Plus construits</td>{lands.map((l) => <td key={l} className="small">{topBuildings(l)}</td>)}</tr>
          <tr><td>⚠️ Événements propres</td>{lands.map((l) => <td key={l} className="small">{hits(l)}</td>)}</tr>
          <tr><td>👍 Atouts</td>{lands.map((l) => <td key={l} className="small">{TERRITORIES[l].plus.join(" ; ")}</td>)}</tr>
          <tr><td>👎 Contraintes</td>{lands.map((l) => <td key={l} className="small">{TERRITORIES[l].minus.join(" ; ")}</td>)}</tr>
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------ règles ------------------------------ */

export function RuralRules() {
  return (
    <>
      <h3>🎯 Le but</h3>
      <p>Ton équipe aménage une commune rurale pendant plusieurs années. Construisez au bon endroit pour améliorer la vie des habitants et en attirer de nouveaux.</p>
      <h3>⭐ Le score</h3>
      <p>La somme des 5 indicateurs ({INDICATORS.map((k) => `${IND_INFO[k].emoji} ${IND_INFO[k].name}`).join(", ")}) + 1 point tous les {SCORE.perPeople} nouveaux habitants. L'argent ne compte pas : il sert à construire.</p>
      <h3>📅 Chaque année</h3>
      <ol>
        {YEAR_PHASES.map((p) => <li key={p}><b>{PHASE_INFO[p].emoji} {PHASE_INFO[p].name}</b> : {PHASE_INFO[p].todo}</li>)}
      </ol>
      <h3>📍 Le placement compte</h3>
      <p>Un bâtiment gagne des bonus (🟩) ou subit des nuisances (🟧) selon ses parcelles voisines. Chaque bâtiment ne se construit que sur certains terrains (🟥 sinon). Le jeu fait tous les calculs.</p>
      <h3>🗺️ Les territoires</h3>
      <ul>
        {TERRITORY_IDS.map((l) => <li key={l}><b>{TERRITORIES[l].emoji} {TERRITORIES[l].name}</b> : 👍 {TERRITORIES[l].plus.join(", ")}. 👎 {TERRITORIES[l].minus.join(", ")}.</li>)}
      </ul>
    </>
  );
}

