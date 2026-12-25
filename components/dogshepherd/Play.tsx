"use client";
/**
 * Partie de Dog Shepherd dans le navigateur : la simulation (lib/dogshepherd/sim.ts) avance à pas fixe,
 * le canvas dessine l'état (render.ts, positions interpolées entre deux pas), et chaque changement de commande
 * est noté pour que le serveur puisse rejouer la partie à la fin.
 */
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import { mapById } from "@/lib/dogshepherd/maps";
import { CONTEST, createGame, formatTime, step, TICK_RATE, TUNING, type DogKind, type Game, type Input, type InputLog, type Mode, type Tight } from "@/lib/dogshepherd/sim";
import { drawScene, loadSprites, type Sprites } from "./render";
import { SoundButton } from "@/components/Sound";
import { listen, play } from "@/lib/sound/engine";
import { dogCues, dogEnd } from "@/lib/sound/live";
import { useHand } from "./hand";


export type PlayResult = { log: InputLog; game: Game };

export default function Play({ runId, seed, mapId, mode, dog, tight, onEnd, onQuit, onRestart }: {
  runId: string; seed: number; mapId: string; mode: Mode; dog: DogKind; tight?: Tight;
  onEnd: (r: PlayResult) => void; onQuit: () => void; onRestart: () => void;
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
  const [hand] = useHand();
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
    loadSprites(def, [dog]).then(setSprites, (e: Error) => setErr(e.message));
  }, [mapId, dog, def]);

  // 3, 2, 1… puis la partie démarre (le chrono ne tourne qu'à partir de là)
  useEffect(() => {
    listen();
    if (!sprites || portrait) return;
    if (countdown <= 0) return;
    play(["tick"]);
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

  // Entrée : relance tout de suite une partie (sauf si elle vient de finir : le résultat part au serveur)
  const over = useRef(false);
  useEffect(() => {
    const enter = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || over.current) return;
      if ((e.target as Element | null)?.closest?.("button, a")) return; // bouton choisi au clavier (Quitter)
      e.preventDefault();
      onRestart();
    };
    window.addEventListener("keydown", enter);
    return () => window.removeEventListener("keydown", enter);
  }, [onRestart]);

  // boucle de jeu
  useEffect(() => {
    if (!sprites || countdown > 0) return;
    play(["go"]);
    const cv = canvas.current!;
    const ctx = cv.getContext("2d")!;
    const g = createGame({ mapId, mode, seed, dogs: [dog], tight });
    const log: InputLog = [];
    let lastKey = "";
    let acc = 0;
    let prev = performance.now();
    let raf = 0;
    let ended = false;
    let endTimer: ReturnType<typeof setTimeout> | undefined;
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

    const draw = (alpha: number) => {
      frame++;
      drawScene(ctx, g, sprites, def, { alpha, frame, dogKind: () => dog, pops });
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
        const ev = step(g, [inp]);
        play(dogCues(ev), 250);
        for (const e of ev)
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
        over.current = true;
        // laisse finir l'explosion ou la brebis qui rentre avant l'écran de fin
        play([dogEnd(g.over, null)]);
        endTimer = setTimeout(() => onEnd({ log, game: g }), 700);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(endTimer);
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
        <SoundButton />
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
            className={`ds-bark ${hand === "left" ? "left" : ""}`}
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
          {t("Flèches ou ZQSD : déplacer le chien · Espace : aboyer · Entrée : recommencer", "Arrow keys or WASD: move the dog · Space: bark · Enter: restart")}
          {hud.barkCd > 0 && <span> · 🐕 {t("aboiement dans", "bark in")} {hud.barkCd.toFixed(1)} s</span>}
        </p>
      )}
    </div>
  );
}
