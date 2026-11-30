"use client";
import { useLang, type Lang } from "@/lib/i18n";
import { cardUrl, frameUrl, portraitUrl, SPRITE } from "@/lib/train/sprites";
import TrainStage from "./Stage";
import { CARDS, type Card, type RoomView } from "@/lib/train/logic";

const COLORS = ["#ff6b6b", "#ffd56b", "#4fd69a", "#6ec8ff", "#c79bff", "#ff9f43", "#ff8ad8"];
export const colorOf = (room: RoomView, id: string) => COLORS[Math.max(0, room.order.indexOf(id)) % COLORS.length];
export const nameOf = (room: RoomView, id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? "?";
export const cardName = (c: Card, lang: Lang = "fr") => (lang === "fr" ? CARDS[c].name : CARDS[c].en);
export const cardText = (c: Card, lang: Lang = "fr") => (lang === "fr" ? CARDS[c].text : CARDS[c].textEn);

/** Le train animé (voir Stage.tsx) + légende. */
export function TrainBoard({ room, meId }: { room: RoomView; meId?: string | null }) {
  const { t } = useLang();
  return (
    <div>
      <TrainStage room={room} meId={meId} />
      <div className="small muted center" style={{ marginTop: 6 }}>
        {t(
          "Locomotive à gauche · les bandits regardent dans le sens de leur visage · allongé = à terre · le dernier wagon se détache à la fin de chaque manche",
          "Locomotive on the left · bandits face the way they look · lying down = knocked down · the last car comes loose at the end of each round",
        )}
      </div>
    </div>
  );
}

/** Image de chaque carte dans le pack d'assets. */
export const CARD_IMG: Record<Card, string> = {
  move: "deplacement",
  floor: "changement-etage",
  turn: "retournement",
  shoot: "tir",
  reflex: "reflexe",
  horse: "cheval",
};

/** Petite carte illustrée (ou dos de carte si inconnue). */
export function CardChip({ card, dim, big }: { card: Card | null; dim?: boolean; big?: boolean }) {
  const { lang } = useLang();
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={`card-img ${big ? "big" : ""} ${dim ? "dim" : ""}`}
      src={cardUrl(card ? CARD_IMG[card] : "dos")}
      alt={card ? cardName(card, lang) : "?"}
      title={card ? `${cardName(card, lang)} — ${cardText(card, lang)}` : ""}
    />
  );
}

/** Ordre de jeu de la manche : à partir du premier joueur, sans les éliminés. */
export function playOrder(room: RoomView) {
  const n = room.order.length;
  const start = Math.max(0, room.order.indexOf(room.firstPlayer ?? ""));
  return Array.from({ length: n }, (_, i) => room.players.find((p) => p.id === room.order[(start + i) % n])!).filter((p) => p && p.status !== "eliminated");
}

/** Bandeau « ordre de jeu » pendant la programmation : numéro, portrait, prénom, prêt ou non. */
export function PlayOrder({ room, meId, big, mini, turnId }: { room: RoomView; meId?: string | null; big?: boolean; mini?: boolean; turnId?: string | null }) {
  const { t } = useLang();
  const planning = room.phase === "planning";
  return (
    <div className={`play-order ${big ? "big" : ""} ${mini ? "mini" : ""}`}>
      {!mini && <div className="play-order-title">{t("Ordre de jeu de la manche", "Play order this round")}</div>}
      <ol>
        {playOrder(room).map((p, i) => (
          <li key={p.id} className={`${p.id === meId ? "me" : ""} ${p.ready || !planning ? "ready" : ""} ${p.id === turnId ? "turn" : ""}`}>
            <span className="po-num">{i + 1}</span>
            <Avatar char={p.avatar} size={big ? 56 : mini ? 26 : 34} />
            <span className="po-name">{p.name}{i === 0 && " ⭐"}</span>
            {planning && <span className="po-state">{p.ready ? "✅" : "⏳"}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Portrait du personnage d'un joueur. */
export function Avatar({ char, size = 36 }: { char: string; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="avatar" src={portraitUrl(char)} alt="" style={{ width: size, height: size }} />;
}

/** Jetons de butin (100 $ → jeton 1, … 800 $ → jeton 8). */
export function LootTokens({ loot }: { loot: number[] }) {
  if (!loot.length) return <span className="muted">0 $</span>;
  return (
    <span className="loot-tokens">
      {loot.map((v, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} src={cardUrl(`butin-${Math.min(8, Math.max(1, Math.round(v / 100)))}`)} alt={`${v} $`} title={`${v} $`} />
      ))}
      <b>{loot.reduce((a, b) => a + b, 0)} $</b>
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
        <p>Chaque manche, choisis en secret <b>3 cartes différentes</b> (<b>4</b> si Réflexe et Cheval sont tous les deux en jeu) et mets-les dans l'ordre. Une fois validées, elles ne changent plus.</p>
        <h3>🎬 Révéler</h3>
        <p>Les cartes sont jouées une par une : la 1re carte de chaque joueur (en commençant par le premier joueur), puis la 2e, et ainsi de suite. <b>Quand c'est ton tour, c'est toi qui révèles ta carte</b> avec le bouton, et l'action se joue sur le train. Chaque carte agit selon la situation <b>au moment où elle est jouée</b> : prévois ce que les autres vont faire !</p>
        <p>💬 <b>Niveau 4e</b> : avant de révéler, complète la phrase en anglais avec le bon verbe (par ex. « I <b>move</b> forward. »), puis dis-la à voix haute.</p>
        <h3>Les cartes</h3>
        {cardTable}
        <p className="small muted">Réflexe et Cheval ne sont disponibles que si le formateur les a activés.</p>
        <h3>💫 À terre</h3>
        <p>Un bandit touché tombe à terre : sa prochaine carte sert seulement à se relever (elle est perdue). Les bandits à terre ne bloquent pas les tirs et ne peuvent pas être visés.</p>
        <h3>🏁 Fin de manche et victoire</h3>
        <ul>
          <li>Le wagon de queue se détache : ses occupants sont éliminés.</li>
          <li>Son butin 💰 va au survivant le plus à gauche, c'est-à-dire le plus près de la locomotive. Dans un même wagon, celui qui y est entré par la gauche est à gauche de ceux déjà présents, et celui qui est entré par la droite à leur droite, sur le toit comme à l'intérieur.</li>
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
      <p>Each round, secretly choose <b>3 different cards</b> (<b>4</b> when both Reflex and Horse are in play) and put them in order. Once locked, they can't change.</p>
      <h3>🎬 Reveal</h3>
      <p>Cards are played one by one: each player's 1st card (starting with the first player), then the 2nd, and so on. <b>When it's your turn, you reveal your own card</b> with the button, and the action plays out on the train. Each card acts on the situation <b>at the moment it is played</b>: anticipate what the others will do!</p>
      <p>💬 <b>Year 8 level</b>: before revealing, complete the English sentence with the right verb (e.g. "I <b>move</b> forward."), then say it out loud.</p>
      <h3>The cards</h3>
      {cardTable}
      <p className="small muted">Reflex and Horse are only available if your teacher turned them on.</p>
      <h3>💫 Knocked down</h3>
      <p>A bandit who is hit falls down: their next card is only used to get back up (it is lost). Knocked-down bandits don't block shots and can't be targeted.</p>
      <h3>🏁 End of round and victory</h3>
      <ul>
        <li>The last car comes loose: everyone in it is eliminated.</li>
        <li>Its loot 💰 goes to the leftmost survivor, the one closest to the locomotive. In the same car, a bandit who came in from the left stands to the left of those already there, and one who came in from the right to their right, on the roof or inside.</li>
        <li>The first player role moves to the next player.</li>
        <li>Only one bandit on board? They win. If only the locomotive is left, the most loot wins (then the biggest single loot).</li>
      </ul>
    </>
  );
}

/**
 * Salle d'attente : les bandits choisis, en pied avec leur tenue, debout dans l'allée du wagon.
 * Les premiers arrivés sont devant ; les rangées suivantes reculent vers la porte (perspective).
 */
export function WaitingWagon({ players, meId }: { players: { id: string; name: string; avatar: string }[]; meId?: string | null }) {
  const PER_ROW = 4;
  const placed = players.map((p, i) => {
    const row = Math.floor(i / PER_ROW);
    const inRow = Math.min(PER_ROW, players.length - row * PER_ROW);
    const k = i % PER_ROW;
    const half = Math.max(8, 30 - row * 6); // l'allée se resserre vers le fond
    const x = inRow === 1 ? 50 : 50 - half + (2 * half * k) / (inRow - 1);
    const feet = [99, 77, 62, 51, 42][row] ?? 35; // % de la hauteur de la scène (rangées du fond un peu remontées)
    const h = 75 * 0.75 ** row; // taille du sprite, % de la hauteur (×1,5 par rapport au décor)
    return { p, row, x, feet, h };
  });
  return (
    <div className="waiting-wagon" role="img" aria-label="wagon">
      {[...placed].reverse().map(({ p, x, feet, h, row }) => (
        <div
          key={p.id}
          className={`ww-bandit ${p.id === meId ? "me" : ""}`}
          style={{ left: `${x}%`, top: `${feet - h * (SPRITE.footY / SPRITE.size)}%`, height: `${h}%`, zIndex: 10 - row, animationDelay: `${(x * 37) % 1000}ms` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={frameUrl(p.avatar, "normal", x <= 50 ? "droite" : "gauche", 0)} alt="" draggable={false} />
          <span className="ww-name">{p.name.split(" ")[0]}</span>
        </div>
      ))}
      {players.length === 0 && <div className="ww-empty">🚂</div>}
    </div>
  );
}
