"use client";
/**
 * Le train sur le pont : locomotive et wagons ouverts, bandits en sprites qui se déplacent (transitions CSS)
 * et jouent l'animation de la carte révélée. Le pont s'arrête net après le dernier wagon.
 * Tout tient dans la boîte donnée ; un train trop long défile, avec le train entier en petit au-dessus.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useLang } from "@/lib/i18n";
import { Tick } from "./icons";
import type { Card, RoomView } from "@/lib/train/logic";
import { ANIMS, EFFECTS, effectUrl, frameUrl, portraitUrl, SPRITE, trainUrl, type AnimName } from "@/lib/train/sprites";
import { shortNames } from "@/lib/werewolf/story";
import { playOrder } from "./order";
import "./train.css";

/* ---------------------------- géométrie (unités : un wagon fait 200 de haut) ---------------------------- */
const CAR = { w: 212, h: 200, pitch: 208, roof: 189, floor: 49 }; // roof, floor : hauteur des pieds au-dessus du rail
const LOCO = { w: 415, h: 212, roof: 201, floor: 73, mid: 0.705, span: 200 }; // mid : milieu de la cabine
const NOSE = 28; // avant de la locomotive qui peut sortir de l'écran
const TAIL = 150; // place du pont cassé après le dernier wagon
const S = 172; // côté d'un sprite
const HEAD = 325; // du rail au-dessus de la tête d'un bandit sur le toit
const DECK = 45; // tablier visible sous le rail
const BRIDGE = { z: 0.9, tile: 293, end: 549, tall: 1503, edge: 238 }; // edge : fin du wagon après le dernier poteau
const TAG = 25; // hauteur d'une étiquette, en px
const UNDER = 34; // place sous le rail pour une deuxième rangée d'étiquettes, en px

type Dir = "droite" | "gauche";
const dirOf = (d: -1 | 1): Dir => (d === -1 ? "gauche" : "droite");
type P = RoomView["players"][number];
/** À terre après un tir : les pieds vers le tireur, la tête du côté où la balle l'a poussé. S'il s'est jeté au sol tout seul : la tête à l'opposé du regard. */
const lying = (p: Pick<P, "hit">, d: Dir): Dir => (p.hit ? dirOf(p.hit) : d === "droite" ? "gauche" : "droite");

type Play = { anim: AnimName; dir: Dir; holdMs: number; key: number };
type Fx = { key: number; kind: "eclair-tir" | "impact" | "poussiere"; x: number; y: number; w: number; dir: Dir };
type Shot = { key: number; x: number; y: number; w: number; dir: Dir };
type Out = { key: number; p: P; x: number; y: number; dir: -1 | 1 };

const CARD_ANIM: Record<Card, { anim: AnimName; hold: number }> = {
  move: { anim: "avance", hold: 950 },
  floor: { anim: "echelle", hold: 950 },
  turn: { anim: "demi-tour", hold: 0 },
  shoot: { anim: "tir", hold: 0 },
  reflex: { anim: "allonge", hold: 0 },
  horse: { anim: "cheval", hold: 1300 },
};

/** Un sprite animé. Rejoue l'animation à chaque changement de `play.key`. */
function Sprite({ p, play, speed }: { p: P; play?: Play; speed: number }) {
  const base: AnimName = p.stunned ? "allonge" : "normal";
  const [state, setState] = useState<{ anim: AnimName; frame: number; playing: boolean }>({ anim: base, frame: 0, playing: false });
  const key = play?.key ?? 0;
  useEffect(() => {
    if (!play) return;
    const a = ANIMS[play.anim];
    let frame = 0, elapsed = 0;
    let timer: ReturnType<typeof setTimeout>;
    setState({ anim: play.anim, frame: 0, playing: true });
    const dur = (f: number) => a.durations[f % a.durations.length] * speed;
    const tick = () => {
      elapsed += dur(frame);
      frame += 1;
      if (frame >= a.frames) {
        if (a.loop && elapsed < play.holdMs * speed) frame = 0;
        else {
          // fin : on garde la dernière image une fraction de seconde puis on revient à la pose de base
          timer = setTimeout(() => setState({ anim: base, frame: 0, playing: false }), 250 * speed);
          return;
        }
      }
      setState({ anim: play.anim, frame, playing: true });
      timer = setTimeout(tick, dur(frame));
    };
    timer = setTimeout(tick, dur(0));
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // la pose de base change (relevé / à terre) hors animation ; une balle interrompt tout
  useEffect(() => {
    setState((s) => (s.playing && !p.hit ? s : { anim: base, frame: 0, playing: false }));
  }, [base, p.hit]);
  // pendant l'animation on garde la direction de départ (utile pour le demi-tour)
  const d = state.playing && play ? play.dir : dirOf(p.dir);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={frameUrl(p.avatar, state.anim, state.anim === "allonge" ? lying(p, d) : d, state.frame)} alt="" draggable={false} />;
}

/** Préchargement des images d'un personnage (évite les clignotements à la 1re animation). */
function usePreload(chars: string) {
  useEffect(() => {
    const imgs: HTMLImageElement[] = [];
    for (const c of chars.split(","))
      for (const [name, a] of Object.entries(ANIMS))
        for (const d of ["droite", "gauche"] as Dir[])
          for (let i = 0; c && i < a.frames; i++) {
            const im = new Image();
            im.src = frameUrl(c, name as AnimName, d, i);
            imgs.push(im);
          }
    return () => void imgs;
  }, [chars]);
}

function Effect({ fx, speed }: { fx: Fx; speed: number }) {
  const e = EFFECTS[fx.kind];
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setFrame((f) => f + 1), e.durations[frame % e.durations.length] * 1.6 * speed);
    return () => clearTimeout(timer);
  }, [e, frame, speed]);
  if (frame >= e.frames) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="tw-fx" src={effectUrl(fx.kind, (e.dirs as readonly string[]).includes(fx.dir) ? fx.dir : e.dirs[0], frame)} alt="" style={{ left: fx.x, top: fx.y, width: fx.w }} />;
}

/** D'où vient la balle : trois traits et des pointes qui filent du tireur vers le corps. */
const From = ({ dir, size }: { dir: -1 | 1; size: number }) => (
  <svg className="tw-from" viewBox="0 0 60 44" width={size} height={size * 0.733} style={{ transform: dir === -1 ? "scaleX(-1)" : undefined }} aria-hidden="true">
    {["#21140f", "#ffd23e"].map((c, i) => <path key={c} d="M4 10h20M2 22h26M4 34h20M34 8l14 14-14 14" fill="none" stroke={c} strokeWidth={i ? 5 : 11} strokeLinecap="round" strokeLinejoin="round" />)}
  </svg>
);

export type StageRoom = Pick<RoomView, "players" | "cars" | "zones" | "phase" | "stepIndex" | "current" | "turn" | "detached" | "order" | "firstPlayer">;
type StageProps = {
  room: StageRoom;
  meId?: string | null;
  /** ralentit les animations (2 = deux fois plus lent) */
  speed?: number;
  /** taille maximale (1 : un wagon fait 200 px de haut) */
  max?: number;
  /** grandes étiquettes (écran de classe) */
  big?: boolean;
};

export default function TrainStage({ room, meId, speed = 1, max = 1.5, big }: StageProps) {
  const { t } = useLang();
  const box = useRef<HTMLDivElement>(null), scroller = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setSize((o) => (o.w === el.clientWidth && o.h === el.clientHeight ? o : { w: el.clientWidth, h: el.clientHeight }));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  usePreload(room.players.map((p) => p.avatar).join(","));

  /* ---------- le wagon qui vient de tomber reste dessiné le temps de sa chute ---------- */
  const fallen = (room.phase === "roundEnd" || room.phase === "end") && room.detached ? room.detached : null;
  const last = room.cars.length - 1, shownLast = fallen ? fallen.car : last;

  /* ---------- échelle : tout le train si c'est lisible, sinon il défile ---------- */
  const { k, x0, railY, contentW, scrolls, mini } = useMemo(() => {
    const train = LOCO.w - NOSE + shownLast * CAR.pitch + TAIL;
    const free = (h: number) => h - (big ? 34 : TAG) * 1.4, byH = (h: number) => Math.max(0.3, Math.min(free(h) / (HEAD + DECK), (free(h) - UNDER) / HEAD));
    const high = size.h > size.w * 0.95; // écran en hauteur : wagons plus grands
    const fit = size.w / train, low = Math.min(big ? 0.75 : high ? 0.95 : 0.62, size.w / ((high ? 2.9 : 3.1) * CAR.pitch)), mini = room.phase !== "lobby" && size.h >= 190;
    const tall = Math.min(max, byH(size.h));
    let k = Math.min(tall, fit), scrolls = false;
    if (fit < tall && fit < low * 0.85) {
      scrolls = true;
      k = Math.min(max, byH(size.h - (!mini ? 0 : big ? 76 : 50)), Math.max(low, size.w / (7.5 * CAR.pitch)));
      if (train * k <= size.w) scrolls = false;
    }
    const contentW = scrolls ? train * k : size.w;
    return { k, scrolls, contentW, x0: (scrolls ? 0 : Math.max(0, (size.w - train * k) / 2)) - NOSE * k, railY: size.h - Math.max(DECK * k, UNDER), mini: mini && scrolls };
  }, [size, shownLast, max, big, room.phase]);
  const tagH = big ? 34 : k > 0.85 ? 31 : TAG;
  const carX = useCallback((c: number) => x0 + (c === 0 ? 0 : LOCO.w - 4 + (c - 1) * CAR.pitch) * k, [x0, k]);

  /* ---------- pieds et étiquette de chaque bandit à bord ---------- */
  const pos = useMemo(() => {
    const out: Record<string, { x: number; y: number; floor: 0 | 1; row: number; n: number; car: number }> = {};
    const slotOf = (id: string) => room.players.find((p) => p.id === id)?.slot ?? 0;
    const place = (c: number, zones: string[][]) => {
      // place de gauche à droite dans le wagon, toit et intérieur confondus
      const inCar = zones.flat().sort((a, b) => slotOf(a) - slotOf(b));
      const mid = carX(c) + (c === 0 ? LOCO.w * LOCO.mid : CAR.w / 2) * k, span = (c === 0 ? LOCO.span : CAR.w * 0.86) * k, g = c === 0 ? LOCO : CAR;
      zones.forEach((zone, f) => inCar.filter((id) => zone.includes(id)).forEach((id, row) => {
        out[id] = { x: mid - span / 2 + (span * (inCar.indexOf(id) + 1)) / (inCar.length + 1), y: railY - (f ? g.roof : g.floor) * k, floor: f as 0 | 1, row: row % 3, n: zone.length, car: c };
      }));
    };
    for (let c = 0; c <= last; c++) place(c, [room.zones[`${c}-0`] ?? [], room.zones[`${c}-1`] ?? []]);
    if (fallen) place(fallen.car, [0, 1].map((f) => (fallen.riders ?? []).filter((id) => room.players.find((p) => p.id === id)?.floor === f)));
    return out;
  }, [room.zones, room.players, last, fallen, carX, railY, k]);

  /* ---------- animations à chaque nouvelle carte révélée ---------- */
  const prev = useRef<{ step: number; players: P[]; pos: typeof pos } | null>(null);
  const [plays, setPlays] = useState<Record<string, Play>>({});
  const [fxs, setFxs] = useState<Fx[]>([]), [shot, setShot] = useState<Shot | null>(null), [outs, setOuts] = useState<Out[]>([]);
  const [ladder, setLadder] = useState<{ x: number; y: number; key: number } | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const keys = useRef(1);
  useEffect(() => {
    const before = prev.current;
    prev.current = { step: room.stepIndex, players: room.players, pos };
    if (!before || room.phase !== "resolving" || room.stepIndex === before.step || !room.current || !k) return;
    const actor = room.players.find((p) => p.id === room.current!.playerId);
    const old = before.players.find((p) => p.id === actor?.id);
    const card = actor?.shown?.[room.current.pass] ?? null;
    if (!actor || !old || !card) return;
    const key = keys.current++, s = S * k;
    let { anim } = CARD_ANIM[card];
    if (old.stunned && card !== "reflex") anim = "normal"; // la carte sert juste à se relever
    if (card === "reflex") anim = old.stunned ? "tir" : "allonge";
    const dir = dirOf(card === "turn" && !old.stunned ? old.dir : actor.dir); // demi-tour : direction de départ
    setPlays((p) => ({ ...p, [actor.id]: { anim, dir, holdMs: CARD_ANIM[card].hold, key } }));

    const fx: Fx[] = [], here = pos[actor.id] ?? before.pos[actor.id];
    if (here && (anim === "avance" || anim === "cheval")) fx.push({ key: key * 10 + 1, kind: "poussiere", x: here.x - s * 0.25, y: here.y - s * 0.3, w: s * 0.5, dir: "droite" });
    if (here && anim === "echelle") setLadder({ x: here.x, y: railY - (here.car === 0 ? LOCO.roof : CAR.roof) * k, key });
    let hitId: string | null = null;
    // éjectés pendant cette étape : ils s'envolent du côté où ils étaient poussés
    const gone = room.players.flatMap((p): Out[] => {
      const o = before.players.find((x) => x.id === p.id), at = before.pos[p.id];
      return o?.status === "active" && p.status !== "active" && at ? [{ key: key * 10 + 5, p, x: at.x, y: at.y, dir: p.hit ?? p.dir }] : [];
    });
    if (gone.length) setOuts(gone);
    if (here && anim === "tir") {
      const [mx, my] = SPRITE.muzzle[dir], sign = dir === "gauche" ? -1 : 1, w = s * 0.7;
      const x = here.x + ((mx - SPRITE.footX) / SPRITE.size) * s, y = here.y + ((my - SPRITE.footY) / SPRITE.size) * s;
      fx.push({ key: key * 10 + 2, kind: "eclair-tir", x: x - (sign < 0 ? w : 0), y: y - w * 0.2, w, dir });
      const target = room.players.find((p) => {
        const o = before.players.find((q) => q.id === p.id);
        return o && p.id !== actor.id && ((!o.stunned && p.stunned) || (o.status === "active" && p.status !== "active"));
      });
      const at = target && before.pos[target.id];
      if (target && at) {
        hitId = target.id;
        fx.push({ key: key * 10 + 3, kind: "impact", x: at.x - s * 0.22, y: at.y - s * 0.55, w: s * 0.45, dir: "droite" });
      }
      // la balle, du canon jusqu'à la cible (ou dans le vide)
      const len = Math.max(24, at ? Math.abs(at.x - x) : 4 * CAR.pitch * k);
      setShot({ key, x: sign < 0 ? x - len : x, y, w: len, dir });
    }
    if (fx.length) setFxs((cur) => [...cur.slice(-8), ...fx]);
    // un train qui défile suit celui qui joue, puis celui qui est touché
    setFocus(actor.id);
    if (hitId) setTimeout(() => setFocus(hitId), 450 * speed);
  }, [room.stepIndex, room.phase, room.current, room.players, pos, k, railY, speed]);
  useEffect(() => {
    if (!outs.length) return;
    const timer = setTimeout(() => setOuts([]), 1500 * speed);
    return () => clearTimeout(timer);
  }, [outs, speed]);
  // l'animation finie : le prochain à jouer ; hors révélation : soi, sinon la queue du train
  const turnId = room.turn?.playerId ?? null;
  useEffect(() => {
    if (room.phase !== "resolving") {
      setFocus(!fallen && meId && pos[meId] ? meId : "");
      // fin de partie : la chute du dernier wagon, puis ceux qui restent à bord
      const left = room.phase === "end" && room.players.find((p) => p.status === "active");
      if (!left) return;
      const timer = setTimeout(() => setFocus(left.id), fallen ? 3200 * speed : 0);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => setFocus(turnId), room.current ? 2100 * speed : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.phase, room.stepIndex, turnId, meId, speed]);
  const focusX = focus === null ? undefined : focus && pos[focus] ? pos[focus].x : carX(shownLast) + (CAR.w / 2) * k;
  useEffect(() => {
    if (scrolls && focusX !== undefined) scroller.current?.scrollTo({ left: Math.max(0, focusX - size.w / 2), behavior: "smooth" });
  }, [focusX, scrolls, size.w]);

  /* ---------- le train entier en petit : wagons à l'écran ---------- */
  const [seen, setSeen] = useState<[number, number]>([0, 0]);
  const look = useCallback(() => {
    const l = scroller.current?.scrollLeft ?? 0, inView = Array.from({ length: shownLast + 1 }, (_, c) => c).filter((c) => { const m = carX(c) + (c ? CAR.w / 2 : LOCO.w * LOCO.mid) * k; return m > l && m < l + size.w; });
    setSeen((o) => { const n: [number, number] = [inView[0] ?? 0, inView.at(-1) ?? 0]; return o[0] === n[0] && o[1] === n[1] ? o : n; });
  }, [carX, k, shownLast, size.w]);
  useEffect(look, [look]);

  const names = useMemo(() => shortNames(room.players), [room.players]);
  const rank = useMemo(() => new Map(room.phase === "planning" || room.phase === "resolving" ? playOrder(room).map((p, i) => [p.id, i + 1]) : []), [room]);
  const tile = Math.round(BRIDGE.tile * BRIDGE.z * k), z = tile / BRIDGE.tile, endX = Math.round(carX(last) + (last === 0 ? LOCO.w : CAR.w) * k - BRIDGE.edge * z), deckY = railY - 6 * k;
  const s = S * k;
  // la scène change de taille : tout se replace d'un coup, sans glisser
  const geo = `${k}|${railY}|${x0}`, lastGeo = useRef(geo), still = lastGeo.current !== geo;
  useEffect(() => { lastGeo.current = geo; });

  const wagon = (c: number, style: CSSProperties) => (
    <div key={c} className="tw-car" style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/train/${c ? "wagon" : "locomotive"}.webp`} alt={c ? `${t("Wagon", "Car")} ${c}` : "Locomotive"} draggable={false} />
      {c > 0 && <b style={{ fontSize: Math.max(11, 17 * k) }}>{c}{room.cars[c] != null && ` · ${room.cars[c]} $`}</b>}
    </div>
  );
  const carStyle = (c: number): CSSProperties => ({ left: carX(c), top: railY - (c ? CAR.h : LOCO.h) * k, width: (c ? CAR.w : LOCO.w) * k, height: (c ? CAR.h : LOCO.h) * k });
  const bandit = (p: P, dx = 0, dy = 0) => {
    const at = pos[p.id];
    if (!at) return null;
    return (
      <div key={p.id} className={`tw-bandit ${p.id === meId ? "me" : ""} ${p.id === turnId && room.phase === "resolving" ? "turn" : ""}`} style={{ left: at.x - dx - s / 2, top: at.y - dy - (SPRITE.footY / SPRITE.size) * s, width: s, height: s }}>
        <Sprite p={p} play={plays[p.id]} speed={speed} />
        {p.stunned && !!p.hit && <span className="tw-hit" style={{ left: `${50 - p.hit * 47}%` }}><From dir={p.hit} size={Math.max(24, s * 0.27)} /></span>}
      </div>
    );
  };
  const tag = (p: P) => {
    const at = pos[p.id];
    if (!at) return null;
    const loot = p.loot.reduce((a, b) => a + b, 0), down = p.stunned && room.phase !== "lobby";
    const top = at.floor ? at.y - s * (down && at.n === 1 ? 0.36 : 0.74) - tagH - at.row * (tagH - 1) : railY - CAR.h * 0.24 * k + at.row * (tagH - 1);
    return (
      <span key={p.id} className={`tw-tag ${p.id === meId ? "me" : ""} ${p.id === turnId && room.phase === "resolving" ? "turn" : ""}`} style={{ left: at.x, top }}
        title={`${p.name}${down ? (p.hit ? t(" (à terre, touché)", " (down, hit)") : t(" (à terre, s'est jeté au sol)", " (down, dived)")) : ""}`}>
        {down && p.dir === -1 && <i className="tw-gaze l" role="img" aria-label={t("regarde à gauche", "facing left")} />}
        {rank.has(p.id) && <b>{rank.get(p.id)}</b>}
        {p.id === meId ? t("Toi", "You") : names[p.id]}
        {loot > 0 && at.n < 3 && k > 0.45 && <small>{loot} $</small>}
        {room.phase === "planning" && p.ready && <Tick />}
        {down && p.dir === 1 && <i className="tw-gaze r" role="img" aria-label={t("regarde à droite", "facing right")} />}
      </span>
    );
  };
  const riders = fallen ? room.players.filter((p) => fallen.riders?.includes(p.id)) : [];
  const aboard = room.players.filter((p) => p.status === "active" && !riders.includes(p));

  return (
    <div className={`tw-stage ${big ? "big" : ""} ${still ? "still" : ""}`} ref={box} style={{ "--slow": speed, "--tag": `${tagH}px` } as CSSProperties}>
      {mini && <Mini room={room} meId={meId} last={last} seen={seen} go={(c) => scroller.current?.scrollTo({ left: Math.max(0, carX(c) + (c ? CAR.w / 2 : LOCO.w / 2) * k - size.w / 2), behavior: "smooth" })} />}
      <div className="tw-scroll" ref={scroller} onScroll={look} style={{ overflowX: scrolls ? "auto" : "hidden" }} tabIndex={scrolls ? 0 : undefined} role="group" aria-label={t("Le train", "The train")}>
        {size.w > 0 && (
          <div className="tw-world" style={{ width: contentW }}>
            <i className="tw-bridge" style={{ width: Math.max(0, endX), top: deckY, height: BRIDGE.tall * z, backgroundSize: `${tile}px auto` }} />
            <i key={`b${last}`} className={`tw-break ${fallen ? "shake" : ""}`} style={{ left: endX, top: deckY, width: BRIDGE.end * z, height: BRIDGE.tall * z }} />
            {last > 0 && !fallen && room.phase !== "lobby" && (
              <p className="tw-sign" style={{ left: carX(last) + (CAR.w + 2) * k, top: railY - 176 * k, width: Math.max(74, (TAIL - 8) * k), "--post": `${70 * k}px`, fontSize: Math.max(12, Math.min(big ? 24 : 18, 19 * k)) } as CSSProperties}>{t("Tombe à la fin de la manche", "Falls at the end of the round")}</p>
            )}
            {Array.from({ length: last + 1 }, (_, c) => wagon(c, carStyle(c)))}
            {ladder && (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={`l${ladder.key}`} className="tw-ladder" src={trainUrl("echelle")} alt="" style={{ left: ladder.x, top: ladder.y - 8 * k, height: 152 * k }} />
            )}
            {aboard.map((p) => bandit(p))}
            {fallen && (
              <div key={`f${fallen.car}`} className="tw-falling" style={carStyle(fallen.car)}>
                {wagon(fallen.car, { left: 0, top: 0, width: "100%", height: "100%" })}
                {riders.map((p) => bandit(p, carX(fallen.car), railY - CAR.h * k))}
              </div>
            )}
            {outs.map(({ key, p, x, y, dir }) => (
              <div key={key + p.id} className="tw-bandit tw-out" style={{ left: x - s / 2, top: y - (SPRITE.footY / SPRITE.size) * s, width: s, height: s, "--to": dir } as CSSProperties}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={frameUrl(p.avatar, "allonge", dirOf(dir), 0)} alt="" />
              </div>
            ))}
            {shot && <i key={`s${shot.key}`} className={`tw-shot ${shot.dir}`} style={{ left: shot.x, top: shot.y, width: shot.w, height: Math.max(4, 8 * k) }} />}
            {fxs.map((fx) => <Effect key={fx.key} fx={fx} speed={speed} />)}
            {aboard.map(tag)}
          </div>
        )}
      </div>
    </div>
  );
}

/** Tout le train en petit ; toucher un wagon y amène la vue. */
function Mini({ room, meId, last, seen, go }: { room: StageRoom; meId?: string | null; last: number; seen: [number, number]; go: (c: number) => void }) {
  const { t } = useLang();
  return (
    <div className="tw-mini" style={{ "--n": last + 1 } as CSSProperties}>
      {Array.from({ length: last + 1 }, (_, c) => {
        const inside = [1, 0].flatMap((f) => (room.zones[`${c}-${f}`] ?? []).map((id) => ({ f, p: room.players.find((p) => p.id === id)! }))).filter((x) => x.p);
        inside.sort((a, b) => a.p.slot - b.p.slot);
        const label = `${c ? `${t("Wagon", "Car")} ${c}` : "Locomotive"}${inside.length ? ` : ${inside.map((x) => x.p.name).join(", ")}` : ""}`;
        return (
          <button key={c} type="button" onClick={() => go(c)} aria-label={label} title={label} className={`${c >= seen[0] && c <= seen[1] ? "seen" : ""} ${c === last && c > 0 ? "last" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {inside.slice(0, 3).map(({ p, f }) => <img key={p.id} src={portraitUrl(p.avatar)} alt="" className={`${f ? "up" : ""} ${p.id === meId ? "me" : ""}`} />)}
            {inside.length > 3 && <b>+{inside.length - 3}</b>}
          </button>
        );
      })}
    </div>
  );
}
