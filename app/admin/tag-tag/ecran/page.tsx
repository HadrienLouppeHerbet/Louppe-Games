"use client";
import { ScreenQr } from "@/components/Qr";
import Alarm from "@/components/Alarm";
/**
 * Tag-Tag : écran de classe d'une salle (/admin/tag-tag/ecran?salle=<code>), à projeter au tableau.
 * On voit la partie comme la voit un joueur (ses murs, son champ de vision) :
 * - « Suivre » un joueur : la caméra reste sur lui ;
 * - « Auto » : la caméra passe au joueur suivant toutes les 5 secondes.
 */
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import AdminGate from "@/components/AdminGate";
import { mapById } from "@/lib/tagtag/maps";
import { motion } from "@/lib/tagtag/motion";
import { renderer } from "@/app/tag-tag/draw";
import { mfrRenderer, zoneRenderer } from "@/app/tag-tag/drawMfr";
import { CAT_PORTRAIT, portrait } from "@/app/tag-tag/persos";
import { PHASE, useTagWatch, type WatchFrame } from "../useWatch";
import "@/app/tag-tag/tag.css";

/** mode Auto : secondes passées sur chaque joueur */
const SWITCH_S = 5;

export default function TagScreenPage() {
  return (
    <AdminGate>
      <Suspense fallback={<p className="muted pulse center">Chargement…</p>}>
        <TagScreen />
      </Suspense>
    </AdminGate>
  );
}

function TagScreen() {
  const code = useSearchParams().get("salle");
  const { frame, status, gone, error, send } = useTagWatch(code);
  /** « auto » : changement toutes les 5 s ; un nombre : le joueur suivi en fixe */
  const [mode, setMode] = useState<"auto" | number>("auto");
  const [full, setFull] = useState(false);
  const latest = useRef<WatchFrame | null>(frame);
  latest.current = frame;

  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});

  // joueur fixe : on le demande au serveur
  useEffect(() => {
    if (typeof mode === "number") send({ t: "follow", n: mode });
  }, [mode, send]);
  // mode Auto : joueur suivant (présent) toutes les 5 s
  useEffect(() => {
    if (mode !== "auto") return;
    const h = setInterval(() => {
      const f = latest.current;
      if (!f) return;
      const list = f.watch.players.filter((p) => !p.away);
      if (list.length < 2) return;
      const i = list.findIndex((p) => p.n === f.me);
      send({ t: "follow", n: list[(i + 1) % list.length].n });
    }, SWITCH_S * 1000);
    return () => clearInterval(h);
  }, [mode, send]);

  if (!code) return <div className="screen"><div className="error">Aucune salle choisie.</div></div>;
  if (status === "denied") return <div className="screen"><div className="error">Accès refusé : reconnecte-toi en formateur.</div></div>;
  if (gone) return <div className="screen"><div className="screen-banner"><div className="screen-big">Cette salle est fermée.</div><div className="screen-sub">Tous les joueurs l&apos;ont quittée.</div></div></div>;
  if (!frame) return <div className="screen"><p className="muted pulse center">{status === "offline" ? "Connexion au serveur des jeux en direct…" : "Chargement…"}</p></div>;

  const { room: r, watch: info, me } = frame;
  const followed = info.players.find((p) => p.n === me);
  const host = info.players.find((p) => !p.bot);
  const left = Math.max(0, Math.ceil((r.until - frame.now) / 1000));
  const lobby = r.phase === "wait" || r.phase === "end";
  const best = Math.max(...info.players.map((p) => p.pts));

  return (
    <div className="screen tt-screen">
      <header className="screen-head">
        <h1>🐈 {info.teacher ? "Salle du formateur" : `Salle de ${host?.name.split(" ")[0] ?? "?"}`}</h1>
        <div className="row">
          <span className="badge">{mapById(r.map).name.fr}</span>
          <span className="badge gold">{PHASE[r.phase]}{r.round > 0 && ` · manche ${r.round}/${r.rounds}`}</span>
          {r.phase === "play" && <span className="badge tt-clock">⏱ {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>}
          {error && <span className="badge red">{error}</span>}
          {info.teacher && lobby && (
            <button className="btn small" disabled={info.players.filter((p) => !p.away).length < 2} onClick={() => send({ t: "start", code })}>▶ {r.phase === "end" ? "Rejouer" : "Lancer la partie"}</button>
          )}
          <Alarm live={r.phase === "end" ? [] : info.players.filter((p) => p.away && !p.bot).map((p) => ({ id: String(p.n), name: p.name }))} />
          <button className="btn secondary small" onClick={toggleFull}>{full ? "↙ Quitter le plein écran" : "⛶ Plein écran"}</button>
        </div>
      </header>

      <nav className="tt-follow" aria-label="Joueur suivi">
        <button className={`btn small ${mode === "auto" ? "" : "secondary"}`} aria-pressed={mode === "auto"} onClick={() => setMode("auto")} title={`La caméra change de joueur toutes les ${SWITCH_S} secondes`}>
          🔄 Auto ({SWITCH_S} s)
        </button>
        {[...info.players]
          .sort((a, b) => b.pts - a.pts)
          .map((p) => {
            const pub = r.players.find((q) => q.n === p.n);
            const fixed = mode === p.n;
            return (
              <button key={p.n} className={`tt-chip ${p.n === me ? "on" : ""} ${fixed ? "fixed" : ""}`} aria-pressed={fixed} onClick={() => setMode(p.n)} title={`Suivre ${p.name} en fixe`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {pub && <img src={p.n === r.cat && !lobby ? CAT_PORTRAIT : portrait(pub)} alt="" />}
                <span>{p.bot ? "🤖 " : ""}{p.name.split(" ")[0]}</span>
                <b>{p.pts}</b>
                {fixed && <span aria-hidden="true">📌</span>}
              </button>
            );
          })}
      </nav>

      <div className="tt-stage">
        <Arena frame={frame} />
        {!lobby && followed && (
          <div className={`tt-who ${me === r.cat ? "hot" : ""}`}>
            👀 {followed.name}
            {me === r.cat ? " · 🐈 le chat" : ""}
            {mode === "auto" && <small> · auto</small>}
          </div>
        )}
        {lobby && (
          <div className="screen-banner tt-lobby">
            <div className="screen-big">{r.phase === "end" ? `🏆 ${info.players.filter((p) => p.pts === best).map((p) => p.name).join(" · ")}` : info.teacher ? "📱 Rejoignez la salle du formateur" : "📱 En attente du lancement par l'hôte"}</div>
            {r.phase === "wait" && info.players.length < info.cap && <ScreenQr slug="tag-tag" id={code} size="min(30vh, 280px)" />}
            <div className="screen-sub">
              {info.players.length}/{info.cap} joueurs · {r.rounds} manche{r.rounds > 1 ? "s" : ""} de {r.seconds} s
            </div>
          </div>
        )}
        {r.phase === "ready" && <div className="tt-big">Départ dans {left}</div>}
        {r.phase === "break" && <div className="tt-big">Fin de manche · reprise dans {left} s</div>}
      </div>
    </div>
  );
}

/** Le jeu vu par le joueur suivi (mêmes dessins que la partie des élèves). */
function Arena({ frame }: { frame: WatchFrame }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(frame);
  latest.current = frame;
  const map = frame.room.map;
  // tous les joueurs glissent d'un état reçu au suivant (lib/tagtag/motion.ts)
  const moves = useRef<{ m: ReturnType<typeof motion>; key: string } | null>(null);
  const key = map + frame.room.round + "/" + frame.me;
  useEffect(() => {
    if (moves.current?.key !== key) moves.current = { key, m: motion(mapById(map)) };
    moves.current.m.push({ now: frame.now, stamp: frame.stamp, seen: frame.room.seen }, frame.me);
  }, [frame, key, map]);
  useEffect(() => {
    const draw = ({ mfr: mfrRenderer, zone: zoneRenderer }[map] ?? renderer)(canvas.current!);
    let raf = 0;
    const paint = (time: number) => {
      const f = latest.current;
      const seen = moves.current?.m.at(time, f.me, null);
      draw(seen?.some((p) => p.n === f.me) ? { ...f.room, seen } : f.room, f.me, time, f.now + time - f.stamp, false, true);
      raf = requestAnimationFrame(paint);
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [map]);
  return <canvas ref={canvas} className="tt-canvas" />;
}
