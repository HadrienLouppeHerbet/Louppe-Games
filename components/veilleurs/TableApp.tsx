"use client";
/** Les Veilleurs du Val : écran du joueur, plein écran sans défilement (styles : app/veilleurs/table.css). */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Confetti from "@/components/Confetti";
import { Modal, RestartIn } from "@/components/common";
import { fxText, HeroLine, FxIcons, Pic, Sprite, VeCard, VeilleursRules } from "@/components/veilleurs/Rules";
import { BEASTS, cardOf, COURAGE, HERO_IDS, hasTrait, HEROES, kind, LEVELS, NIGHT_SHOW_MS, NIGHTS, PATHS, REFRESH, STEPS, TRAITS, type RoomView } from "@/lib/veilleurs/logic";
import { changes, type Effect } from "@/lib/veilleurs/effects";
import { playEffects, setSound, sleep, soundOn, wake } from "@/components/veilleurs/sound";
import { useLang } from "@/lib/i18n";

type Act = (b: Record<string, unknown>) => Promise<void>;
type Player = RoomView["players"][number];
type Zoom = { card: string; from: "hand" | "market" | "fire" | "other"; price?: number } | { foe: number } | { player: string };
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

/** Carte Nuit : tant qu'elle est montrée, l'écran garde l'état d'avant ; ses effets partent ensuite. */
function useNightCard(fresh: RoomView) {
  const [shown, setShown] = useState(fresh);
  const [card, setCard] = useState<RoomView | null>(null);
  const latest = useRef(fresh);
  latest.current = fresh;
  const close = () => {
    setShown(latest.current);
    setCard(null);
  };
  useEffect(() => {
    if (card && fresh.phase !== "pick") return;
    if (shown.phase === "play" && fresh.phase !== "pick" && fresh.turns > shown.turns && fresh.night) {
      setCard(fresh);
      playEffects([{ k: "night" }]);
    } else {
      setShown(fresh);
      setCard(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh]);
  useEffect(() => {
    if (!card) return;
    const id = setTimeout(close, NIGHT_SHOW_MS);
    return () => clearTimeout(id);
  }, [card]);
  return { room: shown, card, close };
}

/** Effets en cours : ce qui vient de changer dans la partie, joué en son et montré un court moment. */
function useEffects(room: RoomView, me: string) {
  const last = useRef(room), n = useRef(0);
  const [live, setLive] = useState<(Effect & { key: number })[]>([]);
  const [sound, setOn] = useState(true);
  useEffect(() => {
    setOn(soundOn());
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      sleep();
    };
  }, []);
  useEffect(() => {
    const list = changes(last.current, room, me);
    last.current = room;
    if (!list.length) return;
    playEffects(list.filter((e) => e.k !== "night"));
    const fresh = list.map((e) => ({ ...e, key: ++n.current })), max = n.current;
    setLive((l) => [...l, ...fresh].slice(-30));
    // pas de nettoyage au rendu suivant : chaque effet va au bout de son animation
    setTimeout(() => setLive((l) => l.filter((e) => e.key > max || e.key <= max - fresh.length)), list.some((e) => e.k === "boss") ? 2400 : list.some((e) => e.k === "lamps" || e.k === "courage") ? 2000 : 1300);
  }, [room, me]);
  const toggle = () => {
    setSound(!sound);
    setOn(!sound);
  };
  return { live, sound, toggle };
}

/** Place d'une créature sur son chemin, à `at` pas du village : la même pour les trois chemins. */
const spot = (at: number) => ({ "--x": `${16 + at * 15}%` }) as React.CSSProperties;

/** Paysage de nuit, derrière le plateau. */
const Scene = () => (
  <svg className="ve-scene" viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id="ve-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#101a3a" /><stop offset=".7" stopColor="#2b3d6b" /><stop offset="1" stopColor="#56618f" /></linearGradient></defs>
    <rect width="400" height="300" fill="url(#ve-sky)" />
    {[[30, 30], [80, 62], [128, 22], [190, 48], [236, 18], [290, 60], [372, 34], [345, 90], [58, 104], [210, 92]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 1.1 : 1.8} fill="#fff6cf" />)}
    <circle cx="322" cy="38" r="17" fill="#ffeeb5" /><circle cx="315" cy="33" r="15" fill="#17224a" />
    <path d="M0 190 70 120 120 165 190 100 260 170 320 125 400 185V300H0Z" fill="#26345f" />
    <path d="M0 225Q90 175 190 215T400 200V300H0Z" fill="#1c2a45" />
    <path d="M0 258Q120 225 230 252T400 240V300H0Z" fill="#132033" />
    <g className="ve-mist" fill="#cdd8ff"><ellipse cx="90" cy="215" rx="130" ry="13" /><ellipse cx="310" cy="238" rx="150" ry="15" /><ellipse cx="180" cy="265" rx="170" ry="14" /></g>
  </svg>
);

export function VeilleursTableApp({ room: fresh, act }: { room: RoomView; act: Act }) {
  const { room, card: event, close: closeEvent } = useNightCard(fresh);
  const { t, lang } = useLang();
  const L = lang === "fr" ? 0 : 1;
  const me = room.me!, mine = room.players.find((p) => p.id === me.id)!;
  const [zoom, setZoom] = useState<Zoom | null>(null);
  const [panel, setPanel] = useState<"rules" | "log" | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tips, setTips] = useState(true);
  useEffect(() => { try { setTips(localStorage["lg:veilleurs:tips"] !== "0"); } catch {} }, []);
  const toggleTips = () => { setTips(!tips); try { localStorage["lg:veilleurs:tips"] = tips ? "0" : "1"; } catch {} };
  const { live, sound, toggle } = useEffects(room, me.id);
  const crown = useRef<HTMLSpanElement>(null);
  const left = useLeft(room.actBy, room.serverNow);
  const over = room.phase === "end", myTurn = room.current === me.id;
  useEffect(() => setZoom(null), [room.current, room.phase, event]);

  async function run(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    setZoom(null);
    try {
      await act(body);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const by = (id: string | null) => room.players.find((p) => p.id === id);
  const nm = (id: string | null) => (id === me.id ? t("Toi", "You") : short(by(id)));
  const errBox = err && <button className="ve-err" onClick={() => setErr(null)}>{err}</button>;
  const header = (
    <header className={`ve-top ${myTurn ? "mine" : ""}`}>
      <Link className="ve-back" href="/veilleurs" aria-label={t("Retour aux tables", "Back to tables")}>‹</Link>
      <h1>{over ? t("Partie terminée", "Game over") : room.phase === "pick" ? t("Choisis ton héros", "Pick your hero") : myTurn ? t("À toi !", "Your turn!") : t(`${nm(room.current)} joue…`, `${nm(room.current)} is playing…`)}</h1>
      {left !== null && !over && (myTurn || room.phase === "pick") && <b className={`ve-left ${left <= 10 ? "low" : ""}`}>{left} s</b>}
      {room.phase === "play" && <button className={`ve-help ${tips ? "on" : "off"}`} aria-pressed={tips} onClick={toggleTips} aria-label={t("Conseils du jeu", "Game advice")}>💡</button>}
      <button className={`ve-help ${sound ? "on" : "off"}`} aria-pressed={sound} onClick={toggle} aria-label={t("Sons", "Sounds")}>{sound ? "🔊" : "🔇"}</button>
      <button className="ve-help" onClick={() => setPanel("log")} aria-label={t("Journal de la partie", "Game log")}>📖</button>
      <button className="ve-help" onClick={() => setPanel("rules")} aria-label={t("Règles du jeu", "Game rules")}>?</button>
    </header>
  );
  const panels = (
    <>
      {panel === "rules" && <Modal title={`📜 ${t("Règles du jeu", "Game rules")}`} onClose={() => setPanel(null)}><div className="rules"><VeilleursRules /></div></Modal>}
      {panel === "log" && <Modal title={`📖 ${t("Journal", "Log")}`} onClose={() => setPanel(null)}><ul className="ve-log">{[...room.log].reverse().map((l, i) => <li key={room.logged - i}>{l[L]}</li>)}</ul></Modal>}
    </>
  );

  if (over)
    return (
      <div className="ve-app plain"><Scene />
        {room.won && <Confetti origin={crown} />}
        {header}
        <main className="ve-end">
          <span ref={crown} className="ve-crown">{room.won ? <Pic name="dawn" e="🌅" /> : <Pic name="boss" e="🌫️" />}</span>
          <h2>{room.won ? t("Le Val est sauvé !", "The valley is safe!") : t("La brume a tout recouvert…", "The mist has covered everything…")}</h2>
          <p>{LEVELS[room.level].name[L]} · {t(`${room.beaten} créatures dispersées sur ${room.total}`, `${room.beaten} of ${room.total} creatures dispelled`)} · 🏮 {room.lamps}</p>
          <ul>{room.players.map((p) => <li key={p.id} className={p.id === me.id ? "me" : ""}><span className="ve-face" style={{ background: p.hero ? HEROES[p.hero].color : undefined }}>{p.hero && <Pic key={p.hero} name={p.hero} e={HEROES[p.hero].e} />}</span><b>{nm(p.id)}</b><span>🔆 {p.lit} · 🌟 {p.beaten}</span></li>)}</ul>
          <small>🔆 {t("lumière donnée", "light given")} · 🌟 {t("créatures dispersées", "creatures dispelled")}</small>
          {errBox}
          <RestartIn at={room.restartAt} serverNow={room.serverNow} />
          <div className="ve-btns">
            <Link className="ve-btn light" href="/veilleurs">Tables</Link>
            {room.solo && <button className="ve-btn" disabled={busy} onClick={() => run({ action: "replay" })}>{t("Rejouer", "Play again")}</button>}
          </div>
        </main>
        {panels}
      </div>
    );

  if (room.phase === "pick")
    return (
      <div className="ve-app plain"><Scene />
        {header}
        <main className="ve-pick">
          <p role="status">{mine.hero ? t("En attente des autres… Tu peux encore changer.", "Waiting for the others… You can still change.") : t("Vous jouez tous ensemble : prenez des héros différents.", "You all play together: pick different heroes.")}</p>
          {HERO_IDS.map((h) => {
            const owner = room.players.find((p) => p.hero === h);
            return (
              <button key={h} type="button" className={owner?.id === me.id ? "on" : ""} style={{ "--c": HEROES[h].color } as React.CSSProperties} disabled={busy || !!owner} onClick={() => run({ action: "pick", hero: h })}>
                <span className="ve-pic" ><Pic name={h} e={HEROES[h].e} /></span><span><HeroLine h={h} />{owner && <em>{nm(owner.id)}</em>}</span>
              </button>
            );
          })}
          {errBox}
        </main>
        {panels}
      </div>
    );

  /* ------------------------------ la partie ------------------------------ */
  const { nuts, light } = room.turn;
  const dark = room.foes.some((f) => f && BEASTS[f.kind].trait === "dark");
  const canGive = myTurn && !dark && !room.fire && !room.turn.left, canTake = myTurn && !dark && !!room.fire && room.fire.by !== me.id && !room.turn.took;
  const hint = tips && myTurn ? me.hint : null;
  const hand = mine.hand, simple = hand.some((c) => !cardOf(c).or);
  const affordable = room.market.some((m) => m.price <= nuts), foes = room.foes.some(Boolean);
  const status = !myTurn ? null
    : hand.length ? t("Touche tes cartes pour les jouer.", "Tap your cards to play them.")
    : light && foes ? t("Touche une créature pour l'éclairer.", "Tap a creature to light it up.")
    : affordable ? t("Touche une carte du marché pour l'acheter.", "Tap a market card to buy it.")
    : t("Plus rien à faire : finis ton tour.", "Nothing left to do: end your turn.");
  const advice = !hint ? null
    : hint.a === "take" ? t("Prends la carte au coin du feu.", "Take the card by the fire.")
    : hint.a === "play" ? (simple ? t("Joue d'abord toutes tes cartes sans choix.", "First play all your cards that have no choice.") : t(`Joue « ${cardOf(hint.card).name[0]} » pour : ${fxText(hint.or ? cardOf(hint.card).or! : cardOf(hint.card).fx, t)}.`, `Play “${cardOf(hint.card).name[1]}” for: ${fxText(hint.or ? cardOf(hint.card).or! : cardOf(hint.card).fx, t)}.`))
    : hint.a === "hit" ? t(`Éclaire ${BEASTS[room.foes[hint.path]!.kind].name[0]}.`, `Light up ${BEASTS[room.foes[hint.path]!.kind].name[1]}.`)
    : hint.a === "buy" ? t(`Achète « ${cardOf(hint.card).name[0]} ».`, `Buy “${cardOf(hint.card).name[1]}”.`)
    : t("Finis ton tour.", "End your turn.");
  const night = room.night ? NIGHTS[room.night] : null;
  const card = zoom && "card" in zoom ? zoom : null, foe = zoom && "foe" in zoom ? room.foes[zoom.foe] : null, who = zoom && "player" in zoom ? by(zoom.player) : null;
  const drawn = event?.night ? NIGHTS[event.night] : null;
  const nightCard = event && drawn && (
    <button type="button" className="ve-event" onClick={closeEvent} autoFocus>
      <span className="ve-evcard" role="status">
        <small>🌙 {event.current === me.id ? t("Ton tour commence", "Your turn begins") : t(`Le tour de ${nm(event.current)} commence`, `${nm(event.current)}'s turn begins`)}</small>
        <span className="ve-evpic"><Pic name={`nuit-${event.night}`} e={drawn.e} /></span>
        <b>{drawn.name[L]}</b>
        <span>{event.night!.startsWith("path") && !event.foes[Number(event.night![4])] ? t("Ouf ! Aucune créature sur ce chemin.", "Phew! No creature on this path.") : event.night === "fright" || event.night === "gust" ? (event.current === me.id ? (event.night === "gust" ? t("Tu perds une carte de ta main, au hasard.", "You discard a random card.") : t("Tu perds 2 courages.", "You lose 2 courage.")) : drawn.text[L].replace(/^Le joueur|^The player/, nm(event.current))) : drawn.text[L]}</span>
        {hasTrait(event, "scare") && <em>{TRAITS.scare.e} {event.current === me.id ? t("Une créature t'effraie : −1 courage.", "A creature scares you: −1 courage.") : t(`Une créature effraie ${nm(event.current)} : −1 courage.`, `A creature scares ${nm(event.current)}: −1 courage.`)}</em>}
        <i>{t("Toucher pour continuer", "Tap to continue")}</i>
      </span>
    </button>
  );
  const struck = live.some((e) => e.k === "lamps" && e.n < 0);
  const tapFoe = (i: number) => (myTurn && light ? run({ action: "hit", path: i }) : setZoom({ foe: i }));

  return (
    <div className="ve-app"><Scene />
      {header}
      <nav className="ve-players" aria-label={t("Équipe", "Team")}>
        {room.order.map((id) => by(id)!).map((p) => (
          <button key={p.id} type="button" className={room.current === p.id ? "turn" : ""} onClick={() => setZoom({ player: p.id })}>
            <span className="ve-face" style={{ background: HEROES[p.hero!].color }}><Pic key={p.hero} name={p.hero!} e={HEROES[p.hero!].e} /></span>
            <span><b>{nm(p.id)}{p.away && " 💤"}</b><small className={p.courage <= 3 ? "low" : ""}>❤️ {p.courage}/{COURAGE}</small></span>
            {live.map((e) => e.k === "courage" && e.id === p.id && <em key={e.key} className={`ve-float ${e.n < 0 ? "bad" : "good"}`} aria-hidden="true">{e.n > 0 ? "+" : "−"}{Math.abs(e.n)} ❤️</em>)}
          </button>
        ))}
      </nav>

      <main className="ve-val">
        <div className="ve-board">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="ve-land" src="/veilleurs/val.webp" alt="" draggable={false} />
        <section className={`ve-village ${struck ? "struck" : ""}`} aria-label={t(`Village : ${room.lamps} lanternes sur ${room.maxLamps}`, `Village: ${room.lamps} of ${room.maxLamps} lanterns`)}>
          <div className="ve-lamps" aria-hidden="true">{Array.from({ length: room.maxLamps }, (_, i) => <i key={i} className={i < room.lamps ? "" : "out"}><Pic name="lantern" e="🏮" /></i>)}</div>
          <small>🌟 {room.beaten}/{room.total}</small>
          {live.map((e) => e.k === "lamps" && <em key={e.key} className={`ve-float ${e.n < 0 ? "bad" : "good"}`} aria-hidden="true">{e.n > 0 ? "+" : "−"}{Math.abs(e.n)} 🏮</em>)}
        </section>
        {PATHS.map((path, i) => {
          const f = room.foes[i], b = f && BEASTS[f.kind], fx = live.filter((e) => "path" in e && e.path === i);
          const hit = fx.findLast((e) => e.k === "hit"), away = fx.some((e) => e.k === "strike");
          return (
            <button key={i} type="button" className={`ve-path p${i} ${f && myTurn && light ? "can" : ""} ${f?.at === 1 ? "near" : ""} ${hint?.a === "hit" && hint.path === i ? "tip" : ""}`} disabled={!f || busy} onClick={() => tapFoe(i)}
              aria-label={f && b ? `${path.name[L]} : ${b.name[L]}, ${t(`force ${f.hp}, à ${f.at} pas du village`, `strength ${f.hp}, ${f.at} steps from the village`)}` : `${path.name[L]} : ${t("vide", "empty")}`}>
              {Array.from({ length: STEPS }, (_, k) => <span key={k} className={`ve-step ${f?.at === k + 1 ? "on" : ""}`} style={spot(k + 1)}>{k + 1}</span>)}
              {f && b && <span key={f.kind} className={`ve-foe ${f.kind === "boss" ? "boss" : ""} ${away ? "away" : ""}`} style={spot(f.at)}><Sprite key={hit?.key ?? 0} kind={f.kind} mode={hit ? "hit" : "idle"} /></span>}
              {f && b ? <span className="ve-info"><b>{b.name[L]}</b><span><span className="ve-hp"><i style={{ width: `${(100 * f.hp) / f.max}%` }} /><em>🔆 {f.hp}</em></span><small>{"🏮".repeat(b.bite)}{b.trait && TRAITS[b.trait].e}</small></span></span> : <span className="ve-info calm"><small>{path.e} {t("chemin calme", "quiet path")}</small></span>}
              {fx.map((e) => e.k === "hit" ? <em key={e.key} className="ve-float light" style={spot(f?.at ?? 1)} aria-hidden="true">−{e.n} 🔆</em>
                : e.k === "beat" ? <span key={e.key} className={`ve-foe ve-gone ${e.foe === "boss" ? "boss" : ""}`} style={spot(e.at)} aria-hidden="true"><Sprite kind={e.foe} mode="gone" /></span>
                : e.k === "strike" ? <span key={e.key} className={`ve-foe ve-strike ${e.foe === "boss" ? "boss" : ""}`} style={spot(e.at)} aria-hidden="true"><Sprite kind={e.foe} /></span> : null)}
            </button>
          );
        })}
        </div>
      </main>
      {night && <p key={room.turns} className="ve-night">{night.e} <b>{night.name[L]}</b> · {night.text[L]}</p>}

      <section className="ve-shop" aria-label={t("Marché", "Market")}>
        <div className="ve-market">{room.market.map((m) => <button key={m.id} type="button" className={`${myTurn && m.price <= nuts ? "ok" : ""} ${hint?.a === "buy" && hint.card === m.id ? "tip" : ""}`} disabled={busy} onClick={() => setZoom({ card: m.id, from: "market", price: m.price })}><VeCard c={m.id} price={m.price} /></button>)}</div>
        <div className="ve-side">
          <button type="button" className={`ve-fire ${canTake ? "can" : ""}`} disabled={busy || !room.fire} onClick={() => setZoom({ card: room.fire!.card, from: "fire" })} aria-label={room.fire ? t(`Au coin du feu : ${cardOf(room.fire.card).name[0]}`, `By the fire: ${cardOf(room.fire.card).name[1]}`) : t("Coin du feu : vide", "Fireside: empty")}>
            <span className="ve-hearth">{dark ? "🚫" : <Pic name="fire" e="🔥" />}{room.fire && <Pic key={room.fire.card} name={kind(room.fire.card)} e={cardOf(room.fire.card).e} />}</span><small>{t("Coin du feu", "Fireside")}</small>
          </button>
          <button type="button" className="ve-fire" disabled={busy || !myTurn || nuts < REFRESH || !room.stock} onClick={() => run({ action: "refresh" })}><span aria-hidden="true">🔄</span><small>{t("Changer", "Swap")} −{REFRESH}🌰</small></button>
        </div>
      </section>

      <footer className="ve-foot">
        {errBox}
        {myTurn ? <p className="ve-status" role="status"><b key={`n${nuts}`} className="ve-pool">🌰 {nuts}</b><span>{status}</span><b key={`l${light}`} className="ve-pool">🔆 {light}</b></p>
          : <ul className="ve-feed" aria-live="polite">{room.log.slice(-3).map((l, i, a) => <li key={room.logged - a.length + i}>{l[L]}</li>)}</ul>}
        {advice && <p className="ve-advice">💡 {advice}</p>}
        <div className="ve-hand" style={{ "--n": Math.max(5, hand.length) } as React.CSSProperties}>
          {hand.map((c, i) => <button key={c} type="button" style={{ "--i": i } as React.CSSProperties} className={myTurn ? "ok" : ""} disabled={busy} onClick={() => setZoom({ card: c, from: "hand" })}><VeCard c={c} /></button>)}
          {!hand.length && <span className="ve-none">{t("Toutes tes cartes sont jouées.", "All your cards are played.")}</span>}
        </div>
        <div className="ve-btns">
          {myTurn ? (
            <>
              {simple && <button className="ve-btn" disabled={busy} onClick={() => run({ action: "playAll" })}>{hand.some((c) => cardOf(c).or) ? t("Jouer les cartes sans choix", "Play cards with no choice") : t("Tout jouer", "Play all")}</button>}
              <button className={`ve-btn ${hand.length || (light && foes) || affordable ? "light" : ""}`} disabled={busy} onClick={() => run({ action: "end" })}>{t("Finir mon tour", "End my turn")}</button>
            </>
          ) : room.solo && <button className="ve-btn light" disabled={busy} onClick={() => run({ action: "skip" })}>⏩ {t("Passer", "Skip")}</button>}
        </div>
      </footer>

      {nightCard}
      {struck && <span className="ve-alarm" aria-hidden="true" />}
      {live.map((e) => e.k === "boss" && <div key={e.key} className="ve-boss" role="status"><Sprite kind="boss" /><b>{t("La Grande Brume arrive !", "The Great Mist is here!")}</b></div>)}
      {card && (
        <Modal title={cardOf(card.card).name[L]} onClose={() => setZoom(null)}>
          <div className="ve-zoom">
            <VeCard c={card.card} price={card.price} />
            <p>{fxText(cardOf(card.card).fx, t)}{cardOf(card.card).or && <> <b>{t("ou", "or")}</b> {fxText(cardOf(card.card).or!, t)}</>}.</p>
            {card.from === "hand" && myTurn && (
              <>
                {cardOf(card.card).or
                  ? [cardOf(card.card).fx, cardOf(card.card).or!].map((fx, i) => <button key={i} className="ve-btn" disabled={busy} onClick={() => run({ action: "play", card: card.card, or: i === 1 })}><span>{t("Jouer pour", "Play for")} <FxIcons fx={fx} /></span></button>)
                  : <button className="ve-btn" disabled={busy} onClick={() => run({ action: "play", card: card.card })}>{t("Jouer", "Play")}</button>}
                {canGive && <button className="ve-btn light" disabled={busy} onClick={() => run({ action: "give", card: card.card })}>🔥 {t("Laisser au coin du feu pour un camarade", "Leave by the fire for a teammate")}</button>}
              </>
            )}
            {card.from === "market" && myTurn && <button className="ve-btn" disabled={busy || card.price! > nuts} onClick={() => run({ action: "buy", card: card.card })}>{card.price! > nuts ? t(`Il te manque ${card.price! - nuts} 🌰`, `You need ${card.price! - nuts} more 🌰`) : t(`Acheter (${card.price} 🌰)`, `Buy (${card.price} 🌰)`)}</button>}
            {card.from === "fire" && (canTake ? <button className="ve-btn" disabled={busy} onClick={() => run({ action: "take" })}>{t("Prendre cette carte", "Take this card")}</button> : room.fire && <small>{t(`Laissée par ${nm(room.fire.by)}.`, `Left by ${nm(room.fire.by)}.`)}</small>)}
          </div>
        </Modal>
      )}
      {foe && (
        <Modal title={BEASTS[foe.kind].name[L]} onClose={() => setZoom(null)}>
          <div className="ve-zoom">
            <span className="ve-portrait"><Sprite kind={foe.kind} /></span>
            <p>{t(`Encore ${foe.hp} lumières pour la disperser.`, `${foe.hp} more light to dispel it.`)}</p>
            <p>{t(`Au village, elle éteint ${BEASTS[foe.kind].bite} lanterne${BEASTS[foe.kind].bite > 1 ? "s" : ""}.`, `At the village, it puts out ${BEASTS[foe.kind].bite} lantern${BEASTS[foe.kind].bite > 1 ? "s" : ""}.`)}</p>
            {BEASTS[foe.kind].trait && <p>{TRAITS[BEASTS[foe.kind].trait!].e} {TRAITS[BEASTS[foe.kind].trait!].text[L]}</p>}
            {foe.kind !== "boss" && <p>🎁 {t("Cadeau", "Gift")} : {fxText(BEASTS[foe.kind].gift, t)}.</p>}
          </div>
        </Modal>
      )}
      {who && (
        <Modal title={nm(who.id)} onClose={() => setZoom(null)}>
          <div className="ve-zoom">
            <span className="ve-portrait"><Pic name={who.hero!} e={HEROES[who.hero!].e} /></span>
            <div className="ve-heroline"><HeroLine h={who.hero!} /></div>
            <p>❤️ {who.courage}/{COURAGE} · {t(`pioche ${who.deck}, défausse ${who.trash}`, `deck ${who.deck}, discard ${who.trash}`)}</p>
            {who.hand.length > 0 && <><b>{t("Sa main", "Their hand")}</b><div className="ve-row">{who.hand.map((c) => <VeCard key={c} c={c} />)}</div></>}
          </div>
        </Modal>
      )}
      {panels}
    </div>
  );
}
