"use client";
/**
 * Plateau animé du « Dernier Wagon » : locomotive et wagons illustrés, bandits en sprites
 * qui se déplacent (transitions CSS) et jouent l'animation de la carte révélée.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import type { Card, RoomView } from "@/lib/train/logic";
import { ANIMS, EFFECTS, effectUrl, frameUrl, SPRITE, trainUrl, type AnimName } from "@/lib/train/sprites";

/* ---------------------------- géométrie ---------------------------- */
const CAR_W = 230; // largeur d'un élément du train
const GAP = 10;
const IMG_H = Math.round((CAR_W * 165) / 370); // ratio des images wagon / locomotive
const ROOF_SPACE = 112; // place au-dessus du toit pour les bandits debout
const LABEL_H = 26;
const S = 128; // taille affichée d'un sprite (192 px à l'origine)
const K = S / SPRITE.size;
const ROOF_FEET = ROOF_SPACE + 7; // pieds sur le toit
const INSIDE_FEET = ROOF_SPACE + Math.round(IMG_H * 0.8); // pieds sur le plancher
const ROW_GAP = 18; // écart vertical quand le train est replié sur plusieurs lignes

type Dir = "droite" | "gauche";
const dirOf = (d: -1 | 1): Dir => (d === -1 ? "gauche" : "droite");

/** Animation déclenchée par la carte révélée. */
type Play = { id: string; anim: AnimName; dir: Dir; holdMs: number; key: number };
type Fx = { key: number; kind: "eclair-tir" | "impact" | "poussiere"; x: number; y: number; dir: Dir };

const CARD_ANIM: Record<Card, { anim: AnimName; hold: number }> = {
  move: { anim: "avance", hold: 950 },
  floor: { anim: "echelle", hold: 950 },
  turn: { anim: "demi-tour", hold: 0 },
  shoot: { anim: "tir", hold: 0 },
  reflex: { anim: "allonge", hold: 0 },
  horse: { anim: "cheval", hold: 1300 },
};

/** Un sprite animé. Rejoue l'animation à chaque changement de `playKey`. */
function Sprite({ char, anim, dir, playDir, playKey, holdMs, base, speed = 1 }: { char: string; anim: AnimName; dir: Dir; playDir: Dir; playKey: number; holdMs: number; base: AnimName; speed?: number }) {
  const [state, setState] = useState<{ anim: AnimName; frame: number; playing: boolean }>({ anim: base, frame: 0, playing: false });

  useEffect(() => {
    if (!playKey) return;
    const a = ANIMS[anim];
    let frame = 0;
    let elapsed = 0;
    let timer: ReturnType<typeof setTimeout>;
    setState({ anim, frame: 0, playing: true });
    const dur = (f: number) => a.durations[f % a.durations.length] * speed;
    const tick = () => {
      elapsed += dur(frame);
      frame += 1;
      if (frame >= a.frames) {
        if (a.loop && elapsed < holdMs * speed) frame = 0;
        else {
          // fin : on garde la dernière image une fraction de seconde puis on revient à la pose de base
          timer = setTimeout(() => setState({ anim: base, frame: 0, playing: false }), 250 * speed);
          return;
        }
      }
      setState({ anim, frame, playing: true });
      timer = setTimeout(tick, dur(frame));
    };
    timer = setTimeout(tick, dur(0));
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey]);

  // la pose de base change (relevé / à terre) hors animation
  useEffect(() => {
    setState((s) => (s.playing ? s : { anim: base, frame: 0, playing: false }));
  }, [base]);

  // pendant l'animation on garde la direction de départ (utile pour le demi-tour)
  const d = state.playing ? playDir : dir;
  // à terre, le dessin est retourné : la tête du côté opposé au regard
  const shown: Dir = state.anim === "allonge" ? (d === "droite" ? "gauche" : "droite") : d;
  return <img className="sprite-img" src={frameUrl(char, state.anim, shown, state.frame)} alt="" draggable={false} />;
}

/** Préchargement des images d'un personnage (évite les clignotements à la 1re animation). */
function usePreload(chars: string[]) {
  useEffect(() => {
    const imgs: HTMLImageElement[] = [];
    for (const c of chars)
      for (const [name, a] of Object.entries(ANIMS))
        for (const d of ["droite", "gauche"] as Dir[])
          for (let i = 0; i < a.frames; i++) {
            const im = new Image();
            im.src = frameUrl(c, name as AnimName, d, i);
            imgs.push(im);
          }
    return () => void imgs;
  }, [chars.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
}

function Effect({ fx, speed = 1 }: { fx: Fx; speed?: number }) {
  const e = EFFECTS[fx.kind];
  const [frame, setFrame] = useState(0);
  const [done, setDone] = useState(false);
  useEffect(() => {
    let f = 0;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      f += 1;
      if (f >= e.frames) return setDone(true);
      setFrame(f);
      timer = setTimeout(step, e.durations[f % e.durations.length] * 1.6 * speed);
    };
    timer = setTimeout(step, e.durations[0] * 1.6 * speed);
    return () => clearTimeout(timer);
  }, [e, speed]);
  if (done) return null;
  const dirKey = (e.dirs as readonly string[]).includes(fx.dir) ? fx.dir : e.dirs[0];
  return <img className="fx" src={effectUrl(fx.kind, dirKey, frame)} alt="" style={{ left: fx.x, top: fx.y }} />;
}

type StageProps = {
  room: RoomView;
  meId?: string | null;
  maxScale?: number;
  minScale?: number;
  /** ralentit les animations (2 = deux fois plus lent) */
  speed?: number;
  /** le train peut se replier sur 1 à `maxRows` lignes pour être affiché plus grand */
  maxRows?: number;
  /** hauteur d'écran (px) à laisser au reste de la page ; active l'ajustement à la hauteur */
  reserveHeight?: number;
  /** bandit mis en évidence (aura dorée) */
  highlightId?: string | null;
};

export default function TrainStage({ room, meId, maxScale = 1, minScale = 0.45, speed = 1, maxRows = 1, reserveHeight, highlightId }: StageProps) {
  const { t } = useLang();
  const nCars = room.cars.length;
  const rowH = ROOF_SPACE + IMG_H + LABEL_H;
  const [rows, setRows] = useState(1);
  const perRow = Math.ceil(nCars / rows);
  const width = perRow * CAR_W + (perRow - 1) * GAP;
  const height = rows * rowH + (rows - 1) * ROW_GAP;
  const carX = (c: number) => (c % perRow) * (CAR_W + GAP);
  const carY = (c: number) => Math.floor(c / perRow) * (rowH + ROW_GAP);
  usePreload(useMemo(() => room.players.map((p) => p.avatar), [room.players]));

  // position (coin haut-gauche du sprite) de chaque bandit à bord
  const pos = useMemo(() => {
    const out: Record<string, { left: number; top: number; floor: 0 | 1 }> = {};
    const slotOf = (id: string) => room.players.find((p) => p.id === id)?.slot ?? 0;
    for (let c = 0; c < nCars; c++) {
      // place de gauche à droite dans le wagon, toit et intérieur confondus
      const inCar = [...(room.zones[`${c}-0`] ?? []), ...(room.zones[`${c}-1`] ?? [])].sort((a, b) => slotOf(a) - slotOf(b));
      for (const f of [0, 1] as const) {
        const zone = room.zones[`${c}-${f}`] ?? [];
        zone.forEach((id) => {
          const i = inCar.indexOf(id);
          const x = carX(c) + Math.round((CAR_W * (i + 1)) / (inCar.length + 1));
          const feet = carY(c) + (f === 1 ? ROOF_FEET : INSIDE_FEET);
          out[id] = { left: x - SPRITE.footX * K, top: feet - SPRITE.footY * K, floor: f };
        });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.zones, room.players, nCars, perRow]);

  // déclenchement des animations à chaque nouvelle carte révélée
  const prev = useRef<{ step: number; players: RoomView["players"]; pos: typeof pos } | null>(null);
  const [plays, setPlays] = useState<Record<string, Play>>({});
  const [fxs, setFxs] = useState<Fx[]>([]);
  const [ladder, setLadder] = useState<{ x: number; y: number; key: number } | null>(null);
  const keyRef = useRef(1);

  useEffect(() => {
    const before = prev.current;
    prev.current = { step: room.stepIndex, players: room.players, pos };
    if (!before || room.phase !== "resolving" || room.stepIndex === before.step || !room.current) return;
    const actor = room.players.find((p) => p.id === room.current!.playerId);
    const old = before.players.find((p) => p.id === actor?.id);
    const card = actor?.shown?.[room.current.pass] ?? null;
    if (!actor || !old || !card) return;
    const k = keyRef.current++;
    let anim: AnimName = CARD_ANIM[card].anim;
    let dir: Dir = dirOf(actor.dir);
    let hold = CARD_ANIM[card].hold;
    if (old.stunned && card !== "reflex") anim = "normal"; // la carte sert juste à se relever
    if (card === "turn" && !old.stunned) dir = dirOf(old.dir); // demi-tour : direction de départ
    if (card === "reflex") anim = old.stunned ? "tir" : "allonge";
    const shooting = anim === "tir";
    setPlays((p) => ({ ...p, [actor.id]: { id: actor.id, anim, dir, holdMs: hold, key: k } }));

    const fx: Fx[] = [];
    const here = pos[actor.id] ?? before.pos[actor.id];
    if (here && (anim === "avance" || anim === "cheval"))
      fx.push({ key: k * 10 + 1, kind: "poussiere", x: here.left + S * 0.25, y: here.top + S * 0.55, dir: "droite" });
    // y : haut de la ligne du wagon (train replié sur plusieurs lignes)
    if (here && anim === "echelle") setLadder({ x: here.left + S * 0.5, y: here.top + SPRITE.footY * K - (here.floor === 1 ? ROOF_FEET : INSIDE_FEET), key: k });
    if (here && shooting) {
      const [mx, my] = SPRITE.muzzle[dir];
      const w = 96 * K * 1.4;
      fx.push({ key: k * 10 + 2, kind: "eclair-tir", x: here.left + mx * K - (dir === "gauche" ? w : 0), y: here.top + my * K - 18, dir });
      // cibles touchées : à terre ou éjectées pendant cette étape
      for (const p of room.players) {
        const o = before.players.find((x) => x.id === p.id);
        if (!o || p.id === actor.id) continue;
        const hit = (!o.stunned && p.stunned) || (o.status === "active" && p.status !== "active");
        const at = pos[p.id] ?? before.pos[p.id];
        if (hit && at) fx.push({ key: k * 10 + 3 + fx.length, kind: "impact", x: at.left + S * 0.3, y: at.top + S * 0.25, dir: "droite" });
      }
    }
    if (fx.length) setFxs((cur) => [...cur.slice(-8), ...fx]);
  }, [room.stepIndex, room.phase, room.current, room.players, pos]);

  // mise à l'échelle : le train tient toujours dans la largeur disponible
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const fit = () => {
      const availW = el.clientWidth - 8;
      const availH = reserveHeight !== undefined ? Math.max(200, window.innerHeight - reserveHeight) : Infinity;
      // nombre de lignes qui donne le train le plus grand (à taille presque égale : le moins de lignes)
      let best = { r: 1, s: 0 };
      for (let r = 1; r <= Math.max(1, Math.min(maxRows, nCars)); r++) {
        const pr = Math.ceil(nCars / r);
        if (r > 1 && Math.ceil(nCars / (r - 1)) === pr) continue;
        const w = pr * CAR_W + (pr - 1) * GAP;
        const h = r * rowH + (r - 1) * ROW_GAP;
        const s = Math.min(maxScale, availW / w, availH / h);
        if (s > best.s * 1.05) best = { r, s };
      }
      setRows(best.r);
      // long train (beaucoup de joueurs) : taille minimale lisible + défilement horizontal
      setScale(Math.max(Math.min(minScale, maxScale), best.s));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [nCars, rowH, maxScale, minScale, maxRows, reserveHeight]);
  const scrolls = (wrapRef.current?.clientWidth ?? Infinity) < width * scale;

  // le train défile pour suivre l'action (sinon son propre bandit)
  const focusId = room.phase === "resolving" && room.current ? room.current.playerId : meId;
  const focusLeft = focusId ? pos[focusId]?.left : undefined;
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || focusLeft === undefined || el.scrollWidth <= el.clientWidth) return;
    el.scrollTo({ left: Math.max(0, (focusLeft + S / 2) * scale - el.clientWidth / 2), behavior: "smooth" });
  }, [focusLeft, scale, room.stepIndex]);

  return (
    <div className="stage-wrap" ref={wrapRef} style={{ height: height * scale + (scrolls ? 22 : 10), overflowX: scrolls ? "auto" : "hidden" }}>
      <div style={{ width: width * scale, height: height * scale, overflow: "hidden", marginLeft: scrolls ? 0 : Math.max(0, ((wrapRef.current?.clientWidth ?? width) - width * scale) / 2) }}>
      <div className="stage" style={{ width, height, transform: `scale(${scale})`, transformOrigin: "top left", ["--slow" as string]: speed }}>
        {/* le train */}
        {room.cars.map((loot, c) => (
          <div key={c} className={`stage-car ${c === nCars - 1 && c > 0 ? "tail" : ""}`} style={{ left: carX(c), width: CAR_W, top: carY(c), height: rowH }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="car-img" src={trainUrl(c === 0 ? "locomotive" : "wagon")} alt="" style={{ top: ROOF_SPACE, height: IMG_H }} />
            <div className="stage-label" style={{ top: ROOF_SPACE + IMG_H + 2 }}>
              {c === 0 ? t("Locomotive", "Locomotive") : `${t("Wagon", "Car")} ${c}`}
              {c > 0 && <span className="loot"> 💰 {loot === null ? "?" : `${loot} $`}</span>}
              {c === nCars - 1 && c > 0 && <span className="tail-tag">{t("se détache", "comes loose")}</span>}
            </div>
          </div>
        ))}
        {ladder && (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={ladder.key} className="ladder" src={trainUrl("echelle")} alt="" style={{ left: ladder.x - 14, top: ladder.y + ROOF_SPACE - 30, height: IMG_H + 24 }} />
        )}
        {/* les bandits */}
        {room.players.map((p) => {
          const at = pos[p.id];
          if (!at || p.status !== "active") return null;
          const play = plays[p.id];
          const base: AnimName = p.stunned ? "allonge" : "normal";
          return (
            <div
              key={p.id}
              className={`bandit-sprite ${p.id === meId ? "me" : ""} ${at.floor === 0 ? "inside" : ""} ${p.id === highlightId ? "spotlight" : ""}`}
              style={{ left: at.left, top: at.top, width: S, height: S }}
              title={`${p.name}${p.stunned ? t(" (à terre)", " (knocked down)") : ""}`}
            >
              <Sprite char={p.avatar} anim={play?.anim ?? base} dir={dirOf(p.dir)} playDir={play?.dir ?? dirOf(p.dir)} playKey={play?.key ?? 0} holdMs={play?.holdMs ?? 0} base={base} speed={speed} />
              <span className="tag">{p.name.split(" ")[0]} · <span className="tag-loot">{p.loot.reduce((a, b) => a + b, 0)} $</span></span>
            </div>
          );
        })}
        {fxs.map((fx) => (
          <Effect key={fx.key} fx={fx} speed={speed} />
        ))}
      </div>
      </div>
    </div>
  );
}
