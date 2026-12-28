"use client";
import { titleOf, valueOf, VALUES, VALUES_EN, type Title } from "@/lib/president/logic";
import { useLang } from "@/lib/i18n";

const SUITS = ["♣", "♦", "♥", "♠"];
const FACES: Record<number, string> = { 8: "valet", 9: "dame", 10: "roi" };

/** Une carte à jouer ; valet, dame et roi : dessins public/president/ (scripts/president-images.cjs). */
export function PlayingCard({ card, className = "" }: { card: number; className?: string }) {
  const { lang } = useLang();
  const v = valueOf(card), s = card & 3, txt = (lang === "fr" ? VALUES : VALUES_EN)[v];
  return (
    <span className={`pr-card ${s === 1 || s === 2 ? "red" : ""} ${className}`} role="img" aria-label={`${txt} ${SUITS[s]}`}>
      <b aria-hidden="true">{txt}<i>{SUITS[s]}</i></b>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {FACES[v] ? <img src={`/president/${FACES[v]}.webp`} alt="" draggable={false} /> : <em aria-hidden="true">{SUITS[s]}</em>}
    </span>
  );
}

export const TITLES: Record<Title, { icon: string; fr: string; en: string }> = {
  president: { icon: "🎩", fr: "Président", en: "President" },
  vice: { icon: "🥈", fr: "Vice-président", en: "Vice president" },
  neutral: { icon: "🙂", fr: "Neutre", en: "Neutral" },
  viceLast: { icon: "🧺", fr: "Vice trou du cul", en: "Vice asshole" },
  last: { icon: "🧻", fr: "Trou du cul", en: "Asshole" },
};
export const titleAt = (place: number, n: number) => TITLES[titleOf(place, n)];

export function PresidentRules() {
  const { t } = useLang();
  return (
    <>
      <h3>🎯 {t("Le but", "The goal")}</h3>
      <p>{t("Te débarrasser de toutes tes cartes avant les autres. Le premier devient président.", "Get rid of all your cards before the others. The first one becomes president.")}</p>
      <h3>🃏 {t("Les cartes", "The cards")}</h3>
      <p>{t("De la plus faible à la plus forte : 3, 4, 5, 6, 7, 8, 9, 10, valet, dame, roi, as, 2. La famille (♣ ♦ ♥ ♠) ne compte pas.", "From weakest to strongest: 3, 4, 5, 6, 7, 8, 9, 10, jack, queen, king, ace, 2. Suits don't matter.")}</p>
      <h3>🔁 {t("Jouer", "Playing")}</h3>
      <ol>
        <li>{t("Celui qui commence pose 1, 2, 3 ou 4 cartes de même valeur.", "The starter plays 1, 2, 3 or 4 cards of the same value.")}</li>
        <li>{t("Les autres posent le même nombre de cartes, de force égale ou plus forte. Sinon, ils passent.", "The others play the same number of cards, equal or stronger. Otherwise they pass.")}</li>
        <li>{t("Si tu passes, tu attends le tas suivant.", "If you pass, you wait for the next pile.")}</li>
        <li>{t("Quand plus personne ne joue, celui qui a posé en dernier recommence.", "When nobody can play, the last one who played starts again.")}</li>
      </ol>
      <p><b>{t("Le 2", "The 2")}</b> {t("est le plus fort : il ferme le tas tout de suite, et tu rejoues.", "is the strongest: it closes the pile at once, and you play again.")}</p>
      <p><b>{t("Ne finis jamais sur un 2", "Never go out on a 2")}</b> {t("(ou sur un 3 pendant une révolution) : tu deviens trou du cul d'office. Si un autre joueur fait la même faute ensuite, il se place juste devant toi.", "(or on a 3 during a revolution): you become the asshole at once. If another player then makes the same mistake, they rank just ahead of you.")}</p>
      <h3>✨ {t("Le carré magique", "The magic square")}</h3>
      <p>{t("Quand 4 cartes de même valeur se suivent sur le tas (4 d'un coup, 2 paires, ou 4 cartes une par une), c'est un carré magique : le tas est fermé, et celui qui l'a complété rejoue.", "When 4 cards of the same value follow each other on the pile (4 at once, 2 pairs, or 4 single cards), it's a magic square: the pile is closed, and whoever completed it plays again.")}</p>
      <h3>🤫 {t("« Ta gueule ! »", "“Hush!”")}</h3>
      <p>{t("Si tu poses la même valeur que le joueur d'avant, le joueur suivant saute son tour. Il n'a pas passé : il peut rejouer ensuite dans le même tas. S'il est le seul à pouvoir encore répondre, c'est à lui de jouer.", "If you play the same value as the previous player, the next player misses a turn. They haven't passed: they can still play on the same pile later. If they are the only one who can still answer, it's their turn.")}</p>
      <h3>🔥 {t("La révolution", "The revolution")}</h3>
      <p>{t("Pose 4 cartes identiques d'un coup : en plus du carré magique, l'ordre s'inverse jusqu'à la fin de la manche ! Le 3 devient le plus fort. Un autre carré remet tout à l'endroit.", "Play 4 identical cards at once: on top of the magic square, the order flips until the end of the round! The 3 becomes the strongest. Another four of a kind flips it back.")}</p>
      <h3>🎩 {t("Les échanges", "The swaps")}</h3>
      <p>{t("Dès la 2e manche, le trou du cul donne ses 2 meilleures cartes au président, qui lui en rend 2 de son choix. À 4 joueurs ou plus, le vice trou du cul et le vice-président échangent 1 carte. Puis le trou du cul commence.", "From round 2, the asshole gives their 2 best cards to the president, who gives back any 2. With 4 players or more, the vice asshole and the vice president swap 1 card. Then the asshole starts.")}</p>
      <h3>🏆 {t("Les points", "The points")}</h3>
      <p>{t("À chaque manche, tu gagnes 1 point par joueur que tu as battu. Le plus de points à la fin gagne.", "Each round, you earn 1 point per player you beat. The most points at the end wins.")}</p>
      <p className="small muted">{t("Le temps pour jouer dépend du tempo de la salle ; contre les robots, il n'y a pas de limite. Si tu ne peux rien poser, tu passes tout seul.", "Your time to play depends on the room's pace; against robots there is no limit. If you can't play anything, you pass automatically.")}</p>
    </>
  );
}
