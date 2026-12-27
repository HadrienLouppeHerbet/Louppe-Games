"use client";
/** La séance d'identification : les joueurs alignés sur les marches du commissariat. Sert aux élèves, à l'écran de projection et au formateur. */
import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import AvatarView from "@/components/AvatarView";
import { Head } from "@/components/party/Shell";
import { useLang } from "@/lib/i18n";
import { fitText, heights, lineup, stageOrder } from "@/lib/imposter/lineup";
import type { RoomView } from "@/lib/imposter/logic";
import { shortNames } from "@/lib/werewolf/story";

/** bord avant de l'estrade dans l'image du décor (part de sa hauteur) et proportions de l'image */
const FLOOR = 0.815, RATIO = 1.5;

export type Marks = {
  /** voter : toucher un suspect */
  pick?: { on: (id: string) => void; me: string };
  chosen?: string | null;
  /** votes à montrer (votant → accusé) */
  votes?: Record<string, string>;
  /** suspects sous le projecteur */
  lit?: string[];
  /** points gagnés (fin de partie) */
  gains?: Record<string, number>;
};

export default function Stage({ room, marks }: { room: RoomView; marks: Marks }) {
  const { t } = useLang();
  const stage = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ W: number; H: number; top: number; big: boolean } | null>(null);
  const measure = useCallback(() => {
    const e = stage.current;
    if (!e) return;
    const top = parseFloat(getComputedStyle(e).getPropertyValue("--top")) || 0, W = e.clientWidth, H = Math.floor(e.getBoundingClientRect().height);
    const next = { W, H, top, big: W >= 900 && H >= 420 };
    setBox((o) => (o && o.W === next.W && o.H === next.H && o.top === top ? o : next));
  }, []);
  useLayoutEffect(() => {
    measure();
    const o = new ResizeObserver(measure);
    o.observe(stage.current!);
    return () => o.disconnect();
  }, [measure]);

  const names = shortNames(room.players), byId = new Map(room.players.map((p) => [p.id, p]));
  const ids = stageOrder(room), clues = new Map(room.clues.filter((c) => c.round === room.round).map((c) => [c.playerId, c]));
  const out = new Map(room.history.filter((h) => h.playerId).map((h) => [h.playerId!, h.wasImposter]));
  const guilty = new Set(room.phase === "end" ? room.reveal?.imposterIds : []);
  const showVotes = !!marks.votes;
  const pad = 10, l = box && box.W > 0 ? lineup(ids.length, box.W - pad * 2, box.H - box.top, box.big, showVotes) : null;
  const total = l && box ? box.top + l.h : 0;

  // le décor couvre toute la scène, le bord de l'estrade juste sous les pieds de la dernière rangée
  const wall = (): CSSProperties | undefined => {
    if (!l || !box) return undefined;
    const floor = box.top + l.spots[l.spots.length - 1].feet + 6;
    const h = Math.max(floor / FLOOR, (total - floor) / (1 - FLOOR), box.W / RATIO);
    return { backgroundSize: `auto ${h}px`, backgroundPosition: `50% ${floor - h * FLOOR}px` };
  };

  return (
    <div className={`im-stage ${box?.big ? "big" : ""} ${l && l.w < (box!.big ? 140 : 86) ? "tight" : ""}`} ref={stage}>
      {l && box && (
        <div className="im-in" style={{ height: total, ...wall() }}>
          {Array.from({ length: l.rows - 1 }, (_, r) => <i key={r} className="im-step" style={{ top: box.top + l.spots[r * l.cols].feet }} />)}
          {ids.map((id, i) => {
            if (room.currentSpeaker !== id && !marks.lit?.includes(id)) return null;
            const { x, feet } = l.spots[i], h = l.rows === 1 ? box.top + feet : l.b + heights(box.big, showVotes).clue;
            return <i key={id} className={`im-beam ${guilty.has(id) ? "guilty" : ""}`} style={{ left: pad + x, top: box.top + feet - h, width: l.b * 1.45, height: h + 12 }} />;
          })}
          {ids.map((id, i) => {
            const p = byId.get(id)!, { x, feet } = l.spots[i], { clue: ch } = heights(box.big, showVotes);
            const me = id === room.me?.id, turn = room.currentSpeaker === id, said = clues.get(id);
            const waiting = room.phase === "clues" && p.alive && !turn && !said;
            const lit = turn || !!marks.lit?.includes(id), chosen = marks.chosen === id;
            const can = !!marks.pick && p.alive && marks.pick.me !== id;
            const stamp = guilty.has(id) || out.get(id) ? t("Imposteur", "Imposter") : out.has(id) ? t("Hors jeu", "Out") : null;
            const text = turn ? (me ? t("À toi !", "Your turn!") : "…") : !said ? null : said.text ?? "OK";
            const base = box.big ? 29 : 19, wide = Math.min(l.w * (box.big ? 1 : 1.04), 330);
            const from = marks.votes ? room.players.filter((v) => marks.votes![v.id] === id) : [], hs = box.big ? 34 : 24, fit = Math.max(1, Math.floor((l.w - 22) / (hs * 0.72)));
            const shown = from.slice(0, from.length > fit ? Math.max(1, fit - 1) : fit), gain = marks.gains?.[id];
            const about = [
              me ? t("toi", "you") : names[id], turn && t("en train de donner son indice", "giving a clue"),
              said && (said.text === "—" ? t("a passé son tour", "skipped") : said.text ? t(`indice : ${said.text}`, `clue: ${said.text}`) : t("a donné son indice", "gave a clue")),
              stamp, room.phase === "voting" && p.voted && t("a voté", "has voted"),
              from.length > 0 && t(`accusé par ${from.map((v) => names[v.id]).join(", ")}`, `accused by ${from.map((v) => names[v.id]).join(", ")}`), gain && `+${gain}`,
            ].filter(Boolean).join(", ");
            const cls = `im-p ${me ? "me" : ""} ${turn ? "turn" : ""} ${lit ? "lit" : ""} ${waiting ? "wait" : ""} ${p.alive ? "" : "out"} ${chosen ? "chosen" : ""}`;
            const style = { left: pad + x - l.w / 2, top: box.top + feet - l.b - ch, width: l.w, height: l.b + ch + heights(box.big, showVotes).label, "--b": `${l.b}px`, "--clue": `${ch}px`, zIndex: turn || chosen ? 3 : 2 } as CSSProperties;
            const body = (
              <>
                <span className={`im-body ${turn && l.rows === 1 && box.big ? "front" : ""}`}>
                  {p.look ? <AvatarView avatar={p.look} size="100%" /> : <span className="im-none">{names[id][0]}</span>}
                  {text && <b className="im-say" style={{ maxWidth: wide, fontSize: fitText(text, wide - 8, base) }}>{text}</b>}
                </span>
                {stamp && <span className="im-stamp" style={{ fontSize: Math.max(11, Math.min(l.w * 0.15, l.b * 0.17, 32)) }}>{stamp}</span>}
                {chosen && <img className="im-glass" src="/imposter/loupe.webp" alt="" /> /* eslint-disable-line @next/next/no-img-element */}
                <span className="im-foot">
                  <span className="im-name"><span>{me ? t("Toi", "You") : names[id]}</span>{room.phase === "voting" && p.voted && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.500" /></svg>}{gain ? <em>+{gain}</em> : null}</span>
                  {from.length > 0 && <span className="im-votes">{shown.map((v) => <Head key={v.id} p={v} size={hs} />)}{from.length > shown.length && <b>+{from.length - shown.length}</b>}</span>}
                </span>
              </>
            );
            return can
              ? <button key={id} type="button" className={cls} style={style} aria-pressed={chosen} aria-label={t(`Soupçonner ${about}`, `Suspect ${about}`)} onClick={() => marks.pick!.on(id)}>{body}</button>
              : <div key={id} className={cls} style={style} role="img" aria-label={about}>{body}</div>;
          })}
        </div>
      )}
    </div>
  );
}
