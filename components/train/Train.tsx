"use client";
import { CARDS, type Card, type RoomView } from "@/lib/train/logic";

const COLORS = ["#ff6b6b", "#ffd56b", "#4fd69a", "#6ec8ff", "#c79bff", "#ff9f43", "#ff8ad8"];
export const colorOf = (room: RoomView, id: string) => COLORS[Math.max(0, room.order.indexOf(id)) % COLORS.length];
export const nameOf = (room: RoomView, id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? "?";
const initials = (n: string) => n.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();

/** Le train : locomotive à gauche, wagons vers la droite ; toit en haut, intérieur en bas. */
export function TrainBoard({ room, meId }: { room: RoomView; meId?: string | null }) {
  const cars = room.cars.map((loot, c) => c);
  const token = (id: string) => {
    const p = room.players.find((x) => x.id === id);
    if (!p) return null;
    const active = room.current?.playerId === id;
    return (
      <span
        key={id}
        className={`bandit ${p.stunned ? "stunned" : ""} ${id === meId ? "me" : ""} ${active ? "acting" : ""}`}
        style={{ background: colorOf(room, id) }}
        title={`${p.name}${p.stunned ? " (à terre)" : ""} — regarde vers ${p.dir === -1 ? "la locomotive" : "l'arrière"}`}
      >
        {p.dir === -1 && <i className="arrow">◀</i>}
        {initials(p.name)}
        {p.dir === 1 && <i className="arrow">▶</i>}
        {p.stunned && <span className="ko">💫</span>}
      </span>
    );
  };
  return (
    <div className="train-wrap">
      <div className="train">
        {cars.map((c) => (
          <div key={c} className={`car ${c === 0 ? "loco" : ""} ${c === cars.length - 1 && c > 0 ? "tail" : ""}`}>
            <div className="roof">{(room.zones[`${c}-1`] ?? []).map(token)}</div>
            <div className="inside">{(room.zones[`${c}-0`] ?? []).map(token)}</div>
            <div className="car-label">
              {c === 0 ? "🚂 Locomotive" : `Wagon ${c}`}
              {c > 0 && <span className="loot"> 💰 {room.cars[c]} $</span>}
              {c === cars.length - 1 && c > 0 && <span className="tail-tag">se détache</span>}
            </div>
          </div>
        ))}
      </div>
      <div className="small muted center" style={{ marginTop: 6 }}>◀ vers la locomotive · ▶ vers l'arrière · 💫 à terre · le dernier wagon se détache à la fin de chaque manche</div>
    </div>
  );
}

export function CardChip({ card, dim }: { card: Card | null; dim?: boolean }) {
  if (!card) return <span className="tcard back">?</span>;
  return (
    <span className={`tcard ${dim ? "dim" : ""}`} title={CARDS[card].text}>
      <span className="e">{CARDS[card].emoji}</span>
      <span>{CARDS[card].name}</span>
    </span>
  );
}

export function TrainRules() {
  return (
    <>
      <h3>🎯 Le but</h3>
      <p>Tu es un bandit sur le toit… ou dans un wagon d'un train lancé à toute vitesse. À la fin de chaque manche, <b>le dernier wagon se détache</b> avec tous ceux qui s'y trouvent. Sois le dernier bandit à bord !</p>
      <h3>🃏 Programmer</h3>
      <p>Chaque manche, choisis en secret <b>3 cartes différentes</b> dans ta main et mets-les dans l'ordre. Une fois validées, elles ne changent plus.</p>
      <h3>🎬 Révéler</h3>
      <p>Les cartes sont jouées une par une : la 1re carte de chaque joueur (en commençant par le premier joueur), puis la 2e, puis la 3e. Chaque carte agit selon la situation <b>au moment où elle est jouée</b> : prévois ce que les autres vont faire !</p>
      <h3>Les cartes</h3>
      <table className="tally"><tbody>
        {(Object.keys(CARDS) as Card[]).map((c) => (
          <tr key={c}><td style={{ whiteSpace: "nowrap" }}>{CARDS[c].emoji} <b>{CARDS[c].name}</b></td><td>{CARDS[c].text}</td></tr>
        ))}
      </tbody></table>
      <p className="small muted">Réflexe et Cheval ne sont disponibles que si le formateur les a activés.</p>
      <h3>💫 À terre</h3>
      <p>Un bandit touché tombe à terre : sa prochaine carte sert seulement à se relever (elle est perdue). Les bandits à terre ne bloquent pas les tirs et ne peuvent pas être visés.</p>
      <h3>🏁 Fin de manche et victoire</h3>
      <ul>
        <li>Le wagon de queue se détache : ses occupants sont éliminés.</li>
        <li>Son butin 💰 va au survivant le plus proche de l'arrière (le toit passe avant l'intérieur).</li>
        <li>Le rôle de premier joueur passe au suivant.</li>
        <li>Un seul bandit à bord ? Il gagne. S'il ne reste que la locomotive, le plus de butins l'emporte (puis le plus gros butin).</li>
      </ul>
    </>
  );
}
