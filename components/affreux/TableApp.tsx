"use client";
/** Les Affreux : écran du joueur, plein écran sans défilement (styles : app/affreux/table.css). */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AvatarView from "@/components/AvatarView";
import Confetti from "@/components/Confetti";
import { Modal, RestartIn } from "@/components/common";
import { AffreuxCard, AffreuxRules, Pic, picOf, SlotIcon, SLOTS } from "@/components/affreux/Cards";
import { BROOM, cardOf, CONTROL, covered, DATA, kind, LIGHT, VILLAINS, type Player as Raw, type RoomView, type VillainId } from "@/lib/affreux/logic";
import { useLang } from "@/lib/i18n";

type Act = (b: Record<string, unknown>) => Promise<void>;
type Player = RoomView["players"][number];
/** action commencée : son numéro dans le lieu, et ce qui est déjà choisi */
type Doing = { slot: number; k: string; card?: string; ally?: string; cards?: string[] };
const short = (p?: Player) => (!p ? "?" : p.bot ? p.name.replace(/^Robot /, "") : p.name.split(" ")[0]);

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
  const [zoom, setZoom] = useState<{ v: VillainId; c: string } | null>(null);
  const [panel, setPanel] = useState<"rules" | "log" | "aim" | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const crown = useRef<HTMLSpanElement>(null);
  const left = useLeft(room.actBy, room.serverNow);
  const over = room.phase === "end";
  const myTurn = room.current === me.id && !over;
  const pending = me.pending;

  // le tour a changé, une action est faite : on repart sans sélection
  const step = `${room.phase}:${room.current}:${room.moved}:${room.done.join()}:${pending?.cards.join()}`;
  useEffect(() => { setDoing(null); setChosen(null); }, [step]);
  useEffect(() => setLook(null), [room.current, pending?.target]);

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
    <header className="af-top">
      <Link className="af-back" href="/affreux" aria-label={t("Retour aux tables", "Back to tables")}>‹</Link>
      <h1>{over ? t("Partie terminée", "Game over") : mine.villain ? DATA[mine.villain].name[L] : t("Choisis ton affreux", "Pick your villain")}</h1>
      <button className="af-help" onClick={() => setPanel("log")} aria-label={t("Journal de la partie", "Game log")}>📖</button>
      <button className="af-help" onClick={() => setPanel("rules")} aria-label={t("Règles du jeu", "Game rules")}>?</button>
    </header>
  );
  const modals = (
    <>
      {panel === "rules" && <Modal title={`📜 ${t("Règles du jeu", "Game rules")}`} onClose={() => setPanel(null)}><div className="rules"><AffreuxRules /></div></Modal>}
      {panel === "log" && <Modal title={`📖 ${t("Journal", "Log")}`} onClose={() => setPanel(null)}><ul className="af-log">{[...room.log].reverse().map((l, i) => <li key={i}>{l[L]}</li>)}</ul></Modal>}
      {panel === "aim" && <Modal title={`🎯 ${t("Les buts", "The goals")}`} onClose={() => setPanel(null)}><div className="rules">{room.players.map((p) => p.villain && <div key={p.id} className="af-rule"><Pic name={p.villain} e={DATA[p.villain].e} /><p><b>{nm(p.id)} · {DATA[p.villain].name[L]} ({p.progress}/4)</b><br /><small>{DATA[p.villain].how[L]}</small></p></div>)}</div></Modal>}
      {zoom && <Modal title={cardOf(zoom.v, zoom.c).name[L]} onClose={() => setZoom(null)}><div className="af-zoom"><AffreuxCard v={zoom.v} c={zoom.c} /><p>{explain(zoom.v, zoom.c)}</p></div></Modal>}
    </>
  );
  /** ce que fait une carte */
  function explain(v: VillainId, c: string) {
    const d = cardOf(v, c);
    if (d.text) return d.text[L];
    if (d.type === "hero") return t(`Gêneur de force ${d.str} : il cache les 2 premières actions du lieu.`, `Pest of strength ${d.str}: it hides the first 2 actions of its place.`);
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
          <h2>{room.winners[0] === me.id ? t("Tu as gagné !", "You win!") : `${t("Victoire", "Winner")} : ${nm(room.winners[0])}`}</h2>
          <ol>
            {[...room.players].sort((a, b) => a.place! - b.place!).map((p) => (
              <li key={p.id} className={p.id === me.id ? "me" : ""}><b>{p.place}</b>{face(p)}<span className="af-end-name">{nm(p.id)}<small>{p.villain && DATA[p.villain].name[L]}</small></span><b>{t("but", "goal")} {p.progress}/4</b></li>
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
  const shown = by(pending?.target ?? look ?? me.id)!, own = shown.id === me.id;
  const v = shown.villain!, my = mine.villain!;
  const acting = myTurn && room.moved && !pending;
  const slots = mine.at === null ? [] : DATA[my].spots[mine.at].slots;
  const k = doing?.k;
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
    if (k === "play" && picked?.type === "ally") return () => run({ action: "act", slot: doing!.slot, card: doing!.card, spot: i });
    if (k === "move" && doing!.ally && !mine.spots[i].allies.includes(doing!.ally)) return () => run({ action: "act", slot: doing!.slot, ally: doing!.ally, spot: i });
    return null;
  }
  function pestAct(c: string): (() => void) | null {
    if (busy || !own) return null;
    if (k === "fight" && me.beatable.includes(c)) return () => run({ action: "act", slot: doing!.slot, pest: c });
    if (k === "play" && doing?.card && kind(doing.card) === "broom" && cardOf(my, c).str <= BROOM) return () => run({ action: "act", slot: doing.slot, card: doing.card, pest: c });
    return null;
  }
  const why = (c: string): string | null => {
    const d = cardOf(my, c);
    if (d.cost > mine.coins) return t(`Il te manque ${d.cost - mine.coins} pièce${d.cost - mine.coins > 1 ? "s" : ""}.`, `You need ${d.cost - mine.coins} more coin${d.cost - mine.coins > 1 ? "s" : ""}.`);
    if (d.type === "goal" && mine.spots[d.spot!].goals.some((g) => kind(g) === kind(c))) return t("Déjà posée : tu peux la jeter.", "Already placed: you can discard it.");
    if (d.type === "goal" && mine.spots[d.spot!].pests.length) return t("Chasse d'abord le gêneur de ce lieu.", "Drive away the pest of that place first.");
    if (kind(c) === "broom" && !mine.spots.some((s) => s.pests.some((x) => cardOf(my, x).str <= BROOM))) return t(`Aucun gêneur de force ${BROOM} ou moins chez toi.`, `No pest of strength ${BROOM} or less in your domain.`);
    return null;
  };
  /** pourquoi cette action ne sert à rien maintenant */
  const idle = (s: string) => s === "fight" ? !me.beatable.length : s === "move" ? !mine.spots.some((x) => x.allies.length) : s === "pest" ? !me.targets.length : (s === "play" || s === "throw") && !me.hand.length;
  function start(slot: number) {
    const s = slots[slot];
    if (doing?.slot === slot) return setDoing(null);
    if (s[0] === "c") return void run({ action: "act", slot });
    if (s === "pest" && me.targets.length === 1) return void run({ action: "act", slot, target: me.targets[0] });
    setLook(null);
    setDoing({ slot, k: s, cards: [] });
  }
  function tapCard(c: string) {
    if (k === "play") return setDoing({ ...doing!, card: doing!.card === c ? undefined : c });
    if (k === "throw") return setDoing({ ...doing!, cards: doing!.cards!.includes(c) ? doing!.cards!.filter((x) => x !== c) : [...doing!.cards!, c] });
    setZoom({ v: my, c });
  }
  const ev = room.event;
  const evText = ev && ((): string => {
    const who = nm(ev.by), a = by(ev.by)?.villain, b = by(ev.target)?.villain, place = ev.spot !== undefined && a ? DATA[a].spots[ev.spot].name[L] : "";
    const card = ev.card && (ev.type === "pest" ? b : a) ? cardOf((ev.type === "pest" ? b : a)!, ev.card).name[L] : "";
    switch (ev.type) {
      case "go": return `${who} → ${place}`;
      case "coins": return `${who} : +${ev.count} ${t(ev.count! > 1 ? "pièces" : "pièce", ev.count! > 1 ? "coins" : "coin")}`;
      case "throw": return t(`${who} : ${ev.count} carte${ev.count! > 1 ? "s" : ""} jetée${ev.count! > 1 ? "s" : ""}`, `${who}: ${ev.count} card${ev.count! > 1 ? "s" : ""} discarded`);
      case "fight": return `${who} 💨 ${card}`;
      case "pest": return `${who} 😈 ${nm(ev.target)} : ${card}`;
      default: return `${who} : ${card}`;
    }
  })();
  const status =
    pending ? (!chosen ? t(`Choisis la carte à jouer chez ${nm(pending.target)}.`, `Pick the card to play on ${nm(pending.target)}.`) : needSpot ? t("Touche un lieu.", "Tap a place.") : explain(v, chosen))
    : room.pestering === me.id ? t(`${nm(room.current)} prépare un mauvais tour contre toi…`, `${nm(room.current)} is plotting against you…`)
    : !myTurn ? t(`Au tour de ${nm(room.current)}.`, `${nm(room.current)}'s turn.`)
    : !room.moved ? (own ? t("À toi ! Va dans un autre lieu.", "Your turn! Go to another place.") : t("À toi ! Reviens chez toi pour jouer.", "Your turn! Go back to your domain to play."))
    : k === "pest" ? t("Qui veux-tu embêter ?", "Who do you want to pester?")
    : k === "fight" ? t("Touche le gêneur à chasser.", "Tap the pest to drive away.")
    : k === "move" ? (doing!.ally ? t("Touche le lieu où il va.", "Tap where it goes.") : t("Touche le sbire à déplacer.", "Tap the minion to move."))
    : k === "throw" ? t("Touche les cartes à jeter.", "Tap the cards to discard.")
    : k === "play" ? (!picked ? t("Touche la carte à jouer.", "Tap the card to play.") : why(doing!.card!) ?? (picked.type === "ally" ? t("Touche le lieu où la poser.", "Tap where to place it.") : kind(doing!.card!) === "broom" ? t("Touche le gêneur à chasser.", "Tap the pest to drive away.") : explain(my, doing!.card!)))
    : t("Choisis une action.", "Pick an action.");
  const confirm = pend && !needSpot ? { label: t("Jouer cette carte", "Play this card"), go: () => run({ action: "choose", card: chosen }) }
    : k === "throw" ? { label: t(`Jeter (${doing!.cards!.length})`, `Discard (${doing!.cards!.length})`), off: !doing!.cards!.length, go: () => run({ action: "act", slot: doing!.slot, cards: doing!.cards }) }
    : k === "play" && picked && (picked.type === "goal" || (picked.type === "trick" && kind(doing!.card!) !== "broom")) ? { label: t("Jouer", "Play"), off: !!why(doing!.card!), go: () => run({ action: "act", slot: doing!.slot, card: doing!.card }) }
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

  return (
    <div className={`af-app ${v}`}>
      {header}
      <nav className="af-players" aria-label={t("Joueurs", "Players")}>
        {room.order.map((id) => by(id)!).map((p) => {
          const target = k === "pest" && me.targets.includes(p.id);
          return (
            <button key={p.id} type="button" className={`af-player ${room.current === p.id ? "turn" : ""} ${shown.id === p.id ? "on" : ""} ${target ? "can" : ""}`} disabled={busy || !!pending} aria-pressed={shown.id === p.id}
              onClick={() => (target ? run({ action: "act", slot: doing!.slot, target: p.id }) : (setDoing(null), setLook(p.id === me.id ? null : p.id)))}>
              {face(p)}<span><b>{nm(p.id)}{p.away && " 💤"}</b><small>🎯{p.progress}/4 <Pic name="a-coin" e="●" />{p.coins}</small></span>
            </button>
          );
        })}
      </nav>
      <button type="button" className="af-aim" onClick={() => setPanel("aim")}>🎯 {DATA[v].aim[L]} <b>{shown.progress}/4</b></button>

      <main className="af-domain" aria-label={DATA[v].name[L]}>
        {DATA[v].spots.map((s, i) => {
          const p = shown.spots[i], go = spotAct(i), here = shown.at === i;
          return (
            <section key={i} className={`af-spot ${here ? "here" : ""} ${go ? "can" : ""} ${v === "baron" && p.controlled ? "won" : ""} ${ev?.spot === i && (ev.type === "pest" ? ev.target : ev.by) === shown.id ? "hit" : ""}`} onClick={() => go?.()}>
              <Pic name={`${v}-lieu${i}`} e={s.e} className="af-place" />
              <h2>{go ? <button type="button" onClick={(e) => { e.stopPropagation(); go(); }}>{s.name[L]}</button> : s.name[L]}{p.strength > 0 && <b title={t("Force des sbires", "Minion strength")}>💪 {p.strength}{v === "baron" && `/${CONTROL}`}</b>}</h2>
              <div className="af-slots">{s.slots.map((x, n) => <span key={n} className={`${covered(shown as unknown as Raw, i, n) ? "hid" : ""} ${here && room.current === shown.id && room.done.includes(n) ? "done" : ""}`} title={SLOTS[x].name[L]}><SlotIcon k={x} /></span>)}</div>
              <div className="af-tokens">
                {p.pests.map((c) => token(c, "pest", own ? pestAct(c) : null))}
                {goals.filter(([, d]) => d.spot === i).map(([key, d]) => {
                  const got = p.goals.find((g) => kind(g) === key);
                  return got ? token(got, "goal", null) : <span key={key} className="af-token hole" title={d.name[L]}><Pic name={`${v}-${key}`} e={d.e} /></span>;
                })}
                {p.allies.map((c) => token(c, "ally", own && k === "move" && !busy ? () => setDoing({ ...doing!, ally: c }) : go, doing?.ally === c))}
              </div>
              {here && <span className="af-pawn"><Pic name={v} e={DATA[v].e} /></span>}
            </section>
          );
        })}
      </main>

      {evText && (!myTurn || ev!.by !== me.id) && <p key={ev!.n} className="af-event">{evText}</p>}
      <footer className="af-foot">
        {errBox}
        <p className={`af-status ${myTurn ? "mine" : ""}`} role="status"><span>{status}</span>{myTurn && left !== null && <b className={left <= 10 ? "low" : ""}>{left} s</b>}</p>
        {pending ? (
          <div className="af-hand big">{pending.cards.map((c) => <button key={c} type="button" className={chosen === c ? "on" : ""} aria-pressed={chosen === c} disabled={busy} onClick={() => setChosen(chosen === c ? null : c)}><AffreuxCard v={v} c={c} /></button>)}</div>
        ) : (
          <>
            {acting && (
              <div className="af-acts">
                {slots.map((s, i) => {
                  const hid = covered(mine as unknown as Raw, mine.at!, i), done = room.done.includes(i);
                  return <button key={i} type="button" className={doing?.slot === i ? "on" : ""} disabled={busy || hid || done || idle(s)} onClick={() => start(i)}><SlotIcon k={s} /><span>{hid ? t("Caché", "Hidden") : done ? t("Fait", "Done") : SLOTS[s].name[L]}</span></button>;
                })}
              </div>
            )}
            <div className="af-hand" style={{ "--n": Math.max(4, me.hand.length) } as React.CSSProperties}>
              {me.hand.map((c) => <button key={c} type="button" className={`${doing?.card === c || doing?.cards?.includes(c) ? "on" : ""} ${k === "play" && why(c) ? "off" : ""}`} aria-pressed={doing?.card === c || !!doing?.cards?.includes(c)} disabled={busy} onClick={() => tapCard(c)}><AffreuxCard v={my} c={c} /></button>)}
            </div>
          </>
        )}
        <div className="af-btns">
          {!own && !pending ? <button className="af-btn light" onClick={() => setLook(null)}>{t("Revenir chez moi", "Back to my domain")}</button>
            : confirm ? <button className="af-btn" disabled={busy || ("off" in confirm && confirm.off)} onClick={confirm.go}>{confirm.label}</button>
            : doing ? <button className="af-btn light" onClick={() => setDoing(null)}>{t("Annuler", "Cancel")}</button>
            : acting ? <>{me.canLight && <button className="af-btn flash" disabled={busy} onClick={() => run({ action: "light" })}>⚡ {t(`Allumer le robot (${LIGHT})`, `Switch on (${LIGHT})`)}</button>}<button className="af-btn" disabled={busy} onClick={() => run({ action: "end" })}>{t("Finir mon tour", "End my turn")}</button></>
            : null}
        </div>
      </footer>
      {modals}
    </div>
  );
}
