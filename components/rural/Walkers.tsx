"use client";
/**
 * Rural Empire : les habitants se promènent sur la carte de leur commune.
 *
 *  - `WALKERS.start` personnages au départ, puis un de plus par habitant gagné pendant la partie, au plus `WALKERS.max`.
 *  - Chaque parcelle est découpée en DECOR_SUB × DECOR_SUB petites cases de marche. Ils ne marchent que sur les petites
 *    cases libres : parcelle praticable (prairie, champ, sable, neige) sans bâtiment, pas de décor dessiné sur la carte
 *    (maison, arbre, buisson… : lib/rural/decor.ts) et pas collée à un bâtiment construit.
 *  - Trajet : de centre en centre de petites cases voisines libres (chaque morceau reste dans deux losanges voisins), puis
 *    un point au hasard dans la dernière : un personnage ne traverse jamais un bâtiment, un objet du décor ni la forêt.
 *  - Ils marchent très lentement (`WALKERS.speed` px de carte par seconde) et s'arrêtent un moment à chaque étape.
 *  - Les positions sont mises à jour directement dans le DOM (pas de rendu React à chaque image) ; React ne redessine
 *    que lorsqu'un personnage change de parcelle, pour qu'il passe devant ou derrière les bâtiments au bon moment.
 *  - Si l'utilisateur a demandé moins d'animations (prefers-reduced-motion), ils restent immobiles.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { GRID, RULES, type Terrain } from "@/lib/rural/config";
import { DECOR_SUB } from "@/lib/rural/decorGrid";

export const WALKERS = {
  /** personnages au début de la partie (pour les habitants de départ), puis un de plus par nouvel habitant */
  start: 30,
  /** nombre maximum de personnages par carte */
  max: 150,
  /** taille d'un personnage, en px de la carte (un arbre du décor fait environ 40 px) */
  height: 32,
  /** vitesse de marche, en px de la carte par seconde */
  speed: 5,
  /** pause à chaque étape (secondes, au hasard entre les deux) */
  pause: [1.5, 7] as [number, number],
  /** illustrations livrées : public/games/rural/habitants/perso-01.webp … perso-NN.webp (sinon : silhouettes dessinées) */
  art: true,
  skins: 12,
};

/** Personnages d'une commune de `people` habitants : ceux du départ, plus un par habitant gagné. */
export const walkersFor = (people: number) =>
  people > 0 ? Math.min(WALKERS.max, WALKERS.start + Math.max(0, people - RULES.startPopulation)) : 0;

/** Terrains où l'on peut marcher (pas dans la forêt, l'eau ou les rochers). */
const WALKABLE = new Set<Terrain>(["constructible", "agricole", "plage", "pente", "protege"]);

type P = { x: number; y: number };
type Walker = {
  id: number;
  skin: number;
  /** parcelle (pour passer devant ou derrière les bâtiments) */
  cell: number;
  /** petite case de marche */
  sub: number;
  /** points restants du trajet, avec la petite case où se trouve chaque point */
  path: { p: P; sub: number }[];
  at: P;
  wait: number;
  left: boolean;
  phase: number;
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);

const S = DECOR_SUB;
const N = GRID * S;
/** parcelle d'une petite case */
const parentOf = (sub: number) => Math.floor(Math.floor(sub / N) / S) * GRID + Math.floor((sub % N) / S);
/** petites cases voisines (4 directions) */
const subNeighbors = (sub: number) => {
  const x = sub % N, y = Math.floor(sub / N);
  return [x > 0 ? sub - 1 : -1, x < N - 1 ? sub + 1 : -1, y > 0 ? sub - N : -1, y < N - 1 ? sub + N : -1].filter((n) => n >= 0);
};

export function useWalkers({ count, land, occupied, decor, center, half }: {
  count: number;
  land: Terrain[];
  /** parcelles occupées par un bâtiment */
  occupied: Set<number>;
  /** décor dessiné sur la carte : GRID × DECOR_SUB lignes, « # » = petite case bloquée (absent : aucun décor) */
  decor?: string[];
  /** centre affiché d'une parcelle (hauteur comprise) */
  center: (i: number) => P;
  /** demi-largeur et demi-hauteur d'une parcelle */
  half: { w: number; h: number };
}) {
  const free = useMemo(() => {
    const blocked = (x: number, y: number) => x >= 0 && y >= 0 && x < GRID && y < GRID && occupied.has(y * GRID + x);
    return Array.from({ length: N * N }, (_, sub) => {
      const sx = sub % N, sy = Math.floor(sub / N);
      const x = Math.floor(sx / S), y = Math.floor(sy / S), lx = sx % S, ly = sy % S;
      const i = y * GRID + x;
      if (!WALKABLE.has(land[i]) || occupied.has(i) || decor?.[sy]?.[sx] === "#") return false;
      // pas collé à un bâtiment : une petite case de marge le long de ses parcelles (coins compris)
      const dx = lx === 0 ? -1 : lx === S - 1 ? 1 : 0, dy = ly === 0 ? -1 : ly === S - 1 ? 1 : 0;
      return !((dx && blocked(x + dx, y)) || (dy && blocked(x, y + dy)) || (dx && dy && blocked(x + dx, y + dy)));
    });
  }, [land, occupied, decor]);
  const walkers = useRef<Walker[]>([]);
  const nodes = useRef(new Map<number, SVGGElement>());
  const [, redraw] = useState(0);
  const nextId = useRef(1);
  const centerRef = useRef(center);
  centerRef.current = center;

  /** point d'une petite case : son centre, ou (`spread`) un point au hasard dedans */
  const pointOf = (sub: number, spread = 0): P => {
    const c = centerRef.current(parentOf(sub));
    const u = ((sub % N) % S + 0.5 + rand(-spread, spread)) / S - 0.5, v = (Math.floor(sub / N) % S + 0.5 + rand(-spread, spread)) / S - 0.5;
    return { x: c.x + (u - v) * half.w, y: c.y + (u + v) * half.h };
  };

  // nombre de personnages et petites cases libres : on ajoute, on retire, et on déplace ceux qu'un bâtiment recouvre
  useEffect(() => {
    const subs = free.map((f, i) => (f ? i : -1)).filter((i) => i >= 0);
    const list = walkers.current;
    if (!subs.length) {
      walkers.current = [];
      redraw((n) => n + 1);
      return;
    }
    const spawn = (): Walker => {
      const sub = subs[Math.floor(Math.random() * subs.length)];
      return { id: nextId.current++, skin: Math.floor(Math.random() * WALKERS.skins), cell: parentOf(sub), sub, path: [], at: pointOf(sub, 0.3), wait: rand(0, WALKERS.pause[1]), left: Math.random() < 0.5, phase: Math.random() * 6 };
    };
    for (const w of list)
      if (!free[w.sub] || w.path.some((s) => !free[s.sub])) Object.assign(w, { ...spawn(), id: w.id, skin: w.skin });
    while (list.length < count) list.push(spawn());
    list.length = Math.min(list.length, count);
    redraw((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, free]);

  // la boucle de marche
  useEffect(() => {
    if (typeof window === "undefined" || !count) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last = performance.now(), acc = 0;
    const place = (w: Walker, bob = 0) => {
      const g = nodes.current.get(w.id);
      if (g) g.setAttribute("transform", `translate(${w.at.x.toFixed(1)} ${(w.at.y - bob).toFixed(1)})${w.left ? " scale(-1 1)" : ""}`);
    };
    const tick = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      acc += dt;
      // 20 images par seconde suffisent pour une marche aussi lente
      if (acc >= 0.05) {
        const step = acc;
        acc = 0;
        let moved = false;
        for (const w of walkers.current) {
          if (still) { place(w); continue; }
          if (w.wait > 0) { w.wait -= step; place(w); continue; }
          if (!w.path.length) {
            // parfois on flâne sur place, sinon on fait quelques pas de petite case en petite case (sans revenir en arrière)
            if (Math.random() < 0.3) w.path = [{ p: pointOf(w.sub, 0.3), sub: w.sub }];
            else {
              w.path = [{ p: pointOf(w.sub), sub: w.sub }];
              let at = w.sub, prev = -1;
              for (let k = 2 + Math.floor(Math.random() * 4); k > 0; k--) {
                const next = subNeighbors(at).filter((n) => free[n] && n !== prev);
                if (!next.length) break;
                prev = at;
                at = next[Math.floor(Math.random() * next.length)];
                w.path.push({ p: pointOf(at), sub: at });
              }
              w.path.push({ p: pointOf(at, 0.3), sub: at });
            }
          }
          const target = w.path[0];
          const dx = target.p.x - w.at.x, dy = target.p.y - w.at.y;
          const dist = Math.hypot(dx, dy);
          const d = WALKERS.speed * step;
          if (Math.abs(dx) > 0.5) w.left = dx < 0;
          if (dist <= d) {
            w.at = target.p;
            w.path.shift();
            w.sub = target.sub;
            if (parentOf(target.sub) !== w.cell) { w.cell = parentOf(target.sub); moved = true; }
            if (!w.path.length) w.wait = rand(...WALKERS.pause);
          } else w.at = { x: w.at.x + (dx / dist) * d, y: w.at.y + (dy / dist) * d };
          w.phase += step * 7;
          place(w, w.wait > 0 ? 0 : Math.abs(Math.sin(w.phase)) * 1.2);
        }
        if (moved) redraw((n) => n + 1);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [count, free]);

  const ref = (id: number) => (g: SVGGElement | null) => {
    if (!g) { nodes.current.delete(id); return; }
    nodes.current.set(id, g);
    const w = walkers.current.find((x) => x.id === id);
    if (w) g.setAttribute("transform", `translate(${w.at.x.toFixed(1)} ${w.at.y.toFixed(1)})${w.left ? " scale(-1 1)" : ""}`);
  };
  return { list: walkers.current.map((w) => ({ id: w.id, cell: w.cell, skin: w.skin })), ref };
}

/** Ordre d'affichage d'un personnage : juste après les bâtiments de sa rangée (x + y). */
export const walkerDepth = (cell: number) => (cell % GRID) + Math.floor(cell / GRID) + 0.5;

const COLORS = ["#d2513f", "#3f8fd2", "#e8a33d", "#5aa05a", "#8a5cc7", "#2fa7a0", "#c7577f", "#6b7c8f", "#b5762f", "#4a6fd8", "#9bb83a", "#e06d2f"];

/** Un personnage, les pieds sur son point (0, 0). */
export function WalkerSprite({ skin, gref }: { skin: number; gref: (g: SVGGElement | null) => void }) {
  const h = WALKERS.height;
  return (
    <g ref={gref} className="re-walker" aria-hidden="true">
      <ellipse cx={0} cy={0} rx={h * 0.28} ry={h * 0.1} fill="rgba(0,0,0,.22)" />
      {WALKERS.art ? (
        // eslint-disable-next-line jsx-a11y/alt-text
        <image href={`/games/rural/habitants/perso-${String(skin + 1).padStart(2, "0")}.webp`} x={-h * 0.5} y={-h} width={h} height={h} />
      ) : (
        <>
          <rect x={-h * 0.17} y={-h * 0.62} width={h * 0.34} height={h * 0.5} rx={h * 0.14} fill={COLORS[skin % COLORS.length]} />
          <rect x={-h * 0.13} y={-h * 0.16} width={h * 0.1} height={h * 0.16} fill="#3a3a48" />
          <rect x={h * 0.03} y={-h * 0.16} width={h * 0.1} height={h * 0.16} fill="#3a3a48" />
          <circle cx={0} cy={-h * 0.8} r={h * 0.17} fill="#f1c9a5" />
        </>
      )}
    </g>
  );
}
