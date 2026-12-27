"use client";
/** Gribouille, la palissade : joueurs qui regardent par-dessus les planches, mot peint, dessins affichés. Élèves, écran de classe et fin de partie. */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import AvatarView from "@/components/AvatarView";
import Confetti from "@/components/Confetti";
import { Scores, short, type PP } from "@/components/party/Shell";
import { allowsHat, type AvatarConfig } from "@/lib/avatar/avatar";
import { halves, lastWords, seats } from "@/lib/gribouille/crowd";
import type { RoomView } from "@/lib/gribouille/logic";
import { useLang } from "@/lib/i18n";
import { shortNames } from "@/lib/werewolf/story";
import Sketch from "./Sketch";

/** Celui qui dessine porte le béret (sauf les animaux déjà costumés). */
const painter = (a: AvatarConfig): AvatarConfig => (allowsHat(a.animal) ? { ...a, hat: "beret" } : a);
export function Body({ p, paints }: { p: Pick<PP, "name" | "look">; paints?: boolean }) {
  return p.look ? <AvatarView avatar={paints ? painter(p.look) : p.look} size="100%" /> : <span className="gb-none" aria-hidden="true">{p.name[0]}</span>;
}
/** Vrai quand l'écran correspond à la règle CSS. */
export function useMedia(query: string) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(query), f = () => setOn(m.matches);
    f(); m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, [query]);
  return on;
}
/**
 * Clavier du téléphone ouvert : la partie encore visible de l'écran (haut et hauteur), pour y garder le dessin et la réponse ; sinon null.
 * iPhone : la page garde sa taille et glisse. Android : elle peut aussi rétrécir. On compare donc avec la plus grande hauteur vue.
 */
export function useKeyboard() {
  const [box, setBox] = useState<{ top: number; height: number } | null>(null);
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    let width = window.innerWidth, max = window.innerHeight;
    const f = () => {
      if (window.innerWidth !== width) { width = window.innerWidth; max = 0; }
      max = Math.max(max, window.innerHeight, v.height);
      const typing = document.activeElement?.tagName === "INPUT" && v.scale < 1.05 && max - v.height > 140 && window.matchMedia("(pointer: coarse)").matches;
      const next = typing ? { top: Math.round(v.offsetTop), height: Math.round(v.height) } : null;
      setBox((o) => (o?.top === next?.top && o?.height === next?.height ? o : next));
    };
    const later = () => setTimeout(f, 60);
    f();
    v.addEventListener("resize", f); v.addEventListener("scroll", f);
    document.addEventListener("focusin", later); document.addEventListener("focusout", later);
    return () => { v.removeEventListener("resize", f); v.removeEventListener("scroll", f); document.removeEventListener("focusin", later); document.removeEventListener("focusout", later); };
  }, []);
  return box;
}

/** Ceux qui devinent, la tête au-dessus des planches, avec leur dernière réponse. */
export function Crowd({ room, cap }: { room: RoomView; cap: number }) {
  const { t } = useLang();
  const prev = useRef<string[]>([]);
  const names = shortNames(room.players), byId = new Map(room.players.map((p) => [p.id, p]));
  const ids = seats(prev.current, room.players.map((p) => p.id).filter((id) => id !== room.drawer && id !== room.me?.id), room.feed, cap);
  useEffect(() => { prev.current = ids; });
  const said = lastWords(room.feed);
  return <>{halves(ids).map((side, k) => (
    <ul key={k} className="gb-side" style={{ "--n": Math.max(1, side.length) } as CSSProperties} aria-label={t("Joueurs", "Players")} aria-live="polite">
      {side.map((id) => {
        const p = byId.get(id)!, f = room.found.find((x) => x.id === id), text = f ? (room.phase === "reveal" ? `+${f.pts}` : t("Trouvé !", "Got it!")) : said.get(id);
        return (
          <li key={id} className={f ? "ok" : ""}>
            {text && <b key={text} className={`gb-bub ${text.length > 9 ? "l" : ""}`} title={text}><span>{text}</span></b>}
            <span className="gb-peek" aria-hidden="true"><Body p={p} /></span>
            <span className="gb-name"><span>{names[id]}</span> <b>{p.score}</b></span>
          </li>
        );
      })}
    </ul>
  ))}</>;
}
/** Un joueur en pied devant la palissade, avec ce qu'il a à dire. */
export function Figure({ p, name, paints, say, tone = "", side }: { p: PP; name: string; paints?: boolean; say?: ReactNode; tone?: string; side: "l" | "r" }) {
  return (
    <div className={`gb-fig ${side} ${paints ? "paints" : ""}`}>
      <div role="status">{say && <b className={`gb-bub ${tone}`}><span>{say}</span></b>}</div>
      <span className="gb-body" aria-hidden="true"><Body p={p} paints={paints} />{paints && <i className="gb-can" />}</span>
      <span className="gb-name"><span>{name}</span> <b>{p.score}</b></span>
    </div>
  );
}

const say = (w: string) => { const [a, b] = w.split("|"); return b ? <>{a} <small>({b})</small></> : a; };
const long = (w: string) => ({ "--len": Math.max(8, w.replace("|", " (").length + (w.includes("|") ? 1 : 0)) }) as CSSProperties;
/** Le mot, peint sur les planches. */
export function Word({ before, word, after }: { before?: ReactNode; word: string; after?: ReactNode }) {
  return <div className="gb-word">{before && <span>{before}</span>}<strong style={long(word)}>{say(word)}</strong>{after}</div>;
}
/** Les tirets du mot, et son nombre de lettres. */
export function Mask({ mask, drawer }: { mask: string; drawer: PP | undefined }) {
  const { t } = useLang();
  const words = mask.split(" "), n = [...mask].filter((c) => /[_\p{L}\d]/u.test(c)).length;
  const letters = [...mask].filter((c) => /[\p{L}\d]/u.test(c)).join(", ");
  const label = t(`Mot de ${n} lettres`, `${n} letters`) + (letters && t(`, on voit : ${letters}`, `, showing: ${letters}`));
  return (
    <div className="gb-word gb-guessing">
      {drawer && <><span className="gb-who" aria-hidden="true"><Body p={drawer} paints /></span><span className="gb-draws">{t(`${short(drawer.name)} dessine`, `${short(drawer.name)} is drawing`)}</span></>}
      <span className="gb-mask" role="img" aria-label={label} style={{ "--n": mask.length } as CSSProperties}>{words.map((w, i) => <span key={i}>{[...w].map((c, j) => <i key={j} className={/[_\p{L}\d]/u.test(c) ? "" : "dash"}>{c === "_" ? "" : c}</i>)}</span>)}</span>
      <b className="gb-count" aria-hidden="true">{words.length > 1 ? words.map((w) => [...w].length).join(" + ") : n}</b>
    </div>
  );
}
/** Fin du tour : pourquoi, et qui gagne combien. */
export function Result({ room }: { room: RoomView }) {
  const { t } = useLang();
  const names = shortNames(room.players), list = [...room.found].sort((a, b) => b.pts - a.pts), mine = room.found.find((f) => f.id === room.me?.id)?.pts ?? (room.drawer === room.me?.id ? room.drawerPts : 0);
  const why = { found: t("Tout le monde a trouvé !", "Everyone got it!"), time: room.found.length ? t("Temps écoulé !", "Time's up!") : t("Personne n'a trouvé !", "Nobody got it!"), idle: t("Pas de dessin : on passe.", "No drawing: moving on."), left: t("Le dessinateur est parti.", "The drawer left."), skip: t("Tour passé.", "Turn skipped.") }[room.reason ?? "time"];
  const top = list.slice(0, 3).map((f) => `${names[f.id] ?? "?"} +${f.pts}`), more = list.length - top.length;
  return (
    <div className="gb-result" role="status">
      <strong>{why}{mine > 0 && <em>{t(`+${mine} pour toi`, `+${mine} for you`)}</em>}</strong>
      {list.length > 0 && <p>{top.join(", ")}{more > 0 && t(` et ${more} ${more > 1 ? "autres" : "autre"}`, ` and ${more} more`)}{room.drawerPts > 0 && <> · {t(`${names[room.drawer!] ?? "?"} +${room.drawerPts} pour son dessin`, `${names[room.drawer!] ?? "?"} +${room.drawerPts} for the drawing`)}</>}</p>}
    </div>
  );
}
/** Points et réponses de tout le monde. */
export function Board({ room }: { room: RoomView }) {
  const { t } = useLang();
  return <Scores room={room} note={(id) => id === room.drawer ? <em>{t("dessine", "drawing")}</em> : room.found.some((f) => f.id === id) ? <em>{t("trouvé", "got it")}</em> : null} />;
}
export function Feed({ room }: { room: RoomView }) {
  const { t } = useLang();
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => { if (ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [room.feed, room.draw]);
  return <ul className="gb-feed" ref={ref}>{room.feed.map((f, i) => <li key={i} className={f.ok ? "ok" : ""}><b>{short(f.name)}</b> {f.ok ? t("a trouvé !", "got it!") : f.text}</li>)}</ul>;
}
/** Fin de partie : le podium au-dessus des planches, tous les dessins affichés dessous. */
export function End({ room }: { room: RoomView }) {
  const { t } = useLang();
  const names = shortNames(room.players), list = [...room.players].sort((a, b) => b.score - a.score), won = room.players.filter((p) => room.winners.includes(p.id)), me = room.me?.id;
  const rank = (p: PP) => 1 + list.filter((o) => o.score > p.score).length, top = won.length ? list.slice(0, 3) : [];
  const who = won.map((p) => (p.id === me ? t("Toi", "You") : names[p.id]));
  const title = !won.length ? t("Partie terminée", "Game over") : won.length > 3 ? t(`${won.length} joueurs à égalité !`, `${won.length} players tied!`) : won.length > 1 ? t(`Égalité : ${who.join(", ")}`, `It's a tie: ${who.join(", ")}`)
    : won[0].id === me ? t("Tu as gagné !", "You win!") : t(`${who[0]} a gagné !`, `${who[0]} wins!`);
  return (
    <div className="gb-wall gb-end">
      {!!won.length && <Confetti />}
      <ol className="gb-podium" style={{ "--n": Math.max(1, top.length) } as CSSProperties}>{top.map((p) => <li key={p.id} className={`r${rank(p)}`}><b className="gb-bub"><span>{rank(p)}</span></b><span className="gb-peek" aria-hidden="true"><Body p={p} /></span><span className="gb-name"><span>{p.id === me ? t("Toi", "You") : names[p.id]}</span> <b>{p.score}</b></span></li>)}</ol>
      <div className="gb-show">
        <h2>{title}</h2>
        {room.gallery.length > 0 && <section><h3>{t("Les dessins de la partie", "The drawings of this game")}</h3><div className="gb-gallery">{room.gallery.map((g) => <figure key={g.key}><Sketch roomId={room.id} k={g.key} /><figcaption><b>{g.word}</b> {t("par", "by")} {short(g.name)}</figcaption></figure>)}</div></section>}
        <section className="pt-card"><Scores room={room} /></section>
      </div>
    </div>
  );
}
/** Salon : l'affiche de la partie à venir. */
export function LobbyFence({ room }: { room: RoomView }) {
  const { t } = useLang();
  return (
    <section className="gb-lobby">
      <i className="gb-can" aria-hidden="true" />
      <div><h2>{room.rounds ? t(`Chacun dessine ${room.rounds} fois`, `Everyone draws ${room.rounds === 1 ? "once" : `${room.rounds} times`}`) : t("10 dessins", "10 drawings")}</h2><p>{t("L'un dessine sur la palissade, les autres devinent.", "One draws on the fence, the others guess.")}</p></div>
    </section>
  );
}
