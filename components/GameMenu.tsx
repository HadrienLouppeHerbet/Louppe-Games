"use client";
/** Menu des jeux : un rayon par type de jeu, et « Je joue seul » pour ne garder que ceux qui se jouent sans les autres. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { CATEGORIES, PLAYED_GAMES, SOON_GAMES, type Category, type GameInfo } from "@/lib/games";
import { useLang } from "@/lib/i18n";

const KEY = "jeux-menu";
const ALL = [...PLAYED_GAMES, ...SOON_GAMES];

export default function GameMenu() {
  const { t, lang } = useLang();
  const [cat, setCat] = useState<Category | null>(null);
  const [alone, setAlone] = useState(false);

  // on retrouve le menu comme on l'a laissé (le temps de la visite)
  useEffect(() => {
    try {
      const m = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
      if (CATEGORIES.some((c) => c.key === m?.cat)) setCat(m.cat);
      setAlone(m?.alone === true);
    } catch {}
  }, []);
  const save = (c: Category | null, a: boolean) => {
    setCat(c);
    setAlone(a);
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ cat: c, alone: a }));
    } catch {}
  };

  const shown = CATEGORIES.filter((c) => !cat || c.key === cat).map((c) => ({ ...c, games: ALL.filter((g) => g.category === c.key && (!alone || g.alone)) }));
  return (
    <div className="gm">
      <div className="gm-bar">
        <div className="gm-cats" role="group" aria-label={t("Type de jeu", "Type of game")}>
          <button type="button" aria-pressed={cat === null} onClick={() => save(null, alone)}><i aria-hidden="true">✨</i>{t("Tous", "All")}</button>
          {CATEGORIES.map((c) => <button key={c.key} type="button" aria-pressed={cat === c.key} onClick={() => save(c.key, alone)}><i aria-hidden="true">{c.emoji}</i>{c[lang]}</button>)}
        </div>
        <button type="button" className="gm-alone" aria-pressed={alone} onClick={() => save(cat, !alone)}>
          <i aria-hidden="true">{alone ? "✓" : ""}</i>{t("Je joue seul", "I'm playing alone")}
        </button>
      </div>
      {shown.map((c) => c.games.length > 0 && (
        <section key={c.key} aria-label={c[lang]}>
          <h2>{c.emoji} {c[lang]}</h2>
          <div className="gm-grid" style={{ marginTop: 8 }}>{c.games.map((g) => <Tile key={g.slug} g={g} />)}</div>
        </section>
      ))}
      {shown.every((c) => !c.games.length) && <p className="center muted">{t("Aucun jeu de ce type ne se joue seul.", "No game of this type can be played alone.")}</p>}
    </div>
  );
}

function Tile({ g }: { g: GameInfo }) {
  const { t, lang } = useLang();
  const txt = lang === "fr" ? g : g.en;
  const [a, b] = g.players;
  const soon = SOON_GAMES.includes(g);
  const inside = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {g.image ? <img src={g.image} alt="" /> : <span className="gm-emoji" aria-hidden="true">{g.emoji}</span>}
      <strong>{txt.name}</strong>
      <p>{txt.short}</p>
      <span className="gm-tags">
        {soon && <span>{t("Bientôt", "Soon")}</span>}
        <span>{a === b ? t(`${a} joueurs`, `${a} players`) : t(`${a} à ${b} joueurs`, `${a} to ${b} players`)}</span>
        {g.alone && <span className="seul">{t("Seul", "Alone")}</span>}
      </span>
    </>
  );
  return soon ? <div className="gm-tile soon">{inside}</div> : <Link href={`/${g.slug}`} className="gm-tile">{inside}</Link>;
}
