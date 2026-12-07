/**
 * Rural Empire V2 : la carte d'une commune et tous les calculs automatiques (partagés serveur / téléphone).
 *
 *  - Grille GRID × GRID ; parcelle i = (x, y) avec x = i % GRID, y = i / GRID.
 *  - Voisines : les 4 parcelles qui partagent un côté (pas les diagonales).
 *  - Un bâtiment de 2 parcelles occupe sa parcelle d'ancrage et sa voisine en x (« → ») ou en y (« ↓ »).
 *  - Indicateurs RECALCULÉS à chaque fois à partir de la carte (jamais cumulés) : départ du territoire
 *    + effets des bâtiments + règles de voisinage actives (chaque règle comptée UNE fois par bâtiment).
 */
import {
  BUILDINGS, GRID, IND_INFO, IND_MAX, INDICATORS, liftOf, mapOf, PROFILES, RISKS, RULES, SCORE, TERRAINS, TERRITORIES,
  type BuildingId, type Ind, type Near, type Neighbor, type ProfileId, type Terrain, type Territory,
} from "./config.ts";

export type Dir = "x" | "y";
/** `flip` : bâtiment de 2 parcelles tourné d'un demi-tour (façade de l'autre côté, mêmes parcelles) */
export type Placed = { id: string; b: BuildingId; cells: number[]; flip?: boolean };
export type TeamLike = { territory: Territory; variant?: number; buildings: Placed[]; population: number };
/** Une carte : un territoire seul (configuration 0) ou un territoire et sa configuration. */
export type Where = Territory | { territory: Territory; variant?: number };

export const CELLS = GRID * GRID;
export const xy = (i: number) => ({ x: i % GRID, y: Math.floor(i / GRID) });
export const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < GRID && y < GRID ? y * GRID + x : -1);

/** Les parcelles voisines (côté commun). */
export function neighborsOf(i: number): number[] {
  const { x, y } = xy(i);
  return [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].filter((n) => n >= 0);
}

/** Parcelles occupées par un bâtiment ancré en `anchor` (null : sort de la carte). */
export function cellsFor(b: BuildingId, anchor: number, dir: Dir = "x"): number[] | null {
  if (anchor < 0 || anchor >= CELLS) return null;
  if (BUILDINGS[b].size === 1) return [anchor];
  const { x, y } = xy(anchor);
  const second = dir === "x" ? at(x + 1, y) : at(x, y + 1);
  return second < 0 ? null : [anchor, second];
}

/** Parcelles voisines d'un groupe de parcelles (sans le groupe lui-même). */
export function around(cells: number[]): number[] {
  const own = new Set(cells);
  return [...new Set(cells.flatMap(neighborsOf))].filter((n) => !own.has(n));
}

const terrainsCache = new Map<string, Terrain[]>();
export const terrainOf = (land: Territory, variant = 0) => {
  const key = `${land}:${variant}`;
  if (!terrainsCache.has(key)) terrainsCache.set(key, mapOf(land, variant));
  return terrainsCache.get(key)!;
};
/** Terrains de la carte désignée (territoire seul = configuration 0). */
export const landOf = (w: Where) => (typeof w === "string" ? terrainOf(w) : terrainOf(w.territory, w.variant ?? 0));
/** Hauteurs d'affichage des parcelles de la carte désignée (px ; 0 = terrain ordinaire). */
export const liftsOf = (w: Where) => (typeof w === "string" ? liftOf(w) : liftOf(w.territory, w.variant ?? 0));

/** Parcelle → bâtiment posé (bâtiments construits et brouillons de placement mélangés). */
export function occupancy(placed: Placed[]) {
  const m = new Map<number, Placed>();
  for (const p of placed) for (const c of p.cells) m.set(c, p);
  return m;
}

/* ------------------------------ voisinage ------------------------------ */

export type ActiveRule = { owner: string; b: BuildingId; rule: number; text: string; ind: Partial<Record<Ind, number>>; money: number; good: boolean };

const ruleValue = (r: Neighbor) => Object.values(r.ind ?? {}).reduce((s, v) => s + v!, 0) + (r.money ?? 0) / 1000;

/** Une règle est active si UNE parcelle voisine contient l'un des bâtiments ou terrains cherchés. */
function ruleActive(rule: Neighbor, cells: number[], land: Terrain[], occ: Map<number, Placed>) {
  const want = new Set<Near>(rule.near);
  return around(cells).some((n) => want.has(land[n]) || (occ.has(n) && want.has(occ.get(n)!.b)));
}

/** Toutes les règles de voisinage actives d'une commune. */
export function activeRules(where: Where, placed: Placed[]): ActiveRule[] {
  const land = landOf(where);
  const occ = occupancy(placed);
  const out: ActiveRule[] = [];
  for (const p of placed)
    (BUILDINGS[p.b].neighbors ?? []).forEach((rule, i) => {
      if (ruleActive(rule, p.cells, land, occ))
        out.push({ owner: p.id, b: p.b, rule: i, text: rule.text, ind: rule.ind ?? {}, money: rule.money ?? 0, good: ruleValue(rule) >= 0 });
    });
  return out;
}

/* ------------------------------ statistiques ------------------------------ */

export type Stats = {
  /** indicateurs bornés 0..IND_MAX (avec les effets de l'événement de l'année si `mods`) */
  ind: Record<Ind, number>;
  /** revenu annuel (base + bâtiments + voisinage), avant les effets d'événement */
  income: number;
  capacity: number;
  /** parcelles « terrain à bâtir » encore libres */
  freeLand: number;
  rules: ActiveRule[];
};

export const clampInd = (v: number) => Math.max(0, Math.min(IND_MAX, Math.round(v)));

export function computeStats(t: TeamLike, mods: Partial<Record<Ind, number>> = {}): Stats {
  const T = TERRITORIES[t.territory];
  const raw: Record<Ind, number> = { ...T.start };
  let income = T.baseIncome;
  let capacity = T.capacity;
  for (const p of t.buildings) {
    const B = BUILDINGS[p.b];
    for (const [k, v] of Object.entries(B.effects)) raw[k as Ind] += v!;
    income += B.income;
    capacity += B.capacity ?? 0;
  }
  const rules = activeRules(t, t.buildings);
  for (const r of rules) {
    for (const [k, v] of Object.entries(r.ind)) raw[k as Ind] += v!;
    income += r.money;
  }
  for (const [k, v] of Object.entries(mods)) raw[k as Ind] += v!;
  const land = landOf(t);
  const occ = occupancy(t.buildings);
  const freeLand = land.filter((x, i) => x === "constructible" && !occ.has(i)).length;
  const ind = Object.fromEntries(INDICATORS.map((k) => [k, clampInd(raw[k])])) as Record<Ind, number>;
  return { ind, income, capacity, freeLand, rules };
}

export const indSum = (ind: Record<Ind, number>) => INDICATORS.reduce((s, k) => s + ind[k], 0);

/** Score : somme des indicateurs (sans les effets temporaires de l'événement) + 1 point tous les `perPeople` nouveaux habitants. */
export function scoreOf(t: TeamLike) {
  const s = computeStats(t);
  return indSum(s.ind) * SCORE.perIndicator + Math.floor(Math.max(0, t.population - RULES.startPopulation) / SCORE.perPeople);
}

/* ------------------------------ placement ------------------------------ */

export type Tone = "good" | "neutral" | "bad" | "no";
export type Preview = {
  ok: boolean;
  tone: Tone;
  /** pourquoi c'est impossible */
  reason?: string;
  /** règles de voisinage qui s'activent grâce à ce placement (celles du bâtiment ET celles des voisins) */
  gained: ActiveRule[];
  /** risque naturel à côté */
  risk?: string;
  /** variation des indicateurs et du revenu si on pose le bâtiment ici */
  delta: Record<Ind, number>;
  money: number;
};

/** Le bâtiment peut-il aller sur ces parcelles ? (terrain, place libre, terrain à toucher) */
export function placeError(where: Where, b: BuildingId, cells: number[] | null, others: Placed[]): string | null {
  const B = BUILDINGS[b];
  if (!cells || cells.length !== B.size) return "Le bâtiment dépasse de la carte.";
  const land = landOf(where);
  const occ = occupancy(others);
  for (const c of cells) {
    if (occ.has(c)) return `Parcelle déjà prise par : ${BUILDINGS[occ.get(c)!.b].name}.`;
    if (!B.on.includes(land[c])) return `Impossible sur ${TERRAINS[land[c]].name.toLowerCase()}.`;
  }
  const lifts = liftsOf(where);
  if (cells.some((c) => lifts[c] !== lifts[cells[0]])) return "Le bâtiment serait à cheval sur deux niveaux.";
  if (B.touch && !around(cells).some((n) => B.touch!.includes(land[n])))
    return `Doit toucher : ${B.touch.map((x) => TERRAINS[x].name.toLowerCase()).join(" ou ")}.`;
  return null;
}

/** Ce qui se passe si on pose `b` sur `cells` (prévisualisation colorée). */
export function preview(t: TeamLike, b: BuildingId, cells: number[] | null, others: Placed[] = t.buildings): Preview {
  const zero = Object.fromEntries(INDICATORS.map((k) => [k, 0])) as Record<Ind, number>;
  const err = placeError(t, b, cells, others);
  if (err || !cells) return { ok: false, tone: "no", reason: err ?? "Impossible.", gained: [], delta: zero, money: 0 };
  const probe: Placed = { id: "?probe", b, cells };
  const key = (r: ActiveRule) => `${r.owner}:${r.rule}`;
  const before = new Set(activeRules(t, others).map(key));
  const gained = activeRules(t, [...others, probe]).filter((r) => !before.has(key(r)));
  const s0 = computeStats({ ...t, buildings: others });
  const s1 = computeStats({ ...t, buildings: [...others, probe] });
  const delta = Object.fromEntries(INDICATORS.map((k) => [k, s1.ind[k] - s0.ind[k]])) as Record<Ind, number>;
  const land = landOf(t);
  const riskT = around(cells).map((n) => land[n]).find((x) => RISKS[x]);
  const risk = riskT ? `${TERRAINS[riskT].emoji} ${RISKS[riskT]}` : undefined;
  const bad = gained.some((r) => !r.good) || !!risk;
  const tone: Tone = bad ? "bad" : gained.some((r) => r.good) ? "good" : "neutral";
  return { ok: true, tone, gained, risk, delta, money: s1.income - s0.income };
}

/** Toutes les positions possibles d'un bâtiment (ancre + sens). */
export function spots(t: TeamLike, b: BuildingId, others: Placed[] = t.buildings): { anchor: number; dir: Dir; cells: number[] }[] {
  const out: { anchor: number; dir: Dir; cells: number[] }[] = [];
  const dirs: Dir[] = BUILDINGS[b].size === 2 ? ["x", "y"] : ["x"];
  for (let a = 0; a < CELLS; a++)
    for (const dir of dirs) {
      const cells = cellsFor(b, a, dir);
      if (!placeError(t, b, cells, others)) out.push({ anchor: a, dir, cells: cells! });
    }
  return out;
}

/** Meilleure position (plus grand gain d'indicateurs et de revenu, risque évité) ; null s'il n'y a pas de place. */
export function bestSpot(t: TeamLike, b: BuildingId, others: Placed[] = t.buildings) {
  let best: { anchor: number; dir: Dir; cells: number[]; v: number } | null = null;
  for (const s of spots(t, b, others)) {
    const p = preview(t, b, s.cells, others);
    const v = indSum(p.delta) + p.money / 2000 - (p.risk ? 1.5 : 0);
    if (!best || v > best.v) best = { ...s, v };
  }
  return best;
}

/** Peut-on placer tous ces bâtiments en même temps quelque part ? (vérifié avant l'achat) */
export function fitsAll(t: TeamLike, list: BuildingId[], others: Placed[] = t.buildings): boolean {
  // les gros bâtiments et les plus exigeants d'abord
  const sorted = [...list].sort((a, b) => BUILDINGS[b].size - BUILDINGS[a].size || BUILDINGS[a].on.length - BUILDINGS[b].on.length);
  let placed = [...others];
  for (const [i, b] of sorted.entries()) {
    const s = spots(t, b, placed)[0];
    if (!s) return false;
    placed = [...placed, { id: `?fit${i}`, b, cells: s.cells }];
  }
  return true;
}

/* ------------------------------ habitants ------------------------------ */

export type Condition = { label: string; ok: boolean };
export type ProfileCheck = { ok: boolean; conditions: Condition[] };

/** Les conditions d'un profil pour une commune (✅ / ❌), logements libres compris. */
export function checkProfile(p: ProfileId, t: TeamLike, stats: Stats): ProfileCheck {
  const P = PROFILES[p];
  const conditions: Condition[] = [];
  for (const [k, min] of Object.entries(P.min)) {
    const v = stats.ind[k as Ind];
    conditions.push({ label: `${INDICATOR_LABEL(k as Ind)} ${min} ou plus (vous : ${v})`, ok: v >= min! });
  }
  for (const list of [P.needs, P.alsoNeeds]) if (list) conditions.push({ label: list.map(bName).join(" ou "), ok: hasOne(t, list) });
  for (const b of P.refuses ?? []) conditions.push({ label: `Pas de ${bName(b)}`, ok: !hasOne(t, [b]) });
  const free = stats.capacity - t.population;
  conditions.push({ label: `🏘️ ${P.people} logement${P.people > 1 ? "s" : ""} libre${P.people > 1 ? "s" : ""} (vous : ${Math.max(0, free)})`, ok: free >= P.people });
  return { ok: conditions.every((c) => c.ok), conditions };
}

const INDICATOR_LABEL = (k: Ind) => `${IND_INFO[k].emoji} ${IND_INFO[k].name}`;
const bName = (b: BuildingId) => `${BUILDINGS[b].emoji} ${BUILDINGS[b].name}`;
const hasOne = (t: TeamLike, list: BuildingId[]) => list.some((b) => t.buildings.some((x) => x.b === b));

/** Écart à combler pour accueillir un profil (0 = il viendrait) : sert aux IA. */
export function profileGap(p: ProfileId, t: TeamLike, stats: Stats) {
  const P = PROFILES[p];
  let gap = 0;
  for (const [k, min] of Object.entries(P.min)) gap += Math.max(0, min! - stats.ind[k as Ind]);
  for (const list of [P.needs, P.alsoNeeds]) if (list && !hasOne(t, list)) gap += 3;
  // un bâtiment refusé : il faudrait le démolir (impossible) → profil hors de portée
  if (P.refuses && hasOne(t, P.refuses)) gap += 100;
  if (stats.capacity - t.population < P.people) gap += 2;
  return gap;
}
