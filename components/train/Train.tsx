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
        <p>Être <b>le dernier bandit à bord</b> du train. À chaque fin de manche, <b>le dernier wagon se détache</b> avec ceux qui sont dedans.</p>
        <h3>🔁 Une manche</h3>
        <ol>
          <li><b>Programme</b> en secret 3 cartes différentes, dans l'ordre (4 si Réflexe et Cheval sont en jeu).</li>
          <li><b>Révèle</b> : chacun son tour, on joue sa 1re carte, puis la 2e, puis la 3e. Quand c'est ton tour, appuie sur le bouton.</li>
          <li>Une carte agit selon la situation <b>au moment où elle est jouée</b> : devine ce que vont faire les autres !</li>
        </ol>
        <p>💬 <b>Niveau 4e</b> : complète la phrase en anglais avec le bon verbe (« I <b>move</b> forward. ») et dis-la à voix haute.</p>
        <h3>🃏 Les cartes</h3>
        {cardTable}
        <h3>💫 Touché !</h3>
        <p>Un bandit touché tombe : sa carte suivante sert seulement à se relever. À terre, il ne peut pas être visé.</p>
        <h3>🏁 Fin de manche</h3>
        <ul>
          <li>Ceux qui sont dans le dernier wagon sont éliminés.</li>
          <li>Son butin 💰 va au survivant le plus proche de la locomotive.</li>
          <li>Un seul bandit à bord : il gagne. S'il ne reste que la locomotive : le plus de butins gagne.</li>
        </ul>
      </>
    );
  return (
    <>
      <h3>🎯 The goal</h3>
      <p>Be <b>the last bandit on board</b> the train. At the end of each round, <b>the last car comes loose</b> with everyone in it.</p>
      <h3>🔁 A round</h3>
      <ol>
        <li><b>Program</b> 3 different cards in secret, in order (4 if Reflex and Horse are in play).</li>
        <li><b>Reveal</b>: one at a time, everyone plays their 1st card, then the 2nd, then the 3rd. When it's your turn, press the button.</li>
        <li>A card acts on the situation <b>at the moment it is played</b>: guess what the others will do!</li>
      </ol>
      <p>💬 <b>Year 8 level</b>: complete the English sentence with the right verb ("I <b>move</b> forward.") and say it out loud.</p>
      <h3>🃏 The cards</h3>
      {cardTable}
      <h3>💫 Hit!</h3>
      <p>A bandit who is hit falls down: their next card is only used to get back up. While down, they can't be targeted.</p>
      <h3>🏁 End of round</h3>
      <ul>
        <li>Everyone in the last car is out.</li>
        <li>Its loot 💰 goes to the survivor closest to the locomotive.</li>
        <li>Only one bandit on board: they win. Only the locomotive left: the most loot wins.</li>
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
