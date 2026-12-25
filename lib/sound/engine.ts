/** Sons de tous les jeux, fabriqués par le navigateur (Web Audio) : aucun fichier, aucune musique existante. Un seul réglage pour tout le site. */

const KEY = "lg:son";
let ctx: AudioContext | null = null, out: GainNode | null = null;

/* ---------------------------------- réglage ---------------------------------- */

const watchers = new Set<() => void>();
export function soundOn() {
  // ancien réglage des Veilleurs du Val, gardé tant que l'élève n'a pas touché au nouveau
  try { return (localStorage.getItem(KEY) ?? localStorage.getItem("lg:veilleurs:son")) !== "0"; } catch { return true; }
}
export function setSound(on: boolean) {
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch {}
  watchers.forEach((f) => f());
}
export function watchSound(f: () => void) {
  watchers.add(f);
  return () => { watchers.delete(f); };
}
/** Les navigateurs n'autorisent le son qu'après un geste : appelé à chaque toucher ou touche. */
function wake() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = 0.35;
      out.connect(ctx.destination);
    }
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
  } catch {}
}
let listening = false;
export function listen() {
  if (typeof window === "undefined") return;
  // déjà touché la page avant d'ouvrir le jeu (bouton « Départ », lien…) : prêt tout de suite
  if (navigator.userActivation?.hasBeenActive) wake();
  if (listening) return;
  listening = true;
  for (const e of ["pointerdown", "pointerup", "keydown"]) window.addEventListener(e, wake, { passive: true });
  // page cachée : tout se tait, même un moteur en marche
  document.addEventListener("visibilitychange", () => { if (ctx) void (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); });
}
const ready = () => !!ctx && !!out && ctx.state === "running" && !document.hidden && soundOn();

/* ---------------------------------- fabrique ---------------------------------- */

/** Une note : hauteur (Hz), départ et durée (s), volume, hauteur d'arrivée. */
function note(f: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", to = f) {
  const t = ctx!.currentTime + at, o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.015, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out!);
  o.start(t);
  o.stop(t + dur + 0.02);
}
/** Un souffle : bruit filtré autour de `f`, qui glisse vers `to` ; `soft` : part de l'attaque. */
function breath(f: number, at: number, dur: number, vol: number, to = f, soft = 0.25) {
  const t = ctx!.currentTime + at, n = Math.ceil(ctx!.sampleRate * dur), b = ctx!.createBuffer(1, n, ctx!.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx!.createBufferSource(), q = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = b;
  q.type = "bandpass";
  q.frequency.setValueAtTime(f, t);
  q.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * soft);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(q).connect(g).connect(out!);
  s.start(t);
}
const tune = (fs: number[], at: number, step: number, dur: number, vol: number, type: OscillatorType = "triangle") => fs.forEach((f, i) => note(f, at + i * step, dur, vol, type));
/** Voix d'animal : une note qui tremble. */
const voice = (f: number, at: number, dur: number, vol: number, shake: number) => { for (let i = 0; i < shake; i++) note(f * (i % 2 ? 0.94 : 1), at + (i * dur) / shake, dur / shake + 0.03, vol, "sawtooth"); };

export const SOUNDS = {
  /* communs */
  start: (t: number) => tune([392, 523, 659, 784], t, 0.1, 0.3, 0.24),
  turn: (t: number) => { note(659, t, 0.4, 0.28, "triangle"); note(880, t + 0.16, 0.6, 0.28, "triangle"); },
  win: (t: number) => { tune([523, 659, 784, 1047, 988, 1319], t, 0.15, 0.55, 0.26); [523, 784, 1047].forEach((f) => note(f, t + 1, 1.3, 0.15)); },
  lose: (t: number) => { [440, 392, 330, 247].forEach((f, i) => note(f, t + i * 0.28, 0.6, 0.24, "triangle", f * 0.97)); breath(500, t + 0.6, 1.8, 0.4, 150); },
  round: (t: number) => tune([523, 659, 523, 784], t, 0.14, 0.4, 0.22),
  tick: (t: number) => note(990, t, 0.07, 0.22, "square"),
  go: (t: number) => { note(1320, t, 0.5, 0.25, "square"); note(660, t, 0.5, 0.2, "triangle"); },
  pop: (t: number) => note(420, t, 0.09, 0.3, "sine", 840),
  good: (t: number) => tune([784, 1047, 1319], t, 0.07, 0.28, 0.24),
  bad: (t: number) => { note(233, t, 0.22, 0.28, "triangle", 208); note(175, t + 0.18, 0.4, 0.28, "triangle", 147); },
  dull: (t: number) => note(220, t, 0.25, 0.3, "triangle", 180),
  bell: (t: number) => { note(880, t, 1, 0.24); note(1760, t, 0.6, 0.1); note(2640, t, 0.3, 0.06); },
  reveal: (t: number) => { breath(600, t, 0.35, 0.35, 2600); tune([659, 880, 1109], t + 0.25, 0.08, 0.4, 0.2); },
  levelup: (t: number) => tune([523, 659, 784, 1047], t, 0.08, 0.35, 0.24),
  /* cartes et plateau */
  card: (t: number) => { breath(2600, t, 0.12, 0.5, 4200); breath(2200, t + 0.07, 0.1, 0.35, 3800); },
  draw: (t: number) => breath(1800, t, 0.16, 0.4, 4600),
  discard: (t: number) => { breath(3400, t, 0.16, 0.4, 1200); note(140, t + 0.12, 0.08, 0.3, "sine", 90); },
  shuffle: (t: number) => { for (let i = 0; i < 9; i++) breath(2400 + (i % 3) * 500, t + i * 0.055, 0.05, 0.4); },
  page: (t: number) => breath(1100, t, 0.28, 0.35, 3200),
  pass: (t: number) => { note(300, t, 0.07, 0.35, "sine", 170); note(300, t + 0.13, 0.07, 0.35, "sine", 170); },
  trick: (t: number) => { breath(1500, t, 0.3, 0.35, 3600); note(988, t + 0.18, 0.25, 0.16, "triangle"); },
  dice: (t: number) => [0, 0.07, 0.15, 0.22, 0.32, 0.45, 0.62, 0.82].forEach((d, i) => { breath(1700 + (i % 3) * 700, t + d, 0.035, 0.8); note(320 - i * 12, t + d, 0.04, 0.25, "sine", 180); }),
  wood: (t: number) => { note(230, t, 0.09, 0.6, "sine", 120); breath(1300, t, 0.04, 0.7); },
  capture: (t: number) => { note(230, t, 0.08, 0.6, "sine", 120); breath(1600, t, 0.05, 0.8); note(170, t + 0.1, 0.14, 0.6, "sine", 80); },
  check: (t: number) => { note(740, t, 0.16, 0.24, "triangle"); note(740, t + 0.18, 0.25, 0.24, "triangle"); },
  buy: (t: number) => { note(1320, t, 0.12, 0.28, "triangle"); note(1760, t + 0.08, 0.22, 0.28, "triangle"); },
  build: (t: number) => [0, 0.16, 0.32].forEach((d) => { note(260, t + d, 0.07, 0.5, "sine", 150); breath(1900, t + d, 0.04, 0.8); }),
  growl: (t: number) => voice(75, t, 0.7, 0.35, 14),
  cackle: (t: number) => [620, 560, 620, 540, 480].forEach((f, i) => note(f, t + i * 0.09, 0.08, 0.22, "sawtooth", f * 0.8)),
  steps: (t: number) => [0, 0.14, 0.28].forEach((d, i) => { note(i % 2 ? 120 : 145, t + d, 0.07, 0.5, "sine", 70); breath(700, t + d, 0.04, 0.4); }),
  revolution: (t: number) => { tune([392, 392, 523, 659, 784], t, 0.12, 0.3, 0.28, "square"); breath(300, t, 0.9, 0.5, 900); },
  /* tracteurs */
  tractor: (t: number) => { for (let i = 0; i < 12; i++) note(62 + i * 3, t + i * 0.055, 0.05, 0.5, "sawtooth", 45); },
  moo: (t: number) => { note(165, t, 0.9, 0.3, "sawtooth", 118); breath(320, t, 0.8, 0.2, 240); },
  splash: (t: number) => { breath(700, t, 0.35, 0.9, 260, 0.05); [0.1, 0.2, 0.28].forEach((d) => note(500, t + d, 0.06, 0.16, "sine", 900)); },
  sputter: (t: number) => [0, 0.09, 0.2, 0.34, 0.52].forEach((d, i) => note(90 - i * 9, t + d, 0.06, 0.5, "sawtooth", 40)),
  burst: (t: number) => { breath(1800, t, 0.09, 1, 500, 0.02); breath(4200, t + 0.08, 0.7, 0.35, 1500, 0.05); },
  repair: (t: number) => { [0, 0.1, 0.2].forEach((d) => breath(3800, t + d, 0.05, 0.6)); note(988, t + 0.3, 0.25, 0.2, "triangle"); },
  riposte: (t: number) => { breath(900, t, 0.2, 0.6, 4200); tune([784, 988, 1319, 1568], t + 0.12, 0.07, 0.3, 0.26, "square"); },
  /* train */
  whistle: (t: number) => [[0, 0.25], [0.35, 0.8]].forEach(([d, l]) => { [622, 740, 932].forEach((f) => note(f, t + d, l, 0.12, "triangle", f * 0.98)); breath(2200, t + d, l, 0.25); }),
  shoot: (t: number) => { breath(1500, t, 0.28, 1, 200, 0.02); note(180, t, 0.18, 0.7, "triangle", 45); },
  climb: (t: number) => [0, 0.1, 0.2, 0.3].forEach((d, i) => note(260 + i * 70, t + d, 0.07, 0.3, "triangle")),
  dodge: (t: number) => breath(500, t, 0.25, 0.7, 2800),
  gallop: (t: number) => [0, 0.09, 0.18, 0.36, 0.45, 0.54].forEach((d) => { note(210, t + d, 0.05, 0.5, "sine", 110); breath(900, t + d, 0.03, 0.5); }),
  fall: (t: number) => { note(880, t, 0.6, 0.22, "sine", 160); breath(300, t + 0.55, 0.3, 0.8, 120, 0.05); },
  detach: (t: number) => { breath(2600, t, 0.12, 0.9, 900, 0.03); note(110, t, 0.35, 0.6, "square", 55); breath(500, t + 0.25, 0.9, 0.4, 160); },
  /* nuit, village */
  night: (t: number) => { breath(420, t, 1, 0.35, 240); note(392, t + 0.1, 0.18, 0.1, "sine", 340); },
  howl: (t: number) => { note(300, t, 0.5, 0.2, "triangle", 560); note(560, t + 0.45, 1.2, 0.22, "triangle", 330); breath(500, t, 1.6, 0.2, 350); },
  rooster: (t: number) => { note(560, t, 0.14, 0.2, "sawtooth", 720); note(720, t + 0.18, 0.14, 0.2, "sawtooth", 840); note(900, t + 0.36, 0.55, 0.22, "sawtooth", 560); },
  toll: (t: number) => { note(196, t, 1.6, 0.4); note(392, t, 1, 0.14); note(523, t, 0.6, 0.08); },
  buzzer: (t: number) => { note(150, t, 0.55, 0.35, "square"); note(156, t, 0.55, 0.3, "sawtooth"); },
  boom: (t: number) => { breath(400, t, 0.8, 1, 60, 0.03); note(110, t, 0.6, 0.9, "sine", 30); },
  /* Veilleurs du Val */
  hit: (t: number) => { breath(900, t, 0.28, 0.45, 3600); note(620, t, 0.22, 0.25, "triangle", 1240); },
  beat: (t: number) => { breath(3200, t, 0.7, 0.6, 350); tune([784, 988, 1319], t + 0.1, 0.08, 0.35, 0.22); },
  move: (t: number) => { note(95, t, 0.16, 0.6, "sine", 60); note(90, t + 0.2, 0.18, 0.6, "sine", 55); },
  push: (t: number) => breath(500, t, 0.35, 0.5, 1500),
  come: (t: number) => breath(280, t, 0.8, 0.6, 620),
  strike: (t: number) => { note(150, t, 0.4, 0.7, "triangle", 45); breath(400, t, 0.4, 0.8, 120); },
  dim: (t: number) => { note(520, t, 0.5, 0.25, "sine", 190); breath(1800, t, 0.4, 0.35, 400); },
  relight: (t: number) => { note(520, t, 0.18, 0.22, "sine", 780); note(1040, t + 0.13, 0.35, 0.2); },
  brave: (t: number) => { note(587, t, 0.15, 0.18); note(740, t + 0.1, 0.25, 0.18); },
  afraid: (t: number) => { note(311, t, 0.18, 0.22, "triangle", 285); note(262, t + 0.15, 0.3, 0.22, "triangle", 225); },
  fire: (t: number) => [0, 0.06, 0.15, 0.21, 0.33].forEach((d) => breath(1500 + d * 3000, t + d, 0.05, 0.7)),
  boss: (t: number) => { note(70, t, 1.5, 0.8, "sawtooth", 42); breath(180, t, 1.6, 0.9, 480); note(233, t + 0.5, 0.9, 0.2, "triangle", 156); },
  /* action */
  bark: (t: number) => [0, 0.16].forEach((d) => { note(420, t + d, 0.1, 0.4, "sawtooth", 190); breath(900, t + d, 0.09, 0.6, 500, 0.1); }),
  baa: (t: number) => voice(430, t, 0.45, 0.13, 9),
  spin: (t: number) => { breath(1700, t, 0.6, 0.6, 700, 0.1); note(700, t, 0.6, 0.14, "triangle", 260); },
  thud: (t: number) => { note(130, t, 0.16, 0.8, "sine", 50); breath(500, t, 0.1, 0.7, 200, 0.05); },
  boost: (t: number) => { breath(400, t, 0.7, 0.8, 3000); note(160, t, 0.5, 0.25, "sawtooth", 480); },
  pickup: (t: number) => tune([659, 880, 1175, 1568], t, 0.05, 0.16, 0.2, "square"),
  use: (t: number) => { note(900, t, 0.18, 0.25, "triangle", 380); breath(1400, t, 0.16, 0.5, 600); },
  lap: (t: number) => tune([784, 1047], t, 0.12, 0.35, 0.26),
  take: (t: number) => note(520, t, 0.07, 0.2, "sine", 700),
  drop: (t: number) => note(480, t, 0.08, 0.2, "sine", 300),
  clink: (t: number) => note(1900, t, 0.05, 0.1, "triangle"),
  clean: (t: number) => { breath(2600, t, 0.12, 0.4, 3600); breath(2600, t + 0.14, 0.12, 0.4, 3600); },
  tag: (t: number) => { note(330, t, 0.1, 0.35, "square", 660); note(660, t + 0.1, 0.25, 0.3, "square", 990); },
} satisfies Record<string, (at: number) => void>;
export type Sound = keyof typeof SOUNDS;
/** Un son, tout de suite ou après un délai (s). */
export type Cue = Sound | [Sound, number];

const lastAt: Partial<Record<Sound, number>> = {};
/** Joue des sons, chacun une fois, légèrement décalés ; le même son ne se répète pas avant `gap` ms. */
export function play(cues: Cue[], gap = 80) {
  if (!cues.length || !ready()) return;
  const now = performance.now(), seen = new Set<Sound>();
  let i = 0;
  for (const c of cues) {
    const [name, at] = typeof c === "string" ? [c, null] as const : c;
    if (seen.has(name) || i >= 6 || now - (lastAt[name] ?? -1e9) < gap) continue;
    seen.add(name);
    lastAt[name] = now;
    SOUNDS[name](at ?? i * 0.14);
    i++;
  }
}

/** Moteur d'un engin (Grand Prix) : suit la vitesse (0 à 1) et le dérapage ; `on` faux : silence (pause, arrivée). */
export function createMotor() {
  let own: AudioContext | null = null, a: OscillatorNode, b: OscillatorNode, hiss: AudioBufferSourceNode, g: GainNode, s: GainNode;
  const stop = () => { if (own) try { a.stop(); b.stop(); hiss.stop(); g.disconnect(); s.disconnect(); } catch {} own = null; };
  return {
    set(speed: number, skid: boolean, on: boolean) {
      const live = on && ready();
      if (!own) {
        if (!live) return;
        own = ctx!;
        const low = own.createBiquadFilter(), buf = own.createBuffer(1, own.sampleRate, own.sampleRate), d = buf.getChannelData(0), band = own.createBiquadFilter();
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        a = own.createOscillator(); b = own.createOscillator(); g = own.createGain(); s = own.createGain(); hiss = own.createBufferSource();
        a.type = "sawtooth"; b.type = "square"; low.type = "lowpass"; low.frequency.value = 420; band.type = "bandpass"; band.frequency.value = 1500;
        g.gain.value = s.gain.value = 0; hiss.buffer = buf; hiss.loop = true;
        a.connect(low); b.connect(low); low.connect(g).connect(out!); hiss.connect(band).connect(s).connect(out!);
        a.start(); b.start(); hiss.start();
      }
      const t = own.currentTime, f = 42 + Math.min(1.3, Math.abs(speed)) * 75;
      a.frequency.setTargetAtTime(f, t, 0.08); b.frequency.setTargetAtTime(f / 2, t, 0.08);
      g.gain.setTargetAtTime(live ? 0.16 : 0, t, 0.1); s.gain.setTargetAtTime(live && skid ? 0.14 : 0, t, 0.06);
    },
    stop,
  };
}
