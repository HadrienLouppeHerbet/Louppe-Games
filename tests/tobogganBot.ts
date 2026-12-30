/** Joueur automatique de Splash Toboggan, qui imite un élève : il réagit en retard, vise à peu près et se laisse parfois distraire. Sert à régler les prix. */
import { GRAVITY, LEAN, newGame, pull, step, swing, TOUCH, type Game, type MapDef } from "../lib/toboggan/game.ts";

/** `skill` : 0 (débutant) à 1 (très bon) */
export function playBot(map: MapDef, seed: number, skill: number, max = 600): Game {
  const g = newGame(map, seed), dt = 1 / 60, late = Math.round((0.34 - 0.2 * skill) * 60), seen: number[] = [];
  let r = seed * 7 + 3, blur = 0, off = 0;
  const rand = () => (r = (r * 48271) % 2147483647) / 2147483647;
  for (let i = 0; !g.over && g.time < max; i++) {
    if (i % 24 === 0) blur = (rand() * 2 - 1) * (0.62 - 0.4 * skill);
    // distrait : pendant une demi-seconde environ, il ne corrige plus
    if (off > 0) off -= dt; else if (rand() < dt * (0.075 - 0.05 * skill)) off = 0.35 + rand() * 0.5;
    // il vise l'eau, ou la prochaine pièce, et contourne les obstacles qui arrivent
    const near = g.track.items.slice(g.from, g.from + 12).filter((it) => it.s > g.s + 0.5 && it.s < g.s + g.v * 1.3 && !g.taken.has(it.n)), rocks = near.filter((it) => it.kind === "rock");
    const clear = (x: number) => rocks.every((it) => Math.abs(it.a - x) > TOUCH + 0.04), pool = g.track.flow(g.s + g.v * 0.3), hope = near.find((it) => it.kind === "coin")?.a ?? pool;
    const aim = clear(hope) ? hope : [pool, ...rocks.flatMap((it) => [it.a - TOUCH - 0.1, it.a + TOUCH + 0.1])].filter((x) => Math.abs(x) < 1.05 && clear(x)).sort((x, y) => Math.abs(x - g.a) - Math.abs(y - g.a))[0] ?? hope;
    const want = (2.6 * (aim - g.a) - 1.9 * g.w - swing(g.track.bend(g.s + g.v * 0.1), g.v) * pull(g.track, g.s) + GRAVITY * Math.sin(g.a)) / LEAN + blur;
    seen.push(off > 0 ? seen[seen.length - 1] ?? 0 : want);
    step(g, seen[Math.max(0, seen.length - 1 - late)], dt);
  }
  return g;
}
/** Gain moyen par heure, avec 9 s entre deux descentes (chute, menu, départ). */
export function hourly(map: MapDef, skill: number, runs = 60) {
  let coins = 0, time = 0, dist = 0;
  for (let i = 0; i < runs; i++) { const g = playBot(map, 1000 + i * 77, skill); coins += g.coins; time += g.time + 9; dist += g.s; }
  return { perHour: Math.round((coins / time) * 3600), seconds: Math.round(time / runs - 9), meters: Math.round(dist / runs), coins: Math.round(coins / runs) };
}
