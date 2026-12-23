"use client";
import { useState } from "react";
import { BROOM, cardOf, CONTROL, DATA, HAND, kind, LIGHT, VILLAINS, type Slot, type VillainId } from "@/lib/affreux/logic";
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

export function AffreuxRules() {
  const { t, lang } = useLang();
  const L = lang === "fr" ? 0 : 1;
  return (
    <>
      <h3>🎯 {t("Le but", "The goal")}</h3>
      <p>{t("Chacun joue un affreux, avec ses cartes, ses 4 lieux et son but à lui. Le premier qui réussit son but gagne.", "Everyone plays a villain, with their own cards, 4 places and goal. The first to reach their goal wins.")}</p>
      {VILLAINS.map((v) => (
        <div key={v} className="af-rule">
          <Pic name={v} e={DATA[v].e} />
          <p><b>{DATA[v].name[L]}</b> — {DATA[v].aim[L]}.<br /><small>{DATA[v].how[L]}</small></p>
        </div>
      ))}
      <h3>🔁 {t("À ton tour", "On your turn")}</h3>
      <ol>
        <li>{t("Va dans un autre lieu.", "Go to another place.")}</li>
        <li>{t("Fais les actions de ce lieu, dans l'ordre que tu veux, une fois chacune.", "Do the actions of that place, in any order, once each.")}</li>
        <li>{t(`Finis ton tour : le jeu complète ta main à ${HAND} cartes.`, `End your turn: the game fills your hand up to ${HAND} cards.`)}</li>
      </ol>
      <h3>✋ {t("Les actions", "The actions")}</h3>
      <ul className="af-actions">
        <li><SlotIcon k="c2" /> {t("Prendre des pièces.", "Take coins.")}</li>
        <li><SlotIcon k="play" /> {t("Jouer une carte : tu paies son prix, écrit en haut à gauche.", "Play a card: you pay its price, shown top left.")}</li>
        <li><SlotIcon k="pest" /> {t("Embêter : tu vois 2 cartes contre un autre joueur et tu en joues une chez lui. À 3 joueurs, pas deux fois de suite le même.", "Pester: you see 2 cards against another player and play one in their domain. With 3 players, not the same player twice in a row.")}</li>
        <li><SlotIcon k="fight" /> {t("Chasser un gêneur avec les sbires du même lieu : leur force totale doit être au moins égale à la sienne. Ces sbires sont défaussés.", "Drive away a pest with the minions of the same place: their total strength must at least match. Those minions are discarded.")}</li>
        <li><SlotIcon k="move" /> {t("Déplacer un sbire dans un autre lieu.", "Move a minion to another place.")}</li>
        <li><SlotIcon k="throw" /> {t("Jeter autant de cartes que tu veux, pour en piocher d'autres.", "Discard as many cards as you like, to draw others.")}</li>
      </ul>
      <h3>🛡️ {t("Les gêneurs", "The pests")}</h3>
      <p>{t("Un gêneur cache les 2 premières actions du lieu où il est. Un gêneur chassé ne revient jamais.", "A pest hides the first 2 actions of its place. A pest that was driven away never returns.")}</p>
      <h3>🃏 {t("Les cartes", "The cards")}</h3>
      <p>{t(`Les sbires ont une force, écrite en haut à droite. Le coup de balai chasse un gêneur de force ${BROOM} ou moins. Pour le baron, un lieu est contrôlé avec ${CONTROL} de force et aucun gêneur. Allumer le robot du professeur coûte ${LIGHT} pièces.`, `Minions have a strength, shown top right. The clean sweep drives away a pest of strength ${BROOM} or less. For the baron, a place is controlled with ${CONTROL} strength and no pest. Switching on the professor's robot costs ${LIGHT} coins.`)}</p>
      <p className="small muted">{t("Le temps pour jouer dépend du tempo de la salle ; s'il est écoulé, le jeu finit ton tour. Contre les robots, il n'y a pas de limite.", "Your time to play depends on the room's pace; when it runs out, the game finishes your turn. Against robots there is no limit.")}</p>
    </>
  );
}
