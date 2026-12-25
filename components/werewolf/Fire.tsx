"use client";
/** Autour du feu : la place du village, de jour ou de nuit, et les joueurs en cercle. Sert aux joueurs, au maître du jeu et au formateur. */
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import AvatarView from "@/components/AvatarView";
import { Head } from "@/components/party/Shell";
import { useLang } from "@/lib/i18n";
import type { Role, RoomView } from "@/lib/werewolf/logic";
import { ring, sizes } from "@/lib/werewolf/ring";
import { shortNames } from "@/lib/werewolf/story";
import { RoleArt, roleName } from "./Parts";

type Box = { W: number; H: number; x: number; y: number; sw: number; sh: number; corner: number };
/** place du feu dans l'image du décor (parts de sa largeur et de sa hauteur) et proportions de l'image */
const FLAME = { x: 0.5, y: 0.475, ratio: 1.5 };

/** Le décor couvre tout l'écran, avec son feu exactement au milieu du cercle. */
function skyStyle({ x, y, W, sw, sh }: Box, h: number): CSSProperties {
  const cx = x + W / 2, cy = y + h / 2;
  const w = Math.max(cx / FLAME.x, (sw - cx) / (1 - FLAME.x), (FLAME.ratio * cy) / FLAME.y, (FLAME.ratio * (Math.max(sh, y + h) - cy)) / (1 - FLAME.y));
  return { backgroundSize: `${w}px auto`, backgroundPosition: `${cx - w * FLAME.x}px ${cy - (w / FLAME.ratio) * FLAME.y}px` };
}

export type Marks = {
  /** joueurs que l'on peut toucher */
  pick?: { can: (id: string) => boolean; on: (id: string) => void; label: (name: string) => string };
  chosen?: string | null;
  /** rôles à montrer en toutes lettres (sinon seulement ceux des morts) */
  roles?: boolean;
  /** rôle connu de moi seul (ma meute) */
  secret?: (id: string) => Role | null;
  votes?: boolean;
  /** la nuit, les joueurs dorment dans l'ombre */
  asleep?: boolean;
  /** maître du jeu : le rôle réveillé en ce moment */
  awake?: Role | null;
};

export default function Fire({ room, night, say, children, marks }: { room: RoomView; night: boolean; say: ReactNode; children?: ReactNode; marks: Marks }) {
  const { t, lang } = useLang();
  const stage = useRef<HTMLDivElement>(null), place = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const measure = useCallback(() => {
    const s = stage.current, p = place.current;
    if (!s || !p) return;
    // hauteur libre, sans l'agrandissement demandé pour une foule
    const grown = p.style.minHeight;
    p.style.minHeight = "";
    const a = s.getBoundingClientRect(), b = p.getBoundingClientRect();
    const corner = Math.max(0, ...[...s.querySelectorAll<HTMLElement>(".lg-panel")].map((e) => e.offsetHeight));
    const next = { W: p.clientWidth, H: p.clientHeight, x: b.left - a.left, y: b.top - a.top + s.scrollTop, sw: s.clientWidth, sh: s.clientHeight, corner };
    p.style.minHeight = grown;
    setBox((old) => (old && (Object.keys(next) as (keyof Box)[]).every((k) => Math.abs(old[k] - next[k]) < 1) ? old : next));
  }, []);
  // à chaque changement de contenu (annonce, panneaux), puis quand la fenêtre change de taille
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const o = new ResizeObserver(measure);
    o.observe(stage.current!); o.observe(place.current!);
    return () => o.disconnect();
  }, [measure]);

  // moi devant, les autres à la suite
  const mine = room.players.findIndex((p) => p.id === room.me?.id);
  const order = mine > 0 ? [...room.players.slice(mine), ...room.players.slice(0, mine)] : room.players;
  // mêmes seuils que @container dans werewolf.css
  const big = !!box && box.sw >= 1000 && box.sh >= 560;
  const n = order.length;
  const circle = useMemo(() => (box && box.W > 0 ? ring(n, box.W, box.H, big, big ? { w: 330, h: box.corner + 30 } : { w: 0, h: 0 }) : null), [box, big, n]);
  const names = shortNames(room.players);
  const sky = box && circle ? skyStyle(box, circle.h) : undefined;

  return (
    <div className={`lg-stage ${night ? "night" : "day"} ${big ? "big" : ""} ${circle?.compact ? "compact" : ""}`} ref={stage}>
      <div className="lg-in">
        <div className="lg-sky" aria-hidden="true" style={box && circle ? { height: Math.max(box.sh, box.y + circle.h) } : undefined}><i className="jour" style={sky} /><i className="nuit" style={sky} /></div>
        <div className="lg-say" role="status">{say}</div>
        <div className="lg-ring" ref={place} style={circle && box && circle.h > box.H + 1 ? { minHeight: circle.h } : undefined}>
          {circle && order.map((p, i) => {
            const { x, y, b, w } = circle.seats[i], { label, votes } = sizes(big, circle.compact), me = p.id === room.me?.id;
            const role = p.role && (marks.roles || !p.alive) ? p.role : marks.secret?.(p.id) ?? null;
            const from = marks.votes ? room.players.filter((v) => room.votes[v.id] === p.id) : [], fit = Math.max(1, Math.floor((w - 24) / ((votes || 1) * 0.72)));
            const can = !!marks.pick?.can(p.id), chosen = marks.chosen === p.id;
            const body = (
              <>
                <span className="lg-body" style={{ width: b, height: b }}>
                  {p.look ? <AvatarView avatar={p.look} size={b} crop={circle.compact ? "tete" : undefined} /> : <span className="lg-none">{names[p.id][0]}</span>}
                  {role && <RoleArt role={role} className="lg-badge" />}
                  {circle.compact && from.length > 0 && <b className="lg-tally">{from.length}</b>}
                </span>
                <span className="lg-name">{me ? t("Toi", "You") : names[p.id]}</span>
                {circle.compact ? null : from.length > 0
                  ? <span className="lg-votes">{from.slice(0, from.length > fit ? Math.max(1, fit - 1) : fit).map((v) => <Head key={v.id} p={v} size={votes - 3} />)}{from.length > fit && <b>+{from.length - Math.max(1, fit - 1)}</b>}</span>
                  : role && <span className="lg-role">{roleName(role, lang)}</span>}
              </>
            );
            const cls = `lg-p ${me ? "me" : ""} ${p.alive ? "" : "dead"} ${chosen ? "chosen" : ""} ${marks.asleep ? "asleep" : ""} ${marks.pick && !can && !(p.role && p.role === marks.awake) ? "rest" : ""}`;
            const style = { left: x, top: y, width: w, height: b + label + votes, "--b": `${b}px`, zIndex: Math.round(y) } as CSSProperties;
            const about = [names[p.id], !p.alive && t("mort", "dead"), role && roleName(role, lang), from.length > 0 && t(`votes : ${from.map((v) => names[v.id]).join(", ")}`, `votes: ${from.map((v) => names[v.id]).join(", ")}`)].filter(Boolean).join(", ");
            return can
              ? <button key={p.id} type="button" className={cls} style={style} aria-pressed={chosen} aria-label={`${marks.pick!.label(names[p.id])} (${about})`} onClick={() => marks.pick!.on(p.id)}>{body}</button>
              : <div key={p.id} className={cls} style={style} role="img" aria-label={about}>{body}</div>;
          })}
        </div>
        {children}
      </div>
    </div>
  );
}
