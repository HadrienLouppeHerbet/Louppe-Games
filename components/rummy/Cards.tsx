"use client";
import { card, rankLabel, SUITS, TOTAL_ROUNDS, type RoomView } from "@/lib/rummy/logic";

export const nameOf = (room: RoomView, id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? "?";

/** Une carte à jouer. `wild` = valeur joker de la manche. */
export function PlayingCard({ id, wild, selected, onClick, small, hint }: { id: number; wild: number; selected?: boolean; onClick?: () => void; small?: boolean; hint?: boolean }) {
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
      <span className="rk">{rankLabel(c.rank)}</span>
      <span className="st">{SUITS[c.suit].symbol}</span>
    </>
  );
  const title = c.joker ? "Joker" : `${rankLabel(c.rank)} de ${SUITS[c.suit].name}${isWild ? " (joker de la manche)" : ""}`;
  return onClick ? (
    <button type="button" className={cls} onClick={onClick} title={title}>{inner}</button>
  ) : (
    <span className={cls} title={title}>{inner}</span>
  );
}

export function CardBack({ count, onClick, disabled }: { count: number; onClick?: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="pcard back" onClick={onClick} disabled={disabled || !onClick} title="Pioche">
      <span className="st">👑</span>
      <span className="cnt">{count}</span>
    </button>
  );
}

export function RummyRules() {
  return (
    <>
      <h3>🎯 Le but</h3>
      <p>Terminer avec <b>le moins de points de pénalité</b> après toutes les manches (11 dans la partie complète).</p>
      <h3>🃏 Les cartes</h3>
      <p>5 familles : ♠ pique, ♥ cœur, ♣ trèfle, ♦ carreau et ☾ lune ; valeurs de 3 à 10, Valet, Dame, Roi (pas d'As ni de 2). Chaque carte existe en 2 exemplaires, plus 6 jokers 🃏.</p>
      <h3>📈 Les manches</h3>
      <p>Manche 1 : 3 cartes chacun, manche 2 : 4 cartes… jusqu'à 13 cartes à la manche 11. À chaque manche, <b>les cartes de la valeur distribuée deviennent aussi des jokers</b> (manche 1 : les 3, manche 2 : les 4… manche 11 : les Rois). Elles sont marquées d'une étoile.</p>
      <h3>🧩 Les combinaisons</h3>
      <ul>
        <li><b>Groupe</b> : au moins 3 cartes de même valeur (ex. trois 8).</li>
        <li><b>Suite</b> : au moins 3 valeurs qui se suivent dans la même famille (ex. 5-6-7 ♥). Pas de Roi → 3.</li>
        <li>Un <b>joker</b> remplace n'importe quelle carte.</li>
      </ul>
      <p>Pas besoin de ranger toi-même : <b>le jeu trouve automatiquement la meilleure façon de combiner ta main</b> et te la montre.</p>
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
}
