"use client";
/** Une descente : l'écran 3D, le doigt (ou les flèches) pour pencher le nageur, la jauge d'équilibre et la pause. */
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import { listen, play } from "@/lib/sound/engine";
import { EDGE, mapOf, newGame, step, WET, type MapId } from "@/lib/toboggan/game";
import { SoundButton } from "@/components/Sound";
import { createView } from "./view";

export type Result = { dist: number; coins: number };
const LEFT = ["ArrowLeft", "KeyA"], RIGHT = ["ArrowRight", "KeyD"];

/** `hint` : première descente, on montre comment pencher. */
export default function Play({ map, seed, skin, hint, onEnd, onRestart, onQuit }: { map: MapId; seed: number; skin: string; hint: boolean; onEnd: (r: Result) => void; onRestart: () => void; onQuit: () => void }) {
  const { t } = useLang();
  const canvas = useRef<HTMLCanvasElement>(null), coins = useRef<HTMLSpanElement>(null), meters = useRef<HTMLSpanElement>(null), dot = useRef<HTMLElement>(null), pool = useRef<HTMLElement>(null), pace = useRef<HTMLSpanElement>(null), pop = useRef<HTMLDivElement>(null), help = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false), [broken, setBroken] = useState(false), stop = useRef(false), end = useRef(onEnd);
  end.current = onEnd;
  stop.current = paused;

  useEffect(() => {
    const el = canvas.current!, g = newGame(mapOf(map)!, seed);
    listen();
    let view: ReturnType<typeof createView>;
    try { view = createView(el, map, skin); } catch { setBroken(true); return; }
    let want = 0, touch = false, raf = 0, last = performance.now(), rest = 0, done = false, shown = -1, far = -1, kmh = -1, parched = 0;
    const keys = new Set<string>();
    // le doigt n'importe où : la moitié gauche penche à gauche, la droite à droite, d'autant plus qu'on est loin du milieu
    const aim = (e: PointerEvent) => { const w = el.clientWidth, reach = Math.min(w * 0.42, 260); want = Math.max(-1, Math.min(1, (e.clientX - el.getBoundingClientRect().left - w / 2) / reach)); };
    const down = (e: PointerEvent) => { touch = true; try { el.setPointerCapture(e.pointerId); } catch {} aim(e); };
    const move = (e: PointerEvent) => { if (touch || e.pointerType === "mouse") aim(e); };
    const up = (e: PointerEvent) => { touch = false; if (e.pointerType !== "mouse") want = 0; };
    const key = (e: KeyboardEvent) => {
      if (e.code === "Escape" || e.code === "KeyP") { if (e.type === "keydown" && !e.repeat) setPaused((p) => !p); return; }
      if (![...LEFT, ...RIGHT].includes(e.code)) return;
      e.preventDefault();
      if (e.type === "keydown") keys.add(e.code); else { keys.delete(e.code); if (!keys.size) want = 0; }
    };
    const hide = () => { if (document.hidden) { keys.clear(); setPaused(true); } };
    const resize = () => view.resize();
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    window.addEventListener("keydown", key); window.addEventListener("keyup", key); window.addEventListener("resize", resize); document.addEventListener("visibilitychange", hide);
    const flash = (text: string, bad = false) => { const p = pop.current; if (!p) return; p.textContent = text; p.className = `tb-pop${bad ? " bad" : ""}`; void p.offsetWidth; p.classList.add("on"); };
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (stop.current || done) return;
      const events: typeof g.events = [];
      if (keys.size) { const dir = (RIGHT.some((k) => keys.has(k)) ? 1 : 0) - (LEFT.some((k) => keys.has(k)) ? 1 : 0); want += (dir * 0.8 - want) * Math.min(1, dt * 7); }
      for (rest += dt; rest >= 1 / 60; rest -= 1 / 60) { step(g, want, 1 / 60); events.push(...g.events); }
      g.events = events;
      for (const e of events) {
        if (e.k === "coin") play(["buy"], 60);
        else if (e.k === "line") { play(["good"]); flash(t("Série ! +1", "Streak! +1")); }
        else if (e.k === "hit") { play(["thud", "splash"]); flash(t("Aïe !", "Ouch!"), true); navigator.vibrate?.(60); }
        else if (e.k === "fall") play(["fall", ["splash", 0.9]]);
      }
      view.draw(g, dt);
      if (g.coins !== shown && coins.current) coins.current.textContent = String((shown = g.coins));
      if (Math.floor(g.s) !== far && meters.current) meters.current.textContent = `${(far = Math.floor(g.s))} m`;
      if (Math.round(g.v * 3.6) !== kmh && pace.current) pace.current.textContent = `${(kmh = Math.round(g.v * 3.6))} km/h`;
      if (pool.current) pool.current.style.left = `${50 + ((g.track.flow(g.s) - WET) / EDGE) * 50}%`;
      // hors de l'eau depuis un moment : on prévient, sans répéter à chaque instant
      parched = g.dry && !g.over ? parched + dt : Math.min(0, parched);
      if (parched > 0.45) { parched = -3; flash(t("Reviens dans l'eau !", "Back in the water!"), true); }
      if (dot.current) dot.current.style.left = `${50 + (Math.max(-EDGE, Math.min(EDGE, g.a)) / EDGE) * 50}%`;
      if (help.current && g.time > 5) help.current.classList.add("off");
      if (view.fallen() > 1.15) { done = true; end.current({ dist: g.s, coins: g.coins }); }
    }
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf); view.dispose();
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", key); window.removeEventListener("keyup", key); window.removeEventListener("resize", resize); document.removeEventListener("visibilitychange", hide);
    };
    // une nouvelle descente est un nouveau composant (key) : rien d'autre à suivre
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (broken) return <div className="tb-center"><p className="tb-panel">{t("Ce navigateur ne sait pas afficher la 3D. Essaie avec un autre navigateur ou un autre appareil.", "This browser cannot show 3D. Try another browser or device.")}</p><button className="tb-btn blue" onClick={onQuit}>{t("Accueil", "Home")}</button></div>;
  return (
    <div className="tb-play">
      <canvas ref={canvas} className="tb-canvas" />
      <div className="tb-hud">
        <div className="tb-chip"><i className="tb-coin" /><span ref={coins}>0</span></div>
        <div className="tb-chip"><span ref={meters}>0 m</span><small ref={pace} /></div>
        <button className="tb-round" aria-label={t("Pause", "Pause")} onClick={() => setPaused(true)}><b className="tb-bars" /></button>
      </div>
      <div ref={pop} className="tb-pop" aria-live="polite" />
      {hint && <div ref={help} className="tb-help"><img src="/toboggan/doigt.svg" alt="" /><span>{t("Glisse ton doigt pour pencher ton nageur", "Slide your finger to lean your swimmer")}<small>{t("Ordinateur : souris ou flèches", "Computer: mouse or arrow keys")}</small></span></div>}
      <div className="tb-gauge" aria-hidden="true"><u ref={pool} style={{ width: `${(WET / EDGE) * 100}%` }} /><i ref={dot} /></div>
      {paused && <div className="tb-veil"><div className="tb-panel">
        <h2 className="tb-title">{t("Pause", "Pause")}</h2>
        <button className="tb-btn green" autoFocus onClick={() => setPaused(false)}>{t("Reprendre", "Resume")}</button>
        <button className="tb-btn blue" onClick={onRestart}>{t("Recommencer", "Restart")}</button>
        <button className="tb-btn red" onClick={onQuit}>{t("Quitter", "Quit")}</button>
        <SoundButton className="tb-btn white" label />
        <small>{t("Si tu recommences ou si tu quittes, les pièces de cette descente sont perdues.", "If you restart or quit, the coins from this ride are lost.")}</small>
      </div></div>}
    </div>
  );
}
