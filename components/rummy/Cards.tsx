"use client";
import { useLang, type Lang } from "@/lib/i18n";
import { rankLabel, rankLabelEn, TOTAL_ROUNDS, type RoomView } from "@/lib/rummy/logic";

export const nameOf = (room: RoomView, id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? "?";
export const rankOf = (rank: number, lang: Lang = "fr") => (lang === "fr" ? rankLabel(rank) : rankLabelEn(rank));

export function RummyRules() {
  const { lang } = useLang();
  if (lang === "fr")
    return (
      <>
        <h3>🎯 Le but</h3>
        <p>Avoir <b>le moins de points</b> à la fin de la partie ({TOTAL_ROUNDS} manches au maximum).</p>
        <h3>🔁 Ton tour</h3>
        <ol>
          <li><b>Prends</b> une carte : la pioche ou la défausse.</li>
          <li><b>Défausse</b> une carte.</li>
        </ol>
        <h3>🧩 Les combinaisons</h3>
        <ul>
          <li><b>Groupe</b> : 3 cartes ou plus de même valeur (trois 8).</li>
          <li><b>Suite</b> : 3 cartes ou plus qui se suivent, même famille (5-6-7 ♥).</li>
          <li><b>Jokers</b> 🃏 et cartes de la manche (les 3 dans la manche du 3…) remplacent n'importe quelle carte. Elles ont un fond arc-en-ciel.</li>
        </ul>
        <h3>👑 Sortir</h3>
        <p>Toutes tes cartes sont combinées ? Range-les côte à côte, choisis ta défausse et appuie sur « Finir » : tu marques 0. Les autres jouent un dernier tour.</p>
        <h3>📈 Les manches</h3>
        <p>Manche du 3 : 3 cartes chacun, manche du 4 : 4 cartes… jusqu'à la manche du Roi : 13 cartes.</p>
        <h3>➖ Les points</h3>
        <table className="tally"><tbody>
          <tr><td>Carte non combinée</td><td>sa valeur (V/D/R = 11/12/13)</td></tr>
          <tr><td>Carte de la manche</td><td>20</td></tr>
          <tr><td>Joker 🃏</td><td>50</td></tr>
        </tbody></table>
        <p className="small muted">5 familles (♠ ♥ ♣ ♦ ☾), cartes de 3 au Roi en double, 6 jokers. Le jeu compte les points tout seul.</p>
      </>
    );
  return (
    <>
      <h3>🎯 The goal</h3>
      <p>Have <b>the fewest points</b> at the end of the game ({TOTAL_ROUNDS} rounds at most).</p>
      <h3>🔁 Your turn</h3>
      <ol>
        <li><b>Take</b> a card: from the deck or the discard pile.</li>
        <li><b>Discard</b> a card.</li>
      </ol>
      <h3>🧩 Combinations</h3>
      <ul>
        <li><b>Set</b>: 3 or more cards of the same value (three 8s).</li>
        <li><b>Run</b>: 3 or more consecutive cards of the same suit (5-6-7 ♥).</li>
        <li><b>Jokers</b> 🃏 and the round's cards (the 3s in the 3s round…) replace any card. They have a rainbow background.</li>
      </ul>
      <h3>👑 Going out</h3>
      <p>All your cards combined? Line them up side by side, pick your discard and press “Go out”: you score 0. The others play one last turn.</p>
      <h3>📈 The rounds</h3>
      <p>3s round: 3 cards each, 4s round: 4 cards… up to the Kings round: 13 cards.</p>
      <h3>➖ Points</h3>
      <table className="tally"><tbody>
        <tr><td>Uncombined card</td><td>its value (J/Q/K = 11/12/13)</td></tr>
        <tr><td>Round's wild card</td><td>20</td></tr>
        <tr><td>Joker 🃏</td><td>50</td></tr>
      </tbody></table>
      <p className="small muted">5 suits (♠ ♥ ♣ ♦ ☾), cards from 3 to King twice each, 6 jokers. The game counts the points for you.</p>
    </>
  );
}
