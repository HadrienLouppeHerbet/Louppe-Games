"use client";
/** Terres d'Alpage : les dés en 3D, puis les ressources qui partent des terrains vers les joueurs. */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { ResIcon } from "@/components/alpage/Rules";
import { HEXES } from "@/lib/alpage/board";
import type { RoomView } from "@/lib/alpage/logic";

/** les dés roulent, on lit le résultat, puis les ressources volent */
const ROLL = 1500, SHOW = 600, FLY = 900, GAP = 90;
type Stage = "roll" | "show" | "pay" | null;
type Card = { h: number; id: string; t: number };

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useRoll(room: RoomView, app: RefObject<HTMLDivElement | null>, point: (x: number, y: number) => { x: number; y: number } | null) {
  // à l'ouverture de la page, le dernier lancer est déjà vu
  const [seen, setSeen] = useState(room.rolls);
  const [now, setNow] = useState<{ n: number; stage: Stage }>({ n: room.rolls, stage: null });
  const [landed, setLanded] = useState(0);
  const cards: Card[] = room.flows.flatMap((f) => Array.from({ length: f.n }, () => ({ h: f.h, id: f.id, t: room.tiles[f.h].t })));
  const count = cards.length;
  // calculé pendant le rendu : le résultat n'apparaît jamais avant les dés
  const stage: Stage = room.rolls === seen ? null : now.n === room.rolls ? now.stage : "roll";

  useEffect(() => {
    if (room.rolls === seen) return;
    if (calm()) return setSeen(room.rolls);
    const n = room.rolls;
    setLanded(0);
    setNow({ n, stage: "roll" });
    const timers = [
      setTimeout(() => setNow({ n, stage: "show" }), ROLL),
      setTimeout(() => setNow({ n, stage: "pay" }), ROLL + SHOW),
      ...Array.from({ length: count }, (_, i) => setTimeout(() => setLanded(i + 1), ROLL + SHOW + FLY + i * GAP)),
      setTimeout(() => setSeen(n), ROLL + SHOW + (count ? FLY + count * GAP : 0)),
    ];
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.rolls]);

  const waiting = stage === null ? [] : cards.slice(now.n === room.rolls ? landed : 0);
  return {
    stage,
    /** ressources encore en vol vers un joueur (pas encore comptées à l'écran) */
    pending: (id: string, t?: number) => waiting.filter((c) => c.id === id && (t === undefined || c.t === t)).length,
    cards: stage === "pay" ? <Flights key={room.rolls} cards={cards} app={app} point={point} me={room.me?.id} /> : null,
  };
}

function Flights({ cards, app, point, me }: { cards: Card[]; app: RefObject<HTMLDivElement | null>; point: (x: number, y: number) => { x: number; y: number } | null; me?: string }) {
  const layer = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = app.current, el = layer.current;
    if (!root || !el) return;
    cards.forEach((c, i) => {
      const from = point(HEXES[c.h].x, HEXES[c.h].y);
      const to = (c.id === me ? root.querySelector(`[data-r="${c.t}"]`) : root.querySelector(`[data-p="${CSS.escape(c.id)}"]`))?.getBoundingClientRect();
      if (!from || !to) return;
      const x = to.left + to.width / 2, y = to.top + to.height / 2;
      // la carte sort du terrain, monte un peu, puis file vers le joueur
      const up = { x: from.x + (i % 2 ? 14 : -14), y: from.y - 46 };
      const at = (px: number, py: number, s: number, r: number) => `translate(${px}px, ${py}px) translate(-50%, -50%) scale(${s}) rotate(${r}deg)`;
      (el.children[i] as HTMLElement).animate(
        [
          { transform: at(from.x, from.y, 0.2, 0), opacity: 0, easing: "cubic-bezier(.2,.9,.3,1.3)" },
          { transform: at(up.x, up.y, 1.15, i % 2 ? 8 : -8), opacity: 1, offset: 0.35, easing: "cubic-bezier(.5,0,.7,.4)" },
          { transform: at(x, y, 0.55, 0), opacity: 1, offset: 0.97 },
          { transform: at(x, y, 0.4, 0), opacity: 0 },
        ],
        { duration: FLY, delay: i * GAP, fill: "both" },
      );
    });
    // une seule fois par lancer (la clé change à chaque lancer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div className="al-fly" ref={layer} aria-hidden="true">{cards.map((c, i) => <span key={i}><ResIcon i={c.t} size={34} /></span>)}</div>;
}

/** points de chaque face, sur une grille de 3 × 3 */
const DOTS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
/** où est chaque face sur le cube (faces opposées : 7), et la rotation qui l'amène devant */
const FACE: Record<number, string> = { 1: "rotateY(0deg)", 6: "rotateY(180deg)", 3: "rotateY(90deg)", 4: "rotateY(-90deg)", 5: "rotateX(90deg)", 2: "rotateX(-90deg)" };
const FRONT: Record<number, [number, number]> = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 2: [90, 0] };

function Cube({ n, side }: { n: number; side: 1 | -1 }) {
  const cube = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const [x, y] = FRONT[n];
    const spin = (kx: number, ky: number, z: number) => `rotateX(${x + kx}deg) rotateY(${y + ky}deg) rotateZ(${z}deg)`;
    const ms = ROLL - (side > 0 ? 0 : 130); // les deux dés ne s'arrêtent pas ensemble
    cube.current?.animate(
      [
        { transform: spin(-900 * side, 720, 200 * side), easing: "linear" },
        { transform: spin(-450 * side, 360, 90 * side), offset: 0.42, easing: "linear" },
        { transform: spin(-150 * side, 110, 24 * side), offset: 0.72, easing: "ease-out" },
        { transform: spin(0, 0, 0) },
      ],
      { duration: ms, fill: "both" },
    );
    // lancé depuis le bas, trois rebonds
    body.current?.animate(
      [
        { transform: `translate(${-150 * side}px, 170px) scale(1.5)`, easing: "ease-out" },
        { transform: `translate(${-70 * side}px, -110px) scale(1.35)`, offset: 0.24, easing: "ease-in" },
        { transform: `translate(${-26 * side}px, 6px)`, offset: 0.46, easing: "ease-out" },
        { transform: `translate(${-8 * side}px, -42px) scale(1.1)`, offset: 0.62, easing: "ease-in" },
        { transform: "translate(0, 3px)", offset: 0.77, easing: "ease-out" },
        { transform: "translate(0, -10px)", offset: 0.86, easing: "ease-in" },
        { transform: "none" },
      ],
      { duration: ms, fill: "both" },
    );
  }, [n, side]);
  return (
    <div className="al-cube-box" ref={body}>
      <div className="al-cube" ref={cube} style={{ transform: `rotateX(${FRONT[n][0]}deg) rotateY(${FRONT[n][1]}deg)` }}>
        {[1, 2, 3, 4, 5, 6].map((f) => (
          <div key={f} style={{ transform: `${FACE[f]} translateZ(var(--half))` }}>{Array.from({ length: 9 }, (_, i) => <i key={i} className={DOTS[f].includes(i) ? "on" : ""} />)}</div>
        ))}
      </div>
    </div>
  );
}

export function DiceRoll({ dice, done }: { dice: [number, number]; done: boolean }) {
  return (
    <div className={`al-roll ${done ? "done" : ""}`} aria-hidden="true">
      <Cube n={dice[0]} side={1} /><Cube n={dice[1]} side={-1} />
      {done && <b className={dice[0] + dice[1] === 7 ? "wolf" : ""}>{dice[0] + dice[1]}{dice[0] + dice[1] === 7 && " 🐺"}</b>}
    </div>
  );
}
