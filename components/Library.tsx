"use client";
/** Pièces communes des pages de la ludothèque (accueil, catégorie, lancement d'un jeu, profil). Styles : app/library.css. */
import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { coverOf, type GameInfo } from "@/lib/games";

const PATHS = {
  jeux: "M4 11 12 4l8 7v9h-5v-6H9v6H4z",
  rang: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H4c0 3 2 5 4 5M16 6h4c0 3-2 5-4 5M12 13v4M8 20h8",
  moi: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c1-5 4-7 8-7s7 2 8 7",
  sortir: "M14 4h5v16h-5M4 12h10M10 8l4 4-4 4",
  retour: "M15 5l-7 7 7 7",
  suite: "M9 5l7 7-7 7",
  regles: "M12 6c-2-2-5-2-8-1v13c3-1 6-1 8 1 2-2 5-2 8-1V5c-3-1-6-1-8 1zM12 6v13",
  formateur: "M3 9l9-5 9 5-9 5zM7 11v5c3 2 7 2 10 0v-5",
  cle: "M8 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 12h9M18 12v4",
  donnees: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4",
  crayon: "M4 20l1-5L16 4l4 4L9 19zM14 6l4 4",
  avis: "M4 5h16v11h-8l-5 4v-4H4zM8 9h8M8 12h5",
  bas: "M12 4v11M7 10l5 5 5-5M5 20h14",
} as const;
export function Icon({ n }: { n: keyof typeof PATHS }) {
  return <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[n]} /></svg>;
}

/** Couverture d'un jeu : illustration pleine (boîte) ou, à défaut, son médaillon posé sur un fond de couleur. */
export function Cover({ game }: { game: GameInfo }) {
  const c = coverOf(game);
  return <i className={`cover ${c?.full ? "" : "medal"}`} aria-hidden="true" style={c ? { backgroundImage: `url(${c.src})` } : undefined}>{c ? null : game.emoji}</i>;
}

/** « 2 à 4 » derrière un pion (étiquette du nombre de joueurs) */
export function PlayersTag({ game }: { game: GameInfo }) {
  const { t } = useLang();
  const [a, b] = game.players;
  return (
    <span className="tag" role="img" aria-label={a === b ? t(`${a} joueur${a > 1 ? "s" : ""}`, `${a} player${a > 1 ? "s" : ""}`) : t(`${a} à ${b} joueurs`, `${a} to ${b} players`)}>
      <svg viewBox="4 0 16 24" aria-hidden="true"><path d="M12 1.500a5 5 0 0 1 3.200 8.800c.4 3.200 1.800 6 3.800 8.200V22H5v-3.500c2-2.200 3.400-5 3.800-8.200A5 5 0 0 1 12 1.500z" /></svg>
      {a === b ? a : t(`${a} à ${b}`, `${a}–${b}`)}
    </span>
  );
}

/** En-tête : sur téléphone, un bandeau ; sur ordinateur, chaque thème place le retour et le titre où il veut. */
export function LibHead({ title, back, children }: { title: string; back?: { href: string; label: string }; children?: React.ReactNode }) {
  return (
    <header className="lib-head">
      {back && <Link className="lib-back" href={back.href}><Icon n="retour" /><span>{back.label}</span></Link>}
      <h1>{title}</h1>
      {children}
    </header>
  );
}

/** Objets du décor, purement décoratifs (chaque thème les place, ou les cache). */
export const Deco = () => <><i className="deco d1" aria-hidden="true" /><i className="deco d2" aria-hidden="true" /><i className="deco d3" aria-hidden="true" /></>;
export const Shelves = () => <><i className="shelf s1" aria-hidden="true" /><i className="shelf s2" aria-hidden="true" /><i className="shelf s3" aria-hidden="true" /></>;
