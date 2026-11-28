import Link from "next/link";
import type { GameInfo } from "@/lib/games";

/** Un jeu sur l'accueil : grande illustration, nom en dessous, sans cadre. */
export default function GameHero({ game, index }: { game: GameInfo; index: number }) {
  return (
    <Link href={`/${game.slug}`} className="game-hero" style={{ animationDelay: `${index * 0.7}s` }}>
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
    </Link>
  );
}
