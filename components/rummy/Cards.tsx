"use client";
import { useLang, type Lang } from "@/lib/i18n";
import { card, rankLabel, rankLabelEn, SUITS, TOTAL_ROUNDS, type RoomView } from "@/lib/rummy/logic";

export const nameOf = (room: RoomView, id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? "?";
export const rankOf = (rank: number, lang: Lang = "fr") => (lang === "fr" ? rankLabel(rank) : rankLabelEn(rank));

/** Une carte à jouer. `wild` = valeur joker de la manche. */
export function PlayingCard({ id, wild, selected, onClick, small, hint }: { id: number; wild: number; selected?: boolean; onClick?: () => void; small?: boolean; hint?: boolean }) {
  const { lang, t } = useLang();
  const c = card(id);
  const isWild = c.joker || c.rank === wild;
  const cls = `pcard ${c.joker ? "joker" : `s${c.suit}`} ${isWild ? "wild" : ""} ${selected ? "selected" : ""} ${small ? "small" : ""} ${hint ? "hint" : ""}`;
  const inner = c.joker ? (
    <>
      <span className="rk">★</span>
      <span className="st">🃏</span>
    </>
  ) : (
    <>
      <span className="rk">{rankOf(c.rank, lang)}</span>
      <span className="st">{SUITS[c.suit].symbol}</span>
    </>
  );
  const title = c.joker
    ? "Joker"
    : lang === "fr"
      ? `${rankLabel(c.rank)} de ${SUITS[c.suit].name}${isWild ? " (joker de la manche)" : ""}`
      : `${rankLabelEn(c.rank)} of ${SUITS[c.suit].en}${isWild ? " (wild this round)" : ""}`;
  return onClick ? (
    <button type="button" className={cls} onClick={onClick} title={title}>{inner}</button>
  ) : (
    <span className={cls} title={title} aria-label={t("carte", "card") + " " + title}>{inner}</span>
  );
}

export function CardBack({ count, onClick, disabled }: { count: number; onClick?: () => void; disabled?: boolean }) {
  const { t } = useLang();
  return (
    <button type="button" className="pcard back" onClick={onClick} disabled={disabled || !onClick} title={t("Pioche", "Deck")}>
      <span className="st">👑</span>
      <span className="cnt">{count}</span>
    </button>
  );
}

export function RummyRules() {
  const { lang } = useLang();
  if (lang === "fr")
    return (
      <>
        <h3>🎯 Le but</h3>
        <p>Terminer avec <b>le moins de points de pénalité</b> après toutes les manches (11 dans la partie complète).</p>
        <h3>🃏 Les cartes</h3>
        <p>5 familles : ♠ pique, ♥ cœur, ♣ trèfle, ♦ carreau et ☾ lune ; valeurs de 3 à 10, Valet, Dame, Roi (pas d'As ni de 2). Chaque carte existe en 2 exemplaires, plus 6 jokers 🃏.</p>
        <h3>📈 Les manches</h3>
        <p>Chaque manche porte le nom de sa valeur : <b>manche du 3</b> (3 cartes chacun), <b>manche du 4</b> (4 cartes)… <b>manche du Valet</b>, <b>manche de la Dame</b>, jusqu'à la <b>manche du Roi</b> (13 cartes). Dans chaque manche, <b>les cartes de cette valeur deviennent aussi des jokers</b> (manche du 3 : les 3, manche du Roi : les Rois). Comme les jokers 🃏, elles ont un fond arc-en-ciel et une étoile.</p>
        <h3>🧩 Les combinaisons</h3>
        <ul>
          <li><b>Groupe</b> : au moins 3 cartes de même valeur (ex. trois 8).</li>
          <li><b>Suite</b> : au moins 3 valeurs qui se suivent dans la même famille (ex. 5-6-7 ♥). Pas de Roi → 3.</li>
          <li>Un <b>joker</b> remplace n'importe quelle carte.</li>
        </ul>
        <p>À la fin de la manche, <b>le jeu combine automatiquement les cartes de chacun</b> pour compter les points. Mais <b>pour sortir, c'est à toi de ranger</b> toutes tes cartes en combinaisons côte à côte (fais-les glisser), puis d'appuyer sur « 👑 Défausser et sortir ».</p>
        <h3>🔁 Ton tour</h3>
        <ol>
          <li>Prends une carte : la pioche (cachée) ou la carte visible de la défausse.</li>
          <li>Défausse une carte.</li>
        </ol>
        <h3>👑 Sortir</h3>
        <p>Si, après ta défausse, <b>toutes tes cartes</b> sont combinées, tu peux <b>sortir</b> : tu marques 0. Chaque autre joueur joue alors un dernier tour, puis on compte les cartes non combinées.</p>
        <h3>➖ Les pénalités</h3>
        <table className="tally"><tbody>
          <tr><td>3 à 10</td><td>leur valeur</td></tr>
          <tr><td>Valet / Dame / Roi</td><td>11 / 12 / 13</td></tr>
          <tr><td>Joker de la manche</td><td>20</td></tr>
          <tr><td>Joker 🃏</td><td>50</td></tr>
          <tr><td>Carte combinée</td><td>0</td></tr>
        </tbody></table>
        <p className="small muted">Le formateur peut choisir une partie plus courte que {TOTAL_ROUNDS} manches. En cas d'égalité à la fin, la victoire est partagée.</p>
      </>
    );
  return (
    <>
      <h3>🎯 The goal</h3>
      <p>Finish with <b>the fewest penalty points</b> after all the rounds (11 in a full game).</p>
      <h3>🃏 The cards</h3>
      <p>5 suits: ♠ spades, ♥ hearts, ♣ clubs, ♦ diamonds and ☾ moons; values 3 to 10, Jack, Queen, King (no Aces or 2s). Each card exists twice, plus 6 jokers 🃏.</p>
      <h3>📈 The rounds</h3>
      <p>Each round is named after its value: <b>3s round</b> (3 cards each), <b>4s round</b> (4 cards)… <b>Jacks</b>, <b>Queens</b>, up to the <b>Kings round</b> (13 cards). In each round, <b>the cards of that value are also wild</b> (3s round: the 3s, Kings round: the Kings). Like the 🃏 jokers, they have a rainbow background and a star.</p>
      <h3>🧩 Combinations</h3>
      <ul>
        <li><b>Set</b>: at least 3 cards of the same value (e.g. three 8s).</li>
        <li><b>Run</b>: at least 3 consecutive values of the same suit (e.g. 5-6-7 ♥). No King → 3.</li>
        <li>A <b>joker</b> replaces any card.</li>
      </ul>
      <p>At the end of the round, <b>the game automatically combines everyone's cards</b> to count the points. But <b>to go out, you must line up</b> all your cards as combinations side by side (drag them), then press “👑 Discard and go out”.</p>
      <h3>🔁 Your turn</h3>
      <ol>
        <li>Take a card: from the deck (hidden) or the visible card on the discard pile.</li>
        <li>Discard one card.</li>
      </ol>
      <h3>👑 Going out</h3>
      <p>If, after your discard, <b>all your cards</b> are combined, you can <b>go out</b>: you score 0. Every other player then plays one last turn, and the uncombined cards are counted.</p>
      <h3>➖ Penalties</h3>
      <table className="tally"><tbody>
        <tr><td>3 to 10</td><td>their value</td></tr>
        <tr><td>Jack / Queen / King</td><td>11 / 12 / 13</td></tr>
        <tr><td>Wild card of the round</td><td>20</td></tr>
        <tr><td>Joker 🃏</td><td>50</td></tr>
        <tr><td>Combined card</td><td>0</td></tr>
      </tbody></table>
      <p className="small muted">Your teacher may choose a game shorter than {TOTAL_ROUNDS} rounds. If there is a tie at the end, the win is shared.</p>
    </>
  );
}
