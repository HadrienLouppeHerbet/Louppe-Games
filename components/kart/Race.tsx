"use client";
/** Course des engins de ferme : une course, contre les robots ou à plusieurs (commandes, compteur, mini-carte, arrivée). */
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import { api } from "@/lib/client";
import { encode, formatCs, MAX_STEPS, ME, newRace, RULES, type Level, type Log } from "@/lib/kart/race";
import type { Finish } from "@/lib/kart/records";
import type { Saved } from "@/lib/kart/live/protocol";
import { botInput, DT, ranking, step, type Input, type ItemId, type VehicleId } from "@/lib/kart/sim";
import { NetRace } from "@/lib/kart/live/client";
import type { KartLive } from "@/lib/kart/live/useKartLive";
import type { TrackDef } from "@/lib/kart/track";
import { SoundButton } from "@/components/Sound";
import { createMotor, listen, play } from "@/lib/sound/engine";
import { kartCues, kartMark } from "@/lib/sound/live";
import { COLORS, createView, type Quality } from "./view";

export const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;
export const ITEMS: Record<ItemId, { name: [string, string] }> = { turbo: { name: ["Turbo", "Boost"] }, mud: { name: ["Boue", "Mud"] }, bale: { name: ["Botte de foin", "Hay bale"] }, shield: { name: ["Bouclier", "Shield"] } };
const css = (c: number) => "#" + c.toString(16).padStart(6, "0");
/** qualité de l'image choisie sur cet appareil */
const QUALITY = "kart:qualite";
const stored = (): Quality => { try { const q = localStorage.getItem(QUALITY); return q === "low" || q === "hd" ? q : "auto"; } catch { return "auto"; } };
type Hud = { wait: boolean; count: number | null; lap: number; rank: number; time: number; speed: number; wrong: boolean; tip: string; item: ItemId | null; done: { id: number; name: string; time: number | null; me: boolean }[] | null };

/** `live` : course à plusieurs ; le serveur la calcule, on ne peut ni la mettre en pause ni la recommencer. */
export default function Race({ car, level, circuit, onQuit, live }: { car: VehicleId; circuit: TrackDef; level: Level; onQuit: () => void; live?: KartLive }) {
  const { t, lang } = useLang();
  const canvas = useRef<HTMLCanvasElement>(null), map = useRef<HTMLCanvasElement>(null), needle = useRef<HTMLElement>(null);
  const keys = useRef({ left: false, right: false, up: false, down: false, drift: false, use: false }), touch = useRef(false), paused = useRef(false);
  const [round, setRound] = useState(0), [pause, setPause] = useState(false), [failed, setFailed] = useState(false), [coarse, setCoarse] = useState(false);
  const [hud, setHud] = useState<Hud>({ wait: !!live, count: live ? null : 3, lap: 1, rank: 6, time: 0, speed: 0, wrong: false, tip: "", item: null, done: null });
  /** course annoncée au serveur : sa graine ; `runId` vide : pas connecté ou hors ligne, on joue quand même, sans record */
  const [run, setRun] = useState<{ runId: string; seed: number } | null>(null), [saved, setSaved] = useState<(Finish & { registered: boolean }) | string | null>(null);
  paused.current = pause && !live;
  const [quality, setQuality] = useState<Quality>(stored), shown3d = useRef<ReturnType<typeof createView> | null>(null);
  const choose = (q: Quality) => { setQuality(q); try { localStorage.setItem(QUALITY, q); } catch { /* navigation privée */ } shown3d.current?.quality(q); };
  const picker = <div className="kt-quality"><b id="kt-q">{t("Qualité de l'image", "Picture quality")}</b><div role="group" aria-labelledby="kt-q">{([["low", t("Légère", "Light")], ["auto", "Auto"], ["hd", "HD"]] as [Quality, string][]).map(([q, name]) => <button key={q} aria-pressed={quality === q} onClick={() => choose(q)}>{name}</button>)}</div>
    <small>{quality === "low" ? t("Sans ombres ni reflets : pour un appareil lent.", "No shadows or reflections: for a slow device.") : quality === "hd" ? t("Tout au maximum : pour un ordinateur puissant.", "Everything at maximum: for a powerful computer.") : t("S'adapte toute seule à ton appareil.", "Adapts to your device by itself.")}</small></div>;

  useEffect(() => {
    if (live) return;
    let on = true;
    setRun(null); setSaved(null);
    const alone = () => ({ runId: "", seed: Math.floor(Math.random() * 2 ** 31) });
    Promise.race([api<{ runId: string; seed: number }>("/api/kart/start", { body: { circuit: circuit.id, car, level, rules: RULES } }), new Promise<never>((_, no) => setTimeout(() => no(new Error("")), 5000))])
      .then((r) => on && setRun(r), (e: Error) => { if (on) { setRun(alone()); setSaved(e.message || t("Serveur injoignable : ton temps ne sera pas enregistré.", "Server unreachable: your time won't be saved.")); } });
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, car, level, circuit]);
  useEffect(() => { for (const k in ITEMS) new Image().src = `/kart/${k}.webp`; }, []);

  useEffect(() => { const c = window.matchMedia("(pointer: coarse)").matches; setCoarse(c); touch.current = c; }, []);

  useEffect(() => {
    const names: Record<string, keyof typeof keys.current> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", KeyA: "left", KeyD: "right", KeyW: "up", KeyS: "down", Enter: "use", NumpadEnter: "use", KeyE: "use", Space: "drift", ShiftLeft: "drift", ShiftRight: "drift" };
    const press = (on: boolean) => (e: KeyboardEvent) => {
      if (on && e.code === "Escape") return setPause((p) => !p);
      const k = names[e.code]; // par la place de la touche : ZQSD marche aussi sur un clavier français
      if (!k || (on && (e.target as HTMLElement)?.closest?.("button") && (e.code === "Space" || k === "use"))) return;
      keys.current[k] = on; e.preventDefault();
    };
    const down = press(true), up = press(false), blur = () => { keys.current = { left: false, right: false, up: false, down: false, drift: false, use: false }; };
    const hide = () => { if (document.hidden && !live) setPause(true); };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", blur); document.addEventListener("visibilitychange", hide);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); document.removeEventListener("visibilitychange", hide); };
  }, []);

  const begin = live?.start;
  useEffect(() => {
    if (live ? !begin : !run) return;
    const net = begin ? new NetRace(begin, begin.riders.findIndex((r) => r.id === live!.you!.id), (n, c) => live!.send({ t: "in", n, c })) : null, mine = net?.me ?? ME;
    const race = net?.race ?? newRace({ circuit: circuit.id, car, level, seed: run!.seed }, t("Toi", "You")), track = race.track, me = race.karts[mine];
    // commandes notées à chaque changement : le serveur rejoue la course pour vérifier le temps
    const log: Log = [];
    let steps = 0, code = 4, sent = false;
    let view: ReturnType<typeof createView>;
    try { view = createView(canvas.current!, race, mine, net ? { tags: begin!.riders.map((r) => (r.id ? r.name : null)), drift: net.drift } : undefined, stored()); shown3d.current = view; } catch { setFailed(true); return; }
    if (process.env.NODE_ENV !== "production") (window as unknown as { __kart: unknown }).__kart = { race, net, keys: keys.current, view, bot: () => botInput(race, me) };
    const xs = track.samples.map((s) => s.x), zs = track.samples.map((s) => s.z), x0 = Math.min(...xs), z0 = Math.min(...zs), size = Math.max(Math.max(...xs) - x0, Math.max(...zs) - z0) + 30;
    if (net) { live!.onSnap.current = (b) => net.snap(b); live!.send({ t: "ready" }); }
    let raf = 0, last = 0, rest = 0, shown = 0, wrong = 0, heard = kartMark(race.time, me);
    listen();
    const motor = createMotor();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
      if (!paused.current) {
        const k = keys.current, off = net && document.hidden, input: Input = { gas: off ? 0 : k.down ? -1 : k.up || touch.current ? 1 : 0, steer: (k.right ? 1 : 0) - (k.left ? 1 : 0), drift: k.drift, use: k.use };
        const c = encode(input);
        if (net) net.frame(dt, c);
        else for (rest += dt; rest >= DT; rest -= DT) {
          if (c !== code && me.finish === null) { log.push([steps, c]); code = c; }
          step(race, { [ME]: input }); steps++;
        }
        if (run && me.finish !== null && !sent) {
          sent = true;
          if (run.runId && steps < MAX_STEPS) api<Finish & { registered: boolean }>("/api/kart/finish", { body: { runId: run.runId, log } }).then(setSaved, (e: Error) => setSaved(e.message));
        }
      }
      view.draw(now);
      const mark = kartMark(race.time, me);
      if (!net || net.now) play(kartCues(heard, mark, ranking(race).indexOf(me) + 1), 350);
      heard = mark;
      motor.set(me.speed / 35, !!me.drift && me.y === 0, !paused.current && me.finish === null && (!net || net.now > 0));
      if (needle.current) needle.current.style.width = `${Math.min(100, (Math.abs(me.speed) / 35) * 100)}%`;
      if (now - shown < 90) return;
      shown = now;
      const s = track.samples[me.at], back = Math.cos(me.course - s.heading) < -0.3 && me.speed > 4;
      wrong = back ? wrong + 1 : 0;
      const order = ranking(race);
      setHud({
        wait: !!net && !net.now, count: net && !net.now ? null : race.time < 0 ? Math.ceil(-race.time) : race.time < 1 ? 0 : null, lap: Math.min(track.laps, Math.max(1, me.lap + 1)), rank: order.indexOf(me) + 1, time: Math.max(0, me.finish ?? race.time), speed: Math.round(Math.abs(me.speed) * 3.6),
        tip: race.time < 0 ? touch.current ? t("Touche « Dérape » juste avant « Partez ! » : départ canon", "Tap \"Drift\" just before \"Go!\": rocket start") : t("Appuie juste avant « Partez ! » pour un départ canon", "Press just before \"Go!\" for a rocket start") : me.trick ? t("Figure !", "Trick!") : me.y > 0.3 ? t("Dérapage = figure !", "Drift button = trick!") : me.spin > 0 ? t("Aïe, une botte de foin !", "Ouch, a hay bale!") : me.mud ? t("Ça freine !", "Slowing down!") : me.draft > 0.7 ? t("💨 Aspiration", "💨 Slipstream") : "", wrong: wrong > 6, item: me.item,
        done: me.finish === null ? null : order.map((k) => ({ id: k.id, name: k.name, time: k.finish, me: k === me })),
      });
      const c = map.current?.getContext("2d");
      if (!c) return;
      const W = map.current!.width, px = (x: number) => W - ((x - x0 + 15) / size) * W, pz = (z: number) => W - ((z - z0 + 15) / size) * W;
      c.clearRect(0, 0, W, W); c.lineJoin = "round";
      for (const [w, color] of [[13, "#0009"], [8, "#fff"]] as const) { c.beginPath(); track.samples.forEach((p, i) => c[i ? "lineTo" : "moveTo"](px(p.x), pz(p.z))); c.closePath(); c.lineWidth = w; c.strokeStyle = color; c.stroke(); }
      // ligne de départ et d'arrivée : un petit damier en travers de la piste
      const s0 = track.samples[0]; c.save(); c.translate(px(s0.x), pz(s0.z)); c.rotate(-s0.heading); c.fillStyle = "#111"; c.fillRect(-20, -8, 40, 16); c.fillStyle = "#fff"; for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) c.fillRect(-18 + i * 6, -6 + j * 6, 6, 6); c.restore();
      for (const k of race.karts) { c.beginPath(); c.arc(px(k.x), pz(k.z), k === me ? 11 : 7, 0, 7); c.fillStyle = css(COLORS[k.id]); c.fill(); c.lineWidth = 3; c.strokeStyle = k === me ? "#111" : "#fff"; c.stroke(); }
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); motor.stop(); if (live) live.onSnap.current = null; shown3d.current = null; view.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, begin]);

  const hold = (k: keyof typeof keys.current, finger = true) => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); if (finger || e.pointerType === "touch") touch.current = true; keys.current[k] = true; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); },
    onPointerUp: () => { keys.current[k] = false; }, onPointerCancel: () => { keys.current[k] = false; }, onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  // course arrêtée avant mon arrivée : on montre quand même le résultat
  const place = live?.result ? live.result.findIndex((r) => begin?.riders[r.kart].id === live.you!.id) + 1 : hud.rank;
  /** mon temps : réponse du site (seul) ou du serveur en direct (à plusieurs) */
  const kept: Saved | string | null = saved ?? live?.saved ?? null;
  const done = hud.done ?? (live?.result ? [] : null);
  const again = () => { setPause(false); setHud((h) => ({ ...h, done: null, item: null, count: 3 })); setRound((r) => r + 1); };
  const nth = lang === "en" ? ["st", "nd", "rd"][place - 1] ?? "th" : place === 1 ? "er" : "e";

  return (
    <div className="kt-game">
      <canvas key={"c" + round} ref={canvas} className="kt-canvas" />
      {!live && !run && <div className="kt-game kt-load">🚜</div>}
      {hud.wait && <div className="kt-wait">🚜 {t("On attend que tout le monde soit prêt…", "Waiting for everyone to be ready…")}</div>}
      {live && live.status !== "open" && <div className="kt-wrong">📶 {t("Connexion perdue, on réessaie…", "Connection lost, retrying…")}</div>}
      {failed && <div className="kt-panel"><h2>{t("La 3D ne marche pas sur cet appareil.", "3D doesn't work on this device.")}</h2><button className="btn" onClick={onQuit}>{t("Retour", "Back")}</button></div>}
      <div className="kt-rank"><b>{place}<sup>{nth}</sup></b><span>/ {begin?.riders.length ?? 6}</span></div>
      <div className="kt-info"><b>{t("Tour", "Lap")} {hud.lap}/{circuit.laps}</b><span>{clock(hud.time)}</span></div>
      <canvas ref={map} className="kt-map" width={220} height={220} />
      <div className="kt-speed"><b>{hud.speed}</b> km/h<i><em ref={needle} /></i></div>
      <SoundButton className="kt-pause kt-sound" />
      <button className="kt-pause" aria-label="Pause" onClick={(e) => { e.currentTarget.blur(); setPause(true); }}>⏸</button>
      {!done && <button key={"i" + hud.item} className={"kt-item" + (hud.item ? " on" : "")} aria-label={hud.item ? ITEMS[hud.item].name[lang === "en" ? 1 : 0] : t("Pas de bonus", "No item")} {...hold("use", false)}>
        {hud.item && <img src={`/kart/${hud.item}.webp`} alt="" draggable={false} />}{hud.item && <small>{ITEMS[hud.item].name[lang === "en" ? 1 : 0]}{!coarse && <kbd>{t("Entrée", "Enter")}</kbd>}</small>}</button>}
      {hud.count !== null && <div key={"n" + hud.count} className="kt-count">{hud.count || t("Partez !", "Go!")}</div>}
      {hud.tip && !hud.wrong && !done && <div className="kt-tip">{hud.tip}</div>}
      {hud.wrong && !done && <div className="kt-wrong">↩ {t("Demi-tour !", "Wrong way!")}</div>}
      {coarse && !done && <div className="kt-touch">
        <div><button aria-label={t("Gauche", "Left")} {...hold("left")}>◀</button><button aria-label={t("Droite", "Right")} {...hold("right")}>▶</button></div>
        <div><button className="small" {...hold("down")}>{t("Frein", "Brake")}</button><button className="drift" {...hold("drift")}>{t("Dérape", "Drift")}</button></div>
      </div>}
      {pause && live && !done && <div className="kt-panel"><h2>{t("La course continue !", "The race goes on!")}</h2>
        <button className="btn" onClick={() => setPause(false)}>▶ {t("Reprendre", "Back to the race")}</button>{picker}<SoundButton className="btn ghost" label /><button className="btn ghost" onClick={onQuit}>{t("Abandonner et quitter", "Give up and leave")}</button></div>}
      {pause && !live && !done && <div className="kt-panel"><h2>Pause</h2>
        <button className="btn" onClick={() => setPause(false)}>▶ {t("Continuer", "Resume")}</button>{picker}<SoundButton className="btn ghost" label /><button className="btn ghost" onClick={again}>{t("Recommencer", "Restart")}</button><button className="btn ghost" onClick={onQuit}>{t("Menu", "Menu")}</button></div>}
      {done && <div className="kt-panel"><h2>{place === 1 ? t("🏆 Victoire !", "🏆 You win!") : t(`Arrivée : ${place}${nth}`, `Finished ${place}${nth}`)}</h2>
        <ol>{(live?.result?.map((r) => ({ id: r.kart, name: r.name, time: r.time === null ? null : r.time / 100, me: begin?.riders[r.kart].id === live.you!.id })) ?? done).map((d) => <li key={d.id} className={d.me ? "me" : ""}><span>{d.name}</span><span>{d.time === null ? "…" : clock(d.time)}</span></li>)}</ol>
        {typeof kept === "string" ? <p className="kt-saved small">{kept}</p> : kept && (kept.helped
          ? <p className="kt-saved small">{t("Un robot a conduit un moment à ta place : ce temps ne compte pas pour ton record.", "A robot drove for you for a while: this time doesn't count for your record.")}</p>
          : kept.registered
          ? <p className="kt-saved">{kept.record ? <b>🏅 {t("Nouveau record perso !", "New personal best!")}</b> : <>{t("Ton record", "Your best")} : <b>{formatCs(kept.best!)}</b></>}{kept.rank && <> · {t(`${kept.rank}${kept.rank === 1 ? "er" : "e"} du circuit`, `#${kept.rank} on this track`)}</>}{kept.points > 0 && <> · <b>{kept.points} pts</b></>}</p>
          : <p className="kt-saved small">{t("Connecte-toi avec ton compte élève pour garder ton temps.", "Log in with your student account to keep your time.")}</p>)}
        {live && !live.result && <p className="kt-saved small">{t("On attend les autres joueurs…", "Waiting for the other players…")}</p>}
        {live?.result && (live.room?.players.find((p) => p.id === live.you!.id)?.host ? <button className="btn" onClick={() => live.send({ t: "again" })}>▶ {t("Retour à la salle", "Back to the room")}</button> : <p className="kt-saved small">{t("L'hôte ramène tout le monde à la salle…", "The host takes everyone back to the room…")}</p>)}
        {!live && <button className="btn" onClick={again}>▶ {t("Rejouer", "Play again")}</button>}<button className="btn ghost" onClick={onQuit}>{t("Menu", "Menu")}</button></div>}
    </div>
  );
}
