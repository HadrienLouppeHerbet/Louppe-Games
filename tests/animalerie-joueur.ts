/** Joueur automatique de Ma petite animalerie, pour les essais. */
import assert from "node:assert/strict";
import { access, buyUp, desks, errand, has, myCap, myPlaces, mySpeed, newGame, openPads, padCost, placeAt, progress, SITES, spotOf, step, takeLift, UP_MAX, upCost, UPS, walk, type Agent, type Game, type Place, type Up } from "../lib/animalerie/game.ts";

const STILL = { x: 0, z: 0 };
/** Un joueur correct : il encaisse, ramasse, débloque, améliore, approvisionne, et passe d'un lieu à l'autre. */
export function player(g: Game) {
  const ghost: Agent = { ...g.me, path: [], to: "" };
  let at: [number, number, number] | null = null, think = 0, still = 0, free = 0, side = { x: 1, z: 0 };
  const pick = (): [number, number, number] | null => {
    const pads = openPads(g).sort((a, b) => padCost(g, a) - padCost(g, b)), cheap = pads[0] ? padCost(g, pads[0]) : 1e9, here = placeAt(g, g.me.x, g.me.z) ?? myPlaces(g)[0], order = [here, ...myPlaces(g).filter((p) => p !== here)];
    for (const u of Object.keys(UPS) as Up[]) if (g.up[u] < UP_MAX && upCost(u, g.up[u]) < cheap * 0.4 && g.money >= upCost(u, g.up[u])) buyUp(g, u);
    const pad = pads.find((p) => g.money >= padCost(g, p) - (g.paid[p.id] ?? 0));
    if (pad) return [pad.x, pad.z, pad.f];
    for (const p of order) {
      const s = SITES[p], shop = g.shops[p]!, c = shop.queues["0:0"]?.length ?? 0, d = desks(g, p)[0];
      if (shop.coins > (p === here ? 25 + g.earned * 0.004 : 25 + cheap * 0.15)) return [s.coins.x + 0.6, s.coins.z, 0];
      if (!has(g, s.key + ".caissier") && c > (g.me.carry.length ? 1 : 0)) return [d.serve[0], d.serve[1], 0];
      const goal = p === here || !has(g, s.key + ".soigneur") ? errand(g, g.me, myCap(g), p, g.me.carry.length ? g.me.f : undefined) : null;
      if (goal) return spotOf(goal);
    }
    return null;
  };
  return (dt: number) => {
    if (g.me.ride) return step(g, dt, STILL);
    if ((think -= dt) <= 0) { think = 0.4; at = pick(); }
    if (!at || (at[2] === g.me.f && Math.hypot(at[0] - g.me.x, at[1] - g.me.z) < 0.25)) return step(g, dt, STILL);
    // coincé contre un coin : on s'écarte un peu et on refait le chemin
    if ((free -= dt) > 0) return step(g, dt, side);
    const w = access(g, g.me, placeAt(g, at[0], at[1]) === placeAt(g, g.me.x, g.me.z) ? at[2] : 0), [x, z] = w ? [w.x, w.z] : at;
    if (w?.k === "lift" && Math.hypot(w.x - g.me.x, w.z - g.me.z) < 0.5) { takeLift(g, placeAt(g, at[0], at[1]) === w.p ? at[2] : 0); return step(g, dt, STILL); }
    if (w?.k === "stairs" && Math.hypot(w.x - g.me.x, w.z - g.me.z) < 0.3) return step(g, dt, { x: 0, z: g.me.f ? 1 : -1 });
    Object.assign(ghost, { x: g.me.x, z: g.me.z, f: g.me.f, ride: null });
    walk(g, ghost, x, z, g.me.f, mySpeed(g), dt);
    const dx = ghost.x - g.me.x, dz = ghost.z - g.me.z, l = mySpeed(g) * dt;
    const [px, pz] = [g.me.x, g.me.z];
    step(g, dt, { x: dx / l, z: dz / l });
    still = Math.hypot(g.me.x - px, g.me.z - pz) < l * 0.2 ? still + dt : 0;
    if (still > 0.3) { ghost.to = ""; still = 0; free = 0.1; side = { x: Math.round(px * 2) / 2 - px, z: Math.round(pz * 2) / 2 - pz }; }
  };
}

/** Une partie entière en commençant par un lieu. Un fichier d'essai par lieu : ils tournent en même temps. */
export function whole(start: Place) {
  const g = newGame(3, start), go = player(g), when: Record<string, number> = {}, DT = 0.05;
  let stuck = 0, last = 0;
  for (let t = 0; t < 240 * 60 && openPads(g).length; t += DT) {
    go(DT); g.events.length = 0;
    for (const b of g.built) when[b] ??= t / 60;
    if (g.served !== last) { last = g.served; stuck = 0; } else stuck += DT;
    assert.ok(stuck < 90, `plus de vente à ${t.toFixed(0)} s : ${JSON.stringify({ me: [g.me.x, g.me.z, g.me.f, g.me.carry], built: g.built })}`);
  }
  console.log(start, "(min) :", Object.entries(when).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(", "), "| servis", g.served, "| niveaux", JSON.stringify(g.up));
  assert.equal(progress(g.built), 100);
  assert.ok(when[g.built[2]] < 2.5, "première zone vite débloquée"); assert.ok(when[myPlaces(g)[1]] > 20 && when[myPlaces(g)[1]] < 50, "deuxième lieu"); assert.ok(Math.max(...Object.values(when)) > 80);
}
