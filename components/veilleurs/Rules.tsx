"use client";
import { useState } from "react";
import { cardOf, COURAGE, HAND, HERO_IDS, HEROES, kind, TRAITS, type Fx, type HeroId, type Trait } from "@/lib/veilleurs/logic";
import { useLang } from "@/lib/i18n";

/** Dessin public/veilleurs/<name>.webp (scripts/veilleurs-images.cjs) ; l'emoji le remplace s'il ne se charge pas. */
export function Pic({ name, e }: { name: string; e: string }) {
  const [bad, setBad] = useState(false);
  // eslint-disable-next-line @next/next/no-img-element
  return bad ? <span aria-hidden="true">{e}</span> : <img className="ve-img" src={`/veilleurs/${name}.webp`} alt="" draggable={false} onError={() => setBad(true)} />;
}
/** Créature animée, public/veilleurs/anim/<kind>.webp : 5 images d'attente en boucle, 5 éblouie, 5 de disparition. */
export function Sprite({ kind: k, mode = "idle" }: { kind: string; mode?: "idle" | "hit" | "gone" }) {
  return <span className={`ve-sprite ${mode}`} style={{ backgroundImage: `url(/veilleurs/anim/${k}.webp)` }} aria-hidden="true" />;
}
/** Effet en symboles : 🌰2 🔆1… */
export function FxIcons({ fx }: { fx: Fx }) {
  const list: [string, string][] = [];
  if (fx.n) list.push(["🌰", `${fx.n}`]);
  if (fx.l) list.push(["🔆", `${fx.l}`]);
  if (fx.perFriend) list.push(["🔆", "+"]);
  if (fx.c) list.push(["❤️", `${fx.c}`]);
  if (fx.all) list.push(["💞", `${fx.all}`]);
  if (fx.draw) list.push(["🃏", `${fx.draw}`]);
  if (fx.lamp) list.push(["🏮", `${fx.lamp}`]);
  if (fx.push) list.push(["↩️", `${fx.push}`]);
  return <>{list.map(([e, n], i) => <span key={i} className="ve-fx">{e}{n}</span>)}</>;
}
/** Effet en phrases. */
export function fxText(fx: Fx, t: (fr: string, en: string) => string): string {
  const s = (n: number) => (n > 1 ? "s" : ""), out: string[] = [];
  if (fx.n) out.push(t(`${fx.n} noisette${s(fx.n)}`, `${fx.n} hazelnut${s(fx.n)}`));
  if (fx.l) out.push(t(`${fx.l} lumière${s(fx.l)}`, `${fx.l} light`));
  if (fx.perFriend) out.push(t("1 lumière de plus par autre ami déjà joué ce tour-ci", "1 more light for each other friend already played this turn"));
  if (fx.c) out.push(t(`${fx.c} courage${s(fx.c)} pour toi`, `${fx.c} courage for you`));
  if (fx.all) out.push(t(`${fx.all} courage${s(fx.all)} pour tout le monde`, `${fx.all} courage for everyone`));
  if (fx.draw) out.push(t(`pioche ${fx.draw} carte${s(fx.draw)}`, `draw ${fx.draw} card${s(fx.draw)}`));
  if (fx.lamp) out.push(t(`rallume ${fx.lamp} lanterne${s(fx.lamp)}`, `relight ${fx.lamp} lantern${s(fx.lamp)}`));
  if (fx.push) out.push(t("la créature la plus proche recule d'un pas", "the nearest creature steps back"));
  return out.join(", ");
}

export function VeCard({ c, price }: { c: string; price?: number }) {
  const { lang } = useLang();
  const d = cardOf(c);
  return (
    <span className={`ve-card ${d.type}`}>
      {price !== undefined && <b className="ve-price">{price}</b>}
      <span className="ve-pic"><Pic key={kind(c)} name={kind(c)} e={d.e} /></span>
      <i>{d.name[lang === "fr" ? 0 : 1]}</i>
      <span className="ve-fxs"><FxIcons fx={d.fx} />{d.or && <><em>/</em><FxIcons fx={d.or} /></>}</span>
    </span>
  );
}
export function HeroLine({ h }: { h: HeroId }) {
  const { lang } = useLang();
  const L = lang === "fr" ? 0 : 1, d = HEROES[h];
  return <><b>{d.name[L]}, {d.job[L]}</b><small>{d.power[L]}</small></>;
}

export function VeilleursRules() {
  const { t, lang } = useLang();
  const L = lang === "fr" ? 0 : 1;
  const icons: [string, string][] = [
    ["🌰", t("Noisettes : pour acheter au marché.", "Hazelnuts: to buy at the market.")],
    ["🔆", t("Lumière : pour disperser les créatures.", "Light: to dispel creatures.")],
    ["❤️", t("Courage pour toi.", "Courage for you.")],
    ["💞", t("Courage pour tout le monde.", "Courage for everyone.")],
    ["🃏", t("Pioche des cartes.", "Draw cards.")],
    ["🏮", t("Rallume une lanterne.", "Relight a lantern.")],
    ["↩️", t("La créature la plus proche recule d'un pas.", "The nearest creature steps back.")],
  ];
  return (
    <>
      <h3>🎯 {t("Le but", "The goal")}</h3>
      <p>{t("Vous êtes tous dans la même équipe. Dispersez toutes les créatures, puis la Grande Brume, avant que la dernière lanterne du village s'éteigne.", "You are all on the same team. Dispel every creature, then the Great Mist, before the last village lantern goes out.")}</p>
      <h3>🔁 {t("À ton tour", "On your turn")}</h3>
      <ol>
        <li>{t("Une carte Nuit est retournée : souvent, une créature avance.", "A Night card is revealed: often, a creature moves closer.")}</li>
        <li>{t("Joue tes cartes : elles donnent des noisettes et de la lumière.", "Play your cards: they give hazelnuts and light.")}</li>
        <li>{t("Touche une créature pour l'éclairer. Les dégâts restent d'un tour à l'autre.", "Tap a creature to light it up. Damage stays from turn to turn.")}</li>
        <li>{t("Touche une carte du marché pour l'acheter. Elle rejoint ta défausse : tu la piocheras plus tard.", "Tap a market card to buy it. It goes to your discard pile: you will draw it later.")}</li>
        <li>{t(`Finis ton tour : tout ce qui reste est perdu et tu pioches ${HAND} cartes.`, `End your turn: anything left is lost and you draw ${HAND} cards.`)}</li>
      </ol>
      <h3>🔥 {t("Le coin du feu", "The fireside")}</h3>
      <p>{t("Une fois par tour, tu peux laisser une carte de ta main au coin du feu. Un camarade pourra la prendre, et la garder !", "Once per turn, you can leave a card from your hand by the fire. A teammate can take it, and keep it!")}</p>
      <h3>⚠️ {t("Les dangers", "The dangers")}</h3>
      <ul>
        <li>{t("Une créature qui atteint le village éteint des lanternes (🏮 sur sa case), puis repart au bout du chemin.", "A creature that reaches the village puts out lanterns (🏮 on its tile), then goes back to the end of the path.")}</li>
        <li>{t(`Tu as ${COURAGE} courages. À 0, une lanterne s'éteint et tu perds la moitié de ta main.`, `You have ${COURAGE} courage. At 0, a lantern goes out and you lose half of your hand.`)}</li>
      </ul>
      <h3>🔣 {t("Les symboles", "The symbols")}</h3>
      <ul className="ve-legend">{icons.map(([e, x]) => <li key={e}><b>{e}</b> {x}</li>)}</ul>
      <h3>👻 {t("Les pouvoirs des créatures", "Creature powers")}</h3>
      <ul className="ve-legend">{(Object.keys(TRAITS) as Trait[]).map((k) => <li key={k}><b>{TRAITS[k].e}</b> {TRAITS[k].text[L]}</li>)}</ul>
      <h3>🦸 {t("Les héros", "The heroes")}</h3>
      <ul className="ve-legend">{HERO_IDS.map((h) => <li key={h}><b className="ve-big"><Pic name={h} e={HEROES[h].e} /></b> <span className="ve-heroline"><HeroLine h={h} /></span></li>)}</ul>
    </>
  );
}
