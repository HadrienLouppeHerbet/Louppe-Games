"use client";
/**
 * Visionnage d'un record de Dog Shepherd : la partie est rejouée dans le navigateur à partir de la graine et
 * des commandes enregistrées (même simulation que le jeu, donc exactement la même partie).
 * Lecture / pause, vitesse ×1 ×2 ×4, barre pour avancer ou reculer (reculer = rejouer depuis le début jusqu'au moment voulu).
 */
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import { mapById } from "@/lib/dogshepherd/maps";
import { createGame, DOGS, formatTime, MODE_INFO, step, TICK_RATE, type ClassicMode, type DogKind, type Game, type Input, type InputLog, type Tight } from "@/lib/dogshepherd/sim";
import { drawScene, loadSprites, PLAYER_COLORS, type Sprites } from "./render";

export type ReplayData = { map: string; mode: ClassicMode | "concours"; dog: DogKind; seed: number; tight?: Tight; ticks: number; points?: number; at: number; log: InputLog; name: string; classe: string };

const SPEEDS = [1, 2, 4];
const NO_INPUT: Input = { x: 0, y: 0, bark: false };

/** Partie rejouée, avec la position dans les commandes. */
type Cursor = { g: Game; k: number; cur: Input };

export default function ReplayPlayer({ data, onClose }: { data: ReplayData; onClose: () => void }) {
  const { t, lang } = useLang();
  const def = mapById(data.map)!;
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [sprites, setSprites] = useState<Sprites | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [tick, setTick] = useState(0);
  const ctl = useRef({ playing: true, speed: 1, seek: -1 });
  ctl.current.playing = playing;
  ctl.current.speed = speed;

  useEffect(() => {
    loadSprites(def, [data.dog]).then(setSprites, (e: Error) => setErr(e.message));
  }, [def, data.dog]);

  useEffect(() => {
    if (!sprites) return;
    const cv = canvas.current!;
    const ctx = cv.getContext("2d")!;
    const fresh = (): Cursor => ({ g: createGame({ mapId: data.map, mode: data.mode, seed: data.seed, dogs: [data.dog], tight: data.tight }), k: 0, cur: NO_INPUT });
    let c = fresh();
    const advance = () => {
      const { log } = data;
      while (c.k < log.length && log[c.k][0] <= c.g.tick) {
        c.cur = { x: log[c.k][1], y: log[c.k][2], bark: log[c.k][3] === 1 };
        c.k++;
      }
      step(c.g, [c.cur]);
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
    const labels = [{ text: data.name, color: PLAYER_COLORS[0] }];
    let acc = 0;
    let prev = performance.now();
    let frame = 0;
    let raf = 0;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.25, (ts - prev) / 1000);
      prev = ts;
      const s = ctl.current;
      if (s.seek >= 0) {
        // reculer : on repart du début ; avancer : on continue
        if (s.seek < c.g.tick) c = fresh();
        while (c.g.tick < s.seek && !c.g.over) advance();
        s.seek = -1;
        acc = 0;
      } else if (s.playing && !c.g.over) {
        acc += dt * s.speed;
        let n = 0;
        while (acc >= 1 / TICK_RATE && n < 20 && !c.g.over) {
          advance();
          acc -= 1 / TICK_RATE;
          n++;
        }
      }
      frame++;
      drawScene(ctx, c.g, sprites, def, { alpha: c.g.over || !s.playing ? 1 : Math.min(1, acc * TICK_RATE), frame, dogKind: () => data.dog, labels });
      setTick(c.g.tick);
      if (c.g.over && s.playing) setPlaying(false);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [sprites, data, def]);

  const end = tick >= data.ticks;
  const toggle = () => {
    if (end) ctl.current.seek = 0;
    setPlaying((p) => end || !p);
  };

  if (err) return <div className="error">{err}</div>;

  return (
    <div className="ds-play">
      <div className="ds-hud">
        <span className="ds-chip">🎬 <b>{data.name}</b>{data.classe && <span className="muted"> · {data.classe}</span>}</span>
        <span className="ds-chip">{MODE_INFO[data.mode][lang]} · {def.name[lang]} · {DOGS.find((d) => d.id === data.dog)?.name}</span>
        {data.mode === "concours" && <span className="ds-chip">🏅 {data.points ?? 0} pt{(data.points ?? 0) > 1 ? "s" : ""}</span>}
        <span className="ds-chip time">⏱ {formatTime(tick)} / {formatTime(data.ticks)}</span>
        <button className="btn ghost small" onClick={onClose}>{t("Fermer", "Close")}</button>
      </div>
      <div className="ds-stage" ref={wrap}>
        <canvas ref={canvas} className="ds-canvas" />
        {!sprites && (
          <div className="ds-overlay">
            <span className="pulse">{t("Chargement…", "Loading…")}</span>
          </div>
        )}
      </div>
      <div className="ds-vcr">
        <button className="btn small" onClick={toggle} aria-label={playing ? t("Pause", "Pause") : t("Lecture", "Play")}>
          {playing ? "⏸" : end ? "↻" : "▶"}
        </button>
        <input
          type="range"
          min={0}
          max={data.ticks}
          value={Math.min(tick, data.ticks)}
          onChange={(e) => (ctl.current.seek = Number(e.target.value))}
          aria-label={t("Moment de la partie", "Position in the game")}
        />
        <div className="ds-speeds">
          {SPEEDS.map((s) => (
            <button key={s} className={`btn small ${speed === s ? "" : "ghost"}`} aria-pressed={speed === s} onClick={() => setSpeed(s)}>×{s}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
