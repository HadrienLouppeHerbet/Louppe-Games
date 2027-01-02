"use client";
/** Les Affreux : écran du joueur, plein écran sans défilement (styles : app/affreux/table.css). */
import { seatName } from "@/lib/firstName";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AvatarView from "@/components/AvatarView";
import Confetti from "@/components/Confetti";
import { Modal, RestartIn } from "@/components/common";
import { SoundButton } from "@/components/Sound";
import { AffreuxCard, AffreuxRules, Goal, PestHelp, Pic, picOf, SHORT, SlotIcon, SLOTS } from "@/components/affreux/Cards";
import { inPlace, tell, toPlace, type Line } from "@/components/affreux/events";
import { BROOM, cardOf, CONTROL, covered, DATA, hunters, kind, LIGHT, VILLAINS, type Event, type Hint, type Player as Raw, type RoomView, type VillainId } from "@/lib/affreux/logic";
import { useLang } from "@/lib/i18n";

type Act = (b: Record<string, unknown>) => Promise<void>;
type Player = RoomView["players"][number];
/** action commencée : son numéro dans le lieu, et ce qui est déjà choisi */
type Doing = { slot: number; k: string; card?: string; ally?: string; cards?: string[]; pest?: string };
const short = (p?: Player) => (!p ? "?" : p.bot ? p.name.replace(/^Robot /, "") : seatName(p.name));

function useLeft(at: number | null, serverNow: number) {
  const [now, setNow] = useState(Date.now());
  const [offset] = useState(() => serverNow - Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  return at === null ? null : Math.max(0, Math.ceil((at - now - offset) / 1000));
}

export function AffreuxTableApp({ room, act }: { room: RoomView; act: Act }) {
  const { t, lang } = useLang();
  const L = lang === "fr" ? 0 : 1;
  const me = room.me!;
  const [doing, setDoing] = useState<Doing | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [look, setLook] = useState<string | null>(null);
  const [zoom, setZoom] = useState<{ v: VillainId; c: string; why?: string | null } | null>(null);
  const [panel, setPanel] = useState<"rules" | "log" | "aim" | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  /** tours dont le résumé a été lu ; but montré au début ; conseils affichés */
  const [seen, setSeen] = useState<number | null>(null);
  const [intro, setIntro] = useState(true);
  const [tips, setTips] = useState(true);
  useEffect(() => { try { setTips(localStorage["lg:affreux:tips"] !== "0"); } catch {} }, []);
  const toggleTips = () => { setTips(!tips); try { localStorage["lg:affreux:tips"] = tips ? "0" : "1"; } catch {} };
  useEffect(() => { if (room.phase !== "play") { setSeen(null); setIntro(true); } }, [room.phase]);
  const crown = useRef<HTMLSpanElement>(null);
  const left = useLeft(room.actBy, room.serverNow);
  const over = room.phase === "end";
  const myTurn = room.current === me.id && !over;
  const pending = me.pending;

  // le tour a changé, une action est faite : on repart sans sélection
  const step = `${room.phase}:${room.current}:${room.moved}:${room.done.join()}:${pending?.cards.join()}`;
  useEffect(() => { setDoing(null); setChosen(null); }, [step]);
  useEffect(() => setLook(null), [room.current, pending?.target, room.moved]);

  async function run(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await act(body);
      setDoing(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const by = (id: string | null | undefined) => room.players.find((p) => p.id === id);
  const nm = (id: string | null | undefined) => (id === me.id ? t("Toi", "You") : short(by(id)));
  const mine = by(me.id)!;
  const face = (p: Player) => (
    <span className="af-head">
      {p.villain ? <Pic name={p.villain} e={DATA[p.villain].e} /> : p.look ? <AvatarView avatar={p.look} size="100%" crop="tete" /> : <span aria-hidden="true">{p.bot ? "🤖" : p.name[0].toUpperCase()}</span>}
    </span>
  );
  const errBox = err && <button className="af-err" onClick={() => setErr(null)}>{err}</button>;
  const header = (
    <header className={`af-top ${myTurn && room.phase === "play" ? "mine" : ""}`}>
      <Link className="af-back" href="/affreux" aria-label={t("Retour aux tables", "Back to tables")}>‹</Link>
      <h1>{over ? t("Partie terminée", "Game over") : room.phase === "pick" ? t("Choisis ton affreux", "Pick your villain") : myTurn ? t("À toi de jouer !", "Your turn!") : t(`${nm(room.current)} joue…`, `${nm(room.current)} is playing…`)}</h1>
      {room.phase === "play" && <button className={`af-help tip ${tips ? "on" : ""}`} aria-pressed={tips} onClick={toggleTips} aria-label={t("Conseils du jeu", "Game advice")}>💡</button>}
      <SoundButton className="af-help" />
      <button className="af-help" onClick={() => setPanel("log")} aria-label={t("Journal de la partie", "Game log")}>📖</button>
      <button className="af-help" onClick={() => setPanel("rules")} aria-label={t("Règles du jeu", "Game rules")}>?</button>
    </header>
  );
  const modals = (
    <>
      {panel === "rules" && <Modal title={`📜 ${t("Règles du jeu", "Game rules")}`} onClose={() => setPanel(null)}><div className="rules"><AffreuxRules /></div></Modal>}
      {panel === "log" && <Modal title={`📖 ${t("Journal", "Log")}`} onClose={() => setPanel(null)}><ul className="af-log">{[...room.log].reverse().map((l, i) => <li key={i}>{l[L]}</li>)}</ul></Modal>}
      {panel === "aim" && <Modal title={`🎯 ${t("Les buts", "The goals")}`} onClose={() => setPanel(null)}><div className="rules">{room.players.map((p) => p.villain && <div key={p.id} className="af-rule"><Pic name={p.villain} e={DATA[p.villain].e} /><div><b>{nm(p.id)} · {DATA[p.villain].name[L]} ({p.goal})</b><Goal v={p.villain} /></div></div>)}</div></Modal>}
      {zoom && <Modal title={cardOf(zoom.v, zoom.c).name[L]} onClose={() => setZoom(null)}><div className="af-zoom"><AffreuxCard v={zoom.v} c={zoom.c} /><p>{explain(zoom.v, zoom.c)}</p>{zoom.why && <p className="af-why">{zoom.why}</p>}{cardOf(zoom.v, zoom.c).type === "hero" && (zoom.v === mine.villain ? pestPlan(zoom.c) : <PestHelp />)}</div></Modal>}
    </>
  );
  /** un gêneur chez moi : ce qu'il manque pour le chasser, où aller, et les sbires que ça coûte */
  function pestPlan(c: string) {
    const mv = mine.villain!, i = mine.spots.findIndex((s) => s.pests.includes(c));
    if (i < 0) return <PestHelp />;
    const need = cardOf(mv, c).str, have = mine.spots[i].strength, team = hunters(mine as unknown as Raw, i, c);
    const where = DATA[mv].spots.filter((s, k) => s.slots.some((x, n) => x === "fight" && !covered(mine as unknown as Raw, k, n))).map((s) => `« ${s.name[L]} »`).join(t(" ou ", " or "));
    return (
      <div className="af-help-box">
        <b>🥾 {t("Pour le chasser", "To drive it away")}</b>
        <ol className="af-goal">
          <li className={team ? "ok" : ""}><span>{t(`Il faut ${need} de force de sbires ${inPlace(DATA[mv].spots[i].name, t)}. Tu as ${have}/${need}`, `You need ${need} minion strength ${inPlace(DATA[mv].spots[i].name, t)}. You have ${have}/${need}`)}{team ? " ✓" : "."}</span></li>
          <li><span>{t("Va ici et fais « Chasser »", "Go here and pick “Drive away”")} : {where}.</span></li>
          <li><span>{team ? <>{t("Tu perdras", "You will lose")} : <b>{team.map((x) => cardOf(mv, x).name[L]).join(", ")}</b>.</> : t("Les sbires utilisés seront perdus.", "The minions you use will be lost.")}</span></li>
        </ol>
        {need <= BROOM && <small>🧹 {t("Ou joue « Coup de balai » : tu ne perds aucun sbire.", "Or play “Clean sweep”: you lose no minion.")}</small>}
      </div>
    );
  }
  /** ce que fait une carte */
  function explain(v: VillainId, c: string) {
    const d = cardOf(v, c);
    if (d.text) return d.text[L];
    if (d.type === "hero") return t(`Gêneur de force ${d.str} : il bloque les 2 premières actions du lieu.`, `Pest of strength ${d.str}: it blocks the first 2 actions of its place.`);
    if (d.type === "goal") return t(`À poser dans « ${DATA[v].spots[d.spot!].name[0]} » pour ton but.`, `Place it in “${DATA[v].spots[d.spot!].name[1]}” for your goal.`);
    return t(`Sbire de force ${d.str} : pose-le dans le lieu de ton choix.`, `Minion of strength ${d.str}: place it wherever you like.`);
  }

  if (over)
    return (
      <div className="af-app over">
        <Confetti origin={crown} />
        {header}
        <main className="af-end">
          <span ref={crown} className="af-crown">{by(room.winners[0])?.villain && <Pic name={by(room.winners[0])!.villain!} e="🏆" />}</span>
          {by(room.winners[0])?.villain && <p>🎯 {DATA[by(room.winners[0])!.villain!].aim[L]}</p>}
          <h2>{room.winners[0] === me.id ? t("Tu as gagné !", "You win!") : `${t("Victoire", "Winner")} : ${nm(room.winners[0])}`}</h2>
          <ol>
            {[...room.players].sort((a, b) => a.place! - b.place!).map((p) => (
              <li key={p.id} className={p.id === me.id ? "me" : ""}><b>{p.place}</b>{face(p)}<span className="af-end-name">{nm(p.id)}<small>{p.villain && DATA[p.villain].name[L]}</small></span><b>{t("but", "goal")} {p.goal}</b></li>
            ))}
          </ol>
          {errBox}
          <RestartIn at={room.restartAt} serverNow={room.serverNow} />
          <div className="af-btns">
            <Link className="af-btn light" href="/affreux">Tables</Link>
            {room.solo && <button className="af-btn" disabled={busy} onClick={() => run({ action: "replay" })}>{t("Rejouer", "Play again")}</button>}
          </div>
        </main>
        {modals}
      </div>
    );

  if (room.phase === "pick")
    return (
      <div className="af-app pick">
        {header}
        <main className="af-pick">
          <p className="af-status mine" role="status">{myTurn ? t("Quel affreux veux-tu jouer ?", "Which villain do you want to play?") : t(`${nm(room.current)} choisit…`, `${nm(room.current)} is choosing…`)}{myTurn && left !== null && <b> {left} s</b>}</p>
          {VILLAINS.map((v) => {
            const owner = room.players.find((p) => p.villain === v);
            return (
              <button key={v} type="button" className={`af-villain ${v}`} disabled={!myTurn || !!owner || busy} onClick={() => run({ action: "pick", villain: v })}>
                <Pic name={v} e={DATA[v].e} />
                <span><b>{DATA[v].name[L]}</b><small>{DATA[v].aim[L]}</small>{owner && <em>{nm(owner.id)}</em>}</span>
              </button>
            );
          })}
          {errBox}
        </main>
        {modals}
      </div>
    );

  /* ------------------------------ la partie ------------------------------ */
  const follow = myTurn ? me.id : room.event?.type === "pest" && room.event.by === room.current ? room.event.target : room.current;
  const shown = by(pending?.target ?? look ?? follow)!, own = shown.id === me.id;
  const v = shown.villain!, my = mine.villain!;
  const acting = myTurn && room.moved && !pending;
  const slots = mine.at === null ? [] : DATA[my].spots[mine.at].slots;
  const k = doing?.k;
  /** sbires perdus si je chasse ce gêneur */
  const team = k === "fight" && doing?.pest ? hunters(mine as unknown as Raw, mine.spots.findIndex((s) => s.pests.includes(doing.pest!)), doing.pest) : null;
  const picked = doing?.card ? cardOf(my, doing.card) : null;
  const pend = pending && chosen ? { d: cardOf(v, chosen), k: kind(chosen) } : null;
  const anyAlly = shown.spots.some((s) => s.allies.length);
  const needSpot = pend && (pend.d.type === "hero" || (pend.k === "panic" && anyAlly));

  /** toucher ce lieu fait quelque chose */
  function spotAct(i: number): (() => void) | null {
    if (busy) return null;
    if (pend) return needSpot && (pend.d.type === "hero" || shown.spots[i].allies.length) ? () => run({ action: "choose", card: chosen, spot: i }) : null;
    if (!own || !myTurn || pending) return null;
    if (!room.moved) return i !== mine.at ? () => run({ action: "go", spot: i }) : null;
    if (k === "play" && (picked?.type === "ally" || (picked && kind(doing!.card!) === "invite" && !why(doing!.card!)))) return () => run({ action: "act", slot: doing!.slot, card: doing!.card, spot: i });
    if (k === "move" && doing!.ally && !mine.spots[i].allies.includes(doing!.ally)) return () => run({ action: "act", slot: doing!.slot, ally: doing!.ally, spot: i });
    return null;
  }
  function pestAct(c: string): (() => void) | null {
    if (busy || !own) return null;
    if (k === "fight" && me.beatable.includes(c)) return () => setDoing({ ...doing!, pest: c });
    if (k === "play" && doing?.card && kind(doing.card) === "broom" && cardOf(my, c).str <= BROOM) return () => run({ action: "act", slot: doing.slot, card: doing.card, pest: c });
    return null;
  }
  const why = (c: string): string | null => {
    const d = cardOf(my, c);
    if (d.cost > mine.coins) return t(`Il te manque ${d.cost - mine.coins} pièce${d.cost - mine.coins > 1 ? "s" : ""}.`, `You need ${d.cost - mine.coins} more coin${d.cost - mine.coins > 1 ? "s" : ""}.`);
    if (d.type === "goal" && mine.spots[d.spot!].goals.some((g) => kind(g) === kind(c))) return t("Déjà posée : tu peux la jeter.", "Already placed: you can discard it.");
    if (d.type === "goal" && mine.spots[d.spot!].pests.length) return t("Chasse d'abord le gêneur de ce lieu.", "Drive away the pest of that place first.");
    if (kind(c) === "invite" && !me.lure) return t("Il n'y a plus de visiteur à attirer.", "There is no visitor left to lure.");
    if (kind(c) === "broom" && !mine.spots.some((s) => s.pests.some((x) => cardOf(my, x).str <= BROOM))) return t(`Aucun gêneur de force ${BROOM} ou moins chez toi.`, `No pest of strength ${BROOM} or less in your domain.`);
    return null;
  };
  /** pourquoi cette action ne sert à rien maintenant */
  const idle = (s: string) => s === "fight" ? !mine.spots.some((x) => x.pests.length) : s === "move" ? !mine.spots.some((x) => x.allies.length) : s === "pest" ? !me.targets.length : (s === "play" || s === "throw") && !me.hand.length;
  function start(slot: number) {
    const s = slots[slot];
    if (doing?.slot === slot) return setDoing(null);
    if (s[0] === "c") return void run({ action: "act", slot });
    if (s === "pest" && me.targets.length === 1) return void run({ action: "act", slot, target: me.targets[0] });
    setLook(null);
    // trop faible : on explique quoi faire plutôt que de laisser un bouton mort
    if (s === "fight" && !me.beatable.length) return setZoom({ v: my, c: mine.spots.flatMap((x) => x.pests)[0] });
    setDoing({ slot, k: s, cards: [], pest: s === "fight" && me.beatable.length === 1 ? me.beatable[0] : undefined });
  }
  function tapCard(c: string) {
    if (k === "play") return setDoing({ ...doing!, card: doing!.card === c ? undefined : c });
    if (k === "throw") return setDoing({ ...doing!, cards: doing!.cards!.includes(c) ? doing!.cards!.filter((x) => x !== c) : [...doing!.cards!, c] });
    // toucher une carte jouable la joue directement
    if (playSlot >= 0 && !doing && !why(c)) return setDoing({ slot: playSlot, k: "play", card: c, cards: [] });
    setZoom({ v: my, c, why: why(c) });
  }
  const ev = room.event;
  /* ce qu'on peut faire de chaque action, écrit sous son nom */
  const n = me.hand.filter((c) => !why(c)).length, others = me.targets.map(nm).join(t(" ou ", " or "));
  const blocker = mine.at === null ? null : mine.spots[mine.at].pests[0];
  const about = (s: string) => s[0] === "c" ? t("à prendre", "to take")
    : s === "play" ? (n ? t(`${n} carte${n > 1 ? "s" : ""} possible${n > 1 ? "s" : ""}`, `${n} possible`) : t("trop chères ou bloquées", "too pricey or blocked"))
    : s === "pest" ? others || t("personne", "nobody")
    : s === "fight" ? (me.beatable.length ? cardOf(my, me.beatable[0]).name[L] : mine.spots.some((x) => x.pests.length) ? t("sbires trop faibles : voir", "minions too weak: see") : t("aucun gêneur", "no pest"))
    : s === "move" ? (idle(s) ? t("aucun sbire", "no minion") : t("un sbire", "a minion"))
    : t("pour en changer", "to swap them");
  /** action « jouer une carte » encore libre dans ce lieu */
  const playSlot = acting ? slots.findIndex((s, i) => s === "play" && !room.done.includes(i) && !covered(mine as unknown as Raw, mine.at!, i)) : -1;
  const left0 = acting ? slots.filter((s, i) => !room.done.includes(i) && !covered(mine as unknown as Raw, mine.at!, i) && !idle(s) && !(s === "play" && !n) && !(s === "fight" && !me.beatable.length)).length : 0;

  /* conseil du jeu */
  const hint = tips && myTurn ? me.hint : null;
  const hintSlot = hint?.slot !== undefined && (doing ? doing.slot === hint.slot : true) ? hint.slot : undefined;
  /** lieu conseillé : où aller, où poser la carte ou le gêneur choisi */
  const hintSpot = !hint ? undefined : pending ? (chosen === hint.card ? hint.spot : undefined) : !own ? undefined : !room.moved ? hint.spot : doing && doing.slot === hint.slot && (doing.card === hint.card && doing.ally === hint.ally) ? hint.spot : undefined;
  const cardName = (c?: string) => (c ? `« ${cardOf(my, c).name[L]} »` : "");
  const doName = (h: Hint, s: string) => s[0] === "c" ? t(`prends ${s[1]} pièce${s[1] > "1" ? "s" : ""}`, `take ${s[1]} coin${s[1] > "1" ? "s" : ""}`)
    : s === "play" ? t(`joue ${cardName(h.card)}`, `play ${cardName(h.card)}`) + (h.spot !== undefined && (cardOf(my, h.card!).type === "ally" || kind(h.card!) === "invite") ? ` ${inPlace(DATA[my].spots[h.spot].name, t)}` : "")
    : s === "fight" ? t(`chasse ${cardName(h.pest)} avec tes sbires`, `drive away ${cardName(h.pest)} with your minions`)
    : s === "move" ? t(`déplace ${cardName(h.ally)} ${toPlace(DATA[my].spots[h.spot!].name, t)}`, `move ${cardName(h.ally)} ${toPlace(DATA[my].spots[h.spot!].name, t)}`)
    : s === "throw" ? t(`jette ${h.cards!.map(cardName).join(", ")}`, `discard ${h.cards!.map(cardName).join(", ")}`)
    : t(`embête ${nm(h.target)}`, `pester ${nm(h.target)}`);
  const up = (x: string) => x[0].toUpperCase() + x.slice(1);
  const advice = !hint || (doing && hint.slot !== doing.slot) ? null
    : pending ? t(`joue « ${cardOf(v, hint.card!).name[0]} »`, `play “${cardOf(v, hint.card!).name[1]}”`) + (hint.spot !== undefined && kind(hint.card!) !== "tax" ? ` ${inPlace(DATA[v].spots[hint.spot].name, t)}` : "")
    : hint.light && room.moved ? t("allume le robot !", "switch the robot on!")
    : hint.end ? t("finis ton tour.", "end your turn.")
    : !room.moved ? `${t("va", "go")} ${toPlace(DATA[my].spots[hint.spot!].name, t)}${hint.light ? t(", tu peux gagner !", ", you can win!") : hint.acts?.length ? ` : ${doName(hint.acts[0], DATA[my].spots[hint.spot!].slots[hint.acts[0].slot])}` : ""}`
    : doName(hint, slots[hint.slot!]);

  /* ce que font les autres */
  const lines = me.feed.map((e) => ({ e, l: tell(e, room.players, me.id, nm, t) })).filter((x): x is { e: Event; l: Line } => !!x.l);
  const recap = myTurn && !room.moved && !pending && lines.length > 0 && seen !== room.turns;
  const groups = lines.reduce<{ by: string; rows: { e: Event; l: Line }[] }[]>((g, x) => {
    if (g.at(-1)?.by === x.e.by) g.at(-1)!.rows.push(x);
    else g.push({ by: x.e.by, rows: [x] });
    return g;
  }, []);
  const row = ({ e, l }: { e: Event; l: Line }, who = false) => <li key={e.n} className={l.bad ? "bad" : ""}><Pic name={l.pic} e={l.e} /><span>{who && <b>{nm(e.by)} </b>}{l.text}</span></li>;
  const alone = mine.villain && room.players.every((p) => p.bot || p.id === me.id);
  const status =
    pending ? (!chosen ? t(`Choisis la carte à jouer chez ${nm(pending.target)}.`, `Pick the card to play on ${nm(pending.target)}.`) : needSpot ? t("Touche un lieu.", "Tap a place.") : explain(v, chosen))
    : room.pestering === me.id ? t(`${nm(room.current)} prépare un mauvais tour contre toi…`, `${nm(room.current)} is plotting against you…`)
    : !myTurn ? t(`Regarde ce que fait ${nm(room.current)}.`, `Watch what ${nm(room.current)} does.`)
    : !room.moved ? (own ? t("Touche le lieu où tu veux aller.", "Tap the place you want to go to.") : t("Reviens chez toi pour jouer.", "Go back to your domain to play."))
    : k === "pest" ? t("Qui veux-tu embêter ?", "Who do you want to pester?")
    : k === "fight" ? (team ? t(`Tu perds : ${team.map((x) => cardOf(my, x).name[0]).join(", ")}.`, `You lose: ${team.map((x) => cardOf(my, x).name[1]).join(", ")}.`) : t("Touche le gêneur à chasser.", "Tap the pest to drive away."))
    : k === "move" ? (doing!.ally ? t("Touche le lieu où il va.", "Tap where it goes.") : t("Touche le sbire à déplacer.", "Tap the minion to move."))
    : k === "throw" ? t("Touche les cartes à jeter.", "Tap the cards to discard.")
    : k === "play" ? (!picked ? t("Touche la carte à jouer.", "Tap the card to play.") : why(doing!.card!) ?? (picked.type === "ally" ? t("Touche le lieu où la poser.", "Tap where to place it.") : kind(doing!.card!) === "invite" ? t("Touche le lieu où le visiteur viendra.", "Tap where the visitor will come.") : kind(doing!.card!) === "broom" ? t("Touche le gêneur à chasser.", "Tap the pest to drive away.") : explain(my, doing!.card!)))
    : left0 ? t("Touche une action, ou une carte qui brille.", "Tap an action, or a glowing card.") : t("Plus rien à faire ici : finis ton tour.", "Nothing left to do here: end your turn.");
  const confirm = pend && !needSpot ? { label: t("Jouer cette carte", "Play this card"), go: () => run({ action: "choose", card: chosen }) }
    : team ? { label: t(`Chasser et perdre ${team.length} sbire${team.length > 1 ? "s" : ""}`, `Drive away and lose ${team.length} minion${team.length > 1 ? "s" : ""}`), go: () => run({ action: "act", slot: doing!.slot, pest: doing!.pest }) }
    : k === "throw" ? { label: t(`Jeter (${doing!.cards!.length})`, `Discard (${doing!.cards!.length})`), off: !doing!.cards!.length, go: () => run({ action: "act", slot: doing!.slot, cards: doing!.cards }) }
    : k === "play" && picked && (picked.type === "goal" || (picked.type === "trick" && !["broom", "invite"].includes(kind(doing!.card!)))) ? { label: t("Jouer", "Play"), off: !!why(doing!.card!), go: () => run({ action: "act", slot: doing!.slot, card: doing!.card }) }
    : null;
  const token = (c: string, type: string, go: (() => void) | null, on = false) => {
    const d = cardOf(v, c);
    return (
      <button key={c} type="button" className={`af-token ${type} ${go ? "can" : ""} ${on ? "on" : ""}`} aria-label={`${d.name[L]}${d.str ? ` (${d.str})` : ""}`} title={d.name[L]} disabled={busy} onClick={(e) => { e.stopPropagation(); if (go) go(); else setZoom({ v, c }); }}>
        <Pic name={picOf(v, c)} e={d.e} />{d.str > 0 && <b>{d.str}</b>}
      </button>
    );
  };
  const goals = Object.entries(DATA[v].cards).filter(([, d]) => d.type === "goal");
  const pests = shown.spots.some((p) => p.pests.length);
  const aimText = !own ? DATA[v].aim[L]
    : v === "vampire" ? t("Chasse les visiteurs", "Scare the visitors off")
    : shown.progress < 4 ? (v === "witch" ? t("Pose les 4 ingrédients", "Place the 4 ingredients") : v === "baron" ? t(`Force ${CONTROL} dans chaque lieu`, `Strength ${CONTROL} in each place`) : v === "pirate" ? t("Garde tes pièces", "Save your coins") : v === "alien" ? t("Force dans la soucoupe", "Strength in the saucer") : t("Pose les 4 morceaux", "Place the 4 parts"))
    : v === "prof" ? (shown.coins < LIGHT ? t(`Il te faut ${LIGHT} pièces`, `You need ${LIGHT} coins`) : t("Va à la tour de l'orage !", "Go to the storm tower!"))
    : (v === "witch" || v === "pirate") && pests ? t("Chasse les gêneurs !", "Drive the pests away!") : t("Tiens jusqu'à ton prochain tour !", "Hold on until your next turn!");

  return (
    <div className={`af-app ${v}`}>
      {header}
      <nav className="af-players" aria-label={t("Joueurs", "Players")}>
        {room.order.map((id) => by(id)!).map((p) => {
          const target = k === "pest" && me.targets.includes(p.id);
          return (
            <button key={p.id} type="button" className={`af-player ${room.current === p.id ? "turn" : ""} ${shown.id === p.id ? "on" : ""} ${target ? "can" : ""}`} disabled={busy || !!pending} aria-pressed={shown.id === p.id}
              onClick={() => (target ? run({ action: "act", slot: doing!.slot, target: p.id }) : (setDoing(null), setLook(p.id === me.id ? null : p.id)))}>
              {face(p)}<span><b>{nm(p.id)}{p.away && " 💤"}</b><small>🎯{p.goal} {p.villain !== "pirate" && <><Pic name="a-coin" e="●" />{p.coins}</>}</small></span>
            </button>
          );
        })}
      </nav>
      <button type="button" className="af-aim" onClick={() => setPanel("aim")}>
        <span>🎯 {aimText}</span>
        <span className="af-pips">{v === "baron" ? shown.spots.map((p, i) => <i key={i} className={p.controlled ? "ok" : ""}>{p.controlled ? "✓" : i + 1}</i>) : !goals.length ? <b>{shown.goal}</b> : goals.map(([key, d]) => <i key={key} className={shown.spots.some((p) => p.goals.some((g) => kind(g) === key)) ? "ok" : ""}><Pic name={`${v}-${key}`} e={d.e} /></i>)}</span>
      </button>

      <main className="af-domain" aria-label={DATA[v].name[L]}>
        {DATA[v].spots.map((s, i) => {
          const p = shown.spots[i], go = spotAct(i), here = shown.at === i;
          return (
            <section key={i} className={`af-spot ${here ? "here" : ""} ${go ? "can" : ""} ${own && acting && !doing && !here ? "dim" : ""} ${hintSpot === i ? "tip" : ""} ${v === "baron" && p.controlled ? "won" : ""} ${ev?.spot === i && (ev.type === "pest" ? ev.target : ev.by) === shown.id ? "hit" : ""}`} onClick={() => go?.()}>
              <Pic name={`${v}-lieu${i}`} e={s.e} className="af-place" />
              <h2>{go ? <button type="button" onClick={(e) => { e.stopPropagation(); go(); }}>{s.name[L]}</button> : <span>{s.name[L]}{own && myTurn && !room.moved && here && <i>{t(" · tu en viens", " · just been here")}</i>}</span>}{v === "alien" && !i ? <b title={t("Force de l'armée, gêneurs retirés", "Army strength, pests taken away")}>💪 {shown.goal}</b> : p.strength > 0 && <b title={t("Force des sbires", "Minion strength")}>💪 {p.strength}{v === "baron" && `/${CONTROL}`}</b>}</h2>
              {own && !pending && !room.moved && <div className="af-slots">{s.slots.map((x, n) => <span key={n} className={`${covered(shown as unknown as Raw, i, n) ? "hid" : ""} ${here && room.current === shown.id && room.done.includes(n) ? "done" : ""}`} title={SLOTS[x].name[L]}><SlotIcon k={x} /><em>{SHORT[x][L]}</em></span>)}</div>}
              <div className="af-tokens">
                {p.pests.map((c) => token(c, "pest", own ? pestAct(c) : null, own && doing?.pest === c))}
                {goals.filter(([, d]) => d.spot === i).map(([key, d]) => {
                  const got = p.goals.find((g) => kind(g) === key);
                  return got ? token(got, "goal", null) : <span key={key} className="af-token hole" title={d.name[L]}><Pic name={`${v}-${key}`} e={d.e} /></span>;
                })}
                {p.allies.map((c) => token(c, `ally ${own && team?.includes(c) ? "lost" : ""}`, own && k === "move" && !busy ? () => setDoing({ ...doing!, ally: c }) : go, doing?.ally === c))}
              </div>
              {here && <span className="af-pawn"><Pic name={v} e={DATA[v].e} /></span>}
            </section>
          );
        })}
      </main>

      <footer className="af-foot">
        {errBox}
        {myTurn && !pending && <ol className="af-steps">{[t("Lieu", "Place"), t("Actions", "Actions"), t("Fin", "End")].map((x, i) => { const at = !room.moved ? 0 : left0 || doing ? 1 : 2; return <li key={i} className={i === at ? "on" : i < at ? "ok" : ""} aria-current={i === at ? "step" : undefined}><b>{i < at ? "✓" : i + 1}</b>{x}</li>; })}</ol>}
        <p className={`af-status ${myTurn ? "mine" : ""}`} role="status"><span>{status}</span>{myTurn && left !== null && <b className={left <= 10 ? "low" : ""}>{left} s</b>}</p>
        {advice && <p className="af-advice">💡 {up(advice)}</p>}
        {!myTurn && lines.length > 0 && <ul className="af-feed" aria-live="polite">{lines.slice(-3).map((x) => row(x, true))}</ul>}
        {pending ? (
          <div className="af-hand big">{pending.cards.map((c) => <button key={c} type="button" className={chosen === c ? "on" : ""} aria-pressed={chosen === c} disabled={busy} onClick={() => setChosen(chosen === c ? null : c)}><AffreuxCard v={v} c={c} /><small>{cardOf(v, c).type === "hero" ? t("bloque un lieu", "blocks a place") : kind(c) === "tax" ? t("−3 pièces", "−3 coins") : t("un sbire s'enfuit", "a minion flees")}</small></button>)}</div>
        ) : (
          <>
            {acting && (
              <div className="af-acts">
                {slots.map((s, i) => {
                  const hid = covered(mine as unknown as Raw, mine.at!, i), done = room.done.includes(i);
                  return <button key={i} type="button" className={`${doing?.slot === i ? "on" : ""} ${hintSlot === i && !doing ? "tip" : ""} ${done ? "done" : ""}`} disabled={busy || hid || done || idle(s)} onClick={() => start(i)}><SlotIcon k={s} /><span>{SLOTS[s].name[L]}</span><small>{done ? t("✓ fait", "✓ done") : hid ? t(`bloqué : ${blocker ? cardOf(my, blocker).name[0] : ""}`, `blocked: ${blocker ? cardOf(my, blocker).name[1] : ""}`) : about(s)}</small></button>;
                })}
              </div>
            )}
            <div className="af-hand" style={{ "--n": Math.max(4, me.hand.length) } as React.CSSProperties}>
              {me.hand.map((c) => <button key={c} type="button" className={`${doing?.card === c || doing?.cards?.includes(c) ? "on" : ""} ${(k === "play" || (acting && !doing)) && why(c) ? "off" : ""} ${(k === "play" ? !doing!.card : playSlot >= 0 && !doing) && !why(c) ? "ok" : ""}`} aria-pressed={doing?.card === c || !!doing?.cards?.includes(c)} disabled={busy} onClick={() => tapCard(c)}><AffreuxCard v={my} c={c} /></button>)}
            </div>
          </>
        )}
        <div className="af-btns">
          {!myTurn ? (alone && by(room.current)?.bot ? <button className="af-btn light" disabled={busy} onClick={() => run({ action: "skip" })}>⏩ {t("Passer", "Skip")}</button> : null)
            : !own && !pending ? <button className="af-btn light" onClick={() => setLook(null)}>{t("Revenir chez moi", "Back to my domain")}</button>
            : confirm ? <button className="af-btn" disabled={busy || ("off" in confirm && confirm.off)} onClick={confirm.go}>{confirm.label}</button>
            : doing ? <button className="af-btn light" onClick={() => setDoing(null)}>{t("Annuler", "Cancel")}</button>
            : acting ? <>{me.canLight && <button className="af-btn flash" disabled={busy} onClick={() => run({ action: "light" })}>⚡ {t(`Allumer le robot (${LIGHT})`, `Switch on (${LIGHT})`)}</button>}<button className={`af-btn ${left0 ? "light" : "flash"}`} disabled={busy} onClick={() => run({ action: "end" })}>{t("Finir mon tour", "End my turn")}</button></>
            : null}
        </div>
      </footer>
      {intro && room.turns < room.players.length ? (
        <Modal title={`🎯 ${t("Ton but", "Your goal")}`} onClose={() => setIntro(false)}>
          <div className="af-intro"><Pic name={my} e={DATA[my].e} /><b>{DATA[my].name[L]}</b><Goal v={my} /><button className="btn" onClick={() => setIntro(false)}>{t("J'ai compris", "Got it")}</button></div>
        </Modal>
      ) : recap && (
        <Modal title={t("Pendant ce temps…", "Meanwhile…")} onClose={() => setSeen(room.turns)}>
          <div className="af-recap">
            {groups.map((g, i) => <section key={i}><h3>{face(by(g.by)!)}{nm(g.by)}</h3><ul className="af-feed">{g.rows.map((x) => row(x))}</ul></section>)}
            {lines.some((x) => x.l.bad && cardOf(my, x.e.card!).type === "hero") && <PestHelp />}
            <button className="btn" onClick={() => setSeen(room.turns)}>{t("À moi de jouer !", "My turn!")}</button>
          </div>
        </Modal>
      )}
      {modals}
    </div>
  );
}
