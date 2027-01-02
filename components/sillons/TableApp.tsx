"use client";
/** Mille Sillons : écran du joueur, plein écran sans défilement (styles : app/sillons/table.css). */
import { seatName } from "@/lib/firstName";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AvatarView from "@/components/AvatarView";
import Confetti from "@/components/Confetti";
import { Modal, RestartIn } from "@/components/common";
import { SoundButton } from "@/components/Sound";
import { SillonCard, SillonsRules } from "@/components/sillons/Cards";
import { familyOf, NAMES, PTS, type Kind, type RoomView } from "@/lib/sillons/logic";
import { useLang } from "@/lib/i18n";

type Act = (b: Record<string, unknown>) => Promise<void>;
type Player = RoomView["players"][number];
const COLORS = ["#e8590c", "#1c7ed6", "#2b8a3e", "#c2255c", "#7048e8", "#0b7285"];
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

export function SillonsTableApp({ room, act }: { room: RoomView; act: Act }) {
  const { t, lang } = useLang();
  const L = lang === "fr" ? 0 : 1;
  const me = room.me!;
  const [sel, setSel] = useState<number | null>(null);
  const [panel, setPanel] = useState<"rules" | "log" | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const crown = useRef<HTMLSpanElement>(null);
  const left = useLeft(room.actBy ?? room.phaseEndsAt, room.serverNow);
  const myTurn = room.current === me.id;
  const over = room.phase === "end";

  // un coup a été joué ou le tour a changé : on repart sans sélection
  const step = `${room.move?.n}:${room.current}:${room.phase}`;
  useEffect(() => setSel(null), [step]);

  async function run(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await act(body);
      setSel(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const by = (id: string | null | undefined) => room.players.find((p) => p.id === id);
  const nm = (id: string | null | undefined) => (id === me.id ? t("Toi", "You") : short(by(id)));
  const mine = by(me.id)!;
  const color = (p: Player) => COLORS[Math.max(0, room.players.indexOf(p)) % COLORS.length];
  const head = (p: Player) => (
    <span className="si-head" style={{ background: color(p) }}>
      {p.look ? <AvatarView avatar={p.look} size="100%" crop="tete" /> : <span aria-hidden="true">{p.bot ? "🤖" : p.name[0].toUpperCase()}</span>}
    </span>
  );
  const errBox = err && <button className="si-err" onClick={() => setErr(null)}>{err}</button>;
  const header = (
    <header className="si-top">
      <Link className="si-back" href="/sillons" aria-label={t("Retour aux tables", "Back to tables")}>‹</Link>
      <h1>{over ? t("Course terminée", "Race over") : t(`Arrivée à ${room.goal}`, `Finish at ${room.goal}`)}</h1>
      <SoundButton className="si-help" />
      <button className="si-help" onClick={() => setPanel("log")} aria-label={t("Journal de la partie", "Game log")}>📖</button>
      <button className="si-help" onClick={() => setPanel("rules")} aria-label={t("Règles du jeu", "Game rules")}>?</button>
    </header>
  );
  const modals = (
    <>
      {panel === "rules" && <Modal title={`📜 ${t("Règles du jeu", "Game rules")}`} onClose={() => setPanel(null)}><div className="rules"><SillonsRules /></div></Modal>}
      {panel === "log" && <Modal title={`📖 ${t("Journal", "Log")}`} onClose={() => setPanel(null)}><ul className="si-log">{[...room.log].reverse().map((l, i) => <li key={i}>{l[L]}</li>)}</ul></Modal>}
    </>
  );

  if (over)
    return (
      <div className="si-app over">
        <Confetti origin={crown} />
        {header}
        <main className="si-end">
          <span ref={crown} className="si-crown" aria-hidden="true">🏆</span>
          <h2>{room.winners.length === 1 && room.winners[0] === me.id ? t("Tu as gagné !", "You win!") : `${t("Victoire", "Winner")} : ${room.winners.map(nm).join(t(" et ", " and "))}`}</h2>
          <ol>
            {[...room.players].sort((a, b) => a.place! - b.place!).map((p) => (
              <li key={p.id} className={p.id === me.id ? "me" : ""}>
                <b>{p.place}</b>{head(p)}
                <span className="si-end-name">{nm(p.id)}
                  <small>{[`${p.km} ${t("sillons", "furrows")}`, p.safeties.length && `${t("atouts", "trumps")} +${p.safeties.length * PTS.safety}`, p.ripostes && `${t("ripostes", "counters")} +${p.ripostes * PTS.riposte}`, room.finisher === p.id && `${t("arrivée", "finish")} +${PTS.finish}`].filter(Boolean).join(" · ")}</small>
                </span>
                <b className="si-end-pts">{p.points} pts</b>
              </li>
            ))}
          </ol>
          {errBox}
          <RestartIn at={room.restartAt} serverNow={room.serverNow} />
          <div className="si-btns">
            <Link className="si-btn light" href="/sillons">Tables</Link>
            {room.solo && <button className="si-btn" disabled={busy} onClick={() => run({ action: "replay" })}>{t("Rejouer", "Play again")}</button>}
          </div>
        </main>
        {modals}
      </div>
    );

  const card = me.hand.find((h) => h.c === sel);
  const targeting = myTurn && !!card?.targets.length;
  const play = (target?: string) => card && run({ action: "play", card: card.c, target });
  const WHY = {
    stopped: t(mine.stop === "start" || mine.stop === "fixed" ? "Il te faut un chien de berger." : "Répare d'abord ton tracteur.", mine.stop === "start" || mine.stop === "fixed" ? "You need a sheepdog." : "Repair your tractor first."),
    mud: t("Chemin boueux : 50 au plus.", "Muddy track: 50 at most."),
    far: t("Trop loin : il faut tomber juste.", "Too far: you must land exactly."),
    twos: t("Deux cartes 200 au plus.", "Two 200 cards at most."),
    useless: t("Elle ne te sert à rien maintenant.", "It's no use to you now."),
    noTarget: t("Personne à attaquer avec cette carte.", "Nobody to attack with this card."),
  };
  const NEED: Record<string, Kind> = { start: "dog", fixed: "dog", herd: "dog", fuel: "can", tire: "wheel", engine: "tools" };
  /** état d'un tracteur : ce qui l'arrête */
  const state = (p: Player) => {
    const wait = p.stop === "start" || p.stop === "fixed";
    return (
      <span className="si-state">
        {p.stop === null ? <em className="go">{t("roule", "moving")}</em> : wait ? <em>{t("attend un chien", "needs a dog")}</em> : <em className="bad">{NAMES[p.stop as Kind][L]}</em>}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.mud && <img src="/sillons/mud.webp" alt={NAMES.mud[L]} title={NAMES.mud[L]} />}
      </span>
    );
  };
  const medals = (p: Player) => p.safeties.length > 0 && (
    // eslint-disable-next-line @next/next/no-img-element
    <span className="si-medals">{p.safeties.map((k) => <img key={k} src={`/sillons/${k}.webp`} alt={NAMES[k][L]} title={NAMES[k][L]} />)}</span>
  );
  const mv = room.move;
  const atk = room.attack;
  const status =
    atk ? (atk.target === me.id ? t(`${nm(atk.by)} t'attaque : ${NAMES[atk.hazard][0].toLowerCase()} !`, `${nm(atk.by)} attacks you: ${NAMES[atk.hazard][1].toLowerCase()}!`) : t(`Attaque sur ${nm(atk.target)}…`, `Attack on ${nm(atk.target)}…`))
    : !myTurn ? t(`Au tour de ${nm(room.current)}.`, `${nm(room.current)}'s turn.`)
    : targeting ? t("Touche le tracteur à attaquer.", "Tap the tractor to attack.")
    : card ? (card.why ? WHY[card.why] : NAMES[card.k][L])
    : t("À toi ! Choisis une carte.", "Your turn! Pick a card.");
  const seat = room.order.indexOf(me.id);
  const others = room.order.map((_, i) => by(room.order[(seat + i) % room.order.length])!).filter(Boolean);
  const caption = mv && (mv.type === "discard" ? t(`${nm(mv.by)} : carte jetée`, `${nm(mv.by)}: discarded`) : mv.type === "riposte" ? t(`Riposte de ${nm(mv.by)}`, `${nm(mv.by)}: counter`) : mv.target ? `${nm(mv.by)} → ${nm(mv.target)}` : nm(mv.by));

  return (
    <div className="si-app">
      {header}
      <main className={`si-race n${others.length} ${targeting ? "aim" : ""}`} aria-label={t("La course", "The race")}>
        {others.map((p) => {
          const can = targeting && card!.targets.includes(p.id);
          return (
            <button key={p.id} type="button" className={`si-lane ${room.current === p.id ? "turn" : ""} ${p.id === me.id ? "me" : ""} ${can ? "can" : ""} ${atk?.target === p.id ? "hit" : ""}`} disabled={!can || busy} onClick={() => play(p.id)}>
              <span className="si-info">{head(p)}<b className="si-name">{nm(p.id)}{p.away && " 💤"}</b>{state(p)}{medals(p)}<b className="si-km">{p.km}</b></span>
              <span className="si-road" style={{ "--p": p.km / room.goal } as React.CSSProperties}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className={`si-tractor ${p.stop === null ? "" : "off"}`} src="/sillons/tractor.webp" alt="" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="si-flag" src="/sillons/flag.webp" alt="" />
              </span>
            </button>
          );
        })}
      </main>

      <section className="si-mid">
        <div className="si-deck"><span className="si-back-card" aria-hidden="true">🚜</span><small>{t("Pioche", "Draw pile")} · {room.deck}</small></div>
        <div className="si-last">{mv ? <><span key={mv.n} className={`si-move ${mv.type}`}><SillonCard k={mv.card} /></span><small>{caption}</small></> : <small>{t("Départ !", "Go!")}</small>}</div>
      </section>

      <footer className="si-foot">
        {errBox}
        <p className={`si-status ${myTurn || atk?.target === me.id ? "mine" : ""}`} role="status"><span>{status}</span>{(myTurn || atk) && left !== null && <b className={left <= 8 && !atk ? "low" : ""}>{left} s</b>}</p>
        {me.riposte ? (
          <div className="si-btns">
            {room.phaseEndsAt === null && <button className="si-btn light" disabled={busy} onClick={() => run({ action: "letPass" })}>{t("Laisser passer", "Let it pass")}</button>}
            <button className="si-btn flash" disabled={busy} onClick={() => run({ action: "riposte" })}>⚡ {t("Riposte !", "Counter!")}</button>
          </div>
        ) : (
          <div className="si-btns">
            {myTurn ? (
              <>
                <button className="si-btn light" disabled={busy || !card || familyOf(card.k) === "safety"} onClick={() => card && run({ action: "discard", card: card.c })}>{t("Jeter", "Discard")}</button>
                <button className="si-btn" disabled={busy || !card || !!card.why || targeting} onClick={() => play()}>{targeting ? t("Choisis qui", "Pick who") : t("Jouer", "Play")}</button>
              </>
            ) : (
              <p className="si-need">{mine.stop !== null ? <>{t("Il te faut :", "You need:")} <b>{NAMES[NEED[mine.stop]][L]}</b></> : mine.mud ? <>{t("Pour sortir de la boue :", "To leave the mud:")} <b>{NAMES.planks[L]}</b></> : t("Ton tracteur roule.", "Your tractor is moving.")}</p>
            )}
          </div>
        )}
        <div className={`si-hand ${myTurn ? "live" : ""}`}>
          {me.hand.map((h) => (
            <button key={h.c} type="button" className={`${h.c === sel ? "on" : ""} ${myTurn && h.why ? "off" : ""} ${h.c === me.drawn ? "new" : ""}`} aria-pressed={h.c === sel} disabled={!myTurn || busy} onClick={() => setSel(h.c === sel ? null : h.c)}>
              <SillonCard k={h.k} />
            </button>
          ))}
        </div>
      </footer>
      {modals}
    </div>
  );
}
