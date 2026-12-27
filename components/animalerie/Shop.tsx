"use client";
/** La rue des animaux : une partie (commandes, argent, améliorations, sauvegarde automatique). */
import { useEffect, useRef, useState } from "react";
import type { Session } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { awayGain, buyUp, fromSave, liftFloors, missing, myPlaces, newGame, placeAt, progress, short, SITES, stars, step, takeLift, toSave, UP_MAX, upCost, upHere, UPS, type Game, type Place, type Save, type Up } from "@/lib/animalerie/game";
import { SoundButton } from "@/components/Sound";
import { listen, play } from "@/lib/sound/engine";
import { shopCues } from "@/lib/sound/live";
import { writeSave } from "./store";
import { createView, YAW, type Quality } from "./view";

type Hud = { money: number; tip: string; up: Record<Up, number>; progress: number; staff: boolean; places: { p: Place; coins: number; here: boolean; goto: boolean; stars: number; clean: number; quick: number; lacks: string[] }[]; lift: number[]; floor: number };
const DT = 1 / 60;
/** Le réglage de qualité est gardé dans cet appareil. */
const QUALITY = "animalerie:qualite";
const savedQuality = (): Quality => { try { const q = localStorage.getItem(QUALITY); return q === "low" || q === "hd" ? q : "auto"; } catch { return "auto"; } };

export default function Shop({ save, start, slot, session, onQuit }: { save: Save | null; /** lieu de départ d'une nouvelle partie */ start: Place; slot: number; session: Session | null; onQuit: () => void }) {
  const { t, lang } = useLang(), en = lang === "en", L = en ? 1 : 0;
  const canvas = useRef<HTMLCanvasElement>(null), knob = useRef<HTMLDivElement>(null), game = useRef<Game | null>(null);
  const keys = useRef<Record<string, boolean>>({}), stick = useRef<{ id: number; x: number; y: number; dx: number; dy: number } | null>(null), paused = useRef(false), quit = useRef<() => Promise<unknown>>(async () => {}), zoom = useRef<(k: number) => void>(() => {}), tune = useRef<(q: Quality) => void>(() => {});
  const [hud, setHud] = useState<Hud | null>(null), [panel, setPanel] = useState<"ups" | "pause" | Place | null>(null), [failed, setFailed] = useState(false), [safe, setSafe] = useState(true), [away, setAway] = useState(0), [quality, setQuality] = useState<Quality>(savedQuality);
  paused.current = panel !== null || away > 0;

  useEffect(() => {
    const names: Record<string, string> = { ArrowLeft: "l", ArrowRight: "r", ArrowUp: "u", ArrowDown: "d", KeyA: "l", KeyD: "r", KeyW: "u", KeyS: "d" };
    const press = (on: boolean) => (e: KeyboardEvent) => {
      if (on && e.code === "Escape") return setPanel((p) => (p ? null : "pause"));
      const floor = /^(?:Digit|Numpad)([0-2])$/.exec(e.code);
      if (on && floor && game.current && !paused.current) takeLift(game.current, Number(floor[1]));
      const k = names[e.code]; // par la place de la touche : ZQSD marche aussi sur un clavier français
      if (k) { keys.current[k] = on; e.preventDefault(); }
    };
    const down = press(true), up = press(false), blur = () => { keys.current = {}; stick.current = null; };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, []);

  useEffect(() => {
    const g = save ? fromSave(save) : newGame(undefined, start), gain = save ? awayGain(save) : 0;
    game.current = g; g.money += gain; setAway(gain);
    let view: ReturnType<typeof createView>;
    try { view = createView(canvas.current!, g, lang, savedQuality()); } catch { setFailed(true); return; }
    if (process.env.NODE_ENV !== "production") (window as unknown as { __shop: unknown }).__shop = { g, view };
    zoom.current = view.zoom; tune.current = view.quality;
    let raf = 0, last = 0, rest = 0, shown = 0, kept = performance.now(), sent = kept, built = g.built.length, over = false;
    const store = async (server: boolean) => { kept = performance.now(); if (server) sent = kept; const ok = await writeSave(session, slot, toSave(g), server); if (!over) setSafe(ok); };
    quit.current = () => store(true);
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
      if (!paused.current) {
        const k = keys.current, s = stick.current, sx = s ? s.dx : (k.r ? 1 : 0) - (k.l ? 1 : 0), sz = s ? s.dy : (k.d ? 1 : 0) - (k.u ? 1 : 0);
        const move = { x: sx * Math.cos(YAW) + sz * Math.sin(YAW), z: -sx * Math.sin(YAW) + sz * Math.cos(YAW) };
        for (rest += dt; rest >= DT; rest -= DT) step(g, DT, move);
      }
      play(shopCues(g.events), 90); // avant l'affichage, qui vide la liste
      view.draw(now);
      if (now - shown > 100) {
        shown = now; const h = view.help();
        setHud({ money: Math.floor(g.money), tip: h ? h.text[L] : "", up: { ...g.up }, progress: progress(g.built), staff: g.built.some((id) => /\.(soigneur|menage)/.test(id)), lift: liftFloors(g), floor: g.me.f, places: myPlaces(g).map((p) => ({ p, coins: Math.floor(g.shops[p]!.coins), here: placeAt(g, g.me.x, g.me.z) === p, goto: g.goto === p, stars: stars(g.shops[p]!), clean: g.shops[p]!.clean, quick: g.shops[p]!.quick, lacks: missing(g, p).map((x) => x.name[L] + (x.f ? t(` (étage ${x.f})`, ` (floor ${x.f})`) : "")) })) });
      }
      // dans ce navigateur toutes les 5 s ; sur le serveur toutes les 30 s et à chaque nouveauté
      if (g.built.length !== built) { built = g.built.length; store(true); } else if (now - sent > 30000) store(true); else if (now - kept > 5000) store(false);
    };
    listen();
    store(true);
    raf = requestAnimationFrame(frame);
    const hide = () => { if (document.hidden) { store(true); setPanel((p) => p ?? "pause"); } }, leave = () => { store(true); };
    document.addEventListener("visibilitychange", hide); window.addEventListener("pagehide", leave);
    return () => { over = true; cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", hide); window.removeEventListener("pagehide", leave); view.dispose(); };
    // une partie par affichage : la page change la clé pour en ouvrir une autre
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const drag = {
    onPointerDown: (e: React.PointerEvent) => { if (stick.current) return; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); stick.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; const k = knob.current!; k.style.display = "block"; k.style.left = `${e.clientX}px`; k.style.top = `${e.clientY}px`; (k.firstChild as HTMLElement).style.transform = ""; },
    onPointerMove: (e: React.PointerEvent) => { const s = stick.current; if (!s || s.id !== e.pointerId) return; const x = e.clientX - s.x, y = e.clientY - s.y, l = Math.hypot(x, y), k = Math.min(1, l / 48) / (l || 1); s.dx = l < 8 ? 0 : x * k; s.dy = l < 8 ? 0 : y * k; (knob.current!.firstChild as HTMLElement).style.transform = `translate(${s.dx * 40}px, ${s.dy * 40}px)`; },
    onPointerUp: (e: React.PointerEvent) => { if (stick.current?.id === e.pointerId) { stick.current = null; knob.current!.style.display = "none"; } },
    onPointerCancel: () => { stick.current = null; knob.current!.style.display = "none"; }, onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onWheel: (e: React.WheelEvent) => zoom.current(e.deltaY > 0 ? 1.08 : 0.93),
  };
  const leave = async () => { await quit.current(); onQuit(); };
  const buy = (u: Up) => { const g = game.current!; if (buyUp(g, u)) setHud((h) => h && { ...h, money: Math.floor(g.money), up: { ...g.up } }); };
  const choose = (q: Quality) => { setQuality(q); tune.current(q); try { localStorage.setItem(QUALITY, q); } catch {} };
  const inside = hud?.places.find((x) => x.here)?.p, ups = (Object.keys(UPS) as Up[]).filter((u) => (u !== "staff" || hud?.staff) && (!UPS[u].place || UPS[u].place === inside) && !!game.current && upHere(game.current, u)), can = !!hud && ups.some((u) => hud.up[u] < UP_MAX && hud.money >= upCost(u, hud.up[u]));

  const spot = hud?.places.find((x) => x.p === panel);

  return (
    <div className="an-game">
      <canvas ref={canvas} className="an-canvas" {...drag} />
      <div ref={knob} className="an-stick"><i /></div>
      {!hud && !failed && <div className="an-load">🐾</div>}
      {failed && <div className="an-panel"><h2>{t("La 3D ne marche pas sur cet appareil.", "3D doesn't work on this device.")}</h2><button className="btn" onClick={onQuit}>{t("Retour", "Back")}</button></div>}
      {hud && <>
        <div className="an-money"><i />{short(hud.money, en)}</div>
        <div className="an-prog" title={t("Avancement de la partie", "Game progress")}><em style={{ width: `${hud.progress}%` }} /><span>{hud.progress} %</span></div>
        {<div className="an-places">{hud.places.map(({ p, coins, here, goto, stars: n }) => <button key={p} className={(here ? "here" : "") + (goto ? " goto" : "")} title={t("Voir la notoriété", "See the reputation")} onClick={(e) => { e.currentTarget.blur(); setPanel(p); }}><span>{SITES[p].icon}</span><span className="nm">{SITES[p].name[L]}</span><em>★ {n.toLocaleString(lang)}</em><i />{short(coins, en)}</button>)}</div>}
        {hud.lift.length > 0 && !panel && <div className="an-lift" role="group" aria-label={t("Ascenseur", "Lift")}>{[...hud.lift].reverse().map((f) => <button key={f} className={f === hud.floor ? "on" : ""} disabled={f === hud.floor} onClick={(e) => { e.currentTarget.blur(); takeLift(game.current!, f); }}><b>{f}</b><span>{f ? t(f === 1 ? "1er étage" : "2e étage", f === 1 ? "1st floor" : "2nd floor") : t("Rez-de-chaussée", "Ground floor")}</span></button>)}</div>}
        <SoundButton className="an-pause an-sound" />
        <button className="an-pause" aria-label="Pause" onClick={(e) => { e.currentTarget.blur(); setPanel("pause"); }}>⏸</button>
        <button className={"an-ups" + (can ? " on" : "")} onClick={(e) => { e.currentTarget.blur(); setPanel("ups"); }}>⬆ {t("Améliorer", "Upgrade")}</button>
        {hud.tip && !panel && <div className="an-tip">{hud.tip}</div>}
        {!safe && <div className="an-warn">⚠ {t("Sauvegarde impossible pour l'instant, on réessaie…", "Can't save right now, retrying…")}</div>}
      </>}
      {panel === "ups" && hud && <div className="an-panel wide"><h2>{t("Améliorer", "Upgrade")}</h2>
        {([undefined, inside] as const).filter((p, i) => !i || p).map((p) => <section key={p ?? "all"} className={"an-group" + (p ? " own" : "")}><h3>{p ? <>{SITES[p].icon} {t("Seulement ici :", "Only here:")} {SITES[p].name[L]}</> : t("Pour toutes les boutiques", "For every shop")}</h3>
        <ul>{ups.filter((u) => UPS[u].place === p).map((u) => { const l = hud.up[u], c = upCost(u, l), max = l >= UP_MAX; return <li key={u}><span className="ic">{UPS[u].icon}</span><span><b>{UPS[u].name[L]}</b><small>{UPS[u].what[L]}</small><span className="lv" aria-label={t(`Niveau ${l} sur ${UP_MAX}`, `Level ${l} of ${UP_MAX}`)}>{Array.from({ length: UP_MAX }, (_, i) => <i key={i} className={i < l ? "on" : ""} />)}</span></span>
          <button className="an-buy" disabled={max || hud.money < c} onClick={() => buy(u)}>{max ? "MAX" : <><i />{short(c, en)}</>}</button></li>; })}</ul></section>)}
        {!inside && <p>{t("Entre dans une boutique pour voir ses 3 améliorations à elle.", "Go into a shop to see its own 3 upgrades.")}</p>}
        <button className="btn" onClick={() => setPanel(null)}>▶ {t("Continuer", "Resume")}</button></div>}
      {spot && hud && <div className="an-panel"><h2>{SITES[spot.p].icon} {SITES[spot.p].name[L]}</h2>
        <div className="an-stars" role="img" aria-label={t(`${spot.stars} étoiles sur 5`, `${spot.stars} stars out of 5`)}><span>★★★★★</span><em style={{ width: `${spot.stars * 20}%` }}>★★★★★</em></div>
        <p>{spot.stars >= 4 ? t("Tout le monde en parle : les clients arrivent vite !", "Everyone is talking about it: customers come quickly!") : spot.stars >= 2.5 ? t("Les clients viennent à un rythme normal.", "Customers come at a normal pace.") : t("Peu de clients viennent. Sers-les vite et nettoie : la note remonte en quelques minutes.", "Few customers come. Serve them quickly and clean up: the rating goes back up in a few minutes.")}</p>
        <div className="an-note"><span>⏱ {t("Rapidité", "Speed")}</span><b><i style={{ width: `${spot.quick * 100}%` }} /></b><span>🧹 {t("Propreté", "Cleanliness")}</span><b><i style={{ width: `${spot.clean * 100}%` }} /></b></div>
        <p className={"an-solo" + (spot.lacks.length ? "" : " ok")}>{spot.lacks.length ? <>{t("Pour tourner sans toi, il manque :", "To run without you, it still needs:")} <b>{spot.lacks.join(", ")}</b></> : t("✔ Elle tourne sans toi : tu peux en ouvrir une autre.", "✔ It runs without you: you can open another one.")}</p>
        {!spot.here && <button className="btn" onClick={() => { game.current!.goto = spot.p; setPanel(null); }}>➜ {t("Montre-moi le chemin", "Show me the way")}</button>}
        <button className={spot.here ? "btn" : "btn ghost"} onClick={() => setPanel(null)}>▶ {t("Continuer", "Resume")}</button></div>}
      {panel === "pause" && <div className="an-panel"><h2>Pause</h2><p>{t("Ta partie est enregistrée toute seule.", "Your game saves by itself.")}</p>
        <div className="an-quality"><b id="an-q">{t("Qualité de l'image", "Picture quality")}</b><div role="group" aria-labelledby="an-q">{([["low", t("Légère", "Light")], ["auto", "Auto"], ["hd", "HD"]] as [Quality, string][]).map(([q, name]) => <button key={q} aria-pressed={quality === q} onClick={() => choose(q)}>{name}</button>)}</div>
          <small>{quality === "low" ? t("Sans ombres portées : la plus fluide, pour un appareil lent.", "No cast shadows: the smoothest, for a slow device.") : quality === "hd" ? t("La plus belle image. Si ça saccade, reviens sur Auto.", "The best picture. If it stutters, go back to Auto.") : t("Le jeu s'adapte tout seul à ton appareil.", "The game adapts to your device by itself.")}</small></div>
        <button className="btn" onClick={() => setPanel(null)}>▶ {t("Continuer", "Resume")}</button><button className="btn ghost" onClick={leave}>{t("Enregistrer et quitter", "Save and quit")}</button></div>}
      {away > 0 && !panel && <div className="an-panel"><h2>{t("Bon retour !", "Welcome back!")}</h2><p>{t("Pendant ton absence, tes employés ont gagné", "While you were away, your staff earned")}</p><div className="an-gain"><i />{short(away, en)}</div><button className="btn" onClick={() => setAway(0)}>{t("Merci !", "Thanks!")}</button></div>}
    </div>
  );
}
