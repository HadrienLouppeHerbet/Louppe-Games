"use client";
/** Terres d'Alpage : le plateau (dessins : public/alpage/, scripts/alpage-images.cjs). */
import { EDGES, HEXES, VERTS } from "@/lib/alpage/board";
import { BARE, RES, type RoomView } from "@/lib/alpage/logic";
import { useLang } from "@/lib/i18n";

/** couleurs des joueurs, dans l'ordre de la table (mêmes couleurs que les pièces dessinées) */
export const COLORS = ["#e03131", "#1c7ed6", "#9c36b5", "#f1f3f5"];
const LAND = ["#2f7d32", "#b8562b", "#7cb342", "#e6b422", "#7b8794", "#b9a88a"];
const TERRAIN = [["Forêt", "Forest"], ["Carrière d'argile", "Clay pit"], ["Pâturage", "Pasture"], ["Champ de blé", "Wheat field"], ["Mine de fer", "Iron mine"], ["Éboulis", "Scree"]];

export type Mode = "house" | "road" | "city" | "wolf" | null;

const hexPoints = (h: number, k = 1) => HEXES[h].verts.map((v) => `${HEXES[h].x + (VERTS[v].x - HEXES[h].x) * k},${HEXES[h].y + (VERTS[v].y - HEXES[h].y) * k}`).join(" ");
const pips = (n: number) => 6 - Math.abs(7 - n);

function Path({ e, color, ghost }: { e: number; color: number; ghost?: boolean }) {
  const a = VERTS[EDGES[e].a], b = VERTS[EDGES[e].b];
  const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return (
    <g transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2}) rotate(${deg})`} opacity={ghost ? 0.75 : 1}>
      <rect x="-.4" y="-.1" width=".8" height=".2" rx=".08" fill={COLORS[color]} stroke="#1b1410" strokeWidth=".045" />
      <image href={`/alpage/chemin-${color}.webp`} x="-.46" y="-.17" width=".92" height=".34" preserveAspectRatio="none" />
    </g>
  );
}
function House({ v, color, city, ghost }: { v: number; color: number; city?: boolean; ghost?: boolean }) {
  const s = city ? 0.92 : 0.72;
  return <image className="al-piece" href={`/alpage/${city ? "village" : "hameau"}-${color}.webp`} x={VERTS[v].x - s / 2} y={VERTS[v].y - s * 0.62} width={s} height={s} opacity={ghost ? 0.75 : 1} />;
}

export function AlpageBoard({ room, lit: roll, mode, spots, picked, onPick }: { room: RoomView; /** numéro à éclairer (0 : aucun) */ lit: number; mode: Mode; spots: number[]; picked: number | null; onPick: (n: number) => void }) {
  const { t, lang } = useLang();
  const colorOf = (id: string) => Math.max(0, room.order.indexOf(id));
  const mine = room.me ? colorOf(room.me.id) : 0;
  const key = (n: number) => ({ role: "button", tabIndex: 0, onClick: () => onPick(n), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(n); } } });
  return (
    <svg className="al-board" viewBox="-5.3 -4.9 10.6 9.8" role="group" aria-label={t("Plateau de jeu", "Game board")}>
      <defs>{HEXES.map((_, h) => <clipPath key={h} id={`al-h${h}`}><polygon points={hexPoints(h, 0.965)} /></clipPath>)}</defs>
      {/* la rive */}
      {HEXES.map((_, h) => <polygon key={h} points={hexPoints(h, 1.13)} fill="#e9d3a1" stroke="#e9d3a1" strokeWidth=".1" strokeLinejoin="round" />)}
      {room.ports.map(({ e, kind }) => {
        const { a, b, hexes } = EDGES[e];
        const mx = (VERTS[a].x + VERTS[b].x) / 2, my = (VERTS[a].y + VERTS[b].y) / 2;
        const px = mx + (mx - HEXES[hexes[0]].x) * 0.62, py = my + (my - HEXES[hexes[0]].y) * 0.62;
        return (
          <g key={e}>
            <title>{kind < 0 ? t("Ponton : 3 contre 1", "Pier: 3 for 1") : t(`Ponton : 2 ${RES[kind].fr} contre 1`, `Pier: 2 ${RES[kind].en} for 1`)}</title>
            {[a, b].map((v) => <line key={v} x1={px} y1={py} x2={VERTS[v].x} y2={VERTS[v].y} stroke="#6b4423" strokeWidth=".11" strokeDasharray=".09 .05" />)}
            <circle cx={px} cy={py} r=".36" fill="#fff6e0" stroke="#6b4423" strokeWidth=".05" />
            {kind < 0 ? <text x={px} y={py + 0.11} className="al-port">3:1</text> : <><image href={`/alpage/${RES[kind].key}.webp`} x={px - 0.23} y={py - 0.33} width=".46" height=".46" /><text x={px} y={py + 0.29} className="al-port small">2:1</text></>}
          </g>
        );
      })}
      {room.tiles.map((tile, h) => {
        const { x, y } = HEXES[h];
        const lit = !!roll && tile.n === roll && room.wolf !== h;
        return (
          <g key={h}>
            <title>{TERRAIN[tile.t][lang === "fr" ? 0 : 1]}{tile.t !== BARE && !tile.n ? t(" · numéro caché", " · hidden number") : ""}{tile.n ? ` · ${tile.n}` : ""}</title>
            <polygon points={hexPoints(h, 0.965)} fill={LAND[tile.t]} />
            <image href={`/alpage/terrain-${tile.t}.webp`} x={x - 1} y={y - 1} width="2" height="2" preserveAspectRatio="xMidYMid slice" clipPath={`url(#al-h${h})`} />
            <polygon points={hexPoints(h, 0.95)} fill="none" stroke={lit ? "#ffe066" : "rgba(40,25,10,.45)"} strokeWidth={lit ? 0.11 : 0.04} />
            {tile.t !== BARE && (
              <g key={tile.n ? "n" : "caché"} style={{ animationDelay: `${h * 45}ms` }} className={`al-num ${tile.n === 6 || tile.n === 8 ? "hot" : tile.n ? "" : "off"}`}>
                <circle cx={x} cy={y + 0.3} r=".33" />
                <text x={x} y={y + (tile.n ? 0.4 : 0.43)}>{tile.n || "?"}</text>
                {tile.n > 0 && Array.from({ length: pips(tile.n) }, (_, i) => <circle key={i} className="pip" cx={x + (i - (pips(tile.n) - 1) / 2) * 0.09} cy={y + 0.51} r=".03" />)}
              </g>
            )}
            {room.wolf === h && <image className="al-piece" href="/alpage/loup.webp" x={x - 0.5} y={y - 0.85} width="1" height="1" />}
          </g>
        );
      })}
      {room.players.flatMap((p) => p.roads.map((e) => <Path key={`r${e}`} e={e} color={colorOf(p.id)} />))}
      {room.players.flatMap((p) => [...p.houses.map((v) => <House key={`h${v}`} v={v} color={colorOf(p.id)} />), ...p.cities.map((v) => <House key={`c${v}`} v={v} color={colorOf(p.id)} city />)])}
      {/* emplacements possibles */}
      {mode === "road" && spots.map((e) => {
        const a = VERTS[EDGES[e].a], b = VERTS[EDGES[e].b], k = 0.22;
        const l = { x1: a.x + (b.x - a.x) * k, y1: a.y + (b.y - a.y) * k, x2: b.x - (b.x - a.x) * k, y2: b.y - (b.y - a.y) * k };
        return (
          <g key={e} {...key(e)} aria-label={t("Chemin possible", "Possible path")} className="al-spot">
            {picked === e ? <Path e={e} color={mine} ghost /> : <line {...l} className="al-hint" />}
            <line {...l} stroke="transparent" strokeWidth=".5" strokeLinecap="round" />
          </g>
        );
      })}
      {(mode === "house" || mode === "city") && spots.map((v) => (
        <g key={v} {...key(v)} aria-label={mode === "house" ? t("Hameau possible", "Possible hamlet") : t("Hameau à agrandir", "Hamlet to upgrade")} className="al-spot">
          {picked === v ? <House v={v} color={mine} city={mode === "city"} ghost /> : <circle cx={VERTS[v].x} cy={VERTS[v].y} r={mode === "city" ? 0.42 : 0.2} className={`al-hint ${mode === "city" ? "ring" : "dot"}`} />}
          <circle cx={VERTS[v].x} cy={VERTS[v].y} r=".45" fill="transparent" />
        </g>
      ))}
      {mode === "wolf" && HEXES.map((_, h) => h !== room.wolf && (
        <polygon key={h} {...key(h)} aria-label={`${TERRAIN[room.tiles[h].t][lang === "fr" ? 0 : 1]} ${room.tiles[h].n || ""}`} points={hexPoints(h, 0.92)} className={`al-spot al-hex ${picked === h ? "on" : ""}`} />
      ))}
    </svg>
  );
}
