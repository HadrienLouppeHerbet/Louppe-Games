"use client";
/** Alerte au Val : écran du joueur, plein écran sans défilement (styles : app/alerte/table.css). */
import { seatName } from "@/lib/firstName";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Confetti from "@/components/Confetti";
import { Modal, RestartIn } from "@/components/common";
import { SoundButton } from "@/components/Sound";
import { AlerteRules, cardName, Danger, JobLine, Pic, SCENES, VzCard } from "@/components/alerte/Rules";
import { ACTIONS, BOOSTS, DANGERS, gearOf, HAND_MAX, JOB_IDS, JOBS, KINDS, LEVELS, MAX, moveCost, needFor, NEWS_SHOW_MS, PLACES, POSTS, ROADS, type BoostId, type Hit, type RoomView } from "@/lib/alerte/logic";
import { useLang } from "@/lib/i18n";

type Act = (b: Record<string, unknown>) => Promise<void>;
type Player = RoomView["players"][number];
type Zoom = { card: string } | { place: string } | { player: string } | { build: true };
const short = (p?: Player) => (!p ? "?" : p.bot ? p.name.replace(/^Robot /, "") : seatName(p.name));

/** Chemins : du bord d'un rond au bord de l'autre (6,5 % du plateau), pour ne pas passer sur les lieux. */
const LINES = ROADS.map(([a, b]) => {
  const p = PLACES[a], q = PLACES[b], d = Math.hypot(q.x - p.x, q.y - p.y), u = ((q.x - p.x) / d) * 6.5, v = ((q.y - p.y) / d) * 6.5;
  return { a, b, x1: p.x + u, y1: p.y + v, x2: q.x - u, y2: q.y - v };
});

function useLeft(at: number | null, serverNow: number) {
  const [now, setNow] = useState(Date.now());
  const [offset] = useState(() => serverNow - Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  return at === null ? null : Math.max(0, Math.ceil((at - now - offset) / 1000));
}

/** Bulletin d'alerte : tant qu'il est montré, l'écran garde l'état d'avant ; ses effets apparaissent ensuite. */
function useNews(fresh: RoomView) {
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
    if (shown.phase === "play" && fresh.phase !== "pick" && fresh.news && fresh.news.n > (shown.news?.n ?? 0)) setCard(fresh);
    else {
      setShown(fresh);
      setCard(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh]);
  useEffect(() => {
    if (!card) return;
    const id = setTimeout(close, NEWS_SHOW_MS);
    return () => clearTimeout(id);
  }, [card]);
  return { room: shown, card, close };
}

/** Dangers qui viennent de changer, montrés un court moment sur le plateau. */
function useChanges(room: RoomView) {
  const last = useRef(room), n = useRef(0);
  const [live, setLive] = useState<{ key: number; place: string; n: number }[]>([]);
  useEffect(() => {
    const a = last.current;
    last.current = room;
    if (a.phase !== "play" || room.phase !== "play") return;
    const list = Object.keys(PLACES).flatMap((p) => { const d = (room.danger[p] ?? 0) - (a.danger[p] ?? 0); return d ? [{ key: ++n.current, place: p, n: d }] : []; });
    if (!list.length) return;
    const max = n.current;
    setLive((l) => [...l, ...list]);
    setTimeout(() => setLive((l) => l.filter((e) => e.key > max)), 1900);
  }, [room]);
  return live;
}

export function AlerteTableApp({ room: fresh, act }: { room: RoomView; act: Act }) {
  const { room, card: event, close: closeEvent } = useNews(fresh);
  const { t, lang } = useLang();
  const L = lang === "fr" ? 0 : 1;
  const me = room.me!, mine = room.players.find((p) => p.id === me.id)!;
  const [zoom, setZoom] = useState<Zoom | null>(null);
  const [aim, setAim] = useState<BoostId | null>(null);
  const [panel, setPanel] = useState<"rules" | "log" | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tips, setTips] = useState(true);
  useEffect(() => { try { setTips(localStorage["lg:alerte:tips"] !== "0"); } catch {} }, []);
  const toggleTips = () => { setTips(!tips); try { localStorage["lg:alerte:tips"] = tips ? "0" : "1"; } catch {} };
  const live = useChanges(room);
  // les scènes des bulletins sont chargées d'avance : elles ne restent que quelques secondes à l'écran
  useEffect(() => SCENES.forEach((n) => { new Image().src = `/alerte/${n}.webp`; }), []);
  const crown = useRef<HTMLSpanElement>(null);
  const time = useLeft(room.actBy, room.serverNow);
  const over = room.phase === "end", myTurn = room.current === me.id && !event;
  useEffect(() => { setZoom(null); setAim(null); }, [room.current, room.phase, event]);

  async function run(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    setZoom(null);
    setAim(null);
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
  const pn = (p: string) => PLACES[p].name[L];
  const errBox = err && <button className="vz-err" onClick={() => setErr(null)}>{err}</button>;
  const face = (p: Player) => <span className="vz-face" style={{ background: p.job ? JOBS[p.job].color : undefined }}>{p.job && <Pic key={p.job} name={p.job} e={JOBS[p.job].e} />}</span>;
  const header = (
    <header className={`vz-top ${myTurn ? "mine" : ""}`}>
      <Link className="vz-back" href="/alerte" aria-label={t("Retour aux tables", "Back to tables")}>‹</Link>
      <h1>{over ? t("Partie terminée", "Game over") : room.phase === "pick" ? t("Choisis ton métier", "Pick your job") : myTurn ? t("À toi !", "Your turn!") : t(`${nm(room.current)} joue…`, `${nm(room.current)} is playing…`)}</h1>
      {time !== null && !over && (myTurn || room.phase === "pick") && <b className={`vz-left ${time <= 10 ? "low" : ""}`}>{time} s</b>}
      {room.phase === "play" && <button className="vz-help" aria-pressed={tips} onClick={toggleTips} aria-label={t("Conseils du jeu", "Game advice")}>💡</button>}
      <SoundButton className="vz-help" />
      <button className="vz-help" onClick={() => setPanel("log")} aria-label={t("Journal de la partie", "Game log")}>📖</button>
      <button className="vz-help" onClick={() => setPanel("rules")} aria-label={t("Règles du jeu", "Game rules")}>?</button>
    </header>
  );
  const panels = (
    <>
      {panel === "rules" && <Modal title={`📜 ${t("Règles du jeu", "Game rules")}`} onClose={() => setPanel(null)}><div className="rules"><AlerteRules /></div></Modal>}
      {panel === "log" && <Modal title={`📖 ${t("Journal", "Log")}`} onClose={() => setPanel(null)}><ul className="vz-log">{[...room.log].reverse().map((l, i) => <li key={room.logged - i}>{l[L]}</li>)}</ul></Modal>}
    </>
  );

  if (over)
    return (
      <div className="vz-app plain">
        {room.won && <Confetti origin={crown} />}
        {header}
        <main className="vz-end">
          <span ref={crown} className="vz-crown">{room.won ? <Pic key="w" name="victoire" e="🌈" /> : <Pic key="l" name="defaite" e="⛈️" />}</span>
          <h2>{room.won ? t("Le Val est sauvé !", "The valley is safe!") : room.why === "deck" ? t("La saison est finie, il manquait du temps…", "The season is over, time ran out…") : t("Le Val est submergé…", "The valley is overwhelmed…")}</h2>
          <p>{LEVELS[room.level].name[L]} · {t(`${room.solved.length} solutions sur ${KINDS.length}`, `${room.solved.length} of ${KINDS.length} solutions`)} · ❤️ {room.hearts}</p>
          <ul>{room.players.map((p) => <li key={p.id} className={p.id === me.id ? "me" : ""}>{face(p)}<b>{nm(p.id)}</b><span>🛠️ {p.fixed} · 💡 {p.solved}</span></li>)}</ul>
          <small>🛠️ {t("dangers réglés", "dangers cleared")} · 💡 {t("solutions trouvées", "solutions found")}</small>
          {errBox}
          <RestartIn at={room.restartAt} serverNow={room.serverNow} />
          <div className="vz-btns">
            <Link className="vz-btn light" href="/alerte">Tables</Link>
            {room.solo && <button className="vz-btn" disabled={busy} onClick={() => run({ action: "replay" })}>{t("Rejouer", "Play again")}</button>}
          </div>
        </main>
        {panels}
      </div>
    );

  if (room.phase === "pick")
    return (
      <div className="vz-app plain">
        {header}
        <main className="vz-pick">
          <p role="status">{mine.job ? t("En attente des autres… Tu peux encore changer.", "Waiting for the others… You can still change.") : t("Vous jouez tous ensemble : prenez des métiers différents.", "You all play together: pick different jobs.")}</p>
          {JOB_IDS.map((j) => {
            const owner = room.players.find((p) => p.job === j);
            return (
              <button key={j} type="button" className={owner?.id === me.id ? "on" : ""} style={{ "--c": JOBS[j].color } as React.CSSProperties} disabled={busy || !!owner} onClick={() => run({ action: "pick", job: j })}>
                <span className="vz-portrait"><Pic name={j} e={JOBS[j].e} /></span><span><JobLine j={j} />{owner && <em>{nm(owner.id)}</em>}</span>
              </button>
            );
          })}
          {errBox}
        </main>
        {panels}
      </div>
    );

  /* ------------------------------ la partie ------------------------------ */
  const lv = (p: string) => room.danger[p] ?? 0;
  const canAct = myTurn && !room.drop, can = canAct && room.left > 0;
  const hint = tips && myTurn && me.hint ? me.hint : null;
  const count = (k: string) => mine.hand.filter((c) => gearOf(c) === k).length;
  const plan = can && room.posts.includes(mine.at) ? KINDS.find((k) => !room.solved.includes(k) && count(k) >= needFor(mine)) : undefined;
  const canBuild = can && !room.posts.includes(mine.at) && room.posts.length < POSTS && (mine.job === "macon" || mine.hand.some(gearOf));
  const cost = (p: string) => (p === mine.at ? 0 : moveCost(room, mine.at, p));
  const reach = (p: string) => canAct && p !== mine.at && cost(p) <= room.left;
  const target = (p: string) => (aim === "helico" ? p !== mine.at : aim === "renfort" ? lv(p) > 0 : false);
  const tapPlace = (p: string) => {
    if (aim) return target(p) ? run({ action: "use", card: aim, place: p }) : setAim(null);
    if (reach(p)) return run({ action: "move", to: p });
    setZoom({ place: p });
  };
  const advice = !hint ? null
    : hint.a === "move" ? t(`Va ici : ${PLACES[hint.to].name[0]}.`, `Go here: ${PLACES[hint.to].name[1]}.`)
    : hint.a === "treat" ? t("Interviens là où tu es.", "Step in where you are.")
    : hint.a === "solve" ? t(`Trouve la solution : ${DANGERS[hint.kind].plan[0]} !`, `Find the solution: ${DANGERS[hint.kind].plan[1]}!`)
    : hint.a === "build" ? t("Construis un poste ici.", "Build a station here.")
    : hint.a === "give" ? t(`Donne « ${cardName(hint.card)[0]} » à ${nm(hint.to)}.`, `Give “${cardName(hint.card)[1]}” to ${nm(hint.to)}.`)
    : hint.a === "use" ? t(`Joue « ${BOOSTS[hint.card].name[0]} »${hint.place ? ` : ${PLACES[hint.place].name[0]}` : ""}.`, `Play “${BOOSTS[hint.card].name[1]}”${hint.place ? `: ${PLACES[hint.place].name[1]}` : ""}.`)
    : hint.a === "drop" ? t(`Jette « ${cardName(hint.card)[0]} ».`, `Discard “${cardName(hint.card)[1]}”.`)
    : t("Finis ton tour.", "End your turn.");
  const status = !myTurn ? null
    : aim ? t("Touche un lieu sur la carte.", "Tap a place on the map.")
    : room.drop ? t(`Main pleine : jette ${mine.hand.length - HAND_MAX} carte${mine.hand.length - HAND_MAX > 1 ? "s" : ""}.`, `Hand full: discard ${mine.hand.length - HAND_MAX}.`)
    : room.left ? t("Touche un lieu éclairé pour y aller.", "Tap a lit place to go there.") : t("Plus d'action : finis ton tour.", "No actions left: end your turn.");
  const zCard = zoom && "card" in zoom && mine.hand.includes(zoom.card) ? zoom.card : null, zPlace = zoom && "place" in zoom ? zoom.place : null, who = zoom && "player" in zoom ? by(zoom.player) : null;
  const gear = zCard ? gearOf(zCard) : null;
  const pals = room.players.filter((p) => p.id !== me.id && p.cards < HAND_MAX && (p.at === mine.at || mine.job === "facteur"));
  const hits: Hit[] = event?.news ? [...new Map(event.news.hits.map((h) => [h.place, h])).values()].map((h) => ({ ...h, over: event.news!.hits.some((x) => x.place === h.place && x.over) })) : [];
  const spills = hits.filter((h) => h.over).length, stormy = !!event?.news?.storms;

  return (
    <div className={`vz-app ${aim ? "aim" : ""}`}>
      {header}
      <section className="vz-state">
        <span className={room.hearts <= 2 ? "low" : ""} title={t("Cœurs de la vallée", "Hearts of the valley")}>❤️ {room.hearts}</span>
        <span className="vz-plans">{KINDS.map((k) => <i key={k} className={room.solved.includes(k) ? "ok" : ""} style={{ "--c": DANGERS[k].color } as React.CSSProperties} title={DANGERS[k].plan[L]} aria-label={`${DANGERS[k].plan[L]} : ${room.solved.includes(k) ? t("trouvée", "found") : t("à trouver", "to find")}`}>{room.safe.includes(k) ? "🛡️" : room.solved.includes(k) ? "✓" : <Danger k={k} still />}</i>)}</span>
        <span title={t("Cartes à piocher", "Cards to draw")}>📦 {room.deck}</span>
        <span className="vz-next">📻 <span>{room.calm ? t("Accalmie", "Calm spell") : room.next && pn(room.next)}</span>{!room.calm && room.rate > 1 && <b>+{room.rate - 1}</b>}</span>
      </section>
      <nav className="vz-players" aria-label={t("Équipe", "Team")}>
        {room.order.map((id) => by(id)!).map((p) => (
          <button key={p.id} type="button" className={room.current === p.id ? "turn" : ""} onClick={() => setZoom({ player: p.id })}>
            {face(p)}<span><b>{nm(p.id)}{p.away && " 💤"}</b><small>{KINDS.map((k) => [k, p.hand.filter((c) => gearOf(c) === k).length] as const).filter(([, n]) => n).map(([k, n]) => <span key={k}><Pic name={`outil-${k}`} e={DANGERS[k].ge} />{n}</span>)}</small></span>
          </button>
        ))}
      </nav>

      <main className="vz-val">
        <div className="vz-board">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="vz-land" src="/alerte/val.webp" alt="" draggable={false} />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{LINES.map(({ a, b, ...at }) => <g key={a + b} className={(reach(a) || a === mine.at) && (reach(b) || b === mine.at) ? "on" : ""}>{["under", ""].map((c) => <line key={c} className={c} {...at} />)}</g>)}</svg>
          {Object.entries(PLACES).map(([id, p]) => {
            const n = lv(id), safe = p.kind && room.safe.includes(p.kind), here = room.players.filter((x) => x.at === id);
            const tip = (hint?.a === "move" && hint.to === id) || (hint?.a === "use" && hint.place === id) || (hint?.a === "treat" && mine.at === id);
            return (
              <button key={id} type="button" className={`vz-place l${n} ${p.kind ? "" : "home"} ${(aim ? target(id) : reach(id)) ? "can" : ""} ${tip ? "tip" : ""} ${room.next === id && !safe && !room.calm ? "next" : ""}`} disabled={busy}
                style={{ left: `${p.x}%`, top: `${p.y}%`, "--c": p.kind ? DANGERS[p.kind].color : "#6b5a8e" } as React.CSSProperties} onClick={() => tapPlace(id)}
                aria-label={`${p.name[L]}${p.kind ? ` : ${DANGERS[p.kind].name[L]}, ${t(`niveau ${n} sur ${MAX}`, `level ${n} of ${MAX}`)}` : ""}${reach(id) ? `, ${t(`${cost(id)} action(s)`, `${cost(id)} action(s)`)}` : ""}`}>
                <span className="vz-spot">{safe ? "🛡️" : p.kind ? n > 0 && <Danger key={n} k={p.kind} /> : <Pic name="poste" e="🏘️" />}{p.kind && !n && live.some((e) => e.place === id && e.n < 0) && <Danger k={p.kind} gone />}</span>
                {p.kind && !safe && <span className="vz-dots">{Array.from({ length: MAX }, (_, i) => <i key={i} className={i < n ? "on" : ""} />)}</span>}
                <span className="vz-name">{p.name[L]}</span>
                {room.posts.includes(id) && p.kind && <span className="vz-post"><Pic name="poste" e="🏠" /></span>}
                {here.length > 0 && <span className="vz-pawns">{here.map((x) => <span key={x.id} className={x.id === me.id ? "me" : ""}>{face(x)}</span>)}</span>}
                {live.map((e) => e.place === id && <em key={e.key} className={`vz-float ${e.n > 0 ? "bad" : "good"}`} aria-hidden="true">{e.n > 0 ? "+" : "−"}{Math.abs(e.n)}</em>)}
              </button>
            );
          })}
        </div>
      </main>

      <footer className="vz-foot">
        {errBox}
        {myTurn ? <p className="vz-status" role="status"><span className="vz-acts" aria-label={t(`${room.left} actions restantes`, `${room.left} actions left`)}>{Array.from({ length: ACTIONS }, (_, i) => <i key={i} className={i < room.left ? "on" : ""} />)}{room.free && <b title={t("Premier pas gratuit", "First step free")}>+👣</b>}</span><span>{status}</span></p>
          : <ul className="vz-feed" aria-live="polite">{room.log.slice(-2).map((l, i, a) => <li key={room.logged - a.length + i}>{l[L]}</li>)}</ul>}
        {advice && !aim && <p className="vz-advice">💡 {advice}</p>}
        <div className="vz-hand" style={{ "--n": Math.max(6, mine.hand.length) } as React.CSSProperties}>
          {[...mine.hand].sort((a, b) => a.localeCompare(b)).map((c) => <button key={c} type="button" className={`${myTurn ? "ok" : ""} ${hint && "card" in hint && hint.card === c ? "tip" : ""}`} disabled={busy} onClick={() => setZoom({ card: c })}><VzCard c={c} /></button>)}
          {!mine.hand.length && <span className="vz-none">{t("Ta main est vide.", "Your hand is empty.")}</span>}
        </div>
        <div className="vz-btns">
          {aim ? <button className="vz-btn light" onClick={() => setAim(null)}>{t("Annuler", "Cancel")}</button> : canAct ? (
            <>
              {plan && <button className="vz-btn plan" disabled={busy} onClick={() => run({ action: "solve", kind: plan })}>💡 {DANGERS[plan].plan[L]}</button>}
              {can && lv(mine.at) > 0 && <button className="vz-btn" disabled={busy} onClick={() => run({ action: "treat" })}>🛠️ {t("Intervenir", "Step in")}</button>}
              {canBuild && <button className="vz-btn light" disabled={busy} onClick={() => (mine.job === "macon" ? run({ action: "build" }) : setZoom({ build: true }))}>🏠 {t("Poste", "Station")}</button>}
              <button className={`vz-btn ${room.left ? "light" : ""}`} disabled={busy} onClick={() => run({ action: "end" })}>{t("Finir", "End turn")}</button>
            </>
          ) : !myTurn && room.solo && !event && <button className="vz-btn light" disabled={busy} onClick={() => run({ action: "skip" })}>⏩ {t("Passer", "Skip")}</button>}
        </div>
      </footer>

      {event?.news && (
        <button type="button" className={`vz-event ${stormy ? "storm" : ""}`} onClick={closeEvent} autoFocus>
          <span className="vz-evcard" role="status">
            <span className="vz-evpic">{stormy ? <Pic key="s" name="ev-tempete" e="⛈️" /> : event.news.calm ? <Pic key="c" name="ev-accalmie" e="🌤️" /> : spills ? <Pic key="d" name="ev-deborde" e="💥" /> : <Pic key="a" name="ev-alerte" e="📻" />}</span>
            <b>{stormy ? t("Tempête !", "Storm!") : event.news.calm ? t("Accalmie", "Calm spell") : t("Bulletin d'alerte", "Alert bulletin")}</b>
            {hits.length > 0 ? <span className="vz-hits">{hits.map((h) => <span key={h.place} className={h.over ? "over" : h.safe ? "safe" : ""}><Danger k={PLACES[h.place].kind!} still /> {pn(h.place)} <b>{h.safe ? "🛡️" : h.over ? "💥" : h.to}</b></span>)}</span> : <span>{t("Rien de nouveau dans le Val. Ouf !", "Nothing new in the valley. Phew!")}</span>}
            {spills > 0 && <em>💔 {t(`Débordement ! −${spills} cœur${spills > 1 ? "s" : ""}, les voisins sont touchés.`, `Overflow! −${spills} heart${spills > 1 ? "s" : ""}, neighbours are hit.`)}</em>}
            {stormy && <em>{t("Les lieux déjà touchés vont l'être à nouveau.", "Places already hit will be hit again.")}</em>}
            <i>{t("Toucher pour continuer", "Tap to continue")}</i>
          </span>
        </button>
      )}
      {zCard && (
        <Modal title={cardName(zCard)[L]} onClose={() => setZoom(null)}>
          <div className="vz-zoom">
            <VzCard c={zCard} />
            <p>{gear ? t(`Avec ${needFor(mine)} cartes comme celle-ci, dans un poste : ${DANGERS[gear].plan[0]}. Tu en as ${count(gear)}.`, `With ${needFor(mine)} cards like this one, in a station: ${DANGERS[gear].plan[1]}. You have ${count(gear)}.`) : BOOSTS[zCard as BoostId].text[L]}</p>
            {myTurn && room.drop ? <button className="vz-btn" disabled={busy} onClick={() => run({ action: "drop", card: zCard })}>🗑️ {t("Jeter cette carte", "Discard this card")}</button> : canAct && (
              <>
                {!gear && <button className="vz-btn" disabled={busy} onClick={() => { if (zCard === "helico" || zCard === "renfort") { setZoom(null); setAim(zCard); } else run({ action: "use", card: zCard }); }}>{t("Jouer (sans action)", "Play (no action)")}</button>}
                {can && pals.map((p) => <button key={p.id} className="vz-btn light" disabled={busy} onClick={() => run({ action: "give", card: zCard, to: p.id })}>🤝 {t(`Donner à ${short(p)}`, `Give to ${short(p)}`)}</button>)}
                {can && !pals.length && <small>{t("Pour donner cette carte, rejoins un camarade.", "To give this card, join a teammate.")}</small>}
              </>
            )}
          </div>
        </Modal>
      )}
      {zoom && "build" in zoom && (
        <Modal title={`🏠 ${t("Construire un poste", "Build a station")}`} onClose={() => setZoom(null)}>
          <div className="vz-zoom"><p>{t("Choisis la carte à dépenser.", "Choose the card to spend.")}</p><div className="vz-row">{KINDS.map((k) => mine.hand.find((c) => gearOf(c) === k)).filter((c) => !!c).map((c) => <button key={c} type="button" disabled={busy} onClick={() => run({ action: "build", card: c })}><VzCard c={c!} /><small>× {count(gearOf(c!)!)}</small></button>)}</div></div>
        </Modal>
      )}
      {zPlace && (
        <Modal title={pn(zPlace)} onClose={() => setZoom(null)}>
          <div className="vz-zoom">
            {PLACES[zPlace].kind ? <p><Danger k={PLACES[zPlace].kind!} still /> {DANGERS[PLACES[zPlace].kind!].name[L]} : {t(`niveau ${lv(zPlace)} sur ${MAX}`, `level ${lv(zPlace)} of ${MAX}`)}.</p> : <p>{t("Le village est toujours à l'abri. C'est aussi un poste.", "The village is always safe. It is also a station.")}</p>}
            {lv(zPlace) === MAX && <p>⚠️ {t("À la prochaine alerte, ce lieu déborde !", "At the next alert, this place overflows!")}</p>}
            {canAct && zPlace !== mine.at && <p>👣 {t(`À ${cost(zPlace)} actions de toi : trop loin pour ce tour.`, `${cost(zPlace)} actions away: too far this turn.`)}</p>}
          </div>
        </Modal>
      )}
      {who && (
        <Modal title={nm(who.id)} onClose={() => setZoom(null)}>
          <div className="vz-zoom">
            <span className="vz-portrait"><Pic name={who.job!} e={JOBS[who.job!].e} /></span>
            <div className="vz-jobline"><JobLine j={who.job!} /></div>
            <p>📍 {pn(who.at)}</p>
            {who.hand.length > 0 && <div className="vz-row">{[...who.hand].sort().map((c) => <VzCard key={c} c={c} />)}</div>}
          </div>
        </Modal>
      )}
      {panels}
    </div>
  );
}
