"use client";
import { useLang, type Lang } from "@/lib/i18n";
import { CARDS, type Card, type RoomView } from "@/lib/train/logic";

const COLORS = ["#ff6b6b", "#ffd56b", "#4fd69a", "#6ec8ff", "#c79bff", "#ff9f43", "#ff8ad8"];
export const colorOf = (room: RoomView, id: string) => COLORS[Math.max(0, room.order.indexOf(id)) % COLORS.length];
export const nameOf = (room: RoomView, id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? "?";
export const cardName = (c: Card, lang: Lang = "fr") => (lang === "fr" ? CARDS[c].name : CARDS[c].en);
export const cardText = (c: Card, lang: Lang = "fr") => (lang === "fr" ? CARDS[c].text : CARDS[c].textEn);
const initials = (n: string) => n.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();

/** Le train : locomotive à gauche, wagons vers la droite ; toit en haut, intérieur en bas. */
export function TrainBoard({ room, meId }: { room: RoomView; meId?: string | null }) {
  const { t } = useLang();
  const cars = room.cars.map((_, c) => c);
  const token = (id: string) => {
    const p = room.players.find((x) => x.id === id);
    if (!p) return null;
    const active = room.current?.playerId === id;
    const facing = p.dir === -1 ? t("la locomotive", "the locomotive") : t("l'arrière", "the back");
    return (
      <span
        key={id}
        className={`bandit ${p.stunned ? "stunned" : ""} ${id === meId ? "me" : ""} ${active ? "acting" : ""}`}
        style={{ background: colorOf(room, id) }}
        title={`${p.name}${p.stunned ? t(" (à terre)", " (knocked down)") : ""} — ${t("regarde vers", "facing")} ${facing}`}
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
              {c === 0 ? `🚂 ${t("Locomotive", "Locomotive")}` : `${t("Wagon", "Car")} ${c}`}
              {c > 0 && <span className="loot"> 💰 {room.cars[c]} $</span>}
              {c === cars.length - 1 && c > 0 && <span className="tail-tag">{t("se détache", "comes loose")}</span>}
            </div>
          </div>
        ))}
      </div>
      <div className="small muted center" style={{ marginTop: 6 }}>
        {t(
          "◀ vers la locomotive · ▶ vers l'arrière · 💫 à terre · le dernier wagon se détache à la fin de chaque manche",
          "◀ facing the locomotive · ▶ facing the back · 💫 knocked down · the last car comes loose at the end of each round",
        )}
      </div>
    </div>
  );
}

export function CardChip({ card, dim }: { card: Card | null; dim?: boolean }) {
  const { lang } = useLang();
  if (!card) return <span className="tcard back">?</span>;
  return (
    <span className={`tcard ${dim ? "dim" : ""}`} title={cardText(card, lang)}>
      <span className="e">{CARDS[card].emoji}</span>
      <span>{cardName(card, lang)}</span>
    </span>
  );
}

export function TrainRules() {
  const { lang } = useLang();
  const cardTable = (
    <table className="tally"><tbody>
      {(Object.keys(CARDS) as Card[]).map((c) => (
        <tr key={c}><td style={{ whiteSpace: "nowrap" }}>{CARDS[c].emoji} <b>{cardName(c, lang)}</b></td><td>{cardText(c, lang)}</td></tr>
      ))}
    </tbody></table>
  );
  if (lang === "fr")
    return (
      <>
        <h3>🎯 Le but</h3>
        <p>Tu es un bandit sur le toit… ou dans un wagon d'un train lancé à toute vitesse. À la fin de chaque manche, <b>le dernier wagon se détache</b> avec tous ceux qui s'y trouvent. Sois le dernier bandit à bord !</p>
        <h3>🃏 Programmer</h3>
        <p>Chaque manche, choisis en secret <b>3 cartes différentes</b> dans ta main et mets-les dans l'ordre. Une fois validées, elles ne changent plus.</p>
        <h3>🎬 Révéler</h3>
        <p>Les cartes sont jouées une par une : la 1re carte de chaque joueur (en commençant par le premier joueur), puis la 2e, puis la 3e. Chaque carte agit selon la situation <b>au moment où elle est jouée</b> : prévois ce que les autres vont faire !</p>
        <h3>Les cartes</h3>
        {cardTable}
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
  return (
    <>
      <h3>🎯 The goal</h3>
      <p>You are a bandit on the roof… or inside a car of a speeding train. At the end of each round, <b>the last car comes loose</b> with everyone in it. Be the last bandit on board!</p>
      <h3>🃏 Program</h3>
      <p>Each round, secretly choose <b>3 different cards</b> from your hand and put them in order. Once locked, they can't change.</p>
      <h3>🎬 Reveal</h3>
      <p>Cards are played one by one: each player's 1st card (starting with the first player), then the 2nd, then the 3rd. Each card acts on the situation <b>at the moment it is played</b>: anticipate what the others will do!</p>
      <h3>The cards</h3>
      {cardTable}
      <p className="small muted">Reflex and Horse are only available if your teacher turned them on.</p>
      <h3>💫 Knocked down</h3>
      <p>A bandit who is hit falls down: their next card is only used to get back up (it is lost). Knocked-down bandits don't block shots and can't be targeted.</p>
      <h3>🏁 End of round and victory</h3>
      <ul>
        <li>The last car comes loose: everyone in it is eliminated.</li>
        <li>Its loot 💰 goes to the survivor closest to the back (the roof beats the inside).</li>
        <li>The first player role moves to the next player.</li>
        <li>Only one bandit on board? They win. If only the locomotive is left, the most loot wins (then the biggest single loot).</li>
      </ul>
    </>
  );
}
