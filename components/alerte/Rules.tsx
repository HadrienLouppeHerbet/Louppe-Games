"use client";
import { ACTIONS, BOOST_IDS, BOOSTS, DANGERS, DRAW, gearOf, HAND_MAX, JOB_IDS, JOBS, KINDS, NEED, type BoostId, type JobId, type Kind } from "@/lib/alerte/logic";
import { useLang } from "@/lib/i18n";

/** Dessins faits, dans public/alerte/<nom>.webp (scripts/alerte-images.cjs) ; les autres s'affichent en emoji. */
export const SCENES = ["ev-alerte", "ev-tempete", "ev-accalmie", "ev-deborde"];
const ART = new Set<string>([...JOB_IDS, ...BOOST_IDS, ...KINDS.map((k) => `outil-${k}`), "poste", "victoire", "defaite", ...SCENES]);
/** Un danger : bande de 5 images qui tourne en boucle ; `still` : première image seulement. */
export const Danger = ({ k, still, gone }: { k: Kind; still?: boolean; gone?: boolean }) => <span className={`vz-danger ${still ? "still" : ""} ${gone ? "gone" : ""}`} style={{ backgroundImage: `url(/alerte/danger-${k}.webp)` }} aria-hidden="true" />;
export function Pic({ name, e }: { name: string; e: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return ART.has(name) ? <img className="vz-img" src={`/alerte/${name}.webp`} alt="" draggable={false} /> : <span aria-hidden="true">{e}</span>;
}
export const cardName = (c: string) => { const k = gearOf(c); return k ? DANGERS[k].gear : BOOSTS[c as BoostId].name; };
/** petites cartes : où couper les mots trop longs */
const soft = (w: string) => w.replace(/Cocci(?=nelles)|Lady(?=birds)|Sand(?=bags)|Hélico(?=ptère)|Heli(?=copter)|Accal(?=mie)|Ren(?=forts)/, "$&\u00AD");
export function VzCard({ c }: { c: string }) {
  const { lang } = useLang();
  const k = gearOf(c);
  return (
    <span className={`vz-card ${k ? "" : "boost"}`} style={{ "--c": k ? DANGERS[k].color : "#8a4fc0" } as React.CSSProperties}>
      <span className="vz-cpic"><Pic name={k ? `outil-${k}` : c} e={k ? DANGERS[k].ge : BOOSTS[c as BoostId].e} /></span>
      <i>{soft(cardName(c)[lang === "fr" ? 0 : 1])}</i>
    </span>
  );
}
export function JobLine({ j }: { j: JobId }) {
  const { lang } = useLang();
  const L = lang === "fr" ? 0 : 1, d = JOBS[j];
  return <><b>{d.name}, {d.job[L]}</b><small>{d.power[L]}</small></>;
}

export function AlerteRules() {
  const { t, lang } = useLang();
  const L = lang === "fr" ? 0 : 1;
  return (
    <>
      <h3>🎯 {t("Le but", "The goal")}</h3>
      <p>{t("Vous êtes tous dans la même équipe. Trouvez les 4 solutions avant que le Val soit submergé.", "You are all on the same team. Find the 4 solutions before the valley is overwhelmed.")}</p>
      <h3>🔁 {t(`À ton tour : ${ACTIONS} actions`, `On your turn: ${ACTIONS} actions`)}</h3>
      <ul>
        <li>👣 {t("Bouger : 1 action par pas. D'un poste 🏠 à un autre poste : 1 seul pas.", "Move: 1 action per step. From one station 🏠 to another: just 1 step.")}</li>
        <li>🛠️ {t("Intervenir : le danger du lieu où tu es baisse de 1.", "Step in: the danger where you are goes down by 1.")}</li>
        <li>🤝 {t("Donner une carte à un camarade qui est au même endroit.", "Give a card to a teammate in the same place.")}</li>
        <li>🏠 {t("Construire un poste là où tu es, contre une carte de matériel.", "Build a station where you are, for one gear card.")}</li>
        <li>💡 {t(`Trouver une solution : dans un poste, dépense ${NEED} cartes du même matériel.`, `Find a solution: in a station, spend ${NEED} cards of the same gear.`)}</li>
      </ul>
      <p>{t("Les coups de pouce (cartes violettes) ne coûtent pas d'action.", "Boosts (purple cards) cost no action.")}</p>
      <h3>📻 {t("À la fin de ton tour", "At the end of your turn")}</h3>
      <ol>
        <li>{t(`Tu pioches ${DRAW} cartes. Tu peux en garder ${HAND_MAX} au plus.`, `You draw ${DRAW} cards. You can keep ${HAND_MAX} at most.`)}</li>
        <li>{t("Des lieux s'aggravent. La météo annonce toujours le prochain.", "Some places get worse. The forecast always announces the next one.")}</li>
        <li>{t("Un lieu déjà à 3 déborde : la vallée perd un cœur ❤️ et tous ses voisins s'aggravent !", "A place already at 3 overflows: the valley loses a heart ❤️ and all its neighbours get worse!")}</li>
      </ol>
      <p>⛈️ {t("Une tempête se cache parfois dans la pioche : un lieu passe à 3, et les lieux déjà touchés vont l'être à nouveau.", "A storm sometimes hides in the deck: one place goes to 3, and places already hit will be hit again.")}</p>
      <h3>🛡️ {t("Après une solution", "After a solution")}</h3>
      <p>{t("Une seule intervention règle tout le danger d'un lieu de ce type. S'il n'en reste plus aucun, ce quartier est sauvé pour de bon.", "A single action clears all the danger of a place of that type. If none is left, that area is safe for good.")}</p>
      <h3>💔 {t("Vous perdez si…", "You lose if…")}</h3>
      <p>{t("Il n'y a plus de cœurs, ou plus de cartes à piocher.", "There are no hearts left, or no cards left to draw.")}</p>
      <h3>🔣 {t("Dangers et solutions", "Dangers and solutions")}</h3>
      <ul className="vz-legend">{KINDS.map((k) => { const d = DANGERS[k]; return <li key={k}><b className="vz-big"><Pic name={`outil-${k}`} e={d.ge} /></b> <span><Danger k={k} still /> <b>{d.name[L]}</b><small>{NEED} × {d.gear[L]} → {d.plan[L]}</small></span></li>; })}</ul>
      <h3>🎁 {t("Les coups de pouce", "Boosts")}</h3>
      <ul className="vz-legend">{BOOST_IDS.map((b) => <li key={b}><b className="vz-big"><Pic name={b} e={BOOSTS[b].e} /></b> <span><b>{BOOSTS[b].name[L]}</b><small>{BOOSTS[b].text[L]}</small></span></li>)}</ul>
      <h3>🦺 {t("Les métiers", "The jobs")}</h3>
      <ul className="vz-legend">{JOB_IDS.map((j) => <li key={j}><b className="vz-big"><Pic name={j} e={JOBS[j].e} /></b> <span><JobLine j={j} /></span></li>)}</ul>
    </>
  );
}
