"use client";
import { useState } from "react";
import { BROOM, cardOf, DATA, HAND, kind, VILLAINS, type Slot, type VillainId } from "@/lib/affreux/logic";
import { useLang } from "@/lib/i18n";

/** Dessin public/affreux/<name>.webp (scripts/affreux-images.cjs) ; l'emoji le remplace s'il ne se charge pas. */
export function Pic({ name, e, className = "" }: { name: string; e: string; className?: string }) {
  const [bad, setBad] = useState(false);
  // eslint-disable-next-line @next/next/no-img-element
  return bad ? <span className={`af-emoji ${className}`} aria-hidden="true">{e}</span> : <img className={className} src={`/affreux/${name}.webp`} alt="" draggable={false} onError={() => setBad(true)} />;
}
const SHARED = ["gold", "idea", "broom", "tax", "panic"];
export const picOf = (v: VillainId, c: string) => (SHARED.includes(kind(c)) ? kind(c) : `${v}-${kind(c)}`);

export const SLOTS: Record<Slot, { e: string; name: [string, string] }> = {
  c1: { e: "🪙", name: ["+1 pièce", "+1 coin"] }, c2: { e: "🪙", name: ["+2 pièces", "+2 coins"] }, c3: { e: "🪙", name: ["+3 pièces", "+3 coins"] },
  play: { e: "🃏", name: ["Jouer une carte", "Play a card"] }, pest: { e: "😈", name: ["Embêter", "Pester"] }, fight: { e: "💨", name: ["Chasser", "Drive away"] },
  throw: { e: "🗑️", name: ["Jeter des cartes", "Discard cards"] }, move: { e: "👣", name: ["Déplacer un sbire", "Move a minion"] },
};
/** Nom court, écrit sur les lieux. */
export const SHORT: Record<Slot, [string, string]> = {
  c1: ["Pièce", "Coin"], c2: ["Pièces", "Coins"], c3: ["Pièces", "Coins"], play: ["Carte", "Card"], pest: ["Embêter", "Pester"], fight: ["Chasser", "Drive off"], throw: ["Jeter", "Discard"], move: ["Déplacer", "Move"],
};
export const SlotIcon = ({ k }: { k: Slot }) => <span className="af-icon"><Pic name={k[0] === "c" ? "a-coin" : `a-${k}`} e={SLOTS[k].e} />{k[0] === "c" && <b>{k[1]}</b>}</span>;

export function AffreuxCard({ v, c, className = "" }: { v: VillainId; c: string; className?: string }) {
  const { lang } = useLang();
  const L = lang === "fr" ? 0 : 1, d = cardOf(v, c);
  const own = d.type === "ally" || d.type === "goal" || d.type === "trick";
  return (
    <span className={`af-card ${d.type} ${className}`} role="img" aria-label={`${d.name[L]}${own ? (L ? `, cost ${d.cost}` : `, coût ${d.cost}`) : ""}${d.str ? (L ? `, strength ${d.str}` : `, force ${d.str}`) : ""}`}>
      {own && <b className="af-cost" aria-hidden="true">{d.cost}</b>}
      {d.str > 0 && <b className="af-str" aria-hidden="true">{d.str}</b>}
      <Pic name={picOf(v, c)} e={d.e} />
      <i aria-hidden="true">{d.name[L]}</i>
    </span>
  );
}

/** Le but d'un méchant, en 3 lignes numérotées. */
export function Goal({ v }: { v: VillainId }) {
  const { lang } = useLang();
  return <ol className="af-goal">{DATA[v].steps.map((x, i) => <li key={i}>{x[lang === "fr" ? 0 : 1]}</li>)}</ol>;
}

/** Comment chasser un gêneur, et ce que ça coûte. */
export function PestHelp() {
  const { t } = useLang();
  return (
    <div className="af-help-box">
      <b>🥾 {t("Pour chasser un gêneur", "To drive a pest away")}</b>
      <ol className="af-goal">
        <li>{t("Pose des sbires dans SON lieu : ensemble, au moins aussi forts que lui.", "Place minions in ITS place: together, at least as strong as it.")}</li>
        <li>{t("Va dans un lieu qui a l'action « Chasser ».", "Go to a place with the “Drive away” action.")}</li>
        <li>{t("Le gêneur part pour toujours, mais les sbires utilisés sont perdus.", "The pest is gone for good, but the minions you used are lost.")}</li>
      </ol>
      <small>🧹 {t(`Le « Coup de balai » chasse un gêneur de force ${BROOM} ou moins sans perdre de sbire.`, `“Clean sweep” drives away a pest of strength ${BROOM} or less without losing a minion.`)}</small>
    </div>
  );
}

export function AffreuxRules() {
  const { t, lang } = useLang();
  const L = lang === "fr" ? 0 : 1;
  const acts: [Slot, string][] = [
    ["c2", t("Prends des pièces.", "Take coins.")],
    ["play", t("Joue une carte de ta main. Tu paies son prix (rond jaune).", "Play a card from your hand. You pay its price (yellow circle).")],
    ["pest", t("Envoie un gêneur chez un autre joueur.", "Send a pest to another player.")],
    ["fight", t("Chasse un gêneur de chez toi (voir plus bas).", "Drive a pest away (see below).")],
    ["move", t("Déplace un sbire.", "Move a minion.")],
    ["throw", t("Jette des cartes pour en avoir d'autres.", "Discard cards to get new ones.")],
  ];
  return (
    <>
      <h3>🔁 {t("À ton tour", "On your turn")}</h3>
      <ol className="af-goal">
        <li>{t("Choisis un lieu, différent du dernier.", "Pick a place, not the same as last time.")}</li>
        <li>{t("Fais les actions de ce lieu.", "Do the actions of that place.")}</li>
        <li>{t(`Finis ton tour : tu repasses à ${HAND} cartes.`, `End your turn: you are back to ${HAND} cards.`)}</li>
      </ol>
      <h3>🎯 {t("Pour gagner", "How to win")}</h3>
      {VILLAINS.map((v) => <details key={v} className="af-who"><summary><Pic name={v} e={DATA[v].e} /><span><b>{DATA[v].name[L]}</b><small>{DATA[v].aim[L]}</small></span></summary><Goal v={v} /></details>)}
      <h3>✋ {t("Les actions", "The actions")}</h3>
      <ul className="af-actions">{acts.map(([k, x]) => <li key={k}><SlotIcon k={k} /> <span>{x}</span></li>)}</ul>
      <h3>🛡️ {t("Les gêneurs", "The pests")}</h3>
      <p>{t("Un gêneur bloque les 2 premières actions de son lieu, jusqu'à ce que tu le chasses.", "A pest blocks the first 2 actions of its place until you drive it away.")}</p>
      <PestHelp />
      <p className="small muted">{t("Perdu ? Allume l'ampoule 💡 en haut de l'écran : le jeu te conseille.", "Lost? Turn on the 💡 at the top of the screen: the game gives you advice.")}</p>
    </>
  );
}
