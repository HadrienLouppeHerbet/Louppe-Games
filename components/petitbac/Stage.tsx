"use client";
/** Petit Bac, le plateau télé : enseigne de la lettre, chrono, écrans des catégories, joueurs sur la scène, buzzer. */
import type { ReactNode } from "react";
import AvatarView from "@/components/AvatarView";
import Confetti from "@/components/Confetti";
import { Scores, short, useLeft, type PP } from "@/components/party/Shell";
import { useLang } from "@/lib/i18n";
import { CATS, type Cat, type RoomView } from "@/lib/petitbac/logic";

export const useCat = () => {
  const { t } = useLang();
  return (c: string) => { const k = CATS[c as Cat]; return k ? { name: t(k[0], k[1]), icon: k[2] as string } : { name: c, icon: "✏️" }; };
};
const ICONS = {
  ok: <path d="M5 12.5l4.5 4.5L19 7.5" />, no: <path d="M6 6l12 12M18 6L6 18" />,
  judge: <><path d="M13.5 3.5l7 7M10 7l7 7M11.7 5.2L8.3 8.8M18.7 12.2l-3.5 3.5M12 10l-8 8 2 2 8-8" /><path d="M13 21h8" /></>,
};
export const Ico = ({ n }: { n: keyof typeof ICONS }) => <svg className="pb-ico" viewBox="0 0 24 24" aria-hidden="true">{ICONS[n]}</svg>;

/** Temps restant ; rouge sur les dix dernières secondes. */
export function Time({ room, icon }: { room: RoomView; icon?: boolean }) {
  const s = useLeft(room.endsAt, room.serverNow);
  if (s === null) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <span className={`pb-time ${s <= 10 ? "low" : ""}`} role="timer">{icon && <img src="/petitbac/chrono.webp" alt="" />}{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>;
}
/** L'enseigne à ampoules, avec la lettre du tour. */
export function Sign({ letter }: { letter: string }) {
  const { t } = useLang();
  return <div className="pb-sign" role="img" aria-label={t(`Lettre ${letter}`, `Letter ${letter}`)}><b key={letter}>{letter}</b></div>;
}
/** Un écran de catégorie. */
export function Tile({ name, state, children, note, as: Tag = "div" }: { name: string; state?: "ok" | "bad" | "off"; children?: ReactNode; note?: ReactNode; as?: "div" | "label" }) {
  return <Tag className={`pb-tile ${state ?? ""}`}><span><b>{name}</b>{note ?? (state === "ok" ? <Ico n="ok" /> : state === "bad" ? <Ico n="no" /> : null)}</span>{children}</Tag>;
}
export const grid = (n: number) => ({ "--rows": Math.ceil(n / 2) }) as React.CSSProperties;

const Body = ({ p }: { p: Pick<PP, "name" | "look"> }) => (p.look ? <AvatarView avatar={p.look} size="100%" /> : <span className="pb-initial" aria-hidden="true">{p.name[0]}</span>);
/** Les joueurs sur la scène ; `done` : ceux qui ont fini d'écrire. */
export function Cast({ room }: { room: RoomView }) {
  const { t } = useLang(), n = room.players.length;
  return (
    <ul className={`pb-cast ${n > 16 ? "crowd" : n > 6 ? "many" : ""}`} aria-label={t("Joueurs", "Players")}>
      {room.players.map((p) => {
        const done = room.done.includes(p.id), me = p.id === room.me?.id;
        return <li key={p.id} className={`${done ? "done" : ""} ${me ? "me" : ""}`}><Body p={p} /><span><b>{me ? t("Toi", "You") : short(p.name)}</b><i>{p.score}</i></span>{done && <em role="img" aria-label={t("a fini", "is done")}><Ico n="ok" /></em>}</li>;
      })}
    </ul>
  );
}
/** Bandeau de la catégorie qu'on vérifie, ou des points. */
export function Banner({ room, title, sub }: { room: RoomView; title: ReactNode; sub?: ReactNode }) {
  return <div className="pb-banner"><b className="pb-letter">{room.letter}</b><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div><Time room={room} /></div>;
}
/** Les réponses de la catégorie : un pupitre par joueur. */
export function Answers({ room, buttons }: { room: RoomView; buttons?: (r: RoomView["rows"][number]) => ReactNode }) {
  const { t } = useLang();
  return (
    <ul className={`pb-answers ${room.rows.length > 6 ? "many" : ""}`} style={grid(room.rows.length)}>
      {room.rows.map((r) => {
        const p = room.players.find((x) => x.id === r.id);
        const why = !r.can ? t(`ne va pas avec ${room.letter}`, `doesn't fit ${room.letter}`) : [r.refused && t("refusé", "refused"), r.contests > 0 && t(`${r.contests} contre`, `${r.contests} against`)].filter(Boolean).join(", ");
        return <li key={r.id} className={r.refused ? "no" : ""}><span className="pb-face">{p && <Body p={p} />}</span><div><small>{r.id === room.me?.id ? t("Toi", "You") : short(r.name)}{why && <em> · {why}</em>}</small><strong className={r.text.length > 14 ? "l" : ""}>{r.text}</strong></div>{r.can && buttons?.(r)}</li>;
      })}
    </ul>
  );
}
export const gained = (room: RoomView, id: string) => (room.lines[id] ?? []).reduce((n, l) => n + l.pts, 0);
/** Fin de partie : le podium sur la scène, puis tout le classement. */
export function Podium({ room }: { room: RoomView }) {
  const { t } = useLang();
  const list = [...room.players].sort((a, b) => b.score - a.score), won = room.players.filter((p) => room.winners.includes(p.id));
  const top = list.slice(0, 3).map((p) => ({ p, rank: 1 + list.filter((o) => o.score > p.score).length }));
  const names = won.map((p) => (p.id === room.me?.id ? t("Toi", "You") : short(p.name)));
  const title = !won.length ? t("Partie terminée", "Game over") : won.length > 3 ? t(`${won.length} joueurs à égalité !`, `${won.length} players tied!`) : won.length > 1 ? t(`Égalité : ${names.join(", ")}`, `It's a tie: ${names.join(", ")}`)
    : won[0].id === room.me?.id ? t("Tu as gagné !", "You win!") : t(`${names[0]} a gagné !`, `${names[0]} wins!`);
  return (
    <div className="pb-end">
      {!!won.length && <Confetti />}
      <h2 className="pb-title">{title}</h2>
      {!!won.length && <ol className="pb-podium">{top.map(({ p, rank }) => <li key={p.id} className={`r${rank}`}><Body p={p} /><span>{p.id === room.me?.id ? t("Toi", "You") : short(p.name)}</span><div><b>{rank}</b><small>{p.score} pts</small></div></li>)}</ol>}
      <div className="pt-card"><Scores room={room} /></div>
    </div>
  );
}
