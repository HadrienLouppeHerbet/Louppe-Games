/**
 * Dessin d'une partie de Dog Shepherd sur un canvas (commun au solo et au multijoueur) :
 * fond, enclos tracés (cartes provisoires), mines, animaux et arbres triés du haut vers le bas, effets.
 * Coordonnées : pixels de la carte (le canvas est déjà mis à l'échelle, et décalé par la caméra en multijoueur).
 */
import { COURSE_SPRITES, type MapDef } from "@/lib/dogshepherd/maps";
import { TICK_RATE, TUNING, type DogKind, type Game } from "@/lib/dogshepherd/sim";

export const BASE = "/dog-shepherd";
/** taille des sprites (tuiles de 192 px) sur la carte */
export const SCALE = 0.3;
const DIRS = ["sud", "ouest", "est", "nord"] as const;
const EXPLOSION_FPS = 15;

export type Sprites = Record<string, HTMLImageElement>;

function load(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error(`Image introuvable : ${src}`));
    img.src = src;
  });
}

/** Toutes les images d'une partie (chiens joués, brebis, loup, mine, carte, barrières et berger du Concours). */
export async function loadSprites(def: MapDef, dogs: DogKind[]): Promise<Sprites> {
  const dir = `${BASE}/cartes/${def.image ?? def.id}`;
  const list: [string, string][] = [["terrain", `${dir}/terrain.webp`]];
  if (def.course) for (const k of Object.keys(COURSE_SPRITES)) for (const v of ["normal", "bleu"]) list.push([`course:${k}:${v}`, `${BASE}/parcours/${k}-${v}.webp`]);
  for (const t of def.trees) list.push([`tree:${t.layer}`, `${dir}/${t.layer}`]);
  for (const d of DIRS) {
    for (const who of [...new Set(dogs), "brebis"]) {
      list.push([`${who}:${d}:0`, `${BASE}/sprites/${who}/${d}_arret.webp`]);
      for (let i = 1; i <= 4; i++) list.push([`${who}:${d}:${i}`, `${BASE}/sprites/${who}/${d}_mouvement_0${i}.webp`]);
    }
    for (let i = 1; i <= 4; i++) list.push([`loup:${d}:${i}`, `${BASE}/sprites/loup/${d}_course_0${i}.webp`]);
  }
  list.push(["brebis:sol", `${BASE}/sprites/brebis/brebis_au_sol.webp`], ["brebis:laine", `${BASE}/sprites/brebis/touffe_de_laine.webp`], ["mine", `${BASE}/sprites/mine/mine_normale.webp`]);
  for (let i = 1; i <= 10; i++) list.push([`boom:${i}`, `${BASE}/sprites/mine/explosion_${String(i).padStart(2, "0")}.webp`]);
  const imgs = await Promise.all(list.map(([, src]) => load(src)));
  return Object.fromEntries(list.map(([k], i) => [k, imgs[i]]));
}

/** Couleurs des joueurs (coop) et des équipes (duel : rouge, bleu). */
export const PLAYER_COLORS = ["#ffd56b", "#6bd0ff", "#ff8fab", "#9be38f"];
export const TEAM_COLORS = ["#ff6b6b", "#5aa9ff"];

export type DrawOpts = {
  /** avancée entre le pas précédent et le pas actuel (0 à 1), pour des mouvements fluides */
  alpha: number;
  /** numéro d'image (petites animations) */
  frame: number;
  /** race du chien i */
  dogKind: (i: number) => DogKind;
  /** Concours : « +1 » des brebis qui passent un obstacle */
  pops?: { x: number; y: number; t: number }[];
  /** multijoueur : nom et couleur au-dessus de chaque chien */
  labels?: { text: string; color: string }[];
  /** multijoueur : position affichée d'un chien (son propre chien, prédit), à la place de l'interpolation */
  dogAt?: (i: number) => { x: number; y: number } | null;
  /** duel : couleur de chaque enclos (indice dans world.pens) */
  penColors?: string[];
};

/** Dessine la partie (le canvas est déjà réglé en pixels de carte). */
export function drawScene(ctx: CanvasRenderingContext2D, g: Game, sprites: Sprites, def: MapDef, o: DrawOpts) {
  const { alpha, frame } = o;
  const lerp = (b: { x: number; y: number; px: number; py: number }) => ({ x: b.px + (b.x - b.px) * alpha, y: b.py + (b.y - b.py) * alpha });
  const dogPos = (i: number) => o.dogAt?.(i) ?? lerp(g.dogs[i]);
  const sprite = (img: HTMLImageElement | undefined, x: number, y: number, ax = 96, ay = 176, scale = SCALE) => {
    if (img) ctx.drawImage(img, x - ax * scale, y - ay * scale, 192 * scale, 192 * scale);
  };
  ctx.drawImage(sprites.terrain, 0, 0, def.w, def.h);
  // enclos : couleur de l'équipe (duel), clôtures absentes de l'image (carte provisoire)
  g.world.pens.forEach((pen, i) => {
    const color = o.penColors?.[i];
    if (color) {
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = color;
      ctx.beginPath();
      pen.poly.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (def.pens?.[i]?.drawn) {
      ctx.lineCap = "round";
      ctx.strokeStyle = "#6b4423";
      ctx.lineWidth = 4;
      ctx.beginPath();
      pen.poly.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.strokeStyle = "#b07a45";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#4a2e15";
      for (const [x, y] of pen.poly) {
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  // au sol : mines, laine des brebis mangées
  for (const m of g.mines) if (m.boomTick === null) sprite(sprites.mine, m.x, m.y, 96, 96, SCALE * 0.75);
  for (const s of g.sheep) if (s.state === "dead") sprite(sprites["brebis:laine"], s.x, s.y);
  // animaux et arbres, du haut vers le bas
  const now = g.tick + alpha;
  const items: { y: number; draw: () => void }[] = [];
  // Concours : barrières et berger, bleus une fois leur obstacle terminé
  if (def.course && g.course) {
    const k = def.w / def.course.srcW;
    for (const it of def.course.items) {
      const blue = g.course.gates[it.gate - 1]?.state === "done";
      const img = sprites[`course:${it.sprite}:${blue ? "bleu" : "normal"}`];
      const { size, anchor } = COURSE_SPRITES[it.sprite];
      const x = it.at[0] * def.w, y = it.at[1] * def.h;
      items.push({ y, draw: () => ctx.drawImage(img, x - anchor[0] * k, y - anchor[1] * k, size[0] * k, size[1] * k) });
    }
  }
  for (const tr of def.trees) {
    const img = sprites[`tree:${tr.layer}`];
    items.push({ y: tr.foot[1] * def.h, draw: () => ctx.drawImage(img, tr.px[0], tr.px[1]) });
  }
  const walk = (who: string, b: { dir: number; moving: boolean }, fps: number) => {
    if (!b.moving) return sprites[`${who}:${DIRS[b.dir]}:0`] ?? sprites[`${who}:${DIRS[b.dir]}:1`];
    return sprites[`${who}:${DIRS[b.dir]}:${1 + (Math.floor((now / TICK_RATE) * fps) % 4)}`];
  };
  const energy = g.mode === "difficile";
  for (const s of g.sheep) {
    if (s.state === "dead") continue;
    const p = lerp(s);
    items.push({
      y: p.y,
      draw: () => {
        sprite(s.state === "down" ? sprites["brebis:sol"] : walk("brebis", s, s.boost > 0 || s.sprint > 0 ? 15 : 10), p.x, p.y);
        // mode difficile : barre d'énergie (seulement quand elle n'est pas pleine), et 💤 quand elle souffle
        if (energy && s.state === "free" && (s.energy < 0.995 || s.tired > 0)) {
          const w = 20, h = 3, x0 = p.x - w / 2, y0 = p.y - 36;
          ctx.fillStyle = "rgba(0,0,0,.55)";
          ctx.fillRect(x0 - 1, y0 - 1, w + 2, h + 2);
          ctx.fillStyle = s.energy > 0.5 ? "#4fd69a" : s.energy > 0.2 ? "#ffb347" : "#ff5d73";
          ctx.fillRect(x0, y0, w * s.energy, h);
          if (s.tired > 0) {
            ctx.font = "12px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("💤", p.x + 14, p.y - 40 + Math.sin(frame / 8) * 1.5);
          }
        }
      },
    });
  }
  for (const w of g.wolves) {
    const p = lerp(w);
    items.push({ y: p.y, draw: () => sprite(sprites[`loup:${DIRS[w.dir]}:${1 + (Math.floor((now / TICK_RATE) * 12) % 4)}`], p.x, p.y) });
  }
  g.dogs.forEach((d, i) => {
    const p = dogPos(i);
    items.push({
      y: p.y,
      draw: () => {
        // multijoueur : rond de couleur au pied du chien
        if (o.labels?.[i]) {
          ctx.strokeStyle = o.labels[i].color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y - 2, 13, 6, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        sprite(walk(o.dogKind(i), d, 12), p.x, p.y);
        if (d.barkFx > 0) {
          // ondes de l'aboiement
          const k = 1 - d.barkFx / 0.5;
          ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - k)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y - 12, 12 + k * (TUNING.barkRadius - 12), 0, Math.PI * 2);
          ctx.stroke();
        }
        if (d.stun > 0) {
          ctx.font = "16px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("💫", p.x, p.y - 44 + Math.sin(frame / 6) * 2);
        }
      },
    });
  });
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
  // silhouette des chiens par-dessus le feuillage : on les voit encore quand ils passent derrière un arbre
  ctx.globalAlpha = 0.35;
  g.dogs.forEach((d, i) => {
    const p = dogPos(i);
    sprite(walk(o.dogKind(i), d, 12), p.x, p.y);
  });
  ctx.globalAlpha = 1;
  // « +1 » des brebis qui passent un obstacle
  for (const p of o.pops ?? []) {
    const k = (now - p.t) / TICK_RATE;
    if (k > 1.2) continue;
    ctx.globalAlpha = Math.max(0, 1 - k / 1.2);
    ctx.font = "bold 15px sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(0,0,0,.6)";
    ctx.strokeText("+1", p.x, p.y - 30 - k * 22);
    ctx.fillStyle = "#ffe066";
    ctx.fillText("+1", p.x, p.y - 30 - k * 22);
    ctx.globalAlpha = 1;
  }
  // explosions par-dessus
  for (const m of g.mines) {
    if (m.boomTick === null) continue;
    const f = Math.floor(((now - m.boomTick) / TICK_RATE) * EXPLOSION_FPS) + 1;
    if (f >= 1 && f <= 10) sprite(sprites[`boom:${f}`], m.x, m.y, 96, 96, SCALE * 1.1);
  }
  // noms des joueurs au-dessus de leur chien
  if (o.labels) {
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 3;
    g.dogs.forEach((_, i) => {
      const l = o.labels![i];
      if (!l) return;
      const p = dogPos(i);
      ctx.strokeStyle = "rgba(0,0,0,.7)";
      ctx.strokeText(l.text, p.x, p.y - 50);
      ctx.fillStyle = l.color;
      ctx.fillText(l.text, p.x, p.y - 50);
    });
  }
}
