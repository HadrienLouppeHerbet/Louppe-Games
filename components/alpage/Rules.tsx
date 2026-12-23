"use client";
import { useLang } from "@/lib/i18n";
import { COST, RES, type Build, type Card } from "@/lib/alpage/logic";

export function ResIcon({ i, size = 20 }: { i: number; size?: number }) {
  const { lang } = useLang();
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="al-res-icon" src={`/alpage/${RES[i].key}.webp`} alt={RES[i][lang]} title={RES[i][lang]} width={size} height={size} />;
}
/** Une liste de ressources en icônes (coût, gain, échange). */
export const ResList = ({ set, size = 18 }: { set: number[]; size?: number }) => (
  <span className="al-reslist">{set.map((n, i) => (n ? <span key={i}>{n > 1 && <b>{n}</b>}<ResIcon i={i} size={size} /></span> : null))}</span>
);

export const CARD_INFO: Record<Card, { fr: [string, string]; en: [string, string] }> = {
  dog: { fr: ["Chien de berger", "Déplace le loup et vole une ressource. Se joue aussi avant les dés."], en: ["Sheepdog", "Move the wolf and steal a resource. Can be played before the dice."] },
  feast: { fr: ["Fête au village", "Vaut 1 point. Elle compte toute seule et reste secrète."], en: ["Village Feast", "Worth 1 point. It counts by itself and stays secret."] },
  paths: { fr: ["Corvée de chemins", "Trace 2 chemins gratuits."], en: ["Path Work", "Lay 2 free paths."] },
  harvest: { fr: ["Bonne récolte", "Prends 2 ressources au choix dans la réserve."], en: ["Good Harvest", "Take any 2 resources from the bank."] },
  fair: { fr: ["Grande foire", "Choisis une ressource : tous les autres te donnent toutes les leurs."], en: ["Great Fair", "Pick a resource: everyone gives you all of theirs."] },
};
export const BUILD_NAME: Record<Build, { fr: string; en: string }> = { road: { fr: "Chemin", en: "Path" }, house: { fr: "Hameau", en: "Hamlet" }, city: { fr: "Village", en: "Village" }, card: { fr: "Carte", en: "Card" } };

export function AlpageRules() {
  const { t, lang } = useLang();
  const worth: Record<Build, string> = { road: "—", house: t("1 point", "1 point"), city: t("2 points", "2 points"), card: t("surprise", "surprise") };
  return (
    <>
      <h3>🎯 {t("Le but", "The goal")}</h3>
      <p>{t("Être le premier à avoir 10 points (ou 8 en partie courte) pendant ton tour.", "Be the first to reach 10 points (or 8 in a short game) during your turn.")}</p>
      <h3>❓ {t("Le début : numéros cachés", "The start: hidden numbers")}</h3>
      <p>{t("Chacun pose 2 hameaux et 2 chemins sans voir les numéros des terrains. Ils sont dévoilés quand tout le monde a fini : à toi de miser sur les bonnes ressources et les pontons !", "Everyone places 2 hamlets and 2 paths without seeing the tile numbers. They are revealed when everyone is done: bet on the right resources and piers!")}</p>
      <h3>🔁 {t("Ton tour", "Your turn")}</h3>
      <ol>
        <li>{t("Lance les dés : chaque terrain du numéro tiré donne une ressource à ceux qui ont un hameau à côté (2 pour un village).", "Roll the dice: every tile with that number gives one resource to each hamlet next to it (2 for a village).")}</li>
        <li>{t("Échange avec les autres joueurs ou avec la réserve.", "Trade with the other players or with the bank.")}</li>
        <li>{t("Construis, puis termine ton tour.", "Build, then end your turn.")}</li>
      </ol>
      <h3>🔨 {t("Construire", "Building")}</h3>
      <table className="tally"><tbody>
        {(Object.keys(COST) as Build[]).map((b) => <tr key={b}><td><b>{BUILD_NAME[b][lang]}</b></td><td><ResList set={COST[b]} /></td><td>{worth[b]}</td></tr>)}
      </tbody></table>
      <p>{t("Un hameau doit toucher un de tes chemins, et rester à 2 chemins au moins de tout autre hameau. Un village remplace un de tes hameaux.", "A hamlet must touch one of your paths, and be at least 2 paths away from any other hamlet. A village replaces one of your hamlets.")}</p>
      <h3>🐺 {t("Le 7 : le loup", "Rolling 7: the wolf")}</h3>
      <p>{t("Ceux qui ont plus de 7 ressources en rendent la moitié. Tu déplaces le loup : son terrain ne produit plus rien, et tu voles une ressource à un joueur installé à côté.", "Players with more than 7 resources give back half. You move the wolf: its tile stops producing, and you steal a resource from a player next to it.")}</p>
      <h3>⚖️ {t("Échanger", "Trading")}</h3>
      <p>{t("Avec la réserve : 4 ressources pareilles contre 1. Si tu as un hameau sur un ponton : 3 contre 1, ou 2 contre 1 pour la ressource dessinée.", "With the bank: 4 identical resources for 1. With a hamlet on a pier: 3 for 1, or 2 for 1 for the resource shown.")}</p>
      <h3>🎴 {t("Les cartes Alpage", "Alpine cards")}</h3>
      <ul>{(Object.keys(CARD_INFO) as Card[]).map((c) => <li key={c}><b>{CARD_INFO[c][lang][0]}</b> : {CARD_INFO[c][lang][1]}</li>)}</ul>
      <p>{t("Une carte par tour, jamais celle que tu viens d'acheter.", "One card per turn, never one you just bought.")}</p>
      <h3>🏅 {t("Les bonus de 2 points", "The 2-point bonuses")}</h3>
      <ul>
        <li>{t("Le plus long sentier : au moins 5 chemins qui se suivent.", "The longest trail: at least 5 paths in a row.")}</li>
        <li>{t("La plus grande meute : au moins 3 chiens de berger joués.", "The biggest pack: at least 3 sheepdogs played.")}</li>
      </ul>
      <p className="small muted">{t("Le temps d'un tour dépend du tempo de la salle ; ensuite, le jeu passe au suivant. Contre les robots, il n'y a pas de limite.", "The time per turn depends on the room's pace; after that, the game moves on. Against robots there is no limit.")}</p>
    </>
  );
}
