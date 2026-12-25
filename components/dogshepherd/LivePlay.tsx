"use client";
/**
 * Partie de Dog Shepherd à plusieurs, dans le navigateur. Le serveur fait la partie ; ici :
 * - on recrée la même partie au lancement (décor, mines, brebis), puis on applique les états reçus (15/s),
 *   en interpolant entre deux états pour que ce soit fluide ;
 * - son propre chien est prédit : il part tout de suite dans la direction demandée (le serveur suit ~100 ms après) ;
 * - caméra centrée sur son chien (zoom), mini-carte de toute la partie en bas à droite ;
 * - commandes : clavier (flèches / ZQSD, Espace) ou joystick flottant et bouton Ouaf sur téléphone.
 */
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import { mapById } from "@/lib/dogshepherd/maps";
import { applySnapshot, SNAP_EVERY, type LiveRoom, type LiveSnap, type LiveStart } from "@/lib/dogshepherd/live/protocol";
import type { Live } from "@/lib/dogshepherd/live/useLive";
import { createGame, DUEL, formatTime, keepDogOut, TICK_RATE, TUNING, type Game } from "@/lib/dogshepherd/sim";
import { drawScene, loadSprites, PLAYER_COLORS, TEAM_COLORS, type Sprites } from "./render";
import { SoundButton } from "@/components/Sound";
import { listen, play } from "@/lib/sound/engine";
import { dogCues, dogEnd } from "@/lib/sound/live";
import { useHand } from "./hand";

/** part de la largeur de la carte visible à l'écran (zoom ×1,8) */
const ZOOM = 1.8;
const SNAP_MS = (SNAP_EVERY * 1000) / TICK_RATE;
const JOY_R = 55;

export default function LivePlay({ live, start, room, you, onQuit }: { live: Live; start: LiveStart; room: LiveRoom; you: string; onQuit: () => void }) {
  const { t } = useLang();
  const canvas = useRef<HTMLCanvasElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [sprites, setSprites] = useState<Sprites | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [hud, setHud] = useState({ saved: 0, lost: 0, total: 0, time: "0:00.0", barkCd: 0, stun: false, wolves: 0, score: [0, 0] });
  /** bark : appui sur Ouaf / Espace pas encore envoyé (gardé même si le doigt est relevé avant la prochaine image) */
  const input = useRef({ keys: new Set<string>(), joy: { x: 0, y: 0 }, bark: false });
  const def = mapById(start.map)!;
  const me = start.order.indexOf(you);
  const duel = start.mode === "duel";
  const [hand] = useHand();
  const touch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
  const [portrait, setPortrait] = useState(false);
  const labels = start.order.map((id, i) => ({
    text: room.players.find((p) => p.id === id)?.name.split(" ")[0] ?? "?",
    color: duel ? TEAM_COLORS[start.teams[i]] : PLAYER_COLORS[i % PLAYER_COLORS.length],
  }));

  useEffect(() => {
    if (!touch) return;
    const mq = window.matchMedia("(orientation: portrait)");
    const upd = () => setPortrait(mq.matches);
    upd();
    mq.addEventListener("change", upd);
    return () => mq.removeEventListener("change", upd);
  }, [touch]);

  useEffect(() => {
    loadSprites(def, start.dogs).then(setSprites, (e: Error) => setErr(e.message));
  }, [def, start.dogs]);

  // clavier
  useEffect(() => {
    const KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD", "KeyZ", "KeyQ", "Space"]);
    const down = (e: KeyboardEvent) => {
      if (!KEYS.has(e.code) || (e.target as HTMLElement)?.tagName === "INPUT") return;
      e.preventDefault();
      if (e.code === "Space") {
        if (!e.repeat) input.current.bark = true;
      } else input.current.keys.add(e.code);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== "Space") input.current.keys.delete(e.code);
    };
    const blur = () => {
      input.current.keys.clear();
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

  // boucle d'affichage
  useEffect(() => {
    if (!sprites) return;
    listen();
    play(["go"]);
    const cv = canvas.current!, mc = mini.current!;
    const ctx = cv.getContext("2d")!, mctx = mc.getContext("2d")!;
    const g: Game = createGame({ mapId: start.map, mode: start.mode, seed: start.seed, dogs: start.dogs, teams: start.teams });
    let snapAt = performance.now();
    /** temps de recharge de l'aboiement de son chien (le serveur ne l'envoie pas : compté ici depuis l'aboiement reçu) */
    let barkCd = 0;
    const take = (s: LiveSnap) => {
      applySnapshot(g, s);
      play(dogCues(s.ev), 250);
      const myId = g.dogs[me]?.id;
      if (s.ev.some((e) => e.type === "bark" && e.dog === myId)) barkCd = TUNING.barkCooldown;
      snapAt = performance.now();
    };
    if (live.lastSnap.current) take(live.lastSnap.current);
    live.onSnap.current = take;

    let raf = 0, frame = 0, prev = performance.now();
    let lastSent = "";
    /** décalage de son chien prédit par rapport à la position du serveur */
    const off = { x: 0, y: 0 };
    let view = { s: 1, w: def.w, h: def.h, dpr: 1 };

    const fit = () => {
      const box = wrap.current!.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      // zoom : on voit 1/ZOOM de la largeur de la carte, sans jamais montrer plus haut que la carte
      const s = Math.max(box.width / (def.w / ZOOM), box.height / def.h, box.width / def.w);
      cv.style.width = `${box.width}px`;
      cv.style.height = `${box.height}px`;
      cv.width = Math.floor(box.width * dpr);
      cv.height = Math.floor(box.height * dpr);
      view = { s, w: box.width / s, h: box.height / s, dpr };
      const mw = mc.clientWidth || 160;
      mc.width = Math.floor(mw * dpr);
      mc.height = Math.floor(((mw * def.h) / def.w) * dpr);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap.current!);

    const readInput = () => {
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
      return { x, y, bark: input.current.bark };
    };

    const drawMini = (cam: { x: number; y: number }) => {
      const k = mc.width / def.w;
      mctx.setTransform(k, 0, 0, k, 0, 0);
      mctx.drawImage(sprites.terrain, 0, 0, def.w, def.h);
      mctx.fillStyle = "rgba(0,0,0,.25)";
      mctx.fillRect(0, 0, def.w, def.h);
      g.world.pens.forEach((pen, i) => {
        mctx.strokeStyle = duel ? TEAM_COLORS[pen.team] : "#e8c48a";
        mctx.lineWidth = 6;
        mctx.beginPath();
        pen.poly.forEach(([x, y], n) => (n ? mctx.lineTo(x, y) : mctx.moveTo(x, y)));
        mctx.stroke();
        void i;
      });
      for (const s of g.sheep) {
        if (s.state === "dead") continue;
        mctx.fillStyle = s.state === "down" ? "#ff5d73" : s.state === "penned" ? "rgba(255,255,255,.55)" : "#fff";
        mctx.beginPath();
        mctx.arc(s.x, s.y, 11, 0, Math.PI * 2);
        mctx.fill();
      }
      for (const w of g.wolves) {
        mctx.fillStyle = "#7a1020";
        mctx.beginPath();
        mctx.arc(w.x, w.y, 11, 0, Math.PI * 2);
        mctx.fill();
      }
      g.dogs.forEach((d, i) => {
        const p = i === me ? { x: d.x + off.x, y: d.y + off.y } : d;
        mctx.fillStyle = labels[i].color;
        mctx.strokeStyle = i === me ? "#fff" : "rgba(0,0,0,.6)";
        mctx.lineWidth = i === me ? 7 : 4;
        mctx.beginPath();
        mctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
        mctx.fill();
        mctx.stroke();
      });
      // ce que montre l'écran
      mctx.strokeStyle = "rgba(255,255,255,.85)";
      mctx.lineWidth = 4;
      mctx.strokeRect(cam.x, cam.y, view.w, view.h);
    };

    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (ts - prev) / 1000);
      prev = ts;
      frame++;
      // commandes : envoyées quand elles changent ; aboiement : une fois par appui
      const inp = readInput();
      const key = `${inp.x},${inp.y}`;
      const barkNow = inp.bark;
      input.current.bark = false;
      // ondes d'aboiement et recharge : décomptées ici entre deux états du serveur
      for (const d of g.dogs) d.barkFx = Math.max(0, d.barkFx - dt);
      barkCd = Math.max(0, barkCd - dt);
      if (!g.over && (key !== lastSent || barkNow)) {
        live.send({ t: "in", x: inp.x, y: inp.y, ...(barkNow ? { b: 1 as const } : {}) });
        lastSent = key;
      }
      const alpha = Math.min(1, (ts - snapAt) / SNAP_MS);
      // son chien : position du serveur + avance dans la direction demandée (le serveur la recevra dans ~rtt/2
      // et l'état revient ~rtt/2 plus tard), lissée, et jamais dans un obstacle
      const mine = g.dogs[me];
      let myPos: { x: number; y: number } | null = null;
      if (mine) {
        const lead = Math.min(0.3, live.rtt.current / 1000 + SNAP_MS / 1000);
        const moving = !g.over && mine.stun <= 0;
        const tx = moving ? (inp.x / 8) * TUNING.dogSpeed * lead : 0, ty = moving ? (inp.y / 8) * TUNING.dogSpeed * lead : 0;
        const k = Math.min(1, dt * 12);
        off.x += (tx - off.x) * k;
        off.y += (ty - off.y) * k;
        const base = { x: mine.px + (mine.x - mine.px) * alpha, y: mine.py + (mine.y - mine.py) * alpha };
        myPos = { x: base.x + off.x, y: base.y + off.y };
        keepDogOut(g.world, myPos);
      }
      // caméra centrée sur son chien, sans sortir de la carte
      const c = myPos ?? { x: def.w / 2, y: def.h / 2 };
      const cam = {
        x: Math.max(0, Math.min(def.w - view.w, c.x - view.w / 2)),
        y: Math.max(0, Math.min(def.h - view.h, c.y - view.h / 2)),
      };
      ctx.setTransform(view.s * view.dpr, 0, 0, view.s * view.dpr, -cam.x * view.s * view.dpr, -cam.y * view.s * view.dpr);
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = "#1b3a1b";
      ctx.fillRect(cam.x, cam.y, view.w, view.h);
      drawScene(ctx, g, sprites, def, {
        alpha, frame, dogKind: (i) => start.dogs[i], labels,
        dogAt: (i) => (i === me ? myPos : null),
        penColors: duel ? g.world.pens.map((p) => TEAM_COLORS[p.team]) : undefined,
      });
      if (frame % 2 === 0) drawMini(cam);
      const saved = g.sheep.filter((s) => s.state === "penned").length;
      const lost = g.sheep.filter((s) => s.state === "down" || s.state === "dead").length;
      setHud((h) => {
        const next = {
          saved, lost, total: g.sheep.length,
          time: formatTime(duel ? Math.max(0, DUEL.time * TICK_RATE - g.tick) : g.tick),
          barkCd: Math.ceil(barkCd * 10) / 10, stun: !!mine && mine.stun > 0, wolves: g.wolves.length, score: g.score ? [...g.score] : [0, 0],
        };
        return JSON.stringify(h) === JSON.stringify(next) ? h : next;
      });
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      live.onSnap.current = null;
      live.send({ t: "in", x: 0, y: 0 });
    };
    // une seule partie par lancement
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sprites, start]);

  // joystick flottant (comme en solo)
  const [joy, setJoy] = useState<{ id: number; ox: number; oy: number; dx: number; dy: number } | null>(null);
  const joyDown = (e: React.PointerEvent) => {
    if (joy) return;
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

  const over = live.over;
  useEffect(() => {
    if (over) play([dogEnd(over, duel ? start.teams[me] : null)]);
    // une seule fois par partie
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  if (err) return <div className="error">{err}</div>;
  const myTeam = start.teams[me] ?? 0;
  const host = room.players.find((p) => p.host)?.id === you;
  const offline = room.players.filter((p) => !p.online);
  /** duel : brebis qu'il faut pour gagner (la majorité) */
  const target = Math.floor(hud.total / 2) + 1;

  return (
    <div className="ds-play">
      <div className="ds-hud">
        {duel ? (
          <span className="ds-chip" title={t(`Première équipe à ${target} brebis`, `First team to ${target} sheep`)}>
            <span style={{ color: TEAM_COLORS[0] }}>● {hud.score[0]}</span> – <span style={{ color: TEAM_COLORS[1] }}>{hud.score[1]} ●</span>
            <span className="small muted"> / {target}</span>
          </span>
        ) : (
          <span className="ds-chip" title={t("Brebis rentrées", "Sheep in the pen")}>🐑 {hud.saved}/{hud.total}</span>
        )}
        {hud.lost > 0 && <span className="ds-chip lost" title={t("Brebis perdues", "Sheep lost")}>💀 {hud.lost}</span>}
        {hud.wolves > 0 && <span className="ds-chip lost">🐺 {t("Loup !", "Wolf!")}</span>}
        <span className="ds-chip time" title={duel ? t("Temps restant", "Time left") : undefined}>⏱ {hud.time}</span>
        {live.status !== "open" && <span className="ds-chip lost pulse">📡 {t("Reconnexion…", "Reconnecting…")}</span>}
        {offline.length > 0 && <span className="ds-chip lost">🔌 {offline.map((p) => p.name.split(" ")[0]).join(", ")}</span>}
        <SoundButton />
        <button className="btn ghost small" onClick={onQuit}>{t("Quitter", "Quit")}</button>
      </div>
      <div className="ds-stage ds-live-stage" ref={wrap}>
        <canvas ref={canvas} className="ds-canvas ds-live-canvas" />
        <canvas ref={mini} className="ds-minimap" />
        {!sprites && (
          <div className="ds-overlay">
            <span className="pulse">{t("Chargement…", "Loading…")}</span>
          </div>
        )}
        {over && (
          <div className="ds-overlay ds-live-over">
            <div className="card stack center">
              {duel ? (
                <>
                  <h2>
                    {over.winner === null || over.winner === undefined
                      ? t("Égalité !", "It's a draw!")
                      : over.winner === myTeam
                        ? t("🏆 Victoire de ton équipe !", "🏆 Your team wins!")
                        : t("Défaite…", "Defeat…")}
                  </h2>
                  <p>
                    <b style={{ color: TEAM_COLORS[0] }}>{t("Rouges", "Red")} {over.scores?.[0] ?? 0}</b> – <b style={{ color: TEAM_COLORS[1] }}>{over.scores?.[1] ?? 0} {t("Bleus", "Blue")}</b>
                  </p>
                </>
              ) : (
                <>
                  <h2>{over.saved === over.total ? t("🎉 Toutes les brebis sont rentrées !", "🎉 All the sheep are in!") : t("Partie terminée", "Game over")}</h2>
                  <p>
                    🐑 {over.saved}/{over.total} · ⏱ {formatTime(over.tick)}
                    {over.lost > 0 && <> · 💀 {over.lost}</>}
                  </p>
                </>
              )}
              <div className="row" style={{ justifyContent: "center" }}>
                {host ? (
                  <button className="btn" onClick={() => live.send({ t: "again" })}>{t("Retour à la salle", "Back to the room")}</button>
                ) : (
                  <span className="small muted">{t("L'hôte peut relancer une partie.", "The host can start another game.")}</span>
                )}
                <button className="btn ghost" onClick={onQuit}>{t("Quitter la salle", "Leave the room")}</button>
              </div>
            </div>
          </div>
        )}
      </div>
      {touch ? (
        !over && <>
          <div className="ds-touchzone" onPointerDown={joyDown} onPointerMove={joyMove} onPointerUp={joyEnd} onPointerCancel={joyEnd} />
          {joy && (
            <div className="ds-joy" style={{ left: joy.ox - JOY_R, top: joy.oy - JOY_R, width: JOY_R * 2, height: JOY_R * 2 }}>
              <div className="ds-knob" style={{ transform: `translate(${joy.dx}px, ${joy.dy}px)` }} />
            </div>
          )}
          <button
            className={`ds-bark ${hand === "left" ? "left" : ""}`}
            disabled={hud.stun}
            onPointerDown={() => (input.current.bark = true)}
            style={{ "--cd": hud.barkCd / TUNING.barkCooldown } as React.CSSProperties}
          >
            🐕 {t("Ouaf !", "Woof!")}
          </button>
          {portrait && (
            <div className="ds-rotate">
              <span className="ds-rotate-icon">📱</span>
              <b>{t("Tourne ton téléphone", "Turn your phone sideways")}</b>
              <span className="small muted">{t("Dog Shepherd se joue en mode paysage. Ton chien t'attend !", "Dog Shepherd is played in landscape mode. Your dog is waiting!")}</span>
            </div>
          )}
        </>
      ) : (
        <p className="small muted center ds-keys">
          {t("Flèches ou ZQSD : déplacer ton chien · Espace : aboyer", "Arrow keys or WASD: move your dog · Space: bark")}
          {hud.barkCd > 0 && <span> · 🐕 {t("aboiement dans", "bark in")} {hud.barkCd.toFixed(1)} s</span>}
        </p>
      )}
    </div>
  );
}
