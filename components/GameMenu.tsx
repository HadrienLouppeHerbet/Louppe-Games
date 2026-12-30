"use client";
/**
 * Accueil des élèves, en ludothèque : six boîtes (cartes, plateau, ambiance, action, « Je joue seul », favoris),
 * puis, une fois une boîte ouverte (/jeux?cat=…), ses jeux, sept par page pour que tout tienne sans défiler.
 * Le thème choisi sur le profil change le décor et la mise en page (app/library.css).
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import News from "@/components/News";
import AvatarView from "@/components/AvatarView";
import { favsOf } from "@/components/FavButton";
import { Cover, Deco, Icon, LibHead, PlayersTag, Shelves } from "@/components/Library";
import { useTheme } from "@/components/theme";
import { ordinal, useMyRank } from "@/components/useMyRank";
import type { Session } from "@/lib/client";
import { CATEGORIES, isSoon, LAST_CAT, PLAYED_GAMES, SOON_GAMES, type GameInfo } from "@/lib/games";
import { useLang } from "@/lib/i18n";

const ALL = [...PLAYED_GAMES, ...SOON_GAMES];
const PER_PAGE = 7;
type Group = { key: string; name: string; games: GameInfo[] };

export default function GameMenu({ session }: { session: Session }) {
  const { t, lang } = useLang();
  const cat = useSearchParams().get("cat");
  const [favs] = useState(() => favsOf(session));
  const groups: Group[] = [
    ...CATEGORIES.map((c) => ({ key: c.key as string, name: c[lang], games: ALL.filter((g) => g.category === c.key) })),
    { key: "seul", name: t("Je joue seul", "Playing alone"), games: ALL.filter((g) => g.alone) },
    { key: "favoris", name: t("Mes favoris", "My favourites"), games: ALL.filter((g) => favs.includes(g.slug)) },
  ];
  const open = groups.find((g) => g.key === cat);
  // la page d'un jeu y ramène (useBackCat, components/common.tsx)
  const openKey = open?.key;
  useEffect(() => {
    try {
      if (openKey) sessionStorage.setItem(LAST_CAT, openKey);
    } catch {}
  }, [openKey]);
  return open ? <Category key={open.key} group={open} /> : <Home session={session} groups={groups} />;
}

function Home({ session, groups }: { session: Session; groups: Group[] }) {
  const { t, lang } = useLang();
  const student = session.student;
  const r = useMyRank(student);
  const hello = student ? t(`Bonjour ${student.prenom}\u00a0!`, `Hello ${student.prenom}!`) : t("Bienvenue\u00a0!", "Welcome!");
  return (
    <main className="lib lib-home">
      <Shelves />
      <header className="lib-head">
        {student?.avatar && <Link href="/profil" className="head-face" aria-label={t("Mon profil", "My profile")}><AvatarView avatar={student.avatar} size="100%" crop="tete" /></Link>}
        <div className="sign"><h1>{hello}</h1></div>
        {r && <Link href="/classement" className="head-pts">{r.pts} pts</Link>}
      </header>
      {student && (
        <Link href="/profil" className="hero" title={t("Mon profil", "My profile")}>
          {student.avatar ? <AvatarView avatar={student.avatar} size="100%" /> : <span className="hero-new">?</span>}
        </Link>
      )}
      {student && (
        <p className="plate hero-note">
          {!student.id ? t("Tu joues en invité", "You're playing as a guest")
            : !student.avatar ? t("Touche le « ? » pour créer ton perso", "Tap the “?” to create your character")
            : !r ? "…"
            : r.rank ? t(`${r.pts} pts, ${ordinal(r.rank, "fr")} de la classe`, `${r.pts} pts, ${ordinal(r.rank, "en")} in class`)
            : t("Joue pour gagner des points !", "Play to earn points!")}
        </p>
      )}
      <nav className="boxes" aria-label={lang === "fr" ? "Catégories de jeux" : "Game categories"}>
        {groups.map((g) => (
          <Link key={g.key} href={`/jeux?cat=${g.key}`} className={`box box-${g.key}`}>
            <i aria-hidden="true" />
            <b>{g.name}</b>
            <span className="tag">{g.games.length} {t(g.games.length > 1 ? "jeux" : "jeu", g.games.length === 1 ? "game" : "games")}</span>
          </Link>
        ))}
      </nav>
      <Deco />
      <News session={session} />
    </main>
  );
}

function Category({ group }: { group: Group }) {
  const { t, lang } = useLang();
  const theme = useTheme();
  const store = `jeux-menu:${group.key}`;
  const [slug, setSlug] = useState(group.games[0]?.slug);
  // retrouve le dernier jeu regardé (sa page, et sa place dans l'écran de sélection)
  useEffect(() => {
    try {
      const s = sessionStorage.getItem(store);
      if (s && group.games.some((g) => g.slug === s)) setSlug(s);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const remember = (s: string) => {
    try {
      sessionStorage.setItem(store, s);
    } catch {}
  };
  const pages = Math.ceil(group.games.length / PER_PAGE);
  const page = Math.max(0, Math.floor(group.games.findIndex((g) => g.slug === slug) / PER_PAGE));
  const games = group.games.slice(page * PER_PAGE, (page + 1) * PER_PAGE);
  const go = (p: number) => {
    const s = group.games[p * PER_PAGE].slug;
    setSlug(s);
    remember(s);
  };
  /** « Repaire de joueurs » : un écran de sélection, toucher un jeu le montre en grand ; ailleurs, toucher un jeu l'ouvre. */
  const pick = theme === "repaire";
  const big = (pick && games.find((g) => g.slug === slug)) || games[0];
  const txt = (g: GameInfo) => (lang === "fr" ? g : g.en);
  const soon = (g: GameInfo) => isSoon(g.slug);
  const who = (g: GameInfo) => {
    const [a, b] = g.players;
    return a === b ? t(`${a} joueur${a > 1 ? "s" : ""}`, `${a} player${a > 1 ? "s" : ""}`) : t(`${a} à ${b} joueurs`, `${a} to ${b} players`);
  };
  /** tampon posé sur la boîte d'un jeu pas encore ouvert */
  const stamp = <em className="soon" aria-hidden="true">{t("Bientôt disponible", "Coming soon")}</em>;
  let slot = 0;

  return (
    <main className={`lib lib-cat n${games.length}`}>
      <Shelves />
      <LibHead title={group.name} back={{ href: "/jeux", label: t("Accueil", "Home") }}>
        {pages > 1 && (
          <nav className="pager" aria-label={t("Pages de jeux", "Pages of games")}>
            <button type="button" className="prev" disabled={page === 0} aria-label={t("Jeux précédents", "Previous games")} onClick={() => go(page - 1)}><Icon n="retour" /></button>
            <span>{page + 1}/{pages}</span>
            <button type="button" className="next" disabled={page >= pages - 1} aria-label={t("Autres jeux", "More games")} onClick={() => go(page + 1)}><Icon n="suite" /></button>
          </nav>
        )}
      </LibHead>
      {!big ? (
        <section className="pan lib-none">
          <h2>{t("Pas encore de favori", "No favourites yet")}</h2>
          <p>{t("Ouvre un jeu et touche l'étoile « Favori » : il viendra se ranger ici.", "Open a game and tap the “Favourite” star: it will be kept here.")}</p>
          <Link href="/jeux" className="btn">{t("Voir les jeux", "See the games")}</Link>
        </section>
      ) : (
        <>
          <section className="feat pan" aria-live={pick ? "polite" : undefined}>
            <span className="frame"><Cover game={big} />{soon(big) && stamp}</span>
            <div className="feat-text">
              <h2>{txt(big).name}</h2>
              <p>{txt(big).short}</p>
              <p className="feat-who">{who(big)}{big.alone && big.players[1] > 1 && t(", ou seul", ", or alone")}</p>
              {soon(big) ? <button type="button" className="btn" disabled>{t("Bientôt disponible", "Coming soon")}</button> : <Link href={`/${big.slug}`} className="btn" onClick={() => remember(big.slug)}>{t("Jouer", "Play")}</Link>}
            </div>
          </section>
          <ul className="tiles">
            {games.map((g, i) => {
              const inner = <><Cover game={g} /><span><b>{txt(g).name}</b><small>{soon(g) ? t("Bientôt", "Soon") : who(g)}</small></span><Icon n="suite" /></>;
              return (
                <li key={g.slug} className={g === big ? "is-big" : ""} data-all={i + 1} data-slot={g === big ? 0 : ++slot}>
                  {pick ? (
                    <button type="button" className="tile" aria-pressed={g === big} onClick={() => { setSlug(g.slug); remember(g.slug); }}>{inner}</button>
                  ) : soon(g) ? <span className="tile">{inner}</span> : (
                    <Link href={`/${g.slug}`} className="tile" onClick={() => remember(g.slug)}>{inner}</Link>
                  )}
                  {soon(g) && stamp}
                  <PlayersTag game={g} />
                </li>
              );
            })}
          </ul>
        </>
      )}
      <Deco />
    </main>
  );
}
