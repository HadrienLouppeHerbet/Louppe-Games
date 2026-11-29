import Link from "next/link";
import type { GameInfo } from "@/lib/games";

/** Un jeu sur l'accueil : grande illustration, nom en dessous, sans cadre. */
export default function GameHero({ game, index, href, action }: { game: GameInfo; index: number; href?: string; action?: string }) {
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
      <span className="name">{game.name}</span>
      <span className="badge gold">{game.subject}</span>
      <span className="tagline">{game.short}</span>
      {action && <span className="btn small" style={{ marginTop: 6 }}>{action}</span>}
    </Link>
  );
}
