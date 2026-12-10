"use client";
/**
 * Partie de Dog Shepherd dans le navigateur : la simulation (lib/dogshepherd/sim.ts) avance à pas fixe,
 * le canvas dessine l'état (positions interpolées entre deux pas), et chaque changement de commande est noté
 * pour que le serveur puisse rejouer la partie à la fin.
 */
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import { mapById } from "@/lib/dogshepherd/maps";
import { createGame, formatTime, step, TICK_RATE, TUNING, type DogKind, type Game, type Input, type InputLog, type Mode } from "@/lib/dogshepherd/sim";

const BASE = "/dog-shepherd";
/** taille des sprites (tuiles de 192 px) sur la carte */
const SCALE = 0.3;
const DIRS = ["sud", "ouest", "est", "nord"] as const;
const EXPLOSION_FPS = 15;

type Sprites = Record<string, HTMLImageElement>;

function load(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error(`Image introuvable : ${src}`));
    img.src = src;
  });
}

/** Toutes les images de la partie (chien choisi, brebis, loup, mine, carte). */
async function loadSprites(mapId: string, dog: DogKind, trees: string[]): Promise<Sprites> {
  const list: [string, string][] = [["terrain", `${BASE}/cartes/${mapId}/terrain.webp`]];
  for (const t of trees) list.push([`tree:${t}`, `${BASE}/cartes/${mapId}/${t}`]);
  for (const d of DIRS) {
    for (const who of [dog, "brebis"]) {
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

export type PlayResult = { log: InputLog; game: Game };

export default function Play({ runId, seed, mapId, mode, dog, onEnd, onQuit }: {
  runId: string; seed: number; mapId: string; mode: Mode; dog: DogKind;
  onEnd: (r: PlayResult) => void; onQuit: () => void;
}) {
  const { t } = useLang();
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [sprites, setSprites] = useState<Sprites | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [hud, setHud] = useState({ saved: 0, lost: 0, total: 0, time: "0:00.0", barkCd: 0, stun: false, wolves: 0 });
  const [countdown, setCountdown] = useState(3);
  const input = useRef({ keys: new Set<string>(), joy: { x: 0, y: 0 }, bark: false, barkTouch: false });
  const def = mapById(mapId)!;
  const touch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

  useEffect(() => {
    loadSprites(mapId, dog, def.trees.map((x) => x.layer)).then(setSprites, (e: Error) => setErr(e.message));
  }, [mapId, dog, def]);

  // 3, 2, 1… puis la partie démarre (le chrono ne tourne qu'à partir de là)
  useEffect(() => {
    if (!sprites || countdown <= 0) return;
    const h = setTimeout(() => setCountdown((c) => c - 1), 700);
    return () => clearTimeout(h);
  }, [sprites, countdown]);

  // clavier
  useEffect(() => {
    const KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD", "KeyZ", "KeyQ", "Space"]);
    const down = (e: KeyboardEvent) => {
      if (!KEYS.has(e.code)) return;
      e.preventDefault();
      if (e.code === "Space") input.current.bark = true;
      else input.current.keys.add(e.code);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") input.current.bark = false;
      else input.current.keys.delete(e.code);
    };
    const blur = () => {
      input.current.keys.clear();
      input.current.bark = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  // boucle de jeu
  useEffect(() => {
    if (!sprites || countdown > 0) return;
    const cv = canvas.current!;
    const ctx = cv.getContext("2d")!;
    const g = createGame({ mapId, mode, seed, dogs: [dog] });
    const log: InputLog = [];
    let lastKey = "";
    let acc = 0;
    let prev = performance.now();
    let raf = 0;
    let ended = false;
    let frame = 0;

    const readInput = (): Input => {
      const k = input.current.keys;
      let x = (k.has("ArrowRight") || k.has("KeyD") ? 1 : 0) - (k.has("ArrowLeft") || k.has("KeyA") || k.has("KeyQ") ? 1 : 0);
      let y = (k.has("ArrowDown") || k.has("KeyS") ? 1 : 0) - (k.has("ArrowUp") || k.has("KeyW") || k.has("KeyZ") ? 1 : 0);
      x *= 8;
      y *= 8;
      const j = input.current.joy;
      if (!x && !y && (j.x || j.y)) {
        x = Math.round(j.x * 8);
        y = Math.round(j.y * 8);
      }
      return { x, y, bark: input.current.bark || input.current.barkTouch };
    };

    const fit = () => {
      const box = wrap.current!.getBoundingClientRect();
      const s = Math.min(box.width / def.w, box.height / def.h);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.style.width = `${Math.floor(def.w * s)}px`;
      cv.style.height = `${Math.floor(def.h * s)}px`;
      cv.width = Math.floor(def.w * s * dpr);
      cv.height = Math.floor(def.h * s * dpr);
      ctx.setTransform((def.w * s * dpr) / def.w, 0, 0, (def.h * s * dpr) / def.h, 0, 0);
      ctx.imageSmoothingQuality = "high";
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap.current!);

    const sprite = (img: HTMLImageElement | undefined, x: number, y: number, ax = 96, ay = 176, scale = SCALE) => {
      if (img) ctx.drawImage(img, x - ax * scale, y - ay * scale, 192 * scale, 192 * scale);
    };

    const draw = (alpha: number) => {
      frame++;
      const lerp = (b: { x: number; y: number; px: number; py: number }) => ({ x: b.px + (b.x - b.px) * alpha, y: b.py + (b.y - b.py) * alpha });
      ctx.drawImage(sprites.terrain, 0, 0, def.w, def.h);
      // au sol : mines, laine des brebis mangées
      for (const m of g.mines) if (m.boomTick === null) sprite(sprites.mine, m.x, m.y, 96, 96, SCALE * 0.75);
      for (const s of g.sheep) if (s.state === "dead") sprite(sprites["brebis:laine"], s.x, s.y);
      // animaux et arbres, du haut vers le bas
      const now = g.tick + alpha;
      const items: { y: number; draw: () => void }[] = [];
      for (const tr of def.trees) {
        const img = sprites[`tree:${tr.layer}`];
        items.push({ y: tr.foot[1] * def.h, draw: () => ctx.drawImage(img, tr.px[0], tr.px[1]) });
      }
      const walk = (who: string, b: { dir: number; moving: boolean }, fps: number) => {
        if (!b.moving) return sprites[`${who}:${DIRS[b.dir]}:0`] ?? sprites[`${who}:${DIRS[b.dir]}:1`];
        return sprites[`${who}:${DIRS[b.dir]}:${1 + (Math.floor((now / TICK_RATE) * fps) % 4)}`];
      };
      for (const s of g.sheep) {
        if (s.state === "dead") continue;
        const p = lerp(s);
        items.push({ y: p.y, draw: () => sprite(s.state === "down" ? sprites["brebis:sol"] : walk("brebis", s, s.boost > 0 ? 15 : 10), p.x, p.y) });
      }
      for (const w of g.wolves) {
        const p = lerp(w);
        items.push({ y: p.y, draw: () => sprite(sprites[`loup:${DIRS[w.dir]}:${1 + (Math.floor((now / TICK_RATE) * 12) % 4)}`], p.x, p.y) });
      }
      for (const d of g.dogs) {
        const p = lerp(d);
        items.push({
          y: p.y,
          draw: () => {
            sprite(walk(dog, d, 12), p.x, p.y);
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
      }
      items.sort((a, b) => a.y - b.y);
      for (const it of items) it.draw();
      // silhouette du chien par-dessus le feuillage : on le voit encore quand il passe derrière un arbre
      ctx.globalAlpha = 0.35;
      for (const d of g.dogs) {
        const p = lerp(d);
        sprite(walk(dog, d, 12), p.x, p.y);
      }
      ctx.globalAlpha = 1;
      // explosions par-dessus
      for (const m of g.mines) {
        if (m.boomTick === null) continue;
        const f = Math.floor(((now - m.boomTick) / TICK_RATE) * EXPLOSION_FPS) + 1;
        if (f >= 1 && f <= 10) sprite(sprites[`boom:${f}`], m.x, m.y, 96, 96, SCALE * 1.1);
      }
    };

    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      // onglet caché ou ralenti : on n'essaie pas de rattraper (la partie fait une pause)
      acc += Math.min(0.1, (ts - prev) / 1000);
      prev = ts;
      let n = 0;
      while (acc >= 1 / TICK_RATE && n < 4 && !g.over) {
        const inp = readInput();
        const key = `${inp.x},${inp.y},${inp.bark ? 1 : 0}`;
        if (key !== lastKey) {
          log.push([g.tick, inp.x, inp.y, inp.bark ? 1 : 0]);
          lastKey = key;
        }
        step(g, [inp]);
        acc -= 1 / TICK_RATE;
        n++;
      }
      draw(g.over ? 1 : Math.min(1, acc * TICK_RATE));
      const saved = g.sheep.filter((s) => s.state === "penned").length;
      const lost = g.sheep.filter((s) => s.state === "down" || s.state === "dead").length;
      setHud((h) => {
        const next = { saved, lost, total: g.sheep.length, time: formatTime(g.tick), barkCd: g.dogs[0].barkCd, stun: g.dogs[0].stun > 0, wolves: g.wolves.length };
        return JSON.stringify(h) === JSON.stringify(next) ? h : next;
      });
      if (g.over && !ended) {
        ended = true;
        // laisse finir l'explosion ou la brebis qui rentre avant l'écran de fin
        setTimeout(() => onEnd({ log, game: g }), 700);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // la partie ne redémarre pas si les fonctions du parent changent
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sprites, countdown]);

  /* joystick tactile */
  const joyBase = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const joyMove = (e: React.PointerEvent) => {
    const r = joyBase.current!.getBoundingClientRect();
    const R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
    const l = Math.hypot(dx, dy);
    if (l > R) {
      dx = (dx / l) * R;
      dy = (dy / l) * R;
    }
    input.current.joy = l < R * 0.15 ? { x: 0, y: 0 } : { x: dx / R, y: dy / R };
    setKnob({ x: dx, y: dy });
  };
  const joyEnd = () => {
    input.current.joy = { x: 0, y: 0 };
    setKnob({ x: 0, y: 0 });
  };

  if (err) return <div className="error">{err}</div>;

  return (
    <div className="ds-play">
      <div className="ds-hud">
        <span className="ds-chip" title={t("Brebis rentrées", "Sheep in the pen")}>🐑 {hud.saved}/{hud.total}</span>
        {hud.lost > 0 && <span className="ds-chip lost" title={t("Brebis perdues", "Sheep lost")}>💀 {hud.lost}</span>}
        {hud.wolves > 0 && <span className="ds-chip lost">🐺 {t("Loup !", "Wolf!")}</span>}
        <span className="ds-chip time">⏱ {hud.time}</span>
        <button className="btn ghost small" onClick={onQuit}>{t("Quitter", "Quit")}</button>
      </div>
      <div className="ds-stage" ref={wrap}>
        <canvas ref={canvas} className="ds-canvas" />
        {(!sprites || countdown > 0) && (
          <div className="ds-overlay">
            {!sprites ? <span className="pulse">{t("Chargement…", "Loading…")}</span> : <span className="ds-count">{countdown}</span>}
          </div>
        )}
      </div>
      {touch ? (
        <div className="ds-touch">
          <div className="ds-joy" ref={joyBase} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); joyMove(e); }} onPointerMove={(e) => e.buttons && joyMove(e)} onPointerUp={joyEnd} onPointerCancel={joyEnd}>
            <div className="ds-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
          </div>
          <button
            className="ds-bark"
            disabled={hud.stun}
            onPointerDown={() => (input.current.barkTouch = true)}
            onPointerUp={() => (input.current.barkTouch = false)}
            onPointerCancel={() => (input.current.barkTouch = false)}
            style={{ "--cd": hud.barkCd / TUNING.barkCooldown } as React.CSSProperties}
          >
            🐕 {t("Ouaf !", "Woof!")}
          </button>
        </div>
      ) : (
        <p className="small muted center ds-keys">
          {t("Flèches ou ZQSD : déplacer le chien · Espace : aboyer", "Arrow keys or WASD: move the dog · Space: bark")}
          {hud.barkCd > 0 && <span> · 🐕 {t("aboiement dans", "bark in")} {hud.barkCd.toFixed(1)} s</span>}
        </p>
      )}
    </div>
  );
}
