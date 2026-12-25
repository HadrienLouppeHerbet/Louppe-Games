/** Bruitages des Veilleurs du Val, fabriqués par le navigateur (Web Audio) : aucun fichier, aucune musique existante. */
import type { Effect } from "@/lib/veilleurs/effects";

const KEY = "lg:veilleurs:son";
let ctx: AudioContext | null = null, out: GainNode | null = null;

export const soundOn = () => { try { return localStorage[KEY] !== "0"; } catch { return true; } };
export const setSound = (on: boolean) => { try { localStorage[KEY] = on ? "1" : "0"; } catch {} };
/** Les navigateurs n'autorisent le son qu'après un geste : à appeler au premier toucher. */
export function wake() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = 0.35;
      out.connect(ctx.destination);
    }
    if (ctx.state !== "running") void ctx.resume();
  } catch {}
}
/** En quittant la table. */
export function sleep() {
  void ctx?.close().catch(() => {});
  ctx = out = null;
}

/** Une note : hauteur (Hz), départ et durée (s), volume, hauteur d'arrivée. */
function note(f: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", to = f) {
  const t = ctx!.currentTime + at, o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out!);
  o.start(t);
  o.stop(t + dur + 0.02);
}
/** Un souffle : bruit filtré autour de `f`, qui glisse vers `to`. */
function breath(f: number, at: number, dur: number, vol: number, to = f) {
  const t = ctx!.currentTime + at, n = Math.ceil(ctx!.sampleRate * dur), b = ctx!.createBuffer(1, n, ctx!.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx!.createBufferSource(), q = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = b;
  q.type = "bandpass";
  q.frequency.setValueAtTime(f, t);
  q.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(q).connect(g).connect(out!);
  s.start(t);
}

const SOUNDS: Record<string, (at: number) => void> = {
  card: (t) => { breath(2600, t, 0.12, 0.5, 4200); breath(2200, t + 0.07, 0.1, 0.35, 3800); },
  buy: (t) => { note(1320, t, 0.12, 0.28, "triangle"); note(1760, t + 0.08, 0.22, 0.28, "triangle"); },
  hit: (t) => { breath(900, t, 0.28, 0.45, 3600); note(620, t, 0.22, 0.25, "triangle", 1240); },
  beat: (t) => { breath(3200, t, 0.7, 0.6, 350); [784, 988, 1319].forEach((f, i) => note(f, t + 0.1 + i * 0.08, 0.35, 0.22, "triangle")); },
  move: (t) => { note(95, t, 0.16, 0.6, "sine", 60); note(90, t + 0.2, 0.18, 0.6, "sine", 55); },
  push: (t) => breath(500, t, 0.35, 0.5, 1500),
  come: (t) => breath(280, t, 0.8, 0.6, 620),
  strike: (t) => { note(150, t, 0.4, 0.7, "triangle", 45); breath(400, t, 0.4, 0.8, 120); },
  dim: (t) => { note(520, t, 0.5, 0.25, "sine", 190); breath(1800, t, 0.4, 0.35, 400); },
  relight: (t) => { note(520, t, 0.18, 0.22, "sine", 780); note(1040, t + 0.13, 0.35, 0.2); },
  brave: (t) => { note(587, t, 0.15, 0.18); note(740, t + 0.1, 0.25, 0.18); },
  afraid: (t) => { note(311, t, 0.18, 0.22, "triangle", 285); note(262, t + 0.15, 0.3, 0.22, "triangle", 225); },
  fire: (t) => [0, 0.06, 0.15, 0.21, 0.33].forEach((d) => breath(1500 + d * 3000, t + d, 0.05, 0.7)),
  night: (t) => { breath(420, t, 1, 0.35, 240); note(392, t + 0.1, 0.18, 0.1, "sine", 340); },
  turn: (t) => { note(659, t, 0.4, 0.28, "triangle"); note(880, t + 0.16, 0.6, 0.28, "triangle"); },
  boss: (t) => { note(70, t, 1.5, 0.8, "sawtooth", 42); breath(180, t, 1.6, 0.9, 480); note(233, t + 0.5, 0.9, 0.2, "triangle", 156); },
  win: (t) => { [523, 659, 784, 1047, 988, 1319].forEach((f, i) => note(f, t + i * 0.15, 0.55, 0.26, "triangle")); [523, 784, 1047].forEach((f) => note(f, t + 1, 1.3, 0.15)); },
  lose: (t) => { [440, 392, 330, 247].forEach((f, i) => note(f, t + i * 0.28, 0.6, 0.24, "triangle", f * 0.97)); breath(500, t + 0.6, 1.8, 0.4, 150); },
};
const nameOf = (e: Effect) => (e.k === "lamps" ? (e.n < 0 ? "dim" : "relight") : e.k === "courage" ? (e.n < 0 ? "afraid" : "brave") : e.k);
/** Joue les sons des changements, chacun une fois, légèrement décalés. */
export function playEffects(list: Effect[]) {
  if (!ctx || !out || ctx.state !== "running" || document.hidden || !soundOn()) return;
  [...new Set(list.map(nameOf))].slice(0, 6).forEach((n, i) => SOUNDS[n](i * 0.14));
}
