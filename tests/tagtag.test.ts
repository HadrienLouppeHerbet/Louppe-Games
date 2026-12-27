import test from "node:test";
import assert from "node:assert/strict";
import { canTouch, defaultModel, eyesOnCat, nearest, dress, mapOf, move, ready, sees, step, view, type Player, type Room } from "../lib/tagtag/game.ts";
import { FERME, R as FR, blocks } from "../lib/tagtag/maps/ferme.ts";
import { MAPS, playableMaps } from "../lib/tagtag/maps/index.ts";
import { INSIDE, MFR_MAP, OUTSIDE, ROOMS } from "../lib/tagtag/maps/mfr.ts";
import { MFR } from "../lib/tagtag/maps/mfrData.ts";
import { ZONE_MAP, ZONE_OUTSIDE } from "../lib/tagtag/maps/zone.ts";
import { ZONE } from "../lib/tagtag/maps/zoneData.ts";
import type { TagMap } from "../lib/tagtag/world.ts";
import { PTS_PER_SECOND, SEEN_BONUS, VISION } from "../lib/tagtag/rules.ts";

function room(n = 3, map = "ferme"): Room {
  return {
    players: Array.from({ length: n }, (_, n) => ({ n, name: "P" + n, x: 0, y: 0, z: "", j: 0, pts: 0, away: 0 })),
    map,
    cap: n,
    code: "12345",
    rounds: 5,
    seconds: 60,
    phase: "wait",
    round: 0,
    first: 0,
    cat: -1,
    until: 0,
    lock: 0,
  };
}
const at = (n: number, z: string, x: number, y: number): Player => ({ n, name: "P" + n, x, y, z, j: 0, pts: 0, away: 0 });
/** avance un joueur (direction unitaire) pendant `ms` millisecondes, par pas de 25 ms, à la vitesse du chat */
function walk(m: TagMap, p: Player, dx: number, dy: number, ms: number, check?: () => void, until?: () => boolean) {
  const l = Math.hypot(dx, dy) || 1;
  for (let t = 0; t < ms && !until?.(); t += 25) {
    move(m, p, ((m.catSpeed * 0.025) / l) * dx, ((m.catSpeed * 0.025) / l) * dy);
    check?.();
  }
}
/** cases libres atteignables depuis un point (grille de 4 unités), dans une zone */
function reach(m: TagMap, z: string, x0: number, y0: number) {
  const g = 4,
    key = (x: number, y: number) => `${x},${y}`;
  const sx = Math.round(x0 / g) * g,
    sy = Math.round(y0 / g) * g;
  const seen = new Set([key(sx, sy)]),
    todo = [[sx, sy]];
  while (todo.length) {
    const [x, y] = todo.pop()!;
    for (const [a, b] of [[g, 0], [-g, 0], [0, g], [0, -g]]) {
      const k = key(x + a, y + b);
      if (!seen.has(k) && m.free(z, x + a, y + b)) {
        seen.add(k);
        todo.push([x + a, y + b]);
      }
    }
  }
  return (x: number, y: number) => seen.has(key(Math.round(x / g) * g, Math.round(y / g) * g));
}

/* --------------------------------- la ferme --------------------------------- */

test("Ferme : départs jouables pour toutes les capacités", () => {
  for (let n = 2; n <= 16; n++) {
    const r = room(n);
    ready(r, 0);
    for (const p of r.players) {
      assert.ok(!blocks.some((b) => p.x > b.x - FR && p.x < b.x + b.w + FR && p.y > b.y - FR && p.y < b.y + b.h + FR));
      assert.ok(!r.players.some((q) => q !== p && Math.hypot(q.x - p.x, q.y - p.y) < 65));
    }
  }
});
test("Contact, protection et attribution à la seconde limite", () => {
  const r = room(),
    m = new Map();
  ready(r, 0);
  step(r, m, 3000, 0);
  r.players[1].x = r.players[0].x;
  r.players[1].y = r.players[0].y;
  step(r, m, 4000, 0);
  assert.equal(r.cat, 1);
  step(r, m, 5000, 0);
  assert.equal(r.cat, 1);
  step(r, m, 63000, 0);
  assert.equal(r.phase, "break");
});
test("Points : 2 par seconde pour les fuyards, ×2 avec le chat dans le champ de vision, rien pour le chat", () => {
  const r = room(4),
    m = new Map();
  ready(r, 0);
  step(r, m, 3000, 0); // la manche commence ; chat = joueur 0
  const [cat, near, far, gone] = r.players;
  Object.assign(cat, { z: "ferme", x: 500, y: 500 });
  Object.assign(near, { z: "ferme", x: 500 + VISION - 20, y: 500 });
  Object.assign(far, { z: "ferme", x: 500 + VISION + 50, y: 500 });
  Object.assign(gone, { z: "ferme", x: 520, y: 700, away: 1 });
  for (let i = 0; i < 40; i++) step(r, m, 4000, 0.025); // 1 s de jeu
  assert.deepEqual(
    r.players.map((p) => p.pts),
    [0, PTS_PER_SECOND * SEEN_BONUS, PTS_PER_SECOND, 0],
  );
  assert.ok(eyesOnCat(FERME, near, cat) && !eyesOnCat(FERME, far, cat));
  assert.ok(!eyesOnCat(FERME, { ...near, z: "ailleurs" }, cat), "une autre zone : pas de bonus");
  ready(r, 70000);
  assert.ok(r.players.every((p) => p.acc === 0), "les fractions de point repartent de zéro");
});
test("Cinq manches, un seul chat par manche et rotation", () => {
  const r = room(5),
    m = new Map();
  ready(r, 0);
  for (let i = 0; i < 5; i++) {
    assert.equal(r.cat, i);
    step(r, m, r.until, 0);
    step(r, m, r.until, 0);
    step(r, m, r.until, 0);
  }
  assert.equal(r.phase, "end");
});
test("Ferme : glissement le long d’un obstacle et limite du terrain", () => {
  const p = at(0, "ferme", 102, 170);
  move(FERME, p, 6, 6);
  assert.ok(Math.abs(p.x - 103) < 0.05, String(p.x));
  assert.equal(p.y, 176);
  p.x = 18;
  move(FERME, p, -5, 0);
  assert.ok(Math.abs(p.x - FR) < 0.05);
  // sur la ferme, tout le monde voit tout le monde
  const r = room(3);
  ready(r, 0);
  assert.equal(view(r, 0).seen.length, 3);
});

/* ------------------------------- la MFR (recette) ------------------------------- */

test("MFR 01 · départs libres, dans la cour, loin du chat, à 2, 8 et 16 joueurs", () => {
  const m = MFR_MAP;
  const ok = reach(m, OUTSIDE, m.spawns[0].x, m.spawns[0].y);
  for (const n of [2, 8, 16])
    for (let round = 0; round < 6; round++) {
      const r = room(n, "mfr");
      r.round = round;
      ready(r, 0);
      const cat = r.players.find((p) => p.n === r.cat)!;
      for (const p of r.players) {
        assert.equal(p.z, OUTSIDE);
        assert.ok(m.free(p.z, p.x, p.y), `départ libre ${p.x},${p.y}`);
        assert.ok(ok(p.x, p.y), `départ relié au reste de la cour ${p.x},${p.y}`);
        if (p !== cat) assert.ok(Math.hypot(p.x - cat.x, p.y - cat.y) >= m.W / 8, "pas au contact du chat");
        assert.ok(!r.players.some((q) => q !== p && Math.hypot(q.x - p.x, q.y - p.y) < 30), "pas les uns sur les autres");
      }
    }
});

test("MFR 02 · les trois portes, dans les deux sens et en diagonale, sans changer le score", () => {
  const m = MFR_MAP;
  for (const d of MFR.doors)
    for (const slant of [0, 0.6, -0.6]) {
      // dehors, devant la porte, on avance vers l'intérieur (en biais : un peu de côté en plus)
      const p = at(0, OUTSIDE, d.x - d.dx * 20, d.y - d.dy * 20);
      assert.ok(m.free(OUTSIDE, p.x, p.y), `${d.id} : départ dehors`);
      walk(m, p, d.dx + slant * d.dy, d.dy + slant * d.dx, 600, undefined, () => p.z === INSIDE);
      assert.equal(p.z, INSIDE, `${d.id} : entré`);
      assert.equal(p.j, 1, `${d.id} : un seul passage`);
      assert.ok(m.free(INSIDE, p.x, p.y), `${d.id} : arrivée libre`);
      // demi-tour tout de suite : le seuil n'est pas encore réarmé, on reste dedans
      walk(m, p, -d.dx, -d.dy, 75);
      assert.equal(p.z, INSIDE, `${d.id} : pas d'aller-retour automatique`);
      // on avance un peu, puis demi-tour : on ressort par la même porte (en visant le milieu de l'ouverture)
      walk(m, p, d.dx, d.dy, 150);
      for (let t = 0; t < 1200 && p.z === INSIDE; t += 25) walk(m, p, d.x - d.dx * 20 - p.x, d.y - d.dy * 20 - p.y, 25);
      assert.equal(p.z, OUTSIDE, `${d.id} : ressorti`);
      assert.equal(p.j, 2, `${d.id} : un seul passage au retour`);
      assert.ok(m.free(OUTSIDE, p.x, p.y));
      assert.equal(p.pts, 0);
    }
});

test("MFR 03 / 09 · vues séparées : chacun ne reçoit que les joueurs qu'il voit", () => {
  const r = room(3, "mfr");
  ready(r, 0);
  const [a, b, c] = r.players;
  // A dans le couloir nord, juste après l'escalier ; B au pied des marches dehors ; C dans le couloir près de A
  Object.assign(a, { z: INSIDE, x: 846, y: 290 });
  Object.assign(b, { z: OUTSIDE, x: 846, y: 330 });
  Object.assign(c, { z: INSIDE, x: 900, y: 280 });
  const vb = view(r, b.n),
    vc = view(r, c.n);
  assert.deepEqual(vb.seen.map((s) => s.n), [b.n], "B ne reçoit pas la position de A");
  assert.deepEqual(vc.seen.map((s) => s.n).sort(), [a.n, c.n], "C voit A");
  assert.equal(JSON.stringify(vb).includes('"x":846,"y":290'), false, "aucune coordonnée de A chez B");
  // la liste publique (noms, scores) est la même pour tous, sans position
  assert.deepEqual(vb.players, vc.players);
  assert.ok(vb.players.every((p) => !("x" in p) && !("z" in p)));
});

test("MFR 04 · cloison entre deux classes : ni vue ni touche, même avec une grande portée", () => {
  const wide: TagMap = { ...MFR_MAP, id: "test-portee", reach: 60, playable: false };
  MAPS.set(wide.id, wide);
  const a = at(0, INSIDE, 770, 150),
    b = at(1, INSIDE, 796, 150); // de part et d'autre du mur [779, 56, 8, 189]
  assert.ok(MFR_MAP.free(INSIDE, a.x, a.y) && MFR_MAP.free(INSIDE, b.x, b.y));
  assert.equal(sees(wide, a, b), false);
  assert.equal(canTouch(wide, a, b), false);
  const r = room(2, "test-portee");
  ready(r, 0);
  step(r, new Map(), 3000, 0);
  Object.assign(r.players[0], { z: INSIDE, x: 770, y: 150 });
  Object.assign(r.players[1], { z: INSIDE, x: 796, y: 150 });
  const cat = r.cat;
  step(r, new Map(), 4000, 0.025);
  assert.equal(r.cat, cat, "le rôle ne passe pas à travers la cloison");
});

test("MFR 05 · porte ouverte : on se voit dans l'axe, plus derrière le mur", () => {
  const a = at(0, INSIDE, 673, 200), // dans la classe A, face à sa porte (ouverture 651–695)
    b = at(1, INSIDE, 673, 258); // dans le couloir, dans l'axe
  assert.ok(MFR_MAP.free(INSIDE, a.x, a.y) && MFR_MAP.free(INSIDE, b.x, b.y));
  assert.equal(sees(MFR_MAP, a, b), true);
  b.x = 760; // décalé derrière le mur
  assert.ok(MFR_MAP.free(INSIDE, b.x, b.y));
  assert.equal(sees(MFR_MAP, a, b), false);
});

test("MFR 06 / 07 · obstacles : les pieds restent hors des bases, pas de touche à travers", () => {
  const m = MFR_MAP;
  const wide: TagMap = { ...MFR_MAP, id: "test-portee", reach: 60, playable: false };
  for (const asset of ["arbre2", "bleue", "bureau"]) {
    const o = MFR.objects.find((x) => x.asset === asset)!;
    const z = o.inside ? INSIDE : OUTSIDE;
    const foot = [o.x - o.footW / 2, o.base - o.footH, o.footW, o.footH];
    const cy = o.base - o.footH / 2;
    // de chaque côté libre de la base, on court vers son centre à pleine vitesse, puis en biais
    let sides = 0;
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const p = at(0, z, o.x + dx * (o.footW / 2 + m.R + 6), cy + dy * (o.footH / 2 + m.R + 6));
      if (!m.free(z, p.x, p.y)) continue;
      sides++;
      const outside = () => assert.ok(!(p.x > foot[0] - m.R + 0.01 && p.x < foot[0] + foot[2] + m.R - 0.01 && p.y > foot[1] - m.R + 0.01 && p.y < foot[1] + foot[3] + m.R - 0.01), `${asset} : pieds dans la base ${p.x},${p.y}`);
      walk(m, p, -dx, -dy, 600, outside);
      walk(m, p, -dx + 0.5 * dy, -dy + 0.5 * dx, 600, outside);
    }
    assert.ok(sides > 0, `${asset} : au moins un côté accessible`);
    // de part et d'autre de la base, à portée : pas de touche
    const cat = at(1, z, o.x, o.base + m.R + 1),
      runner = at(2, z, o.x, o.base - o.footH - m.R - 1);
    if (m.free(z, runner.x, runner.y) && Math.hypot(cat.x - runner.x, cat.y - runner.y) < wide.reach) assert.equal(canTouch(wide, cat, runner), false, `${asset} : touche à travers`);
  }
  // le feuillage d'un arbre se traverse : seule la base bloque
  const tree = MFR.objects.find((x) => x.asset === "arbre2")!;
  assert.ok(m.free(OUTSIDE, tree.x, tree.base - tree.footH - m.R - 20));
});

test("MFR 08 · depuis chaque entrée, on rejoint les huit pièces et les deux autres entrées", () => {
  const m = MFR_MAP;
  for (const d of MFR.doors) {
    const ok = reach(m, INSIDE, d.x - d.dx * -12, d.y - d.dy * -12);
    for (const room of ROOMS) {
      const [x, y, w, h] = room.rect;
      let found = false;
      for (let u = x; u < x + w && !found; u += 4) for (let v = y; v < y + h && !found; v += 4) found = ok(u, v);
      assert.ok(found, `${d.id} → ${room.name}`);
    }
    for (const e of MFR.doors) assert.ok(ok(e.x + e.dx * 12, e.y + e.dy * 12), `${d.id} → porte ${e.id}`);
  }
  // dehors, les trois portes sont reliées à la cour
  const out = reach(m, OUTSIDE, m.spawns[0].x, m.spawns[0].y);
  for (const d of MFR.doors) assert.ok(out(d.x - d.dx * 12, d.y - d.dy * 12), `cour → ${d.id}`);
});

/* ------------------------- étages (niveau fictif, tests seulement) ------------------------- */

const FLOOR = "test-etage-1";
let blockArrival = false;
const floors: TagMap = {
  ...MFR_MAP,
  id: "test-etages",
  playable: false,
  zones: [...MFR_MAP.zones, { id: FLOOR, kind: "inside", level: 1, building: "ecole", name: { fr: "Étage (test)", en: "Floor (test)" } }],
  // escalier fictif : bout est du couloir nord, au rez-de-chaussée et à l'étage
  portals: [
    ...MFR_MAP.portals,
    { id: "palier-test", kind: "stairs", half: 17, a: { zone: INSIDE, x: 1198, y: 275, dx: 1, dy: 0 }, b: { zone: FLOOR, x: 1198, y: 275, dx: 1, dy: 0 } },
  ],
  free: (z, x, y) => (z === FLOOR ? !(blockArrival && x > 1150 && Math.abs(y - 275) < 30) && MFR_MAP.free(INSIDE, x, y) : MFR_MAP.free(z, x, y)),
  wall: (z, ...s) => MFR_MAP.wall(z === FLOOR ? INSIDE : z, ...s),
  solid: (z, ...s) => MFR_MAP.solid(z === FLOOR ? INSIDE : z, ...s),
};
MAPS.set(floors.id, floors);

test("Étage fictif 10 · mêmes coordonnées sur deux niveaux : ni vue, ni touche, ni position reçue", () => {
  const r = room(2, "test-etages");
  ready(r, 0);
  step(r, new Map(), 3000, 0);
  Object.assign(r.players[0], { z: INSIDE, x: 900, y: 280 });
  Object.assign(r.players[1], { z: FLOOR, x: 900, y: 280 });
  const m = mapOf(r);
  assert.equal(sees(m, r.players[0], r.players[1]), false);
  assert.equal(canTouch(m, r.players[0], r.players[1]), false);
  assert.deepEqual(view(r, 0).seen.map((s) => s.n), [0]);
  const cat = r.cat;
  step(r, new Map(), 4000, 0.025);
  assert.equal(r.cat, cat);
  // la carte de test n'est jamais proposée aux élèves
  assert.equal(MAPS.get("test-etages")!.playable, false);
});

test("Étage fictif 11 · palier : un seul passage, pas de rebond, retour possible, arrivée bloquée", () => {
  const m = floors;
  const p = at(0, INSIDE, 1150, 275);
  assert.ok(m.free(INSIDE, p.x, p.y));
  walk(m, p, 1, 0, 400);
  assert.equal(p.z, FLOOR, "monté");
  // on garde la direction après l'arrivée (vers le palier, à l'étage) : pas de rebond
  assert.equal(p.j, 1, "pas de rebond");
  assert.ok(m.free(FLOOR, p.x, p.y));
  // on repart dans le couloir de l'étage, puis on revient sur le palier : on redescend
  walk(m, p, -1, 0, 200);
  assert.equal(p.z, FLOOR);
  walk(m, p, 1, 0, 600);
  assert.equal(p.z, INSIDE, "redescendu");
  assert.equal(p.j, 2);
  // arrivée bloquée : on reste en bas, à une position valide
  blockArrival = true;
  const q = at(1, INSIDE, 1150, 275);
  walk(m, q, 1, 0, 400);
  blockArrival = false;
  assert.equal(q.z, INSIDE);
  assert.ok(m.free(INSIDE, q.x, q.y));
});

test("MFR 13 · fin de manche après un changement de zone : tout le monde repart de la cour", () => {
  const r = room(3, "mfr"),
    inputs = new Map();
  ready(r, 0);
  step(r, inputs, 3000, 0); // la manche commence
  const runner = r.players.find((p) => p.n !== r.cat)!;
  Object.assign(runner, { z: INSIDE, x: 846, y: 290 });
  step(r, inputs, r.until, 0); // fin du chrono
  assert.equal(r.phase, "break");
  const j = runner.j;
  step(r, inputs, r.until, 0); // manche suivante
  assert.ok(r.players.every((p) => p.z === OUTSIDE));
  assert.equal(runner.j, j + 1, "nouvelle position, pas de lissage depuis l'ancienne");
});

/* ------------------------------- points de fin de partie ------------------------------- */

test("Fin de partie : seul le vainqueur marque, selon le nombre de manches", async () => {
  const { outcomes, basePoints, winnerPoints } = await import("../lib/tagtag/record.ts");
  const r = room(3);
  r.rounds = 5;
  r.players[0].pts = 4;
  r.players[1].pts = 3;
  r.players[2].pts = 4;
  const o = outcomes(r);
  assert.deepEqual(o.map((x) => x.result), ["win", "lose", "win"]);
  assert.deepEqual(o.map((x) => x.points), [basePoints(5), 0, basePoints(5)]); // points de base, × coefficient à l'enregistrement
  assert.equal(winnerPoints(5), basePoints(5) * 2);
  assert.deepEqual(o.map((x) => x.place), [1, 3, 1]);
  assert.ok(winnerPoints(7) > winnerPoints(1));
  for (const p of r.players) p.pts = 2; // tout le monde à égalité : personne ne gagne
  assert.ok(outcomes(r).every((x) => x.result === "draw" && x.points === 0));
});

test("Fin de partie : points et historique enregistrés pour les inscrits, rien avec un invité", async () => {
  const { recordTagGame, winnerPoints } = await import("../lib/tagtag/record.ts");
  const { getPoints } = await import("../lib/points.ts");
  const { getHistory } = await import("../lib/history.ts");
  const r = room(3);
  r.rounds = 3;
  r.players[0].pts = 3;
  r.players[1].pts = 1;
  r.players[2].pts = 2;
  // un invité : historique des inscrits seulement, aucun point
  await recordTagGame(r, new Map([[0, "tt-gagnant"], [1, "tt-perdant"], [2, "invite:paul"]]));
  assert.deepEqual((await getPoints("tt-gagnant")).games, {});
  assert.deepEqual((await getHistory("tt-gagnant")).map((h) => [h.result, h.points, h.guests]), [["win", 0, true]]);
  // … sauf pour un formateur
  const { createClass, register } = await import("../lib/school.ts");
  const prof = await register({ prenom: "Prof", nom: "Tag", name: "Prof TAG" }, (await createClass("Formateur")).id, "motdepasse1");
  await recordTagGame(r, new Map([[0, prof.id], [1, "tt-eleve"], [2, "invite:paul"]]));
  assert.equal((await getPoints(prof.id)).total, winnerPoints(3));
  assert.deepEqual((await getHistory(prof.id)).map((h) => [h.points, h.guests]), [[winnerPoints(3), undefined]]);
  assert.deepEqual((await getHistory("tt-eleve")).map((h) => [h.points, h.guests]), [[0, true]]);
  // entre inscrits : la partie compte
  await recordTagGame(r, new Map([[0, "tt-gagnant"], [1, "tt-perdant"], [2, "tt-troisieme"]]));
  assert.equal((await getPoints("tt-gagnant")).total, winnerPoints(3));
  assert.equal((await getPoints("tt-gagnant")).games["tag-tag"].wins, 1);
  assert.equal((await getPoints("tt-perdant")).total, 0);
  assert.equal((await getPoints("tt-perdant")).games["tag-tag"].games, 1);
  assert.equal((await getHistory("tt-perdant"))[0].result, "lose");
  assert.equal((await getHistory("invite:paul")).length, 0);
});

test("Tag-Tag : personnage choisi (garçon / fille), jamais deux tenues identiques", () => {
  const r = room(16);
  // sans choix : modèle alterné, couleur de la place ; les 16 tenues sont différentes
  for (const p of r.players) dress(r.players, p);
  const key = (p: Player) => p.g + "-" + p.c;
  assert.equal(new Set(r.players.map(key)).size, 16);
  assert.deepEqual([0, 1, 8, 9].map(defaultModel), [0, 1, 1, 0]);
  // 3 joueurs, tous des filles : 3 couleurs différentes
  const small = room(3);
  for (const p of small.players) dress(small.players, p, 1);
  assert.equal(new Set(small.players.map((p) => p.c)).size, 3);
  // changer d'avis : la couleur reste libre pour le nouveau modèle
  dress(small.players, small.players[1], 0);
  assert.equal(small.players[1].g, 0);
  assert.equal(new Set(small.players.map(key)).size, 3);
  // la vue publique donne le modèle et la couleur de chacun
  const v = view(small, 0);
  assert.deepEqual(v.players.map((p) => [p.g, p.c]), small.players.map((p) => [p.g, p.c]));
});

test("Tag-Tag robots : ils bougent, le chat-robot touche, personne ne traverse les murs", async () => {
  const { botInput } = await import("../lib/tagtag/bots.ts");
  for (const map of ["ferme", "mfr"]) {
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const r = room(4, map);
    r.rounds = 1;
    r.seconds = 60;
    for (const p of r.players) p.bot = true;
    const m = mapOf(r);
    let now = 1_000_000;
    ready(r, now);
    now = r.until;
    step(r, new Map(), now, 0.025); // début de la manche
    assert.equal(r.phase, "play");
    const start = r.players.map((p) => [p.x, p.y]);
    const cats = new Set([r.cat]);
    const inputs = new Map();
    for (let t = 0; t < 50_000; t += 25) {
      now += 25;
      for (const p of r.players) inputs.set(p.n, botInput(r, p, now, rand));
      step(r, inputs, now, 0.025);
      cats.add(r.cat);
      for (const p of r.players) assert.ok(m.free(p.z, p.x, p.y), `${map} : ${p.name} dans un obstacle`);
    }
    assert.ok(r.players.every((p, i) => Math.hypot(p.x - start[i][0], p.y - start[i][1]) > 20), `${map} : un robot n'a pas bougé`);
    assert.ok(cats.size >= 2, `${map} : le chat-robot n'a touché personne`);
  }
});

test("Boussole : seul le chat reçoit la direction du fuyard le plus proche, même caché, jamais sa position", () => {
  const r = room(3, "mfr"),
    m = new Map();
  ready(r, 0);
  step(r, m, 3000, 0);
  const cat = r.players.find((p) => p.n === r.cat)!;
  const [a, b] = r.players.filter((p) => p !== cat);
  Object.assign(cat, { z: OUTSIDE, x: 1000, y: 1000 });
  Object.assign(a, { z: INSIDE, x: 1000, y: 800 }); // plus proche, dans une autre zone
  Object.assign(b, { z: OUTSIDE, x: 1500, y: 1000 });
  assert.ok(Math.abs(nearest(MFR_MAP, r)! + Math.PI / 2) < 1e-9, "vers le haut");
  const v = view(r, cat.n);
  assert.equal(v.near, nearest(MFR_MAP, r));
  assert.ok(!v.seen.some((p) => p.n === a.n), "pas de position pour un joueur qu'il ne voit pas");
  assert.equal(view(r, a.n).near, undefined);
  a.away = 1; // un absent ne compte pas
  assert.ok(Math.abs(nearest(MFR_MAP, r)!) < 1e-9, "vers la droite");
  r.phase = "break";
  assert.equal(view(r, cat.n).near, undefined);
});

/* ------------------------- la zone d'activités (4 bâtiments) ------------------------- */

test("Zone 01 · départs libres dehors, reliés entre eux, à 2, 8 et 16 joueurs", () => {
  const m = ZONE_MAP;
  const ok = reach(m, ZONE_OUTSIDE, m.spawns[0].x, m.spawns[0].y);
  for (const n of [2, 8, 16]) {
    const r = room(n, "zone");
    ready(r, 0);
    for (const p of r.players) {
      assert.equal(p.z, ZONE_OUTSIDE);
      assert.ok(m.free(p.z, p.x, p.y) && ok(p.x, p.y), `départ ${p.x},${p.y}`);
    }
  }
});
test("Zone 02 · chaque entrée : rejointe dehors, puis toutes les pièces de son bâtiment, dans les deux sens", () => {
  const m = ZONE_MAP;
  const out = reach(m, ZONE_OUTSIDE, m.spawns[0].x, m.spawns[0].y);
  for (const d of ZONE.doors) {
    assert.ok(out(d.x - d.dx * 12, d.y - d.dy * 12), `dehors → ${d.id}`);
    const ok = reach(m, d.zone, d.x + d.dx * 12, d.y + d.dy * 12);
    for (const room of m.rooms.filter((q) => q.zone === d.zone)) {
      const [x, y, w, h] = room.rect;
      let found = false;
      for (let u = x; u < x + w && !found; u += 4) for (let v = y; v < y + h && !found; v += 4) found = ok(u, v);
      assert.ok(found, `${d.id} → ${room.name}`);
    }
    // franchir la porte en marchant : on entre dans le bon bâtiment, puis on ressort
    const p = at(0, ZONE_OUTSIDE, d.x - d.dx * 20, d.y - d.dy * 20);
    walk(m, p, d.dx, d.dy, 600, undefined, () => p.z !== ZONE_OUTSIDE);
    assert.equal(p.z, d.zone, `entrée par ${d.id}`);
    walk(m, p, d.dx, d.dy, 250); // on s'éloigne du seuil (pas d'aller-retour automatique)
    walk(m, p, -d.dx, -d.dy, 1200, undefined, () => p.z === ZONE_OUTSIDE);
    assert.equal(p.z, ZONE_OUTSIDE, `sortie par ${d.id}`);
  }
  assert.deepEqual(new Set(ZONE.doors.map((d) => d.zone)), new Set(["elevage", "entrepot", "animalerie", "toilettage"]));
});
test("Zone 03 · deux bâtiments différents : ni vue, ni touche ; objets rangés dans leur bâtiment", () => {
  const m = ZONE_MAP;
  const a = at(0, "animalerie", 300, 900),
    b = at(1, "toilettage", 300, 900);
  assert.ok(!sees(m, a, b) && !canTouch(m, a, b));
  for (const o of ZONE.objects) if (o.zone !== "exterieur") assert.equal(m.objectZone(o), o.zone);
  // chaque pièce porte son nom quand on y est
  for (const room of m.rooms) assert.equal(m.placeAt(room.zone, room.rect[0] + room.rect[2] / 2, room.rect[1] + room.rect[3] / 2), room.name);
});
test("Cartes proposées : la MFR et la zone d'activités, sans la ferme", () => {
  assert.deepEqual(
    playableMaps().map((m) => m.id),
    ["mfr", "zone"],
  );
});

test("Tag-Tag : le formateur suit une salle en spectateur (liste, vue du joueur suivi), un élève ne le peut pas", async () => {
  const { createServer } = await import("node:http");
  const { WebSocket } = await import("ws");
  const { tagServer } = await import("../lib/tagtag/server.ts");
  const { makeTicket } = await import("../lib/dogshepherd/live/ticket.ts");
  const wss = tagServer();
  const http = createServer();
  http.on("upgrade", (req, sock, head) => wss.handleUpgrade(req, sock, head, (ws) => wss.emit("connection", ws, req)));
  await new Promise<void>((ok) => http.listen(0, ok));
  const url = `ws://127.0.0.1:${(http.address() as { port: number }).port}`;
  const open = async (ticket: string) => {
    const ws = new WebSocket(url);
    const msgs: any[] = [];
    ws.on("message", (d) => msgs.push(JSON.parse(String(d))));
    await new Promise((ok) => ws.on("open", ok));
    ws.send(JSON.stringify({ ticket }));
    return { ws, msgs, send: (m: object) => ws.send(JSON.stringify(m)) };
  };
  const until = async (f: () => unknown, ms = 3000) => {
    for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 20))) {
      const v = f();
      if (v) return v;
    }
    throw new Error("délai dépassé");
  };
  try {
    // un élève lance une partie contre 2 robots
    const kid = await open(makeTicket({ id: "eleve1", name: "Léa MARTIN", staff: false }));
    await until(() => kid.msgs.some((m) => m.ok));
    kid.send({ t: "create", cap: 3, bots: 2, rounds: 1, seconds: 30, map: undefined });
    const code = ((await until(() => kid.msgs.find((m) => m.room))) as { room: { code: string } }).room.code;
    // le formateur voit la salle dans la liste, puis la suit
    const prof = await open(makeTicket({ id: "watch:test", name: "Formateur", staff: true }));
    await until(() => prof.msgs.some((m) => m.watch === true));
    const list = (await until(() => prof.msgs.find((m) => m.rooms?.length))) as { rooms: { code: string; players: unknown[] }[] };
    assert.equal(list.rooms[0].code, code);
    assert.equal(list.rooms[0].players.length, 3);
    prof.send({ t: "watch", code });
    const first = (await until(() => prof.msgs.find((m) => m.room))) as { me: number; room: { seen: { n: number }[] } };
    assert.ok(first.room.seen.some((s) => s.n === first.me), "il voit par les yeux du joueur suivi");
    // il change de joueur suivi
    const other = list.rooms[0].players.length - 1;
    prof.send({ t: "follow", n: other });
    await until(() => prof.msgs.some((m) => m.room && m.me === other));
    // le spectateur ne prend pas de place dans la salle
    const last = [...kid.msgs].reverse().find((m) => m.room);
    assert.equal(last.room.players.length, 3);
    // un ticket d'élève « staff » ordinaire n'est pas un spectateur
    const fake = await open(makeTicket({ id: "eleve2", name: "Tom PETIT", staff: true }));
    await until(() => fake.msgs.some((m) => m.ok));
    assert.ok(!fake.msgs.some((m) => m.watch));
    for (const c of [kid, prof, fake]) c.ws.close();
  } finally {
    wss.close();
    http.close();
  }
});

test("Tag-Tag : salle du formateur pour 30 élèves (créée, lancée et fermée par lui, un absent ne bloque pas)", async () => {
  const { createServer } = await import("node:http");
  const { WebSocket } = await import("ws");
  const { tagServer } = await import("../lib/tagtag/server.ts");
  const { makeTicket } = await import("../lib/dogshepherd/live/ticket.ts");
  const wss = tagServer();
  const http = createServer();
  http.on("upgrade", (req, sock, head) => wss.handleUpgrade(req, sock, head, (ws) => wss.emit("connection", ws, req)));
  await new Promise<void>((ok) => http.listen(0, ok));
  const url = `ws://127.0.0.1:${(http.address() as { port: number }).port}`;
  const open = async (u: { id: string; name: string; staff: boolean }, v?: number) => {
    const ws = new WebSocket(url);
    const msgs: any[] = [];
    ws.on("message", (d) => msgs.push(JSON.parse(String(d))));
    await new Promise((ok) => ws.on("open", ok));
    ws.send(JSON.stringify({ ticket: makeTicket(u), v }));
    return { ws, msgs, send: (m: object) => ws.send(JSON.stringify(m)), last: (k: string) => [...msgs].reverse().find((m) => m[k])?.[k] };
  };
  const until = async (f: () => unknown, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 20))) if (f()) return;
    throw new Error("délai dépassé : " + f);
  };
  const clients: { ws: { close(): void } }[] = [];
  try {
    const prof = await open({ id: "watch:p", name: "Formateur", staff: true });
    clients.push(prof);
    await until(() => prof.msgs.some((m) => m.watch === true));
    prof.send({ t: "create", cap: 31, rounds: 1, seconds: 30 }); // trop de places : refusé
    prof.send({ t: "create", cap: 30, rounds: 1, seconds: 30, map: "zone" });
    await until(() => prof.last("rooms")?.length);
    assert.equal(prof.last("rooms").length, 1);
    const { code, teacher, cap } = prof.last("rooms")[0];
    assert.deepEqual([teacher, cap], [true, 30]);
    prof.send({ t: "start", code });
    await until(() => prof.msgs.some((m) => m.error)); // personne dans la salle

    const kids = await Promise.all(Array.from({ length: 31 }, (_, i) => open({ id: `invite:k${i}`, name: `Élève ${i}`, staff: false }, i === 1 ? 2 : i ? 3 : undefined)));
    clients.push(...kids);
    await until(() => kids.every((k) => k.last("list")?.some((r: any) => r.code === code && r.teacher)));
    for (const k of kids.slice(0, 30)) k.send({ t: "join", code });
    await until(() => kids.slice(0, 30).every((k) => k.last("room")?.players.length === 30));
    assert.equal(new Set(kids.slice(0, 30).map((k) => k.last("me"))).size, 29 + 1);
    kids[30].send({ t: "join", code }); // complète
    await until(() => kids[30].msgs.some((m) => m.error));
    // le premier élève n'est pas l'hôte
    await new Promise((r) => setTimeout(r, 150));
    kids[0].send({ t: "start" });
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(kids[0].last("room").phase, "wait");

    prof.send({ t: "start", code });
    await until(() => kids[1].last("room").phase === "play");
    const n = kids[1].msgs.length;
    await until(() => kids[1].msgs.length > n + 20);
    const frames = kids[1].msgs.slice(n);
    assert.ok(frames.some((m) => m.room.players?.length === 30) && frames.some((m) => !m.room.players), "liste des joueurs envoyée de temps en temps");
    assert.ok(kids[0].msgs.filter((m) => m.room).every((m) => m.room.players), "ancien navigateur : toujours la liste");

    // navigateur récent : états courts, dix fois plus légers, avec l'écho de sa dernière commande
    kids[4].send({ t: "move", x: 1, y: 0, i: 1234, r: 0 });
    await until(() => kids[4].msgs.some((m) => m.f && m.ack === 1234));
    const bytes = (m: unknown) => JSON.stringify(m).length;
    const short = kids[4].msgs.filter((m) => m.f), full = kids[4].msgs.filter((m) => m.room?.phase === "play");
    assert.ok(short.length > full.length * 2 && bytes(short.at(-1)) < 1000 && bytes(short.at(-1)) * 3 < bytes(full.at(-1)), `${bytes(short.at(-1))} / ${bytes(full.at(-1))}`);

    // le chat décroche : la partie continue et un joueur présent devient chat ; il retrouve sa place en revenant
    const cat = kids[1].last("room").cat;
    const gone = kids.slice(0, 30).findIndex((k) => k.last("room").me === cat);
    const other = kids[gone === 1 ? 0 : 1];
    const left = () => other.last("room").until;
    const t0 = left();
    kids[gone].ws.close();
    await until(() => other.last("room").cat !== cat);
    assert.equal(left(), t0, "pas de pause");
    const back = await open({ id: `invite:k${gone}`, name: `Élève ${gone}`, staff: false }, 2);
    clients.push(back);
    await until(() => back.last("me") === cat);

    // un élève ne peut pas fermer la salle ; le formateur oui
    other.send({ t: "close", code });
    await new Promise((r) => setTimeout(r, 200));
    prof.send({ t: "reset", code });
    await until(() => other.last("room").phase === "wait");
    prof.send({ t: "close", code });
    const m = other.msgs.length;
    await until(() => other.msgs.slice(m).some((x) => x.list && !x.list.length));
  } finally {
    for (const c of clients) c.ws.close();
    wss.close();
    http.close();
  }
});

test("Tag-Tag : réseau à 100 ms avec des trous : son personnage part tout de suite et reste d'accord avec le serveur", async () => {
  const { motion } = await import("../lib/tagtag/motion.ts");
  const { expand, shorten } = await import("../lib/tagtag/game.ts");
  for (const map of ["mfr", "zone", "ferme"]) {
    let seed = 11;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const r = room(3, map);
    r.seconds = 120;
    const T = 1_000_000; // horloge du serveur − horloge du navigateur
    ready(r, T);
    const m = mapOf(r);
    const me = r.players.find((p) => p.n !== r.cat)!;
    const inputs = new Map();
    const eye = motion(m);
    const up: { at: number; x: number; y: number; i: number }[] = [],
      down: { at: number; s: any }[] = [];
    let cmd = { x: 0, y: 0 }, free = 0, freeUp = 0, worst = 0, sum = 0, count = 0, jump = 0;
    let base = view(r, me.n);
    const path: { t: number; x: number; y: number; z: string }[] = [];
    let shown: { x: number; y: number; j: number } | null = null;
    let started = 0;
    for (let t = 0; t < 40_000; t += 5) {
      const now = T + t;
      // le réseau garde l'ordre (TCP) : une perte (5 %) retarde tout ce qui suit de 200 ms
      const trip = (last: number) => Math.max(last, t + 46 + rand() * 12 + (rand() < 0.05 ? 200 : 0));
      if (t % 700 === 0) { const a = rand() * 7; cmd = rand() < 0.2 ? { x: 0, y: 0 } : { x: Math.cos(a), y: Math.sin(a) }; }
      if (t % 700 === 0 || t % 150 === 0) up.push({ at: (freeUp = trip(freeUp)), ...cmd, i: t });
      while (up.length && up[0].at <= t) { const c = up.shift()!; inputs.set(me.n, { x: c.x, y: c.y, at: now, i: c.i }); }
      if (t % 25 === 0) { step(r, inputs, now, 0.025); path.push({ t, x: me.x, y: me.y, z: me.z }); }
      if (t % 75 === 0) {
        const c = inputs.get(me.n);
        base = view(r, me.n);
        down.push({ at: (free = trip(free)), s: { now, seen: expand(base, JSON.parse(JSON.stringify(shorten(base)))).seen, ack: c?.i, age: c && now - c.at } });
      }
      while (down.length && down[0].at <= t) eye.push({ ...down.shift()!.s, stamp: t }, me.n);
      if (t % 16 < 5 && r.phase === "play") {
        started ||= t;
        const p = eye.at(t, me.n, { ...cmd, speed: m.speed }).find((q) => q.n === me.n)!;
        if (shown && shown.j === p.j) jump = Math.max(jump, Math.hypot(p.x - shown.x, p.y - shown.y));
        shown = p;
        // le serveur passe au même endroit ~52 ms plus tard (aller simple)
        count++;
        const late = path[path.length - 1];
        const d = late.z === p.z ? Math.hypot(late.x - p.x, late.y - p.y) : 0;
        worst = Math.max(worst, d);
        sum += d;
      }
    }
    // retard d'un aller simple (~52 ms de course) et des trous : jamais loin, aucun saut visible
    assert.ok(sum / count < m.speed * 0.12, `${map} écart moyen ${sum / count}`);
    assert.ok(worst < m.speed * 0.75, `${map} écart max ${worst}`);
    assert.ok(jump < 45, `${map} saut ${jump}`);
    console.log(map, "écart moyen", (sum / count).toFixed(1), "max", worst.toFixed(1), "saut max", jump.toFixed(1), "vitesse", m.speed);
  }
});
