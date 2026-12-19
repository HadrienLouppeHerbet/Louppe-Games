import assert from "node:assert/strict";
import { test } from "node:test";
import { MAPS } from "../lib/dogshepherd/maps.ts";
import { CONTEST, createGame, formatTime, GROUPS, isInPen, MODE_INFO, penAt, replay, step, TICK_RATE, TUNING, type Game, type Input } from "../lib/dogshepherd/sim.ts";
const penIndex = (g: Game, p: { x: number; y: number }) => penAt(g.world, p);
import { playBot } from "./dogshepherdBot.ts";

const distSeg = (p: { x: number; y: number }, a: [number, number], b: [number, number]) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p.x - a[0] - t * dx, p.y - a[1] - t * dy);
};
const idle: Input[] = [{ x: 0, y: 0, bark: false }];
const run = (g: Game, n: number, inp = idle) => {
  for (let i = 0; i < n; i++) step(g, inp);
};

test("Dog Shepherd : départ selon le mode, même graine = même partie", () => {
  for (const m of MAPS)
    for (const mode of ["facile", "normal", "difficile"] as const) {
      const g = createGame({ mapId: m.id, mode, seed: 7, dogs: ["border_collie"] });
      assert.equal(g.sheep.length, MODE_INFO[mode].sheep, `${m.id} ${mode} brebis`);
      assert.equal(g.mines.length, MODE_INFO[mode].mines, `${m.id} ${mode} mines`);
      for (const mi of g.mines) {
        const segs = [...g.world.fence, g.world.gate];
        const d = Math.min(...segs.map(([a, b]) => distSeg(mi, a, b)));
        assert.ok(d >= TUNING.minePenGap, `${m.id} ${mode} : mine à ${d.toFixed(0)} px de l'enclos`);
      }
      for (const s of g.sheep) assert.ok(!isInPen(g.world, s), "aucune brebis déjà dans l'enclos");
      const again = createGame({ mapId: m.id, mode, seed: 7, dogs: ["border_collie"] });
      assert.deepEqual(again.sheep.map((s) => [s.x, s.y]), g.sheep.map((s) => [s.x, s.y]));
      assert.deepEqual(again.mines.map((s) => [s.x, s.y]), g.mines.map((s) => [s.x, s.y]));
    }
  const a = createGame({ mapId: MAPS[0].id, mode: "normal", seed: 1, dogs: ["border_collie"] });
  const b = createGame({ mapId: MAPS[0].id, mode: "normal", seed: 2, dogs: ["border_collie"] });
  assert.notDeepEqual(a.sheep.map((s) => [s.x, s.y]), b.sheep.map((s) => [s.x, s.y]));
});

test("Dog Shepherd : chaque carte se gagne (robot, facile), et le rejeu donne le même temps", () => {
  // le robot n'est pas parfait : sur chaque carte, au moins une des trois parties doit être gagnée sans perte
  for (const m of MAPS) {
    let won = false;
    for (const seed of [1, 2, 3]) {
      const g = createGame({ mapId: m.id, mode: "facile", seed, dogs: ["border_collie"] });
      const log = playBot(g, step, 6 * 60 * TICK_RATE);
      const r = replay({ mapId: m.id, mode: "facile", seed, dog: "border_collie" }, log);
      assert.deepEqual(r.over, g.over, `${m.id} rejeu`);
      if (g.over?.perfect) {
        won = true;
        break;
      }
    }
    assert.ok(won, `${m.id} : aucune partie gagnée`);
  }
});

test("Dog Shepherd : les brebis fuient le chien, l'aboiement les accélère sans se cumuler", () => {
  const g = createGame({ mapId: "07-lande", mode: "facile", seed: 3, dogs: ["border_collie"] });
  const s = g.sheep[0];
  // chien juste à gauche de la brebis
  g.dogs[0].x = s.x - 30;
  g.dogs[0].y = s.y;
  run(g, 10);
  assert.ok(s.x > s.px - 0.01 && s.vx > 0, "s'éloigne vers la droite");
  step(g, [{ x: 0, y: 0, bark: true }]);
  const boost = s.boost; // la durée décompte dès le pas de l'aboiement
  assert.ok(Math.abs(boost - (TUNING.barkTime - 1 / TICK_RATE)) < 1e-9, String(boost));
  const cd = g.dogs[0].barkCd;
  run(g, 3, [{ x: 0, y: 0, bark: true }]); // aboiement maintenu : rechargement, pas de nouvel effet
  assert.ok(g.dogs[0].barkCd < cd && s.boost < boost);
});

test("Dog Shepherd : une brebis rentrée ne ressort plus, la partie se termine", () => {
  const g = createGame({ mapId: "07-lande", mode: "facile", seed: 3, dogs: ["border_collie"] });
  // toutes les brebis au centre de l'enclos sauf une, posée juste dedans
  const [l, t, r, b] = [0.79, 0.31, 0.92, 0.52].map((v, i) => v * (i % 2 ? g.world.def.h : g.world.def.w));
  g.sheep.forEach((s, i) => {
    s.x = l + 12 + (i % 3) * 25;
    s.y = t + 12 + Math.floor(i / 3) * 25;
  });
  step(g, idle);
  assert.ok(g.sheep.every((s) => s.state === "penned"));
  assert.equal(g.over?.perfect, true);
  assert.equal(g.over?.saved, 6);
  // une brebis rentrée poussée vers l'entrée reste dedans
  const g2 = createGame({ mapId: "07-lande", mode: "facile", seed: 3, dogs: ["border_collie"] });
  const s = g2.sheep[0];
  s.x = (l + r) / 2;
  s.y = (t + b) / 2;
  step(g2, idle);
  assert.equal(s.state, "penned");
  g2.dogs[0].x = s.x;
  g2.dogs[0].y = s.y - 20; // chien au-dessus : elle fuit vers le bas, vers l'entrée
  run(g2, 90);
  assert.equal(s.state, "penned");
  assert.ok(isInPen(g2.world, s) || s.y < 0.56 * g2.world.def.h);
});

test("Dog Shepherd : chaque brebis rentrée a sa place dans l'enclos et n'en bouge que de quelques pixels", () => {
  for (const m of MAPS) {
    const g = createGame({ mapId: m.id, mode: "difficile", seed: 1, dogs: ["border_collie"] });
    assert.ok(g.world.penSlots.length >= MODE_INFO.difficile.sheep, `${m.id} : ${g.world.penSlots.length} places`);
    for (const p of g.world.penSlots) assert.ok(isInPen(g.world, p), m.id);
  }
  const g = createGame({ mapId: "07-lande", mode: "facile", seed: 3, dogs: ["border_collie"] });
  const [l, t, r, b] = [0.79, 0.31, 0.92, 0.52].map((v, i) => v * (i % 2 ? g.world.def.h : g.world.def.w));
  const [s1, s2] = g.sheep;
  s1.x = s2.x = (l + r) / 2;
  s1.y = s2.y = (t + b) / 2;
  s2.x += 5;
  step(g, idle);
  assert.equal(s1.state, "penned");
  assert.notEqual(s1.home, s2.home);
  run(g, 5 * TICK_RATE); // le temps de gagner sa place
  const h = g.world.penSlots[s1.home];
  let maxD = 0, moved = false;
  const x0 = s1.x, y0 = s1.y;
  // le chien entre dans l'enclos et la pousse : elle reste à sa place
  g.dogs[0].x = h.x;
  g.dogs[0].y = h.y - 25;
  for (let k = 0; k < 20 * TICK_RATE; k++) {
    step(g, [{ x: 0, y: 1, bark: k % 40 === 0 }]);
    maxD = Math.max(maxD, Math.hypot(s1.x - h.x, s1.y - h.y));
    if (Math.hypot(s1.x - x0, s1.y - y0) > 0.5) moved = true;
  }
  assert.ok(maxD <= 3.01, String(maxD));
  assert.ok(moved, "elle piétine un peu");
  assert.equal(s1.state, "penned");
});

test("Dog Shepherd : une mine tue les brebis proches et sonne le chien", () => {
  const g = createGame({ mapId: "07-lande", mode: "normal", seed: 5, dogs: ["border_collie"] });
  const mine = g.mines[0];
  const [s1, s2, s3] = g.sheep;
  s1.x = mine.x;
  s1.y = mine.y;
  s2.x = mine.x + 20;
  s2.y = mine.y;
  s3.x = mine.x + TUNING.mineBlast + 30;
  s3.y = mine.y;
  g.dogs[0].x = mine.x - 25;
  g.dogs[0].y = mine.y;
  step(g, idle);
  assert.notEqual(mine.boomTick, null);
  assert.equal(s1.state, "down");
  assert.equal(s2.state, "down");
  assert.equal(s3.state, "free");
  assert.ok(g.dogs[0].stun > TUNING.stunTime - 0.1);
  const before = { x: g.dogs[0].x, y: g.dogs[0].y };
  run(g, TICK_RATE, [{ x: 8, y: 0, bark: false }]);
  assert.deepEqual({ x: g.dogs[0].x, y: g.dogs[0].y }, before, "sonné : ne bouge pas");
  run(g, TICK_RATE);
  assert.equal(s1.state, "dead");
  run(g, TICK_RATE * 2, [{ x: 8, y: 0, bark: false }]);
  assert.ok(g.dogs[0].x > before.x, "reprend ses esprits");
});

test("Dog Shepherd : le loup (difficile) mange une brebis, mais fuit si le chien s'interpose", () => {
  const setup = () => {
    const g = createGame({ mapId: "07-lande", mode: "difficile", seed: 9, dogs: ["border_collie"] });
    g.mines = [];
    run(g, TUNING.wolfFirst * TICK_RATE - 1);
    return g;
  };
  // sans le chien
  const g = setup();
  g.dogs[0].x = 0.12 * g.world.def.w;
  g.dogs[0].y = 0.88 * g.world.def.h;
  step(g, idle);
  assert.equal(g.wolves.length, 1, "un loup arrive");
  let killed = false;
  for (let i = 0; i < 20 * TICK_RATE && !killed; i++) killed = step(g, idle).some((e) => e.type === "killed");
  assert.ok(killed, "il mange une brebis");
  for (let i = 0; i < 20 * TICK_RATE && g.wolves.length; i++) step(g, idle);
  assert.equal(g.wolves.length, 0, "puis il quitte la carte");

  // le chien entre le loup et sa cible
  const h = setup();
  step(h, idle);
  const wolf = h.wolves[0];
  assert.ok(wolf);
  let fled = false;
  for (let i = 0; i < 20 * TICK_RATE && !fled; i++) {
    const target = h.sheep.find((s) => s.id === wolf.target) ?? h.sheep.find((s) => s.state === "free")!;
    // le chien se tient au milieu, entre les deux
    h.dogs[0].x = (wolf.x + target.x) / 2;
    h.dogs[0].y = (wolf.y + target.y) / 2;
    const ev = step(h, idle);
    assert.ok(!ev.some((e) => e.type === "killed"), "aucune brebis mangée");
    fled = ev.some((e) => e.type === "wolfFled");
  }
  assert.ok(fled, "le loup s'enfuit");
  assert.equal(wolf.state, "flee");
});

test("Dog Shepherd : temps affiché", () => {
  assert.equal(formatTime(0), "0:00.0");
  assert.equal(formatTime(83 * TICK_RATE + 12), "1:23.4");
});

test("Dog Shepherd serveur : rejeu, refus des parties trafiquées, classement et points", async () => {
  const { startRun, finishRun, ranking, dogStats, progress, removeBest, getReplay, mapRecords } = await import("../lib/dogshepherd/records.ts");
  const { kv } = await import("../lib/store.ts");
  // partie lancée « il y a 10 minutes » (le temps rejoué ne peut pas dépasser le temps écoulé)
  const play = async (sid: string, ago = 600_000) => {
    const r = await startRun({ map: "07-lande", mode: "facile", dog: "labrador_noir" }, { id: sid, name: sid });
    const run = (await kv.get<Record<string, unknown>>(`ds:run:${r.runId}`))!;
    // graine fixée : une partie que le robot gagne (voir le test « chaque carte se gagne »)
    await kv.set(`ds:run:${r.runId}`, { ...run, seed: 2, at: Date.now() - ago });
    const g = createGame({ mapId: r.map, mode: r.mode, seed: 2, dogs: [r.dog] });
    const log = playBot(g, step, 8 * 60 * TICK_RATE);
    return { r, g, log };
  };
  await assert.rejects(() => startRun({ map: "nope", mode: "facile", dog: "labrador_noir" }, null), /Carte/);

  const a = await play("eleve-a");
  // commandes trafiquées : refusées
  await assert.rejects(() => finishRun(a.r.runId, [[0, 99, 0, 0]], { id: "eleve-a" }), /invalide/);
  // la partie refusée ne sert plus
  await assert.rejects(() => finishRun(a.r.runId, a.log, { id: "eleve-a" }), /introuvable/);

  const b = await play("eleve-b");
  await assert.rejects(() => finishRun(b.r.runId, b.log, { id: "quelqu-un-d-autre" }), /pas la tienne/);
  const c = await play("eleve-b");
  const res = await finishRun(c.r.runId, c.log, { id: "eleve-b" });
  assert.equal(res.ticks, c.g.over!.tick, "temps du rejeu = temps joué");
  assert.equal(res.perfect, c.g.over!.perfect);
  assert.ok(res.perfect, JSON.stringify(res));
  // une seule carte réussie : pas encore classé
  assert.equal(res.done, 1);
  assert.equal(res.mapBest, res.ticks);
  assert.equal(res.rank, null);
  assert.equal((await ranking("facile")).length, 0);
  assert.equal((await progress("eleve-b")).facile["07-lande"], res.ticks);
  // visionnage : la partie du record est gardée, et la rejouer redonne le même temps
  const rep = (await getReplay("facile", "07-lande"))!;
  assert.equal(rep.sid, "eleve-b");
  assert.equal(replay({ mapId: rep.map, mode: rep.mode, seed: rep.seed, dog: rep.dog }, rep.log).over!.tick, res.ticks);
  // un record plus ancien, sans partie enregistrée : affiché « pas de vidéo »
  await kv.set("ds:times:facile", { ...(await kv.get<object>("ds:times:facile")), "eleve-old": { "03-berge": { ticks: 700, dog: "border_collie", at: 1 } } });
  const recs = await mapRecords();
  assert.deepEqual(recs.facile.map((c) => [c.map, c.sid, c.video]).sort(), [["03-berge", "eleve-old", false], ["07-lande", "eleve-b", true]]);
  assert.equal(await getReplay("facile", "03-berge"), null);
  assert.equal(await getReplay("normal", "07-lande"), null);

  // les 6 autres cartes déjà réussies (posées à la main), puis la lande rejouée : classé sur la moyenne des 7
  const t = (await kv.get<Record<string, Record<string, unknown>>>("ds:times:facile"))!;
  for (const m of MAPS) if (m.id !== "07-lande") t["eleve-b"][m.id] = { ticks: 900, dog: "labrador_noir", at: Date.now() };
  await kv.set("ds:times:facile", t);
  const e = await play("eleve-b");
  const res2 = await finishRun(e.r.runId, e.log, { id: "eleve-b" });
  assert.equal(res2.done, 7);
  assert.equal(res2.newBest, false, "même partie, même temps : pas un nouveau record");
  assert.equal(res2.rank, 1);
  assert.equal(res2.points, 250); // 1er en facile
  assert.ok(Math.abs(res2.avg! - (900 * 6 + res.ticks) / 7) < 1e-9);
  const rows = await ranking("facile");
  assert.equal(rows[0].id, "eleve-b");
  const st = (await dogStats()).get("eleve-b")!;
  assert.equal(st.pts, 250);
  assert.ok(st.games >= 2 && st.wins >= 2);
  // formateur : retirer un temps → plus classé
  await removeBest("facile", "eleve-b", "02-alpage");
  assert.equal((await ranking("facile")).length, 0);
  // temps du record retiré : sa partie n'est plus proposée
  await removeBest("facile", "eleve-b", "07-lande");
  assert.equal(await getReplay("facile", "07-lande"), null);

  // anciens temps (un seul par mode) : repris comme meilleur temps de leur carte
  await kv.set("ds:best:normal", { "eleve-z": { ticks: 1234, map: "03-berge", dog: "border_collie", at: 1 } });
  assert.equal((await progress("eleve-z")).normal["03-berge"], 1234);
  assert.equal(await kv.get("ds:best:normal"), null);
  // partie trop rapide par rapport au temps réellement écoulé : refusée
  const d = await play("eleve-c", 1000);
  await assert.rejects(() => finishRun(d.r.runId, d.log, { id: "eleve-c" }), /invalide/);
});

test("Dog Shepherd : une brebis qui fuit rejoint ses congénères ; seule, elle fuit tout droit", () => {
  const setup = (withFlock: boolean) => {
    const g = createGame({ mapId: "07-lande", mode: "facile", seed: 3, dogs: ["border_collie"] });
    const [s, ...others] = g.sheep;
    s.x = 400;
    s.y = 260;
    // le groupe à droite (à portée de la brebis, hors de portée du chien), sinon très loin
    others.forEach((o, i) => {
      o.x = withFlock ? 515 + (i % 2) * 20 : 120 + i * 18;
      o.y = withFlock ? 225 + Math.floor(i / 2) * 20 : 470;
    });
    g.dogs[0].x = 400;
    g.dogs[0].y = 310; // chien juste en dessous : fuir tout droit, c'est monter
    return { g, s };
  };
  const a = setup(true);
  run(a.g, 12);
  assert.ok(a.s.x - 400 > 260 - a.s.y, `vers le groupe (à droite) plus que vers le haut : dx=${a.s.x - 400} dy=${260 - a.s.y}`);
  const b = setup(false);
  run(b.g, 12);
  assert.ok(260 - b.s.y > 3 * Math.abs(b.s.x - 400), `seule : droit vers le haut : dx=${b.s.x - 400} dy=${260 - b.s.y}`);
});

test("Dog Shepherd : chien collé, la brebis accélère un moment", () => {
  // même brebis, chien collé (22 px) ou juste un peu plus loin (32 px) : distance parcourue en 8 pas
  const push = (gap: number) => {
    const g = createGame({ mapId: "07-lande", mode: "facile", seed: 3, dogs: ["border_collie"] });
    const s = g.sheep[0];
    s.x = 450;
    s.y = 300;
    g.dogs[0].x = 450 - gap;
    g.dogs[0].y = 300;
    run(g, 8);
    return { g, s, moved: s.x - 450 };
  };
  const close = push(22), near = push(32);
  assert.ok(close.s.sprint > 0 && near.s.sprint === 0);
  assert.ok(close.moved > near.moved * 1.25, `collé ${close.moved} / proche ${near.moved}`);
  // le chien loin : l'accélération s'arrête au bout d'un moment
  close.g.dogs[0].x = 100;
  close.g.dogs[0].y = 100;
  run(close.g, Math.ceil(TUNING.sprintTime * TICK_RATE) + 1);
  assert.equal(close.s.sprint, 0);
});

test("Dog Shepherd : énergie illimitée en facile et normal ; en difficile, épuisée = immobile 3 s", () => {
  const chase = (mode: "normal" | "difficile") => {
    const g = createGame({ mapId: "07-lande", mode, seed: 3, dogs: ["border_collie"] });
    g.mines = [];
    g.nextWolf = Infinity; // pas de loup pour ce test
    const s = g.sheep[0];
    let tiredAt = -1;
    // le chien suit la brebis de près pendant 30 s
    for (let i = 0; i < 30 * TICK_RATE && tiredAt < 0; i++) {
      const ax = s.x - g.dogs[0].x, ay = s.y - g.dogs[0].y, l = Math.hypot(ax, ay) || 1;
      const k = l > 40 ? 8 : 0;
      if (step(g, [{ x: Math.round((ax / l) * k), y: Math.round((ay / l) * k), bark: false }]).some((e) => e.type === "tired" && e.sheep === s.id)) tiredAt = g.tick;
    }
    return { g, s, tiredAt };
  };
  const n = chase("normal");
  assert.equal(n.tiredAt, -1, "normal : jamais épuisée");
  assert.equal(n.s.energy, 1);
  const d = chase("difficile");
  assert.ok(d.tiredAt > 0, "difficile : finit épuisée");
  const pos = { x: d.s.x, y: d.s.y };
  d.g.dogs[0].x = d.s.x - 25;
  d.g.dogs[0].y = d.s.y;
  run(d.g, TUNING.tiredTime * TICK_RATE - 2);
  assert.ok(Math.hypot(d.s.x - pos.x, d.s.y - pos.y) < 20, "reste sur place (au plus poussée par le chien)");
  run(d.g, 3);
  assert.equal(d.s.tired, 0);
  assert.ok(d.s.energy > 0, "repart avec un peu d'énergie");
});

/* ------------------------------- mode Concours ------------------------------- */

/** pousse une brebis à travers la ligne d'un obstacle (de droite à gauche / de haut en bas) pendant un pas */
const pass = (g: Game, sheep: number, gate: number) => {
  const c = g.course!.gates[gate];
  const s = g.sheep[sheep];
  const mx = (c.a[0] + c.b[0]) / 2, my = (c.a[1] + c.b[1]) / 2;
  // perpendiculaire à la ligne de l'obstacle
  const dx = c.b[0] - c.a[0], dy = c.b[1] - c.a[1], l = Math.hypot(dx, dy);
  const nx = -dy / l, ny = dx / l;
  s.x = mx + nx * 1.5;
  s.y = my + ny * 1.5;
  s.vx = -nx * 70;
  s.vy = -ny * 70;
  s.wanderT = 99;
  s.wx = s.wy = 0;
  const ev = step(g, idle);
  // puis on la range au milieu de la carte, loin des obstacles et des autres
  s.x = g.world.def.w * 0.5;
  s.y = 140 + sheep * 40;
  s.vx = s.vy = 0;
  step(g, idle);
  return ev;
};

test("Dog Shepherd Concours : 5 brebis à droite, le chien à gauche, 4 obstacles pas commencés", () => {
  const g = createGame({ mapId: "c1-parcours-du-berger", mode: "concours", seed: 4, dogs: ["border_collie"] });
  assert.equal(g.sheep.length, 5);
  assert.ok(g.sheep.every((s) => s.x > g.world.def.w * 0.78), "brebis à droite");
  assert.ok(g.dogs[0].x < g.world.def.w * 0.3, "chien à gauche");
  assert.equal(g.course?.gates.length, 4);
  assert.ok(g.course!.gates.every((x) => x.state === "idle"));
  assert.equal(g.mines.length, 0);
  // une carte du Concours ne se joue qu'en Concours, et inversement
  assert.throws(() => createGame({ mapId: "c1-parcours-du-berger", mode: "normal", seed: 4, dogs: ["border_collie"] }));
  assert.throws(() => createGame({ mapId: "07-lande", mode: "concours", seed: 4, dogs: ["border_collie"] }));
});

test("Dog Shepherd Concours : obstacles dans l'ordre, 1 point par brebis, 5 s puis bleu", () => {
  const g = createGame({ mapId: "c1-parcours-du-berger", mode: "concours", seed: 4, dogs: ["border_collie"] });
  const gates = g.course!.gates;
  // le 2 avant le 1 : rien
  pass(g, 0, 1);
  assert.equal(g.course!.points, 0);
  assert.equal(gates[1].state, "idle");
  // le 1 : un point, la fenêtre de 5 s s'ouvre
  const ev = pass(g, 0, 0);
  assert.ok(ev.some((e) => e.type === "gate" && e.gate === 0));
  assert.equal(g.course!.points, 1);
  assert.equal(gates[0].state, "open");
  // la même brebis ne compte qu'une fois ; une autre compte
  pass(g, 0, 0);
  pass(g, 1, 0);
  assert.equal(g.course!.points, 2);
  // pendant que le 1 est ouvert, le 2 ne rapporte rien
  pass(g, 2, 1);
  assert.equal(g.course!.points, 2);
  // 5 s après la première brebis : le 1 devient bleu, plus de point
  run(g, 5 * TICK_RATE);
  assert.equal(gates[0].state, "done");
  pass(g, 3, 0);
  assert.equal(g.course!.points, 2);
  // le 2 (derrière le berger) compte maintenant
  pass(g, 3, 1);
  assert.equal(g.course!.points, 3);
  assert.equal(gates[1].state, "open");
});

test("Dog Shepherd Concours : fin quand les 4 obstacles sont bleus, ou au bout d'une minute", () => {
  const g = createGame({ mapId: "c1-parcours-du-berger", mode: "concours", seed: 4, dogs: ["border_collie"] });
  for (let k = 0; k < 4; k++) {
    for (let i = 0; i < 4; i++) pass(g, i, k);
    assert.equal(g.course!.gates[k].state, "open");
    // la 5e brebis passe : obstacle validé tout de suite, sans attendre les 5 s
    pass(g, 4, k);
    if (k < 3) assert.equal(g.course!.gates[k].state, "done");
  }
  assert.ok(g.over, "terminée");
  assert.equal(g.over?.points, 20);
  assert.ok(g.over!.tick < 2 * TICK_RATE, String(g.over!.tick));
  // personne ne bouge : fin à 1 minute, 0 point
  const g2 = createGame({ mapId: "c1-parcours-du-berger", mode: "concours", seed: 4, dogs: ["border_collie"] });
  run(g2, CONTEST.time * TICK_RATE + 5);
  assert.equal(g2.over?.tick, CONTEST.time * TICK_RATE);
  assert.equal(g2.over?.points, 0);
  // le rejeu donne le même score
  const again = replay({ mapId: "c1-parcours-du-berger", mode: "concours", seed: 4, dog: "border_collie" }, [[0, -8, 0, 0]]);
  assert.equal(again.over?.tick, CONTEST.time * TICK_RATE);
});

test("Dog Shepherd Concours : la partie du record est gardée pour le visionnage", async () => {
  const { startRun, finishRun, getReplay, mapRecords, removeBest } = await import("../lib/dogshepherd/records.ts");
  const { kv } = await import("../lib/store.ts");
  const map = "c1-parcours-du-berger";
  const log: [number, number, number, 0 | 1][] = [[0, -8, 0, 0]];
  const play = async (sid: string) => {
    const r = await startRun({ map, mode: "concours", dog: "border_collie" }, { id: sid, name: sid });
    const run = (await kv.get<Record<string, unknown>>(`ds:run:${r.runId}`))!;
    await kv.set(`ds:run:${r.runId}`, { ...run, seed: 4, at: Date.now() - 600_000 });
    return finishRun(r.runId, log, { id: sid });
  };
  const a = await play("cc-a");
  const rep = (await getReplay("concours", map))!;
  assert.equal(rep.sid, "cc-a");
  assert.equal(rep.points, a.score);
  assert.equal(replay({ mapId: map, mode: "concours", seed: rep.seed, dog: rep.dog }, rep.log).over!.tick, a.ticks);
  // même résultat par un autre élève : le premier arrivé garde le record
  await play("cc-b");
  assert.equal((await getReplay("concours", map))!.sid, "cc-a");
  const cell = (await mapRecords()).concours.find((c) => c.map === map)!;
  assert.deepEqual([cell.sid, cell.points, cell.video], ["cc-a", a.score, true]);
  // résultat retiré par le formateur : plus de partie proposée, le record passe à l'autre (sans vidéo)
  await removeBest("concours", "cc-a", map);
  assert.equal(await getReplay("concours", map), null);
  const cell2 = (await mapRecords()).concours.find((c) => c.map === map)!;
  assert.deepEqual([cell2.sid, cell2.video], ["cc-b", false]);
});

test("Dog Shepherd Concours : les barrières et le berger arrêtent le chien", () => {
  const g = createGame({ mapId: "c1-parcours-du-berger", mode: "concours", seed: 4, dogs: ["border_collie"] });
  const d = g.dogs[0];
  // chien juste à droite de la barrière verticale du haut (obstacle 1), qui fonce vers la gauche
  const wall = g.world.fence[0];
  d.x = wall[0][0] + 20;
  d.y = (wall[0][1] + wall[1][1]) / 2;
  run(g, 60, [{ x: -8, y: 0, bark: false }]);
  assert.ok(d.x > wall[0][0], `le chien a traversé la barrière (${d.x.toFixed(1)})`);
});

/* ------------------------------- multijoueur ------------------------------- */

test("Dog Shepherd multi : en coop, + 50 % de brebis par chien en plus", async () => {
  const { sheepCount } = await import("../lib/dogshepherd/sim.ts");
  assert.deepEqual([1, 2, 3, 4].map((n) => sheepCount("normal", n)), [10, 15, 20, 25]);
  assert.deepEqual([1, 2, 3, 4].map((n) => sheepCount("facile", n)), [6, 9, 12, 15]);
  assert.deepEqual([1, 2, 3, 4].map((n) => sheepCount("difficile", n)), [12, 18, 24, 30]);
  for (const m of MAPS) {
    const g = createGame({ mapId: m.id, mode: "difficile", seed: 3, dogs: ["border_collie", "labrador_noir", "golden_border", "border_collie"] });
    assert.equal(g.sheep.length, 30, `${m.id} : ${g.sheep.length} brebis`);
    assert.ok(g.world.penSlots.length >= g.sheep.length, `${m.id} : ${g.world.penSlots.length} places`);
    // chiens autour de l'entrée, pas les uns sur les autres
    for (const a of g.dogs)
      for (const b of g.dogs) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 16, m.id);
    for (const d of g.dogs) assert.ok(Math.hypot(d.x - g.world.outside.x, d.y - g.world.outside.y) < 50, m.id);
    for (const s of g.sheep) assert.ok(!isInPen(g.world, s), m.id);
  }
  assert.throws(() => createGame({ mapId: MAPS[0].id, mode: "normal", seed: 1, dogs: ["border_collie", "border_collie", "border_collie", "border_collie", "border_collie"] }));
});

test("Dog Shepherd multi : coop déterministe, chaque chien suit sa commande", () => {
  const go = () => {
    const g = createGame({ mapId: MAPS[1].id, mode: "normal", seed: 11, dogs: ["border_collie", "golden_border"] });
    for (let i = 0; i < 300; i++) step(g, [{ x: 8, y: 0, bark: i === 50 }, { x: 0, y: -8, bark: false }]);
    return g;
  };
  const a = go(), b = go();
  assert.deepEqual(a.sheep.map((s) => [s.x, s.y, s.state]), b.sheep.map((s) => [s.x, s.y, s.state]));
  assert.deepEqual(a.dogs.map((d) => [d.x, d.y]), b.dogs.map((d) => [d.x, d.y]));
  const g = createGame({ mapId: MAPS[0].id, mode: "facile", seed: 1, dogs: ["border_collie", "golden_border"] });
  const [x0, x1] = [g.dogs[0].x, g.dogs[1].x];
  run(g, 10, [{ x: -8, y: 0, bark: false }, { x: 0, y: 0, bark: false }]);
  assert.ok(g.dogs[0].x < x0 - 30 && Math.abs(g.dogs[1].x - x1) < 1);
});

test("Dog Shepherd duel : départ équitable, un enclos par équipe", async () => {
  const { DUEL_MAPS } = await import("../lib/dogshepherd/maps.ts");
  const { DUEL } = await import("../lib/dogshepherd/sim.ts");
  for (const m of DUEL_MAPS) {
    const g = createGame({ mapId: m.id, mode: "duel", seed: 5, dogs: ["border_collie", "labrador_noir"] });
    assert.equal(g.world.pens.length, 2);
    assert.equal(g.sheep.length, DUEL.sheep);
    assert.equal(createGame({ mapId: m.id, mode: "duel", seed: 5, dogs: ["border_collie", "labrador_noir", "golden_border", "border_collie"] }).sheep.length, DUEL.sheep4);
    assert.equal(g.mines.length, 0);
    assert.deepEqual(g.score, [0, 0]);
    for (const p of g.world.pens) assert.ok(p.slots.length >= DUEL.sheep4, `${m.id} : ${p.slots.length} places`);
    // chaque chien part devant l'enclos de son équipe
    g.dogs.forEach((d, i) => {
      assert.equal(d.team, i % 2);
      const pen = g.world.pens.find((p) => p.team === d.team)!;
      assert.ok(Math.hypot(d.x - pen.outside.x, d.y - pen.outside.y) < 30, m.id);
    });
    // brebis hors des enclos, à peu près à égale distance des deux entrées
    const mid = g.world.pens.map((p) => ({ x: (p.gate[0][0] + p.gate[1][0]) / 2, y: (p.gate[0][1] + p.gate[1][1]) / 2 }));
    for (const s of g.sheep) {
      assert.ok(!isInPen(g.world, s));
      assert.ok(Math.abs(Math.hypot(s.x - mid[0].x, s.y - mid[0].y) - Math.hypot(s.x - mid[1].x, s.y - mid[1].y)) < 60, m.id);
    }
  }
  // une carte de duel ne se joue qu'en duel, et inversement
  assert.throws(() => createGame({ mapId: DUEL_MAPS[0].id, mode: "normal", seed: 1, dogs: ["border_collie"] }));
  assert.throws(() => createGame({ mapId: MAPS[0].id, mode: "duel", seed: 1, dogs: ["border_collie", "golden_border"] }));
  assert.throws(() => createGame({ mapId: DUEL_MAPS[0].id, mode: "duel", seed: 1, dogs: ["border_collie", "golden_border"], teams: [0, 2] }));
});

test("Dog Shepherd duel : brebis bloquée dans l'enclos, point pour son équipe, victoire à la majorité", async () => {
  const { DUEL_MAPS } = await import("../lib/dogshepherd/maps.ts");
  const { duelTarget } = await import("../lib/dogshepherd/sim.ts");
  const g = createGame({ mapId: DUEL_MAPS[0].id, mode: "duel", seed: 9, dogs: ["border_collie", "labrador_noir"] });
  const into = (s: Game["sheep"][number], pen: number) => {
    const p = g.world.pens[pen].slots[0];
    s.x = s.px = p.x;
    s.y = s.py = p.y;
  };
  into(g.sheep[0], 1);
  run(g, 1, [idle[0], idle[0]]);
  assert.equal(g.sheep[0].state, "penned");
  assert.equal(g.sheep[0].pen, 1);
  assert.deepEqual(g.score, [0, 1]);
  // elle reste dans son enclos, même avec un chien qui la pousse vers l'entrée
  const pen1 = g.world.pens[1];
  g.dogs[1].x = pen1.slots[pen1.slots.length - 1].x;
  g.dogs[1].y = pen1.slots[pen1.slots.length - 1].y;
  run(g, 600, [idle[0], { x: 0, y: -8, bark: true }]);
  assert.equal(g.sheep[0].pen, 1);
  assert.equal(penIndex(g, g.sheep[0]), 1);
  assert.deepEqual(g.score, [0, 1]);
  assert.equal(g.over, null);
  // majorité (6 sur 11) pour l'équipe 0
  assert.equal(duelTarget(g), 6);
  for (const s of g.sheep.slice(1, 7)) {
    into(s, 0);
    run(g, 1, [idle[0], idle[0]]);
  }
  const end = g.over as Game["over"];
  assert.equal(end?.winner, 0);
  assert.deepEqual(end?.scores, [6, 1]);
});

test("Dog Shepherd duel : au bout du temps, la mieux placée gagne, sinon égalité", async () => {
  const { DUEL_MAPS } = await import("../lib/dogshepherd/maps.ts");
  const { DUEL } = await import("../lib/dogshepherd/sim.ts");
  const g = createGame({ mapId: DUEL_MAPS[0].id, mode: "duel", seed: 2, dogs: ["border_collie", "labrador_noir"] });
  g.tick = DUEL.time * TICK_RATE - 1;
  run(g, 1, [idle[0], idle[0]]);
  assert.equal(g.over?.winner, null);
  const h = createGame({ mapId: DUEL_MAPS[0].id, mode: "duel", seed: 2, dogs: ["border_collie", "labrador_noir"] });
  const p = h.world.pens[1].slots[0];
  Object.assign(h.sheep[0], { x: p.x, px: p.x, y: p.y, py: p.y });
  run(h, 1, [idle[0], idle[0]]);
  h.tick = DUEL.time * TICK_RATE - 1;
  run(h, 1, [idle[0], idle[0]]);
  assert.equal(h.over?.winner, 1);
});

test("Dog Shepherd : départ groupé (tight), et anciennes parties inchangées", () => {
  // places d'une partie d'avant ce réglage : ne doivent jamais bouger (sinon les vidéos des records sont fausses)
  const old = createGame({ mapId: "07-lande", mode: "facile", seed: 3, dogs: ["border_collie"] });
  assert.deepEqual(old.sheep.map((s) => [s.x, s.y]), [[363,381],[135,405],[327,255],[225,87],[159,141],[597,291]]);
  const first = createGame({ mapId: "07-lande", mode: "facile", seed: 3, dogs: ["border_collie"], tight: true });
  assert.deepEqual(first.sheep.map((s) => [s.x, s.y]), [[363,381],[135,405],[327,255],[225,87],[159,141],[147,105]]);
  const second = createGame({ mapId: "07-lande", mode: "facile", seed: 3, dogs: ["border_collie"], tight: 2 });
  assert.deepEqual(second.sheep.map((s) => [s.x, s.y]), [[363,381],[399,465],[309,279],[357,195],[399,309],[327,219]]);
  const third = createGame({ mapId: "07-lande", mode: "facile", seed: 3, dogs: ["border_collie"], tight: 3 });
  assert.deepEqual(third.sheep.map((s) => [s.x, s.y]), [[57,387],[99,411],[45,453],[87,447],[885,63],[909,141]]);
  const mean = (g: ReturnType<typeof createGame>) => {
    const d = g.sheep.flatMap((a, i) => g.sheep.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
    return d.reduce((x, y) => x + y, 0) / d.length;
  };
  for (const m of MAPS)
    for (const mode of ["facile", "normal", "difficile"] as const) {
      let wide = 0, tight = 0, tighter = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const o = { mapId: m.id, mode, seed, dogs: ["border_collie" as const] };
        const g = createGame({ ...o, tight: true });
        assert.equal(g.sheep.length, MODE_INFO[mode].sheep);
        wide += mean(createGame(o));
        tight += mean(g);
        const g2 = createGame({ ...o, tight: 2 });
        assert.equal(g2.sheep.length, MODE_INFO[mode].sheep);
        assert.equal(g2.mines.length, MODE_INFO[mode].mines);
        tighter += mean(g2);
        // personne à l'écart : une voisine proche, et le troupeau tient dans un tiers de la carte
        for (const s of g2.sheep) {
          const d = g2.sheep.filter((o) => o !== s).map((o) => Math.hypot(o.x - s.x, o.y - s.y));
          assert.ok(Math.min(...d) < m.w * 0.15 && Math.max(...d) < m.w * 0.36, `${m.id} ${mode} graine ${seed}`);
        }
      }
      assert.ok(tight < wide * 0.95, `${m.id} ${mode} : ${tight / 20} contre ${wide / 20}`);
      assert.ok(tighter < tight * 0.9, `${m.id} ${mode} : ${tighter / 20} contre ${tight / 20}`);
    }
});

test("Dog Shepherd serveur : le départ groupé est gardé pour la vérification et le visionnage", async () => {
  const { startRun, finishRun, getReplay } = await import("../lib/dogshepherd/records.ts");
  const { kv } = await import("../lib/store.ts");
  assert.equal((await startRun({ map: "07-lande", mode: "facile", dog: "labrador_noir" }, null)).tight, false);
  for (const tight of [true, 2, 3, 4] as const) {
  await kv.set("ds:times:facile", {}); // temps posés par les autres tests : la partie du robot doit être le record
  let won = false;
  const sid = `eleve-tight-${tight}`, map = tight === 4 ? "05-verger" : tight === 3 ? "02-alpage" : tight === 2 ? "01-prairie-normande" : "07-lande";
  for (let seed = 1; seed <= 10 && !won; seed++) {
    const r = await startRun({ map, mode: "facile", dog: "labrador_noir", tight }, { id: sid, name: "T" });
    assert.equal(r.tight, tight);
    const run = (await kv.get<Record<string, unknown>>(`ds:run:${r.runId}`))!;
    await kv.set(`ds:run:${r.runId}`, { ...run, seed, at: Date.now() - 600_000 });
    const g = createGame({ mapId: r.map, mode: r.mode, seed, dogs: [r.dog], tight });
    const log = playBot(g, step, 8 * 60 * TICK_RATE);
    if (!g.over?.perfect) continue;
    won = true;
    const res = await finishRun(r.runId, log, { id: sid });
    assert.equal(res.ticks, g.over.tick);
    const rep = (await getReplay("facile", map))!;
    assert.equal(rep.tight, tight);
    assert.equal(replay({ ...rep, mapId: rep.map }, rep.log).over!.tick, res.ticks);
  }
  assert.ok(won, "aucune partie gagnée");
  }
});

test("Dog Shepherd : petits groupes très éloignés, brebis pas collées (niveau 4)", () => {
  assert.deepEqual(GROUPS, { facile: [4, 2], normal: [4, 4, 2], difficile: [4, 4, 2, 2] });
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  for (const m of MAPS)
    for (const mode of ["facile", "normal", "difficile"] as const) {
      let between = 0;
      for (let seed = 1; seed <= 15; seed++) {
        const g = createGame({ mapId: m.id, mode, seed, dogs: ["border_collie"], tight: 4 });
        assert.equal(g.sheep.length, MODE_INFO[mode].sheep);
        assert.equal(g.mines.length, MODE_INFO[mode].mines);
        for (const p of g.sheep) for (const q of g.sheep) assert.ok(p === q || dist(p, q) >= 55, `${m.id} ${mode} graine ${seed} : brebis collées`);
        let i = 0;
        const groups = GROUPS[mode]!.map((n) => g.sheep.slice(i, (i += n)));
        assert.equal(i, g.sheep.length);
        for (const a of groups) for (const p of a) for (const q of a) assert.ok(dist(p, q) < m.w * 0.28, `${m.id} ${mode} graine ${seed} : groupe étalé`);
        between += Math.min(...groups.flatMap((a, k) => groups.slice(k + 1).flatMap((b) => a.flatMap((p) => b.map((q) => dist(p, q))))));
      }
      assert.ok(between / 15 > m.w * { facile: 0.55, normal: 0.22, difficile: 0.14 }[mode], `${m.id} ${mode} : groupes trop proches (${between / 15})`);
    }
});
