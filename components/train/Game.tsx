"use client";
/** Le Dernier Wagon, écran de partie : le train sur le pont, le programme cloué dessous, les cartes jouées par son propre bandit. */
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Modal } from "@/components/common";
import Confetti from "@/components/Confetti";
import { amHost, HostBar } from "@/components/HostRoom";
import { useLeft, useRun, type Act } from "@/components/party/Shell";
import RoomChat from "@/components/RoomChat";
import { SoundButton } from "@/components/Sound";
import { StepTimer } from "@/components/StepTimer";
import type { Session } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import type { Card, RoomView } from "@/lib/train/logic";
import { phraseFor } from "@/lib/train/phrases";
import { frameUrl, type AnimName } from "@/lib/train/sprites";
import { shortNames } from "@/lib/werewolf/story";
import { Back, Gear, Time } from "./icons";
import { playOrder } from "./order";
import TrainStage from "./Stage";
import { Avatar, brief, CardChip, cardName, LootTokens, TrainRules } from "./Train";

type P = RoomView["players"][number];
const POSE: Record<Card, AnimName> = { floor: "echelle", shoot: "tir", move: "avance", turn: "demi-tour", reflex: "allonge", horse: "cheval" };
const ORDER: Card[] = ["floor", "shoot", "move", "turn", "reflex", "horse"];
const SHORT: Record<Card, [string, string]> = {
  floor: ["Monte sur le toit ou redescends", "Climb onto the roof or go back down"],
  shoot: ["Touche le premier devant toi", "Hit the first one in front of you"],
  move: ["Un wagon, là où tu regardes", "One car, the way you are facing"],
  turn: ["Regarde dans l'autre sens", "Face the other way"],
  reflex: ["Esquive, ou relève-toi et tire", "Dodge, or get up and shoot"],
  horse: ["Saute dans la locomotive", "Jump into the locomotive"],
};
/** La carte, jouée par le bandit du joueur. */
function Pose({ card, char }: { card: Card; char: string }) {
  const pose = POSE[card], side = card === "turn" || card === "reflex" ? "droite" : "gauche";
  // eslint-disable-next-line @next/next/no-img-element
  return <span className={`tw-pose c-${card}`} aria-hidden="true"><img src={frameUrl(char, pose, side, card === "reflex" ? 0 : 1)} alt="" draggable={false} /></span>;
}
const list = (a: string[], and: string) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} ${and} ${a.at(-1)}` : a[0] ?? "");

/** Ce que la carte va faire, là, maintenant. */
function effect(card: Card, me: P, last: number, t: (fr: string, en: string) => string): string {
  const car = (c: number) => (c === 0 ? t("dans la locomotive", "into the locomotive") : t(`dans le wagon ${c}`, `into car ${c}`)), side = me.dir === -1 ? t("la gauche", "the left") : t("la droite", "the right");
  if (me.status === "ejected") return card === "horse" ? t("Tu rattrapes le train au galop !", "You gallop back to the train!") : t("Tu es au bord des rails : tu ne peux pas remonter.", "You are by the tracks: you can't get back on.");
  if (me.stunned) return card === "reflex" ? t(`Tu te relèves et tu tires vers ${side}.`, `You get up and shoot to ${side}.`) : t("Tu es à terre : cette carte sert seulement à te relever.", "You are down: this card only gets you back up.");
  const to = me.car + me.dir;
  switch (card) {
    case "move": return to < 0 || to > last ? t("Attention, tu vas sauter du train !", "Careful, you are about to jump off the train!") : t(`Tu avances ${car(to)}.`, `You move ${car(to)}.`);
    case "floor": return me.floor ? t("Tu redescends à l'intérieur, sans te retourner.", "You go back inside, without turning around.") : t("Tu grimpes sur le toit, sans te retourner.", "You climb onto the roof, without turning around.");
    case "turn": return t(`Tu regardais vers ${side}, tu te retournes.`, `You were facing ${side}, you turn around.`);
    case "shoot": return t(`Tu tires vers ${side}, sur le premier debout devant toi.`, `You shoot to ${side}, at the first one standing in front of you.`);
    case "reflex": return t("Tu te jettes au sol : aucune balle ne peut te toucher.", "You dive to the floor: no bullet can hit you.");
    case "horse": return t("Tu galopes jusqu'à la locomotive.", "You gallop to the locomotive.");
  }
}

function Clock({ room }: { room: RoomView }) {
  const { t } = useLang();
  const tm = room.timer, s = useLeft(room.phase === "roundEnd" ? room.phaseEndsAt : room.phase === "end" ? room.restartAt : tm?.endsAt ?? null, room.serverNow);
  const left = tm?.paused ? Math.ceil((tm.left ?? 0) / 1000) : s;
  if (left === null) return null;
  return <span className={`tw-clock ${!tm?.paused && left <= 10 && room.phase !== "end" && room.phase !== "roundEnd" ? "low" : ""}`} role="timer" title={tm?.paused ? t("En pause", "Paused") : undefined}><Time paused={tm?.paused} />{left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : left}</span>;
}

export default function TrainGame({ room, act, session, offline }: { room: RoomView; act: Act; session: Session | null; offline: boolean }) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState<"help" | "host" | "all" | null>(null);
  const boss = amHost(room, session) || !!session?.staff, me = room.players.find((p) => p.id === room.me?.id);
  // écran de classe projeté : un bandit en jeu regarde le train au tableau, il n'a ici que ses cartes à révéler
  const board = room.phase === "resolving" && !!room.screenOn && !!room.me?.plan && me?.status !== "eliminated";
  return (
    <div className={`tw-app ${room.phase} ${board ? "board" : ""} ${room.level === "4e" ? "phrases" : ""}`}>
      <header className="tw-top">
        <Link className="tw-ico" href="/train" aria-label={t("Retour aux salles", "Back to rooms")}><Back /></Link>
        <h1>{lang === "fr" ? "Le Dernier Wagon" : "The Last Car"}<small>{room.phase === "end" ? t("Fin de la partie", "Game over") : t(`Manche ${room.phase === "roundEnd" ? room.round - 1 : room.round}`, `Round ${room.phase === "roundEnd" ? room.round - 1 : room.round}`)}</small></h1>
        <Clock room={room} />
        <SoundButton className="tw-ico" />
        <button type="button" className="tw-ico" onClick={() => setOpen("help")} aria-label={t("Règles", "Rules")}>?</button>
        {boss && <button type="button" className="tw-ico" onClick={() => setOpen("host")} aria-label={t("Gérer la salle", "Manage the room")}><Gear /></button>}
      </header>
      <main className="tw-main">
        {!board && <div className="tw-view"><TrainStage room={room} meId={room.me?.id} /></div>}
        <div className="tw-under">
          {offline && <p className="tw-err">{t("Problème de connexion", "Connection problem")}</p>}
          <Under room={room} act={act} me={me} boss={amHost(room, session)} all={() => setOpen("all")} />
        </div>
      </main>
      <RoomChat game="train" room={room} act={act} />
      {open === "help" && <Modal title={t("Règles du jeu", "Game rules")} onClose={() => setOpen(null)}><div className="rules"><TrainRules /></div></Modal>}
      {open === "all" && <Modal title={t("Toute la partie", "The whole game")} onClose={() => setOpen(null)}><Everything room={room} /></Modal>}
      {open === "host" && (
        <Modal title={t("Gérer la salle", "Manage the room")} onClose={() => setOpen(null)}>
          <div className="stack">
            {room.phase !== "end" && <StepTimer slug="train" timer={room.timer} serverNow={room.serverNow} speed={room.speed} lobby={false} canManage act={act}
              skipLabel={room.phase === "planning" ? t("Programmer pour les retardataires", "Plan for late players") : t("Révéler la carte", "Reveal the card")} />}
            <HostBar slug="train" room={room} session={session} act={act} minPlayers={3} />
          </div>
        </Modal>
      )}
    </div>
  );
}

/** Sous le pont : le programme et ce qu'il y a à faire maintenant. */
function Under({ room, act, me, boss, all }: { room: RoomView; act: Act; me?: P; boss: boolean; all: () => void }) {
  const { t, lang } = useLang();
  const names = useMemo(() => shortNames(room.players), [room.players]);
  const who = (id: string | null | undefined) => (id && id === me?.id ? t("Toi", "You") : names[id ?? ""] ?? "?");
  const more = <button type="button" className="tw-more" onClick={all}>{t("Bandits et journal", "Bandits and log")}</button>;
  const inPlay = !!me && me.status !== "eliminated", mine = !!me && room.turn?.playerId === me.id;

  if (room.phase === "planning" && inPlay && !room.me?.plan) return <Planner key={room.round} room={room} act={act} me={me} more={more} />;
  if (room.phase === "planning") {
    const late = playOrder(room).filter((p) => !p.ready);
    return (
      <>
        {room.me?.plan && <Program room={room} plan={room.me.plan} />}
        <Panel more={more}>
          <h2>{inPlay ? t("Ton programme est prêt", "Your program is ready") : me ? t("Tu es tombé du train", "You fell off the train") : t("Les bandits préparent leur coup", "The bandits are planning")}</h2>
          <p role="status">{late.length > 3 ? t(`On attend encore ${late.length} bandits.`, `Waiting for ${late.length} more bandits.`) : late.length ? t(`On attend ${list(late.map((p) => names[p.id]), "et")}.`, `Waiting for ${list(late.map((p) => names[p.id]), "and")}.`) : t("Tout le monde est prêt !", "Everyone is ready!")}</p>
        </Panel>
      </>
    );
  }
  if (room.phase === "resolving") {
    const lines = room.log.filter((l) => l.round === room.round && l.step === room.stepIndex - 1).map((l) => brief(lang === "fr" ? l.text : l.textEn ?? l.text, room.players, names)).join(" ");
    const before = room.stepIndex > 0 && lines ? <p className="tw-before" role="status">{lines}</p> : null;
    const count = <small className="tw-count">{t(`Carte ${Math.min(room.stepIndex + 1, room.stepCount)} sur ${room.stepCount}`, `Card ${Math.min(room.stepIndex + 1, room.stepCount)} of ${room.stepCount}`)}</small>;
    return (
      <>
        {room.me?.plan && inPlay && <Program room={room} plan={room.me.plan} me={me} />}
        {mine ? <MyReveal key={`${room.round}-${room.stepIndex}`} room={room} act={act} me={me} before={before} more={more} /> : (
          <Panel more={more} aside={room.turn && <span className="tw-next" aria-hidden="true"><Avatar char={room.players.find((p) => p.id === room.turn!.playerId)?.avatar ?? "luz"} size={64} /></span>}>
            {count}
            <h2>{room.turn ? t(`${who(room.turn.playerId)} révèle sa carte ${room.turn.pass + 1}`, `${who(room.turn.playerId)} is revealing card ${room.turn.pass + 1}`) : t("Fin de la manche…", "End of the round…")}</h2>
            {room.lastPhrase && <p className="tw-said" lang="en">“{room.lastPhrase.text}”</p>}
            {before}
          </Panel>
        )}
      </>
    );
  }
  if (room.phase === "roundEnd") {
    const d = room.detached, lost = room.players.filter((p) => d?.riders?.includes(p.id)).map((p) => who(p.id)), alone = lost.length === 1 && lost[0] === who(me?.id) && !!me;
    return (
      <Panel more={more}>
        <h2>{t(`Le wagon ${d?.car ?? ""} est tombé !`, `Car ${d?.car ?? ""} has fallen!`)}</h2>
        <p>{alone ? t("Tu es tombé avec lui.", "You fell with it.") : lost.length ? t(`${list(lost, "et")} ${lost.length > 1 ? "tombent" : "tombe"} avec lui.`, `${list(lost, "and")} fell with it.`) : t("Il était vide.", "It was empty.")}{" "}
          {!!d?.loot && (d.to ? (d.to === me?.id ? t(`Son butin est pour toi : ${d.loot} $ !`, `Its loot is yours: $${d.loot}!`) : t(`Son butin, ${d.loot} $, va à ${who(d.to)}.`, `Its loot, $${d.loot}, goes to ${who(d.to)}.`)) : t(`Son butin, ${d.loot} $, est perdu.`, `Its loot, $${d.loot}, is lost.`))}</p>
        <p className="tw-before">{t(`${names[room.firstPlayer ?? ""] ?? "?"} jouera en premier à la prochaine manche.`, `${names[room.firstPlayer ?? ""] ?? "?"} will play first next round.`)}</p>
      </Panel>
    );
  }
  return <End room={room} act={act} me={me} boss={boss} who={who} more={more} />;
}

const Panel = ({ children, more, aside }: { children: ReactNode; more?: ReactNode; aside?: ReactNode }) => <section className="tw-panel">{aside}<div className="tw-text">{children}</div>{more}</section>;

/** Le programme, planches clouées sous les rails. */
function Program({ room, plan, me, drop }: { room: RoomView; plan: (Card | null)[]; me?: P; drop?: (c: Card) => void }) {
  const { t, lang } = useLang();
  const turn = room.phase === "resolving" && room.turn?.playerId === me?.id ? room.turn?.pass : -1;
  return (
    <ol className="tw-program" style={{ "--n": room.planSize } as React.CSSProperties} aria-label={t("Ton programme", "Your program")}>
      {Array.from({ length: room.planSize }, (_, i) => {
        const c = plan[i], done = !!me?.shown?.[i], label = c ? <><b>{i + 1}</b>{cardName(c, lang)}</> : <span>{t("Carte", "Card")} {i + 1}</span>;
        return <li key={i} className={!c ? "empty" : turn === i ? "now" : done ? "done" : ""} aria-current={turn === i ? "step" : undefined}>{c && drop ? <button type="button" onClick={() => drop(c)} aria-label={t(`Retirer ${cardName(c, lang)}`, `Remove ${cardName(c, lang)}`)}>{label}</button> : label}</li>;
      })}
    </ol>
  );
}

function Planner({ room, act, me, more }: { room: RoomView; act: Act; me: P; more: ReactNode }) {
  const { t, lang } = useLang();
  const { run, busy, node } = useRun(act);
  const [plan, setPlan] = useState<Card[]>([]);
  const n = room.planSize, left = n - plan.length, cards = ORDER.filter((c) => room.hand.includes(c));
  const toggle = (c: Card) => setPlan((p) => (p.includes(c) ? p.filter((x) => x !== c) : p.length < n ? [...p, c] : p));
  return (
    <>
      <div className="tw-bar">
        <Program room={room} plan={plan} drop={toggle} />
        <button type="button" className="tw-go" disabled={left > 0 || busy} onClick={() => run({ action: "program", plan })}>{left > 0 ? t(`Encore ${left} carte${left > 1 ? "s" : ""} à choisir`, `${left} more card${left > 1 ? "s" : ""} to choose`) : t("Valider mon programme", "Lock my program")}</button>
      </div>
      {node}
      <div className="tw-hand" style={{ "--n": cards.length } as React.CSSProperties}>
        {cards.map((c) => {
          const at = plan.indexOf(c);
          return (
            <button key={c} type="button" className={`tw-card ${at >= 0 ? "on" : ""}`} aria-pressed={at >= 0} onClick={() => toggle(c)}>
              <Pose card={c} char={me.avatar} />
              <strong>{cardName(c, lang)}</strong>
              <span>{SHORT[c][lang === "fr" ? 0 : 1]}</span>
              {at >= 0 && <b className="tw-num">{at + 1}</b>}
            </button>
          );
        })}
      </div>
      <div className="tw-foot">{more}</div>
    </>
  );
}

/** C'est mon tour : je révèle ma carte (en 4e, après avoir complété la phrase). */
function MyReveal({ room, act, me, before, more }: { room: RoomView; act: Act; me: P; before: ReactNode; more: ReactNode }) {
  const { t, lang } = useLang();
  const { run, busy, node } = useRun(act);
  const pass = room.turn!.pass, card = room.me?.plan?.[pass] ?? null, last = room.cars.length - 1;
  const [picked, setPicked] = useState<string | null>(null), [wrong, setWrong] = useState<string[]>([]);
  // petite pause pour laisser l'animation précédente se terminer (ralentie sur l'écran de classe)
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const h = setTimeout(() => setReady(true), 2200);
    return () => clearTimeout(h);
  }, []);
  const phrase = useMemo(
    () => (card && room.level === "4e" ? phraseFor(card, me, last, room.round * 10 + pass + me.name.length) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [card, room.level, room.round, pass],
  );
  const solved = !phrase || picked === phrase.answer;
  if (!card) return null;
  return (
    <>
      <section className="tw-panel mine">
        <Pose card={card} char={me.avatar} />
        <div className="tw-text">
          <h2>{t("À toi !", "Your turn!")} {cardName(card, lang)}</h2>
          {phrase ? (
            <>
              <p className="tw-phrase" lang="en">{phrase.before} <b className={solved ? "ok" : ""} aria-label={solved ? undefined : t("mot à trouver", "missing word")}>{solved ? phrase.answer : "\u00a0"}</b> {phrase.after}</p>
              {solved ? <p>{t("Bravo ! Dis la phrase à voix haute, puis révèle ta carte.", "Well done! Say the sentence out loud, then reveal your card.")}</p> : (
                <>
                  <div className="tw-verbs" role="group" aria-label={t("Choisis le bon verbe", "Choose the right verb")}>{phrase.options.map((o) => <button key={o} type="button" lang="en" disabled={wrong.includes(o)} onClick={() => (o === phrase.answer ? setPicked(o) : setWrong((w) => [...w, o]))}>{o}</button>)}</div>
                  <p role="status">{wrong.length ? t("Ce n'est pas ce verbe, essaie encore !", "Not that verb, try again!") : t("Choisis le bon verbe.", "Choose the right verb.")}</p>
                </>
              )}
            </>
          ) : <p>{effect(card, me, last, t)}</p>}
          {!phrase && before}
        </div>
      </section>
      {node}
      <div className="tw-foot">
        {more}
        <button type="button" className="tw-go" disabled={!solved || busy || !ready} onClick={() => run({ action: "reveal", answer: picked })}>{phrase ? t("J'ai dit la phrase, je révèle", "I said it, reveal my card") : t("Révéler ma carte", "Reveal my card")}</button>
      </div>
    </>
  );
}

function End({ room, act, me, boss, who, more }: { room: RoomView; act: Act; me?: P; boss: boolean; who: (id: string) => string; more: ReactNode }) {
  const { t } = useLang();
  const { run, busy, node } = useRun(act);
  const won = room.winners, mine = !!me && won.includes(me.id);
  const sum = (p: P) => p.loot.reduce((a, b) => a + b, 0), rows = [...room.players].sort((a, b) => Number(won.includes(b.id)) - Number(won.includes(a.id)) || sum(b) - sum(a));
  return (
    <>
      {!!won.length && <Confetti />}
      <section className="tw-panel tw-end">
        <div className="tw-text">
          <h2>{room.draw ? t("Plus personne à bord : partie nulle !", "Nobody left on board: it's a draw!") : mine && won.length === 1 ? t("Tu as gagné !", "You win!") : t(`${list(won.map(who), "et")} ${won.length > 1 ? "gagnent" : "gagne"} !`, `${list(won.map(who), "and")} ${won.length > 1 ? "win" : "wins"}!`)}</h2>
          <ol className="tw-rows">{rows.map((p) => <li key={p.id} className={`${p.id === me?.id ? "me" : ""} ${won.includes(p.id) ? "won" : ""}`}><Avatar char={p.avatar} size={34} /><span>{who(p.id)}</span>{p.wins > 0 && <em>{t(`${p.wins} victoire${p.wins > 1 ? "s" : ""}`, `${p.wins} win${p.wins > 1 ? "s" : ""}`)}</em>}<b>{sum(p)} $</b></li>)}</ol>
        </div>
      </section>
      {node}
      <div className="tw-foot">
        {more}
        {room.solo && me ? <button type="button" className="tw-go" disabled={busy} onClick={() => run({ action: "replay" })}>{t("Rejouer contre les robots", "Play the robots again")}</button>
          : boss ? <button type="button" className="tw-go" disabled={busy} onClick={() => run({ action: "start" })}>{t("Rejouer", "Play again")}</button>
            : room.restartAt ? <p className="tw-err soft">{t("Nouvelle partie dans quelques secondes.", "A new game starts in a few seconds.")}</p> : null}
      </div>
    </>
  );
}

/** Bandits (cartes déjà jouées, butin, victoires) et journal. */
function Everything({ room }: { room: RoomView }) {
  const { t, lang } = useLang();
  const names = shortNames(room.players), cards = room.phase === "resolving", first = playOrder(room).map((p) => p.id), out = room.order.filter((id) => !first.includes(id));
  return (
    <div className="tw-every">
      <ol className="tw-rows">
        {[...first, ...out].map((id, i) => {
          const p = room.players.find((x) => x.id === id);
          if (!p) return null;
          return (
            <li key={id} className={`${id === room.me?.id ? "me" : ""} ${p.status === "eliminated" ? "out" : ""}`}>
              <i>{i < first.length ? i + 1 : ""}</i><Avatar char={p.avatar} size={36} />
              <span>{p.name}{p.status === "eliminated" && <small>{t("tombé du train", "fell off the train")}</small>}{p.wins > 0 && <small>{t(`${p.wins} victoire${p.wins > 1 ? "s" : ""}`, `${p.wins} win${p.wins > 1 ? "s" : ""}`)}</small>}</span>
              {cards && p.shown && <span className="tw-played">{p.shown.map((c, k) => <CardChip key={k} card={c} />)}</span>}
              <LootTokens loot={p.loot} />
            </li>
          );
        })}
      </ol>
      <h3>{t("Journal", "Log")}</h3>
      <ol className="tw-log">{[...room.log].reverse().map((l, i) => <li key={room.log.length - i}>{brief(lang === "fr" ? l.text : l.textEn ?? l.text, room.players, names)}</li>)}</ol>
    </div>
  );
}
