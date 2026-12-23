"use client";
import { MIN_PLAYERS, ROLES } from "@/lib/werewolf/logic";
import { useLang } from "@/lib/i18n";

export default function WerewolfRules() {
  const { t, lang } = useLang();
  return (
    <>
      <h3>🎯 {t("Le but", "The goal")}</h3>
      <p>{t("Le village doit éliminer tous les loups-garous. Les loups gagnent dès qu'ils sont aussi nombreux que les autres.", "The village must get rid of all the werewolves. The wolves win as soon as they are as many as the others.")}</p>
      <h3>🎩 {t("Le maître du jeu", "The game master")}</h3>
      <p>{t("Il ne joue pas : il raconte l'histoire, réveille les rôles la nuit et anime le vote.", "They don't play: they tell the story, wake up the roles at night and run the vote.")}</p>
      <h3>🔁 {t("Un tour", "A round")}</h3>
      <ol>
        <li><b>{t("La nuit", "Night")}</b> : {t("les loups choisissent une victime, puis la voyante et la sorcière utilisent leur pouvoir.", "the wolves choose a victim, then the seer and the witch use their power.")}</li>
        <li><b>{t("Le jour", "Day")}</b> : {t("le village débat, puis vote pour éliminer un suspect.", "the village talks, then votes to remove a suspect.")}</li>
      </ol>
      <h3>🎭 {t("Les rôles", "The roles")}</h3>
      <ul>{Object.entries(ROLES).map(([k, r]) => <li key={k}>{r.emoji} <b>{lang === "fr" ? r.name : r.en}</b> : {lang === "fr" ? r.text : r.textEn}</li>)}</ul>
      <p className="small muted">{t(`${MIN_PLAYERS} joueurs au moins, plus le maître du jeu.`, `At least ${MIN_PLAYERS} players, plus the game master.`)}</p>
    </>
  );
}
