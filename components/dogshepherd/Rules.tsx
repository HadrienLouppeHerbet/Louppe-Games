"use client";
import { useLang } from "@/lib/i18n";
import { CONTEST } from "@/lib/dogshepherd/sim";

export default function DogRules() {
  const { t } = useLang();
  return (
      <ul>
        <li>{t("Les brebis fuient ton chien : place-toi derrière elles pour les pousser dans l'enclos. Une brebis rentrée y reste.", "Sheep run away from your dog: get behind them to push them into the pen. A sheep in the pen stays there.")}</li>
        <li>{t("Aboie (Espace ou Ouaf) ou colle-toi à une brebis : elle court plus vite un moment.", "Bark (Space or Woof) or stick next to a sheep: it runs faster for a moment.")}</li>
        <li>{t("Normal : des mines 💣. Une brebis qui marche dessus meurt, ton chien est sonné 3 s.", "Normal: mines 💣. A sheep that steps on one dies, your dog is stunned for 3 s.")}</li>
        <li>{t("Difficile : les brebis se fatiguent ⚡ et un loup 🐺 arrive chaque minute. Mets-toi entre lui et la brebis pour le chasser.", "Hard: sheep get tired ⚡ and a wolf 🐺 comes every minute. Stand between it and the sheep to chase it away.")}</li>
        <li>{t(`Concours : 5 brebis, pas d'enclos. Fais-les passer par les obstacles 1, 2, 3 puis 4 : 1 point par brebis. Après la première, les autres ont ${CONTEST.window} s. La partie dure une minute.`, `Contest: 5 sheep, no pen. Get them through obstacles 1, 2, 3 then 4: 1 point per sheep. After the first one, the others have ${CONTEST.window} s. The game lasts one minute.`)}</li>
        <li>{t("Classement : réussis les 7 cartes sans perdre de brebis. Le meilleur temps moyen gagne ; les 10 premiers marquent des points.", "Leaderboard: complete all 7 maps without losing a sheep. Best average time wins; the top 10 earn points.")}</li>
      </ul>
  );
}
