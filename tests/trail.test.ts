import assert from "node:assert/strict";
import { test } from "node:test";
import { DECOR, framing, neededHeight, pointAt, progressOf, SUMMIT, TOP_MARGIN, TRAIL_END, TRAIL_LENGTH, TRAIL_POINTS, TRAIL_START, trailPosition } from "../lib/rummy/trail.ts";

const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** distance d'un point au relevé du sentier (ligne brisée des points relevés sur l'image) */
function offTrail(p: [number, number]) {
  let best = Infinity;
  for (let i = 0; i < TRAIL_POINTS.length - 1; i++) {
    const a = TRAIL_POINTS[i], b = TRAIL_POINTS[i + 1];
    const vx = b[0] - a[0], vy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / (vx * vx + vy * vy)));
    best = Math.min(best, Math.hypot(p[0] - (a[0] + vx * t), p[1] - (a[1] + vy * t)));
  }
  return best;
}
/** longueur parcourue le long du sentier jusqu'à la progression p (somme de petits pas) */
const walked = (p: number, steps = 2000) => {
  let d = 0;
  for (let i = 1; i <= steps; i++) d += dist(pointAt(((i - 1) / steps) * p), pointAt((i / steps) * p));
  return d;
};

test("sentier : score → progression bornée (0 à 200 pts, au-delà au sommet, en dessous au départ)", () => {
  assert.equal(progressOf(0), 0);
  assert.equal(progressOf(25), 0.125);
  assert.equal(progressOf(69), 0.345);
  assert.equal(progressOf(109), 0.545);
  assert.equal(progressOf(200), 1);
  assert.equal(progressOf(250), 1);
  assert.equal(progressOf(-10), 0);
  assert.equal(progressOf(NaN), 0);
  assert.equal(trailPosition(150).progression, 75);
});

test("sentier : départ, milieu de la longueur, pied du drapeau", () => {
  assert.deepEqual(trailPosition(0), { ...trailPosition(0), x: TRAIL_START[0], y: TRAIL_START[1] });
  assert.deepEqual([trailPosition(200).x, trailPosition(200).y], [...TRAIL_END]);
  assert.deepEqual(TRAIL_START, [...TRAIL_POINTS[0]]);
  assert.deepEqual(TRAIL_END, [...TRAIL_POINTS[TRAIL_POINTS.length - 1]]);
  // 100 pts = la moitié de la LONGUEUR du sentier (pas de sa hauteur)
  assert.ok(Math.abs(walked(0.5) - TRAIL_LENGTH / 2) < 1.5, `${walked(0.5)} vs ${TRAIL_LENGTH / 2}`);
  // au-delà de 200 : plus aucun déplacement
  assert.deepEqual(trailPosition(250), trailPosition(200));
  assert.deepEqual(trailPosition(-5), trailPosition(0));
});

test("sentier : les 201 scores entiers (et des décimaux) restent sur le sentier, sans retour en arrière", () => {
  let prev = -1;
  for (let s = 0; s <= SUMMIT; s += 1) {
    const { x, y } = trailPosition(s);
    assert.ok(offTrail([x, y]) < 6, `score ${s} : ${offTrail([x, y]).toFixed(1)} px du sentier`);
    assert.ok(x >= 0 && x <= DECOR.w && y >= 0 && y <= DECOR.h);
    // la distance parcourue croît régulièrement : 1 pt = 1/200 de la longueur
    const d = walked(s / SUMMIT, 400);
    assert.ok(d >= prev - 0.01);
    prev = d;
  }
  for (const s of [0.5, 12.25, 99.9, 150.75, 199.99]) assert.ok(offTrail([trailPosition(s).x, trailPosition(s).y]) < 6, String(s));
  // pas d'une animation : de petits pas de progression ne coupent jamais un virage
  for (let i = 1; i <= 1000; i++) assert.ok(dist(pointAt((i - 1) / 1000), pointAt(i / 1000)) <= TRAIL_LENGTH / 1000 + 0.01);
});

test("sentier : même repère pour toutes les largeurs, tout le sentier visible à la hauteur prévue", () => {
  for (const W of [320, 360, 375, 390, 414, 430, 560]) {
    const H = neededHeight(W);
    const f = framing(W, H);
    const [sx, sy] = f.at(TRAIL_START), [ex, ey] = f.at(TRAIL_END);
    assert.ok(Math.abs(ey - TOP_MARGIN) < 0.5, `${W} : sommet à ${ey}`); // place du drapeau au-dessus
    assert.ok(sy <= H - 10, `${W} : départ à ${sy} / ${H}`); // départ visible
    assert.ok(sx > 0 && sx < W && ex > 0 && ex < W);
    // le cadrage est une simple homothétie + décalage : proportions conservées
    assert.ok(Math.abs((sx - ex) / W - (TRAIL_START[0] - TRAIL_END[0]) / DECOR.w) < 1e-9);
  }
});
