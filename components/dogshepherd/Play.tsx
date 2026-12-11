"use client";
/**
 * Partie de Dog Shepherd dans le navigateur : la simulation (lib/dogshepherd/sim.ts) avance à pas fixe,
 * le canvas dessine l'état (positions interpolées entre deux pas), et chaque changement de commande est noté
 * pour que le serveur puisse rejouer la partie à la fin.
 */
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import { COURSE_SPRITES, mapById } from "@/lib/dogshepherd/maps";
import { CONTEST, createGame, formatTime, MODE_INFO, step, TICK_RATE, TUNING, type DogKind, type Game, type Input, type InputLog, type Mode } from "@/lib/dogshepherd/sim";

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

/** Toutes les images de la partie (chien choisi, brebis, loup, mine, carte, barrières et berger du Concours). */
async function loadSprites(mapId: string, dog: DogKind, trees: string[], course: boolean): Promise<Sprites> {
  const list: [string, string][] = [["terrain", `${BASE}/cartes/${mapId}/terrain.webp`]];
  if (course) for (const k of Object.keys(COURSE_SPRITES)) for (const v of ["normal", "bleu"]) list.push([`course:${k}:${v}`, `${BASE}/parcours/${k}-${v}.webp`]);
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
  const [hud, setHud] = useState({ saved: 0, lost: 0, total: 0, time: "0:00.0", barkCd: 0, stun: false, wolves: 0, points: 0, gate: 0, open: 0 });
  const [countdown, setCountdown] = useState(3);
  const input = useRef({ keys: new Set<string>(), joy: { x: 0, y: 0 }, bark: false, barkTouch: false });
  const def = mapById(mapId)!;
  const touch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
  // téléphone tenu en portrait : la partie se met en pause (iPhone ne permet pas de bloquer l'orientation)
  const [portrait, setPortrait] = useState(false);
  const paused = useRef(false);
  useEffect(() => {
    if (!touch) return;
    const mq = window.matchMedia("(orientation: portrait)");
    const upd = () => {
      setPortrait(mq.matches);
      paused.current = mq.matches;
    };
    upd();
    mq.addEventListener("change", upd);
    return () => mq.removeEventListener("change", upd);
  }, [touch]);

  useEffect(() => {
    loadSprites(mapId, dog, def.trees.map((x) => x.layer), !!def.course).then(setSprites, (e: Error) => setErr(e.message));
  }, [mapId, dog, def]);

  // 3, 2, 1… puis la partie démarre (le chrono ne tourne qu'à partir de là)
  useEffect(() => {
    if (!sprites || countdown <= 0 || portrait) return;
    const h = setTimeout(() => setCountdown((c) => c - 1), 700);
    return () => clearTimeout(h);
  }, [sprites, countdown, portrait]);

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
    const energy = MODE_INFO[mode].energy;
    const log: InputLog = [];
    let lastKey = "";
    let acc = 0;
    let prev = performance.now();
    let raf = 0;
    let ended = false;
    let frame = 0;
    /** Concours : « +1 » qui monte au-dessus de la brebis qui vient de passer un obstacle */
    const pops: { x: number; y: number; t: number }[] = [];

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
      // « +1 » des brebis qui passent un obstacle
      for (const p of pops) {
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
    };

    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      // onglet caché ou ralenti : on n'essaie pas de rattraper (la partie fait une pause)
      acc += paused.current ? 0 : Math.min(0.1, (ts - prev) / 1000);
      prev = ts;
      let n = 0;
      while (acc >= 1 / TICK_RATE && n < 4 && !g.over) {
        const inp = readInput();
        const key = `${inp.x},${inp.y},${inp.bark ? 1 : 0}`;
        if (key !== lastKey) {
          log.push([g.tick, inp.x, inp.y, inp.bark ? 1 : 0]);
          lastKey = key;
        }
        for (const e of step(g, [inp]))
          if (e.type === "gate") {
            const s = g.sheep.find((x) => x.id === e.sheep);
            if (s) pops.push({ x: s.x, y: s.y, t: g.tick });
          }
        acc -= 1 / TICK_RATE;
        n++;
      }
      draw(g.over ? 1 : Math.min(1, acc * TICK_RATE));
      const saved = g.sheep.filter((s) => s.state === "penned").length;
      const lost = g.sheep.filter((s) => s.state === "down" || s.state === "dead").length;
      setHud((h) => {
        // Concours : temps restant, obstacle en cours (1 à 4, 0 = tous faits) et secondes restantes pour le passer
        const c = g.course;
        const cur = c ? c.gates.findIndex((x) => x.state !== "done") : -1;
        const open = c && cur >= 0 && c.gates[cur].state === "open" ? Math.max(0, (c.gates[cur].until - g.tick) / TICK_RATE) : 0;
        const next = {
          saved, lost, total: g.sheep.length,
          time: formatTime(c ? Math.max(0, CONTEST.time * TICK_RATE - g.tick) : g.tick),
          barkCd: g.dogs[0].barkCd, stun: g.dogs[0].stun > 0, wolves: g.wolves.length,
          points: c?.points ?? 0, gate: cur + 1, open: Math.ceil(open),
        };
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

  /*
   * Joystick flottant : invisible au départ, il apparaît là où le joueur pose le doigt (n'importe où sauf
   * sur le bouton Ouaf), le chien suit le doigt autour de ce point, et il disparaît quand le doigt se lève.
   */
  const JOY_R = 55;
  const [joy, setJoy] = useState<{ id: number; ox: number; oy: number; dx: number; dy: number } | null>(null);
  const joyDown = (e: React.PointerEvent) => {
    if (joy) return; // un seul doigt pour le joystick (l'autre peut aboyer)
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setJoy({ id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 });
    input.current.joy = { x: 0, y: 0 };
  };
  const joyMove = (e: React.PointerEvent) => {
    if (!joy || e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const l = Math.hypot(dx, dy);
    if (l > JOY_R) {
      dx = (dx / l) * JOY_R;
      dy = (dy / l) * JOY_R;
    }
    input.current.joy = l < JOY_R * 0.15 ? { x: 0, y: 0 } : { x: dx / JOY_R, y: dy / JOY_R };
    setJoy({ ...joy, dx, dy });
  };
  const joyEnd = (e: React.PointerEvent) => {
    if (!joy || e.pointerId !== joy.id) return;
    input.current.joy = { x: 0, y: 0 };
    setJoy(null);
  };

  if (err) return <div className="error">{err}</div>;

  return (
    <div className="ds-play">
      <div className="ds-hud">
        {def.course ? (
          <>
            <span className="ds-chip" title={t("Points : 1 par brebis et par obstacle", "Points: 1 per sheep and per obstacle")}>⭐ {hud.points}</span>
            {hud.gate > 0 && (
              <span className={`ds-chip ${hud.open > 0 ? "lost" : ""}`} title={t("Obstacle à passer", "Obstacle to clear")}>
                🚩 {hud.gate}/4{hud.open > 0 && <> · {hud.open} s</>}
              </span>
            )}
          </>
        ) : (
          <span className="ds-chip" title={t("Brebis rentrées", "Sheep in the pen")}>🐑 {hud.saved}/{hud.total}</span>
        )}
        {hud.lost > 0 && <span className="ds-chip lost" title={t("Brebis perdues", "Sheep lost")}>💀 {hud.lost}</span>}
        {hud.wolves > 0 && <span className="ds-chip lost">🐺 {t("Loup !", "Wolf!")}</span>}
        <span className="ds-chip time" title={def.course ? t("Temps restant", "Time left") : undefined}>⏱ {hud.time}</span>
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
        <>
          {/* toute la zone de jeu sert à poser le doigt du joystick */}
          <div className="ds-touchzone" onPointerDown={joyDown} onPointerMove={joyMove} onPointerUp={joyEnd} onPointerCancel={joyEnd} />
          {joy && (
            <div className="ds-joy" style={{ left: joy.ox - JOY_R, top: joy.oy - JOY_R, width: JOY_R * 2, height: JOY_R * 2 }}>
              <div className="ds-knob" style={{ transform: `translate(${joy.dx}px, ${joy.dy}px)` }} />
            </div>
          )}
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
          {portrait && (
            <div className="ds-rotate">
              <span className="ds-rotate-icon">📱</span>
              <b>{t("Tourne ton téléphone", "Turn your phone sideways")}</b>
              <span className="small muted">{t("Dog Shepherd se joue en mode paysage. La partie est en pause.", "Dog Shepherd is played in landscape mode. The game is paused.")}</span>
            </div>
          )}
        </>
      ) : (
        <p className="small muted center ds-keys">
          {t("Flèches ou ZQSD : déplacer le chien · Espace : aboyer", "Arrow keys or WASD: move the dog · Space: bark")}
          {hud.barkCd > 0 && <span> · 🐕 {t("aboiement dans", "bark in")} {hud.barkCd.toFixed(1)} s</span>}
        </p>
      )}
    </div>
  );
}
