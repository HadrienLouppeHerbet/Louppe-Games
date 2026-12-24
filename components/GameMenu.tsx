"use client";
/**
 * Accueil des élèves : un carrousel de catégories (favoris, cartes, plateau, ambiance, action, « Je joue seul »),
 * puis, une fois la catégorie ouverte (/jeux?cat=…, le bouton Retour ramène aux catégories), le carrousel de ses jeux.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { favsOf } from "@/components/FavButton";
import type { Session } from "@/lib/client";
import { CATEGORIES, LAST_CAT, PLAYED_GAMES, SOON_GAMES, type GameInfo } from "@/lib/games";
import { useLang } from "@/lib/i18n";

const ALL = [...PLAYED_GAMES, ...SOON_GAMES];
type Group = { key: string; emoji: string; name: string; text: string; games: GameInfo[] };
type Card = { key: string; name: string; image?: string; emoji: string; text: string; tags: React.ReactNode; href?: string; button: string };

export default function GameMenu({ session }: { session: Session }) {
  const { t, lang } = useLang();
  const cat = useSearchParams().get("cat");
  const [favs] = useState(() => favsOf(session));

  const fav: Group = {
    key: "favoris", emoji: "⭐", name: t("Mes favoris", "My favourites"), games: ALL.filter((g) => favs.includes(g.slug)),
    text: favs.length ? t("Tes jeux préférés, à portée de main.", "The games you like best.") : t("Touche l'étoile sur la page d'un jeu pour l'ajouter ici.", "Tap the star on a game's page to add it here."),
  };
  const TEXT: Record<string, string> = {
    cartes: t("Pose, échange et vide ta main !", "Play, swap and empty your hand!"),
    plateau: t("Réfléchis, construis, avance tes pions.", "Think, build, move your pieces."),
    ambiance: t("Bluffe et démasque les autres !", "Bluff and unmask the others!"),
    action: t("Sois rapide et adroit !", "Be quick and skilful!"),
  };
  const groups: Group[] = [
    ...(favs.length ? [fav] : []),
    ...CATEGORIES.map((c) => ({ key: c.key, emoji: c.emoji, name: c[lang], text: TEXT[c.key], games: ALL.filter((g) => g.category === c.key) })),
    { key: "seul", emoji: "🤖", name: t("Je joue seul", "Playing alone"), text: t("Les jeux qui se jouent sans les autres.", "Games you can play without the others."), games: ALL.filter((g) => g.alone) },
    ...(favs.length ? [] : [fav]),
  ];
  const open = groups.find((g) => g.key === cat);
  // la page d'un jeu y ramène (GameBar, components/common.tsx)
  const openKey = open?.key;
  useEffect(() => {
    try {
      if (openKey) sessionStorage.setItem(LAST_CAT, openKey);
    } catch {}
  }, [openKey]);

  if (!open)
    return (
      <div className="jx">
        <Slider key="cats" label={t("Catégories", "Categories")} memory="cats" cards={groups.map((g) => ({
          key: g.key, name: g.name, image: `/games/cat-${g.key}.webp`, emoji: g.emoji, text: g.text, href: `/jeux?cat=${g.key}`, button: t("Ouvrir", "Open"),
          tags: <span>{g.games.length} {t(g.games.length > 1 ? "jeux" : "jeu", g.games.length === 1 ? "game" : "games")}</span>,
        }))} />
      </div>
    );
  return (
    <div className="jx">
      <div className="jx-top">
        <Link href="/jeux" className="btn ghost small">‹ {t("Catégories", "Categories")}</Link>
        <h2>{open.name}</h2>
      </div>
      {open.games.length ? (
        <Slider key={open.key} label={open.name} memory={open.key} cards={open.games.map((g) => {
          const txt = lang === "fr" ? g : g.en;
          const [a, b] = g.players;
          return {
            key: g.slug, name: txt.name, image: g.image, emoji: g.emoji, text: txt.short, href: SOON_GAMES.includes(g) ? undefined : `/${g.slug}`,
            button: SOON_GAMES.includes(g) ? t("Bientôt", "Soon") : t("Jouer", "Play"),
            tags: <><span>{b === 1 ? t("1 joueur", "1 player") : a === b ? t(`${a} joueurs`, `${a} players`) : t(`${a} à ${b} joueurs`, `${a} to ${b} players`)}</span>{g.alone && <span className="seul">{t("Seul", "Alone")}</span>}</>,
          };
        })} />
      ) : (
        <div className="card jx-empty">
          <p style={{ fontSize: "2.6rem", margin: 0 }} aria-hidden="true">☆</p>
          <p>{t("Tu n'as pas encore de favori. Ouvre un jeu et touche l'étoile « Favori ».", "You have no favourites yet. Open a game and tap the “Favourite” star.")}</p>
          <Link href="/jeux" className="btn">{t("Voir les catégories", "See the categories")}</Link>
        </div>
      )}
    </div>
  );
}

/** Carrousel : on fait glisser (ou flèches, ou pastilles) ; la carte au centre est active. `memory` : retrouve la dernière carte regardée. */
function Slider({ cards, label, memory }: { cards: Card[]; label: string; memory: string }) {
  const { t } = useLang();
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const store = `jeux-menu:${memory}`;

  useEffect(() => {
    let i = 0;
    try {
      i = Math.max(0, cards.findIndex((c) => c.key === sessionStorage.getItem(store)));
    } catch {}
    if (i > 0) goTo(i, "instant");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function goTo(i: number, behavior: ScrollBehavior = "smooth") {
    const el = track.current?.children[i] as HTMLElement | undefined;
    if (!el || !track.current) return;
    track.current.scrollTo({ left: el.offsetLeft - (track.current.clientWidth - el.clientWidth) / 2, behavior });
  }
  function onScroll() {
    const tr = track.current;
    if (!tr) return;
    const mid = tr.scrollLeft + tr.clientWidth / 2;
    const far = Array.from(tr.children).map((c) => Math.abs((c as HTMLElement).offsetLeft + (c as HTMLElement).clientWidth / 2 - mid));
    const best = far.indexOf(Math.min(...far));
    if (best === active) return;
    setActive(best);
    try {
      sessionStorage.setItem(store, cards[best].key);
    } catch {}
  }

  return (
    <section className="jx-slider" aria-label={label}>
      <button type="button" className="jx-arrow prev" aria-label={t("Précédent", "Previous")} disabled={active === 0} onClick={() => goTo(active - 1)}>‹</button>
      <button type="button" className="jx-arrow next" aria-label={t("Suivant", "Next")} disabled={active >= cards.length - 1} onClick={() => goTo(active + 1)}>›</button>
      <div className="jx-track" ref={track} onScroll={onScroll}>
        {cards.map((c, i) => (
          <article key={c.key} className={`jx-card ${i === active ? "active" : ""}`} onClick={() => i !== active && goTo(i)}>
            <div className="jx-art" aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {c.image ? <img src={c.image} alt="" draggable={false} /> : <span>{c.emoji}</span>}
            </div>
            <h3>{c.name}</h3>
            <div className="jx-tags">{c.tags}</div>
            <p>{c.text}</p>
            {c.href ? <Link href={c.href} className="btn jx-play" tabIndex={i === active ? 0 : -1}>{c.button}</Link> : <button type="button" className="btn jx-play" disabled>{c.button}</button>}
          </article>
        ))}
      </div>
      <div className="jx-dots">
        {cards.map((c, i) => (
          <button key={c.key} type="button" aria-current={i === active} aria-label={c.name} className={i === active ? "active" : ""} onClick={() => goTo(i)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {c.image ? <img src={c.image} alt="" /> : c.emoji}
          </button>
        ))}
      </div>
    </section>
  );
}
