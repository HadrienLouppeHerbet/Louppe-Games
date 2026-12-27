"use client";
import { useLang } from "@/lib/i18n";
import { EXCUSE, type RoomView } from "@/lib/tarot/logic";

/** Les 22 cartes (dessins : public/tarot/<numéro>.webp, scripts/tarot-cartes.cjs) : des animaux du plus petit (1) au plus fort (21), et l'épouvantail pour l'Excuse (0). */
export const FACES: { fr: string; en: string }[] = [
  { fr: "L'Excuse", en: "The Fool" },
  { fr: "Fourmi", en: "Ant" },
  { fr: "Coccinelle", en: "Ladybird" },
  { fr: "Abeille", en: "Bee" },
  { fr: "Escargot", en: "Snail" },
  { fr: "Grenouille", en: "Frog" },
  { fr: "Souris", en: "Mouse" },
  { fr: "Poussin", en: "Chick" },
  { fr: "Écureuil", en: "Squirrel" },
  { fr: "Hérisson", en: "Hedgehog" },
  { fr: "Lapin", en: "Rabbit" },
  { fr: "Canard", en: "Duck" },
  { fr: "Coq", en: "Rooster" },
  { fr: "Chat", en: "Cat" },
  { fr: "Renard", en: "Fox" },
  { fr: "Chien", en: "Dog" },
  { fr: "Chèvre", en: "Goat" },
  { fr: "Loup", en: "Wolf" },
  { fr: "Cerf", en: "Stag" },
  { fr: "Cheval", en: "Horse" },
  { fr: "Taureau", en: "Bull" },
  { fr: "Ours", en: "Bear" },
];

/** Cœur des vies. */
// eslint-disable-next-line @next/next/no-img-element
export const Heart = () => <img className="ta-heart" src="/tarot/coeur.webp" alt="" />;

/** Une carte. `down` : de dos ; `power` : valeur choisie pour l'Excuse posée. */
export function TarotCard({ card, down, power, className = "" }: { card?: number | null; down?: boolean; power?: number; className?: string }) {
  const { lang } = useLang();
  if (down || card === null || card === undefined) return <span className={`ta-card back ${className}`} aria-hidden="true" />;
  const f = FACES[card];
  const n = card === EXCUSE ? (power === undefined ? "★" : String(power)) : String(card);
  return (
    <span className={`ta-card ${card === EXCUSE ? "excuse" : ""} ${className}`} role="img" aria-label={card === EXCUSE ? f[lang] : `${card}, ${f[lang]}`}>
      <b aria-hidden="true">{n}</b>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/tarot/${card}.webp`} alt="" draggable={false} />
      <small aria-hidden="true">{f[lang]}</small>
    </span>
  );
}

export const nameOf = (room: RoomView, id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? "?";

export function TarotRules() {
  const { lang } = useLang();
  if (lang === "fr")
    return (
      <>
        <h3>🎯 Le but</h3>
        <p>Être <b>le dernier en vie</b>. Pour ne pas perdre de vies, fais exactement le nombre de plis que tu as annoncé.</p>
        <h3>🃏 Les cartes</h3>
        <p>22 cartes : des animaux de 1 (fourmi) à 21 (ours), plus <b>l&apos;Excuse</b>. La plus forte prend le pli.</p>
        <p><b>L&apos;Excuse</b> vaut 0 ou 22 : tu choisis en la posant.</p>
        <h3>📢 L&apos;annonce</h3>
        <p>Chacun dit combien de plis il va faire. <b>Le dernier à parler</b> n&apos;a pas le droit de tomber juste : le total des annonces ne peut pas être égal au nombre de cartes.</p>
        <h3>🔁 Le jeu</h3>
        <ol>
          <li>Chacun pose une carte, celle qu&apos;il veut.</li>
          <li>La plus forte prend le pli, et ce joueur commence le suivant.</li>
        </ol>
        <h3>❤️ Les vies</h3>
        <p>Tu perds <b>l&apos;écart</b> entre ton annonce et tes plis. Annoncé 2, fait 0 : 2 vies en moins. À 0 vie, tu es éliminé.</p>
        <h3>⏱️ Le temps</h3>
        <p>À plusieurs, 10 minutes au plus (15 au tempo tranquille) : à la fin du temps, <b>le plus de vies gagne</b>. Le temps de chaque tour dépend du tempo ; s'il est écoulé, le jeu joue pour toi. Si quelqu'un quitte l'écran, la partie l'attend. Contre les robots ou sans limite : pas de chrono.</p>
        <h3>🙈 La manche à 1 carte</h3>
        <p>On reçoit une carte de moins à chaque manche (5, 4, 3, 2, 1, puis on recommence). À 1 carte, tu vois la carte des autres… <b>mais pas la tienne !</b></p>
        <p className="small muted">À 5 joueurs ou plus, on commence avec moins de cartes, car il n&apos;y en a que 22.</p>
      </>
    );
  return (
    <>
      <h3>🎯 The goal</h3>
      <p>Be <b>the last one alive</b>. To keep your lives, win exactly the number of tricks you bid.</p>
      <h3>🃏 The cards</h3>
      <p>22 cards: animals from 1 (ant) to 21 (bear), plus <b>the Fool</b>. The highest card takes the trick.</p>
      <p><b>The Fool</b> is worth 0 or 22: you choose when you play it.</p>
      <h3>📢 Bidding</h3>
      <p>Everyone says how many tricks they will win. <b>The last to speak</b> can&apos;t make it add up: the total of the bids can&apos;t be equal to the number of cards.</p>
      <h3>🔁 Playing</h3>
      <ol>
        <li>Everyone plays one card, any card they like.</li>
        <li>The highest takes the trick, and that player starts the next one.</li>
      </ol>
      <h3>❤️ Lives</h3>
      <p>You lose <b>the difference</b> between your bid and your tricks. Bid 2, won 0: 2 lives lost. At 0 lives, you are out.</p>
      <h3>⏱️ Time</h3>
      <p>With other players, 10 minutes at most (15 at the relaxed pace): when time is up, <b>the most lives wins</b>. Your time per turn depends on the pace; when it runs out, the game plays for you. If someone leaves the screen, the game waits for them. Against robots or with no limit: no timer.</p>
      <h3>🙈 The 1-card round</h3>
      <p>You get one card fewer each round (5, 4, 3, 2, 1, then again). With 1 card, you see everyone else&apos;s card… <b>but not yours!</b></p>
      <p className="small muted">With 5 players or more, you start with fewer cards, because there are only 22.</p>
    </>
  );
}
