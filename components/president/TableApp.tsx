"use client";
/** Président : écran du joueur pour toute la partie, plein écran sans défilement (styles : app/president/table.css). */
import { seatName } from "@/lib/firstName";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AvatarView from "@/components/AvatarView";
import Confetti from "@/components/Confetti";
import { Modal, RestartIn } from "@/components/common";
import { SoundButton } from "@/components/Sound";
import { PlayingCard, PresidentRules, titleAt, TITLES } from "@/components/president/Cards";
import { valueOf, VALUES, VALUES_EN, type RoomView } from "@/lib/president/logic";
import { useLang } from "@/lib/i18n";

type Act = (b: Record<string, unknown>) => Promise<void>;
type Player = RoomView["players"][number];
const COLORS = ["#e8590c", "#1c7ed6", "#2b8a3e", "#c2255c", "#7048e8", "#0b7285", "#946200"];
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

export function PresidentTableApp({ room, act }: { room: RoomView; act: Act }) {
  const { t, lang } = useLang();
  const me = room.me!;
  const [sel, setSel] = useState<number[]>([]);
  const [panel, setPanel] = useState<"rules" | "log" | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const crown = useRef<HTMLSpanElement>(null);
  const left = useLeft(room.actBy ?? room.phaseEndsAt, room.serverNow);
  const myTurn = room.current === me.id;
  const swapping = room.phase === "swap" && me.owe > 0;
  const names = lang === "fr" ? VALUES : VALUES_EN;

  // le tas ou la main a changé : on repart sans sélection
  const step = `${room.round}:${room.phase}:${room.pile.length}:${me.hand.length}:${myTurn}`;
  useEffect(() => setSel([]), [step]);

  async function run(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await act(body);
      setSel([]);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const by = (id: string | null | undefined) => room.players.find((p) => p.id === id);
  const nm = (id: string | null | undefined) => (id === me.id ? t("Toi", "You") : short(by(id)));
  const head = (p: Player) => (
    <span className="pr-head" style={{ background: COLORS[Math.max(0, room.players.indexOf(p)) % COLORS.length] }}>
      {p.look ? <AvatarView avatar={p.look} size="100%" crop="tete" /> : <span aria-hidden="true">{p.bot ? "🤖" : p.name[0].toUpperCase()}</span>}
    </span>
  );
  const errBox = err && <button className="pr-err" onClick={() => setErr(null)}>{err}</button>;
  const over = room.phase === "end";
  const header = (
    <header className="pr-top">
      <Link className="pr-back" href="/president" aria-label={t("Retour aux tables", "Back to tables")}>‹</Link>
      <h1>{over ? t("Partie terminée", "Game over") : t(`Manche ${room.round} sur ${room.rounds}`, `Round ${room.round} of ${room.rounds}`)}</h1>
      <SoundButton className="pr-help" />
      <button className="pr-help" onClick={() => setPanel("log")} aria-label={t("Journal de la partie", "Game log")}>📖</button>
      <button className="pr-help" onClick={() => setPanel("rules")} aria-label={t("Règles du jeu", "Game rules")}>?</button>
    </header>
  );
  const modals = (
    <>
      {panel === "rules" && <Modal title={`📜 ${t("Règles du jeu", "Game rules")}`} onClose={() => setPanel(null)}><div className="rules"><PresidentRules /></div></Modal>}
      {panel === "log" && <Modal title={`📖 ${t("Journal", "Log")}`} onClose={() => setPanel(null)}><ul className="pr-log">{[...room.log].reverse().map((l, i) => <li key={i}>{l[lang === "fr" ? 0 : 1]}</li>)}</ul></Modal>}
    </>
  );

  if (over || room.phase === "roundEnd") {
    const n = room.players.length;
    const list = over ? [...room.players].sort((a, b) => a.place! - b.place!) : room.ranks.map((id) => by(id)!).filter(Boolean);
    const voted = room.skipVotes.includes(me.id);
    return (
      <div className="pr-app over">
        {over && <Confetti origin={crown} />}
        {header}
        <main className="pr-end">
          <span ref={crown} className="pr-crown" aria-hidden="true">{over ? "👑" : titleAt(room.ranks.indexOf(me.id), n).icon}</span>
          <h2>
            {over ? (room.winners.length === 1 && room.winners[0] === me.id ? t("Tu as gagné !", "You win!") : `${t("Victoire", "Winner")} : ${room.winners.map(nm).join(t(" et ", " and "))}`)
              : t(`Tu es ${TITLES[me.title ?? "neutral"].fr.toLowerCase()} !`, `You are ${TITLES[me.title ?? "neutral"].en.toLowerCase()}!`)}
          </h2>
          <ol>
            {list.map((p, i) => {
              const r = room.ranks.indexOf(p.id), ti = titleAt(r, n);
              return (
                <li key={p.id} className={p.id === me.id ? "me" : ""}>
                  <b>{over ? p.place : i + 1}</b>{head(p)}
                  <span className="pr-end-name">{nm(p.id)}{!over && <small>{ti.icon} {ti[lang]} · +{n - 1 - r}</small>}</span>
                  <b className="pr-end-pts">{p.points} pts</b>
                </li>
              );
            })}
          </ol>
          {errBox}
          {over ? <RestartIn at={room.restartAt} serverNow={room.serverNow} /> : <p>{t("Manche suivante dans", "Next round in")} {left} s</p>}
          <div className="pr-btns">
            {over && <Link className="pr-btn light" href="/president">{t("Tables", "Tables")}</Link>}
            {over && room.solo && <button className="pr-btn" disabled={busy} onClick={() => run({ action: "replay" })}>{t("Rejouer", "Play again")}</button>}
            {!over && <button className="pr-btn" disabled={busy || voted} onClick={() => run({ action: "skip" })}>{voted ? t("On attend les autres…", "Waiting for the others…") : t("Manche suivante", "Next round")}</button>}
          </div>
        </main>
        {modals}
      </div>
    );
  }

  // la main, par valeur
  const stacks = [...new Set(me.hand.map(valueOf))].map((v) => ({ v, cards: me.hand.filter((c) => valueOf(c) === v) }));
  const opt = (v: number) => me.options.find((o) => o.v === v);
  const need = room.pile[0]?.cards.length ?? 0;
  const lead = myTurn && !need;
  const usable = (v: number) => swapping || (myTurn && !!opt(v));
  function tap(v: number, cards: number[]) {
    const mine = sel.filter((c) => valueOf(c) === v).length;
    if (swapping) {
      // on ajoute une carte à chaque toucher ; quand on ne peut plus, ce paquet revient à zéro
      const others = sel.filter((c) => valueOf(c) !== v);
      const n = mine < cards.length && sel.length < me.owe ? mine + 1 : 0;
      return setSel([...others, ...cards.slice(0, n)]);
    }
    setSel(mine ? [] : cards.slice(0, need || cards.length));
  }
  const picked = sel.length ? stacks.find((s) => s.v === valueOf(sel[0])) : undefined;

  const seat = room.order.indexOf(me.id);
  const others = room.order.map((_, k) => by(room.order[(seat + k) % room.order.length])!).slice(1).filter(Boolean);
  const last = room.pile[room.pile.length - 1];
  const start = room.pile.length === 0;
  const boss = room.phase === "swap" ? Object.keys(room.owe) : [];
  const status =
    swapping ? t(`Choisis ${me.owe} carte${me.owe > 1 ? "s" : ""} à donner à ${nm(me.got?.from)}.`, `Pick ${me.owe} card${me.owe > 1 ? "s" : ""} to give to ${nm(me.got?.from)}.`)
    : room.phase === "swap" ? t(`On attend les cartes de ${boss.map(nm).join(" et ")}…`, `Waiting for cards from ${boss.map(nm).join(" and ")}…`)
    : room.phase === "trickEnd" ? t(room.trickWinner === me.id ? "Tu remportes le tas !" : `${nm(room.trickWinner)} remporte le tas.`, `${nm(room.trickWinner)} ${room.trickWinner === me.id ? "win" : "wins"} the pile.`)
    : room.burned.includes(me.id) ? t(`Tu as fini sur la carte la plus forte : ${room.burned[0] === me.id ? "trou du cul" : "juste devant le trou du cul"} !`, `You went out on the strongest card: ${room.burned[0] === me.id ? "asshole" : "just ahead of the asshole"}!`)
    : !me.hand.length ? t("Tu as fini ! Regarde la suite.", "You're done! Watch the rest.")
    : !myTurn ? (room.passed.includes(me.id) ? t(`Tu as passé. Au tour de ${nm(room.current)}.`, `You passed. ${nm(room.current)}'s turn.`) : t(`Au tour de ${nm(room.current)}.`, `${nm(room.current)}'s turn.`))
    : me.stuck ? t("Tu ne peux rien poser : tu passes.", "You can't play: you pass.")
    : lead ? t("À toi ! Pose 1 à 4 cartes de même valeur.", "Your turn! Play 1 to 4 cards of the same value.")
    : t(`À toi ! Pose ${need} carte${need > 1 ? "s identiques" : ""}, ${names[valueOf(last!.cards[0])]} ou ${room.revolution ? "plus faible" : "plus fort"}.`, `Your turn! Play ${need} card${need > 1 ? "s of the same value" : ""}, ${names[valueOf(last!.cards[0])]} or ${room.revolution ? "lower" : "higher"}.`);

  return (
    <div className={`pr-app ${room.revolution ? "rev" : ""}`}>
      {header}
      <section className={`pr-players n${others.length}`} aria-label={t("Joueurs", "Players")}>
        {others.map((p) => {
          const fault = room.burned.indexOf(p.id);
          const rank = fault >= 0 ? room.players.length - 1 - fault : room.ranks.indexOf(p.id);
          return (
            <div key={p.id} className={`pr-player ${room.current === p.id || room.owe[p.id] ? "turn" : ""} ${room.passed.includes(p.id) ? "passed" : ""} ${rank >= 0 ? "done" : ""}`}>
              {head(p)}
              <span className="pr-name">{p.title && <i title={TITLES[p.title][lang]}>{TITLES[p.title].icon}</i>}{nm(p.id)}{p.away && " 💤"}</span>
              <span className="pr-count">{rank >= 0 ? `${fault >= 0 ? titleAt(rank, room.players.length).icon : "✓"} ${t(rank ? `${rank + 1}e` : "1er", `#${rank + 1}`)}` : room.passed.includes(p.id) ? t("passe", "pass") : <><b>{p.cards}</b><i className="pr-mini" aria-label={t("cartes", "cards")} /></>}</span>
              <small>{p.points} pts</small>
            </div>
          );
        })}
      </section>

      <main className="pr-mid">
        {room.revolution && <p className="pr-rev">🔥 {t("Révolution : le 3 est le plus fort !", "Revolution: the 3 is the strongest!")}</p>}
        {room.magic && <p className="pr-flash" role="status">✨ {t("Carré magique !", "Magic square!")}</p>}
        {room.skipped && <p className="pr-flash hush" role="status">🤫 {t("Ta gueule !", "Hush!")} {room.skipped === me.id ? t("Tu sautes ton tour.", "You miss a turn.") : t(`${nm(room.skipped)} saute son tour.`, `${nm(room.skipped)} misses a turn.`)}</p>}
        {!start && (
          <div className="pr-pile">
            {room.pile.slice(-4).map((x, i, a) => {
              const k = a.length - 1 - i;
              return <div key={room.pile.length - k} className={`pr-play ${k === 0 ? "top" : ""}`} style={{ transform: `translate(${k * -26}px, ${k * -16}px) rotate(${k ? (k % 2 ? -5 : 4) : 0}deg)`, opacity: k ? 0.75 - k * 0.12 : 1 }}>{x.cards.map((c) => <PlayingCard key={c} card={c} />)}</div>;
            })}
          </div>
        )}
        {last && <p className="pr-who">{nm(last.playerId)}</p>}
        {start && room.round > 1 && (me.got || me.gave) && (
          <div className="pr-swap">
            {me.gave && <p>{t("Tu as donné à", "You gave")} {nm(me.gave.to)} <span>{me.gave.cards.map((c) => <PlayingCard key={c} card={c} className="small" />)}</span></p>}
            {me.got && <p>{t("Tu as reçu de", "You got from")} {nm(me.got.from)} <span>{me.got.cards.map((c) => <PlayingCard key={c} card={c} className="small" />)}</span></p>}
          </div>
        )}
      </main>

      <footer className="pr-foot">
        {errBox}
        <div className="pr-me"><span>{me.title && <>{TITLES[me.title].icon} {TITLES[me.title][lang]} · </>}{by(me.id)?.points} pts</span><span>{me.hand.length} {t(me.hand.length > 1 ? "cartes" : "carte", me.hand.length === 1 ? "card" : "cards")}</span></div>
        <p className={`pr-status ${myTurn || swapping ? "mine" : ""}`} role="status"><span>{status}</span>{(myTurn || swapping) && !me.stuck && left !== null && <b className={left <= 8 ? "low" : ""}>{left} s</b>}</p>
        <div className={`pr-hand ${stacks.length > 7 ? "two" : ""} ${myTurn || swapping ? "live" : ""}`} style={{ "--n": stacks.length } as React.CSSProperties}>
          {stacks.map(({ v, cards }) => (
            <button key={v} type="button" className={`pr-stack ${usable(v) ? "" : "off"}`} disabled={!usable(v) || busy} onClick={() => tap(v, cards)} aria-label={`${cards.length} × ${names[v]}`}>
              {cards.map((c) => <PlayingCard key={c} card={c} className={sel.includes(c) ? "on" : ""} />)}
            </button>
          ))}
        </div>
        {lead && picked && picked.cards.length > 1 && (
          <div className="pr-many" role="group" aria-label={t("Combien de cartes ?", "How many cards?")}><span>{t("Combien ?", "How many?")}</span>{picked.cards.map((_, i) => <button key={i} type="button" aria-pressed={sel.length === i + 1} onClick={() => setSel(picked.cards.slice(0, i + 1))}>{i + 1}</button>)}</div>
        )}
        {(myTurn || swapping) && (
          <div className="pr-btns">
            {myTurn && !lead && <button className="pr-btn light" disabled={busy} onClick={() => run({ action: "pass" })}>{t("Passer", "Pass")}</button>}
            {!me.stuck && <button className="pr-btn" disabled={busy || (swapping ? sel.length !== me.owe : !sel.length)} onClick={() => run({ action: swapping ? "give" : "play", cards: sel })}>{swapping ? t(`Donner (${sel.length}/${me.owe})`, `Give (${sel.length}/${me.owe})`) : lead && sel.length === 4 ? t("🔥 Révolution !", "🔥 Revolution!") : t("Poser", "Play")}</button>}
          </div>
        )}
      </footer>
      {modals}
    </div>
  );
}
