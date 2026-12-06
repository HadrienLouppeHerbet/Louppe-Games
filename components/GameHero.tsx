"use client";
import Link from "next/link";
import type { GameInfo } from "@/lib/games";
import { useLang } from "@/lib/i18n";

/** Un jeu sur l'accueil : grande illustration, nom en dessous, sans cadre. `soon` : jeu annoncé, pas encore jouable. */
export default function GameHero({ game, index, href, action, soon }: { game: GameInfo; index: number; href?: string; action?: string; soon?: boolean }) {
  const { lang, t } = useLang();
  const txt = lang === "fr" ? game : game.en;
  if (soon)
    return (
      <div className="game-hero soon" style={{ animationDelay: `${index * 0.7}s` }}>
        <span className="art" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {game.image ? <img src={game.image} alt="" /> : game.emoji}
          <span className="soon-stamp">{t("Bientôt", "Soon")}</span>
        </span>
        <span className="name">{txt.name}</span>
        <button type="button" className="btn small" disabled style={{ marginTop: 6 }}>{t("Jouer", "Play")}</button>
      </div>
    );
  return (
    <Link href={href ?? `/${game.slug}`} className="game-hero" style={{ animationDelay: `${index * 0.7}s` }}>
      <span className="art" aria-hidden="true">
        {game.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={game.image} alt="" />
        ) : (
          game.emoji
        )}
      </span>
      <span className="name">{txt.name}</span>
      <span className="badge gold">{txt.subject}</span>
      {action && <span className="btn small" style={{ marginTop: 6 }}>{action}</span>}
    </Link>
  );
}
