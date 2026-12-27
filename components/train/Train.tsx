"use client";
import { useMemo } from "react";
import { useLang, type Lang } from "@/lib/i18n";
import { cardUrl, portraitUrl } from "@/lib/train/sprites";
import TrainStage, { type StageRoom } from "./Stage";
import { CARDS, type Card, type RoomView } from "@/lib/train/logic";

export const nameOf = (room: RoomView, id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? "?";
export const cardName = (c: Card, lang: Lang = "fr") => (lang === "fr" ? CARDS[c].name : CARDS[c].en);
export const cardText = (c: Card, lang: Lang = "fr") => (lang === "fr" ? CARDS[c].text : CARDS[c].textEn);

/** Une ligne du journal avec les prénoms seuls (`names` : shortNames), sans l'emoji du début (absent de certains ordinateurs). */
export const brief = (text: string, players: { id: string; name: string }[], names: Record<string, string>) =>
  [...players].sort((a, b) => b.name.length - a.name.length).reduce((s, p) => s.replaceAll(p.name, names[p.id]), text.replace(/^[^\p{L}\d]+/u, ""));

/** Le train dans une boîte (page du formateur). */
export function TrainBoard({ room }: { room: RoomView }) {
  return <div className="tw-box"><TrainStage room={room} /></div>;
}

/** Salle d'attente : les bandits choisis, déjà montés dans le train. */
export function WaitingTrain({ players, meId }: { players: RoomView["players"]; meId?: string | null }) {
  const room = useMemo(() => {
    const zones: StageRoom["zones"] = {}, cars = Math.max(3, Math.ceil(players.length / 2));
    // un dans chaque wagon, puis un sur chaque toit
    const seated = players.map((p, i) => {
      const car = 1 + (i % cars), floor = (i < cars ? 0 : 1) as 0 | 1;
      (zones[`${car}-${floor}`] ??= []).push(p.id);
      return { ...p, car, floor, slot: 0, dir: (i % 2 ? 1 : -1) as -1 | 1, stunned: false, hit: null, status: "active" as const, loot: [], ready: false };
    });
    return { players: seated, zones, cars: Array.from({ length: cars + 1 }, () => null), phase: "lobby" as const, stepIndex: 0, current: null, turn: null, detached: null, order: [], firstPlayer: "" };
  }, [players]);
  return <div className="tw-box lobby"><TrainStage room={room} meId={meId} /></div>;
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
        <p>Il tombe <b>du côté où la balle l'a poussé</b> : ses pieds et les flèches jaunes sont du côté du tireur. La pointe à côté de son prénom montre où il regarde encore : c'est par là qu'il avancera ou tirera une fois debout.</p>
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
      <p>They fall <b>the way the bullet pushed them</b>: their feet and the yellow arrows are on the shooter's side. The pointer next to their name shows which way they still face: that is where they will move or shoot once back up.</p>
      <h3>🏁 End of round</h3>
      <ul>
        <li>Everyone in the last car is out.</li>
        <li>Its loot 💰 goes to the survivor closest to the locomotive.</li>
        <li>Only one bandit on board: they win. Only the locomotive left: the most loot wins.</li>
      </ul>
    </>
  );
}
