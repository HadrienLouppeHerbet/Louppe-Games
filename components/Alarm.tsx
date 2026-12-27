"use client";
/**
 * Alarme de l'écran de classe : le formateur l'active, et dès qu'un élève quitte le jeu (écran fermé, en veille ou
 * passé sur autre chose), l'écran devient rouge et une sirène sonne, jusqu'à son retour ou jusqu'à ce qu'on la coupe.
 * Coupée à chaque ouverture : le navigateur n'autorise le son qu'après un clic, celui du bouton.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { withoutSurname } from "@/lib/firstName";
import { api } from "@/lib/client";
import "./alarm.css";

export type Gone = { id: string; name: string };
/** la sirène se tait au bout d'une minute, l'écran reste rouge */
const SIREN_MS = 60_000;

let ctx: AudioContext | null = null;
/** Sirène qui monte et descend ; renvoie de quoi l'arrêter. */
function siren(ms: number) {
  ctx ??= new AudioContext();
  void ctx.resume();
  const now = ctx.currentTime, end = now + ms / 1000;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0, now);
  out.gain.linearRampToValueAtTime(0.5, now + 0.05);
  out.gain.setValueAtTime(0.5, Math.max(now + 0.05, end - 0.1));
  out.gain.linearRampToValueAtTime(0, end);
  out.connect(ctx.destination);
  const wave = ctx.createOscillator(), depth = ctx.createGain();
  wave.frequency.value = 0.8;
  depth.gain.value = 330;
  wave.connect(depth);
  const tones = [1, 1.5].map((k) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain();
    o.type = "sawtooth";
    o.frequency.value = 780 * k;
    g.gain.value = k === 1 ? 0.6 : 0.25;
    depth.connect(o.frequency);
    o.connect(g).connect(out);
    return o;
  });
  for (const o of [wave, ...tones]) { o.start(now); o.stop(end); }
  return () => { for (const o of [wave, ...tones]) try { o.stop(); } catch {} out.disconnect(); };
}

const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}` : names[0]);
/** Prénoms ; deux élèves du même prénom : le nom entier. */
const called = (gone: Gone[]) => gone.map((g) => { const n = withoutSurname(g.name); return gone.filter((x) => withoutSurname(x.name) === n).length > 1 ? g.name : n; });

/** `slug` + `id` : salle suivie par le serveur ; `live` : absents déjà connus de l'écran (Tag-Tag, en direct). */
export default function Alarm({ slug, id, live }: { slug?: string; id?: string; live?: Gone[] }) {
  const [on, setOn] = useState(false);
  const [asked, setAsked] = useState<Gone[]>([]);
  // alarme coupée pour ces élèves, jusqu'à leur retour
  const [quiet, setQuiet] = useState<string[]>([]);
  const stop = useRef<(() => void) | null>(null);
  const gone = live ?? asked;

  useEffect(() => {
    if (!on || !slug || !id) return;
    let alive = true;
    const look = () => api<{ gone: Gone[] }>(`/api/alarme?jeu=${slug}&salle=${id}`).then((d) => { if (alive) setAsked(d.gone); }).catch(() => {});
    look();
    const h = setInterval(look, 2000);
    return () => { alive = false; clearInterval(h); };
  }, [on, slug, id]);

  const ids = gone.map((g) => g.id).join(" ");
  useEffect(() => {
    const now = ids ? ids.split(" ") : [];
    setQuiet((q) => (q.some((x) => !now.includes(x)) ? q.filter((x) => now.includes(x)) : q));
  }, [ids]);

  const lost = on ? gone.filter((g) => !quiet.includes(g.id)) : [];
  const key = lost.map((g) => g.id).sort().join(" ");
  // un départ de plus relance la sirène
  useEffect(() => {
    if (!key) return;
    const off = siren(SIREN_MS);
    return off;
  }, [key]);
  useEffect(() => () => stop.current?.(), []);

  const toggle = () => {
    stop.current?.();
    if (!on) stop.current = siren(1200); // court essai : le son marche
    setQuiet([]);
    setAsked([]);
    setOn(!on);
  };
  const names = called(lost), many = names.length > 1;
  return (
    <>
      <button type="button" className={`btn small al-toggle ${on ? "al-on" : "secondary"}`} aria-pressed={on} onClick={toggle} title="Sirène et écran rouge quand un élève quitte le jeu">
        🚨 {on ? "Alarme activée" : "Activer l'alarme"}
      </button>
      {lost.length > 0 && createPortal(
        <div className="alarm" role="alertdialog" aria-modal="true" aria-labelledby="alarm-title">
          <div className="alarm-box">
            <span className="alarm-ship" aria-hidden="true">🚨</span>
            <h2 id="alarm-title">{list(names)} {many ? "ont" : "a"} quitté le navire !</h2>
            <p>{many ? "Dépêchez-vous de venir à bord si vous ne voulez pas de représailles !" : "Dépêche-toi de venir à bord si tu ne veux pas de représailles !"}</p>
            <button type="button" autoFocus onClick={() => setQuiet((q) => [...q, ...lost.map((g) => g.id)])}>Couper l&apos;alarme</button>
          </div>
        </div>, document.body)}
    </>
  );
}
