"use client";
/** Règles du Grand Prix de la ferme (bouton « Règles »). */
import { useLang } from "@/lib/i18n";

export default function KartRules() {
  const { t } = useLang();
  return (
      <ul>
        <li>{t("Avancer, tourner, freiner : flèches ou ZQSD. Sur téléphone : gros boutons, l'engin avance tout seul.", "Drive, turn, brake: arrows or WASD. On a phone: big buttons, it drives forward by itself.")}</li>
        <li>{t("Dérapage : tiens Espace en tournant. Quand les étincelles deviennent bleues, lâche : turbo ! Orange : gros turbo.", "Drift: hold Space while turning. When the sparks turn blue, let go: boost! Orange: big boost.")}</li>
        <li>{t("Caisses « ? » : un bonus à lancer avec Entrée (ou en touchant son image). Turbo, boue et botte de foin à lâcher derrière toi, bouclier qui te protège 8 secondes.", "\"?\" crates: an item to use with Enter (or by tapping its picture). Boost, mud and hay bale to drop behind you, shield that protects you for 8 seconds.")}</li>
        <li>{t("Chaque engin a ses points forts : vitesse de pointe, tenue dans les virages, force des turbos, bonus (plus souvent un turbo ou un bouclier), départ (il reprend vite de la vitesse) et poids (un engin lourd pousse les autres et craint moins la boue et les chocs).", "Each vehicle has its strengths: top speed, grip in turns, boost power, items (more often a boost or a shield), pick-up (it gets back up to speed fast) and weight (a heavy one pushes others and fears mud and bumps less).")}</li>
        <li>{t("Virages serrés : freine ou dérape, sinon c'est la barrière. L'herbe et la boue ralentissent… sauf en turbo : coupe les virages ! Sur la neige, ça glisse : tourne plus tôt. À l'école, attention aux sols mouillés !", "Tight turns: brake or drift, or hit the fence. Grass and mud slow you down… except when boosting: cut the corners! Snow is slippery: turn earlier. At school, watch out for wet floors!")}</li>
        <li>{t("Tremplin : prends-le vite pour passer le ruisseau, et appuie sur dérapage en l'air pour une figure et un turbo.", "Ramp: take it fast to clear the stream, and press drift in the air for a trick and a boost.")}</li>
        <li>{t("Reste une seconde juste derrière un engin : il t'aspire, tu vas plus vite pour le doubler.", "Stay right behind a vehicle for a second: its slipstream speeds you up to overtake.")}</li>
        <li>{t("À plusieurs : de 2 à 6 joueurs, l'hôte choisit le circuit et lance. Si ta connexion coupe, un robot conduit pour toi jusqu'à ton retour. (et ce temps-là ne compte pas).", "With friends: 2 to 6 players, the host picks the track and starts. If your connection drops, a robot drives for you until you are back. (and that time doesn't count).")}</li>
        <li>{t("Meilleurs temps : le record de chaque élève inscrit, circuit par circuit, seul ou à plusieurs, quel que soit le niveau des robots. Les 10 premiers de chaque circuit gagnent des points au classement (500 pour le 1er, 50 pour le 10e), et les perdent s'ils sont dépassés.", "Best times: each registered student's record on each track, solo or with friends, whatever the robots' level. The top 10 on each track earn leaderboard points (500 for 1st, 50 for 10th), and lose them if someone beats them.")}</li>
      </ul>
  );
}
