"use client";
import { familyOf, HAND, NAMES, PTS, RIPOSTE_MS, type Kind } from "@/lib/sillons/logic";
import { useLang } from "@/lib/i18n";

/** Une carte ; dessins public/sillons/ (scripts/sillons-images.cjs). Distances : tracteur et nombre. */
export function SillonCard({ k, className = "" }: { k: Kind; className?: string }) {
  const { lang } = useLang();
  const fam = familyOf(k), name = NAMES[k][lang === "fr" ? 0 : 1];
  return (
    <span className={`si-card ${fam} ${className}`} role="img" aria-label={name}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/sillons/${fam === "km" ? "tractor" : k}.webp`} alt="" draggable={false} />
      {fam === "km" ? <b aria-hidden="true">{k}</b> : <i aria-hidden="true">{name}</i>}
    </span>
  );
}

const PAIRS: [Kind, Kind, Kind][] = [["herd", "dog", "convoy"], ["mud", "planks", "convoy"], ["fuel", "can", "tank"], ["tire", "wheel", "solid"], ["engine", "tools", "ace"]];

export function SillonsRules() {
  const { t } = useLang();
  return (
    <>
      <h3>🎯 {t("Le but", "The goal")}</h3>
      <p>{t("Faire avancer ton tracteur jusqu'à l'arrivée, et avoir le plus de points à la fin.", "Drive your tractor to the finish, and have the most points at the end.")}</p>
      <h3>🔁 {t("À ton tour", "On your turn")}</h3>
      <ol>
        <li>{t(`Tu as ${HAND} cartes. Le jeu en pioche une pour toi.`, `You have ${HAND} cards. The game draws one for you.`)}</li>
        <li>{t("Joue une carte, ou jettes-en une.", "Play a card, or discard one.")}</li>
      </ol>
      <h3>🚜 {t("Avancer", "Moving")}</h3>
      <p>{t("Pour partir, pose un chien de berger : la route est libre. Ensuite, pose des cartes 25, 50, 75, 100 ou 200. Tu as droit à deux cartes 200. Il faut tomber juste sur l'arrivée.", "To start, play a sheepdog: the road is clear. Then play 25, 50, 75, 100 or 200 cards. You may play two 200 cards. You must land exactly on the finish.")}</p>
      <h3>💥 {t("Attaquer et réparer", "Attack and repair")}</h3>
      <p>{t("Pose une attaque sur un tracteur qui roule : il s'arrête. Pour repartir, il lui faut la bonne réparation, puis un chien de berger.", "Play an attack on a moving tractor: it stops. To go again, it needs the right repair, then a sheepdog.")}</p>
      <table className="si-table">
        <thead><tr><th>{t("Attaque", "Attack")}</th><th>{t("Réparation", "Repair")}</th><th>{t("Atout", "Trump")}</th></tr></thead>
        <tbody>{PAIRS.map((row) => <tr key={row[0]}>{row.map((k, i) => <td key={i}><SillonCard k={k} className="small" /></td>)}</tr>)}</tbody>
      </table>
      <p><b>{t("Le chemin boueux", "The muddy track")}</b> {t("ne t'arrête pas, mais tu avances de 50 au plus par carte. On peut le poser même sur un tracteur arrêté.", "doesn't stop you, but you move 50 at most per card. It can be played even on a stopped tractor.")}</p>
      <h3>⭐ {t("Les atouts", "The trumps")}</h3>
      <p>{t("Il y en a 4. Un atout te protège toute la partie contre son attaque, et tu rejoues tout de suite. Avec le convoi agricole, tu n'as plus besoin de chien.", "There are 4. A trump protects you all game against its attack, and you play again at once. With the farm convoy, you no longer need sheepdogs.")}</p>
      <h3>⚡ {t("La riposte éclair", "The lightning counter")}</h3>
      <p>{t(`On t'attaque et tu as l'atout qui contre cette attaque ? Tu as quelques secondes (${RIPOSTE_MS / 1000} au tempo normal) pour toucher « Riposte ! » : l'attaque est annulée et c'est à toi de jouer.`, `Attacked while holding the trump that counters it? You have a few seconds (${RIPOSTE_MS / 1000} at normal pace) to tap “Counter!”: the attack is cancelled and it's your turn.`)}</p>
      <h3>🏆 {t("Les points", "The points")}</h3>
      <p>{t(`1 point par sillon, ${PTS.safety} par atout posé, ${PTS.riposte} de plus par riposte éclair, ${PTS.finish} pour le premier à l'arrivée. La partie s'arrête à la première arrivée.`, `1 point per furrow, ${PTS.safety} per trump played, ${PTS.riposte} more per lightning counter, ${PTS.finish} for the first to finish. The game stops at the first finish.`)}</p>
      <p className="small muted">{t("Quand la pioche est vide, les cartes jouées sont remélangées. À 5 ou 6 joueurs, il y a moins de cartes d'attaque. Le temps pour jouer dépend du tempo de la salle ; contre les robots, il n'y a pas de limite.", "When the draw pile is empty, played cards are shuffled back in. With 5 or 6 players, there are fewer attack cards. Your time to play depends on the room's pace; against robots there is no limit.")}</p>
    </>
  );
}
