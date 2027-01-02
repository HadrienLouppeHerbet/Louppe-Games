"use client";
/**
 * Terres d'Alpage : écran du joueur pour toute la partie, plein écran sans défilement.
 * Téléphone : joueurs, plateau, ressources, boutons. Ordinateur : plateau à gauche, le reste à droite.
 */
import { seatName } from "@/lib/firstName";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AvatarView from "@/components/AvatarView";
import Confetti from "@/components/Confetti";
import { Modal, RestartIn } from "@/components/common";
import { SoundButton } from "@/components/Sound";
import { AlpageBoard, COLORS, type Mode } from "@/components/alpage/Board";
import { DiceRoll, useRoll } from "@/components/alpage/Dice";
import { useMapZoom } from "@/components/alpage/zoom";
import { AlpageRules, BUILD_NAME, CARD_INFO, ResIcon, ResList } from "@/components/alpage/Rules";
import { COST, has, LIMIT, RES, sum, type Build, type Card, type RoomView } from "@/lib/alpage/logic";
import { useLang } from "@/lib/i18n";

type Act = (b: Record<string, unknown>) => Promise<void>;
type Player = RoomView["players"][number];
const short = (p?: Player) => (!p ? "?" : p.bot ? p.name.replace(/^Robot /, "") : seatName(p.name));
const zero = () => [0, 0, 0, 0, 0];
const count = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

function useLeft(at: number | null, serverNow: number) {
  const [now, setNow] = useState(Date.now());
  const [offset] = useState(() => serverNow - Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  return at === null ? null : Math.max(0, Math.ceil((at - now - offset) / 1000));
}
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const DOTS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const Die = ({ n }: { n: number }) => (
  <svg className="al-die" viewBox="0 0 30 30" aria-hidden="true"><rect x="1" y="1" width="28" height="28" rx="6" />{DOTS[n].map((d) => <circle key={d} cx={8 + (d % 3) * 7} cy={8 + Math.floor(d / 3) * 7} r="2.6" />)}</svg>
);

/** Choisir un nombre de chaque ressource. */
function Stepper({ value, set, max }: { value: number[]; set: (v: number[]) => void; max?: number[] }) {
  const { lang } = useLang();
  const add = (i: number, d: number) => set(value.map((n, k) => (k === i ? n + d : n)));
  return (
    <div className="al-step">
      {RES.map((r, i) => (
        <div key={r.key}>
          <button type="button" aria-label={`+ ${r[lang]}`} disabled={max ? value[i] >= max[i] : value[i] >= 9} onClick={() => add(i, 1)}>+</button>
          <ResIcon i={i} size={30} /><b>{value[i]}</b>
          <button type="button" aria-label={`− ${r[lang]}`} disabled={!value[i]} onClick={() => add(i, -1)}>−</button>
        </div>
      ))}
    </div>
  );
}

export function AlpageTableApp({ room, act }: { room: RoomView; act: Act }) {
  const { t, lang } = useLang();
  const me = room.me!;
  const mine = room.players.find((p) => p.id === me.id)!;
  const myTurn = room.current === me.id;
  const [build, setBuild] = useState<"road" | "house" | "city" | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [panel, setPanel] = useState<"rules" | "trade" | "cards" | "log" | "player" | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const appRef = useRef<HTMLDivElement>(null);
  const zoom = useMapZoom();
  const roll = useRoll(room, appRef, zoom.point);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [give, setGive] = useState(zero());
  const crown = useRef<HTMLSpanElement>(null);
  const turnLeft = useLeft(room.actBy, room.serverNow);
  const gameLeft = useLeft(room.deadline, room.serverNow);

  // nouvelle étape : on repart d'un écran propre
  const step = `${room.phase}:${room.current}:${room.turn}`;
  useEffect(() => { setBuild(null); setPicked(null); setGive(zero()); setPanel((p) => (p === "rules" || p === "log" || p === "player" ? p : null)); }, [step]);

  async function run(body: Record<string, unknown>, keep = false) {
    setErr(null);
    setBusy(true);
    try {
      await act(body);
      setPicked(null);
      if (!keep) { setBuild(null); setPanel(null); }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // pendant que les dés roulent, on ne montre pas encore la suite
  const rolling = roll.stage === "roll";
  const owe = rolling ? 0 : (room.owe[me.id] ?? 0);
  const s = me.spots;
  const mode: Mode = !myTurn || rolling ? null : room.phase === "setupHouse" ? "house" : room.phase === "setupRoad" ? "road" : room.phase === "wolf" ? "wolf" : room.phase === "main" ? (room.freeRoads ? "road" : build) : null;
  const spots = !s ? [] : mode === "house" ? s.houses : mode === "road" ? s.roads : mode === "city" ? s.cities : [];
  const sel = picked !== null && (mode === "wolf" || spots.includes(picked)) ? picked : null;
  const cur = room.players.find((p) => p.id === room.current);
  const nm = (id: string | null) => (id === me.id ? t("Toi", "You") : short(room.players.find((p) => p.id === id)));

  const order = room.order.map((id) => room.players.find((p) => p.id === id)!).filter(Boolean);
  const header = (
    <header className="al-top">
      <Link className="al-back" href="/alpage" aria-label={t("Retour aux tables", "Back to tables")}>‹</Link>
      <h1>{room.phase === "end" ? t("Partie terminée", "Game over") : room.turn === 0 ? t("Mise en place", "Setup") : myTurn ? t("À toi !", "Your turn!") : t(`Tour de ${short(cur)}`, `${short(cur)}'s turn`)}</h1>
      {room.phase !== "end" && gameLeft !== null && <span className="al-clock" title={t("Temps restant de la partie", "Time left in the game")}>⏱ {mmss(gameLeft)}</span>}
      <SoundButton className="al-help" />
      <button className="al-help" onClick={() => setPanel("log")} aria-label={t("Journal de la partie", "Game log")}>📖</button>
      <button className="al-help" onClick={() => setPanel("rules")} aria-label={t("Règles du jeu", "Game rules")}>?</button>
    </header>
  );
  const modals = (
    <>
      {panel === "rules" && <Modal title={`📜 ${t("Règles du jeu", "Game rules")}`} onClose={() => setPanel(null)}><div className="rules"><AlpageRules /></div></Modal>}
      {panel === "log" && <Modal title={`📖 ${t("Journal", "Log")}`} onClose={() => setPanel(null)}><ul className="al-log">{[...room.log].reverse().map((l, i) => <li key={i}>{l[lang === "fr" ? 0 : 1]}</li>)}</ul></Modal>}
    </>
  );
  const errBox = err && <button className="al-err" onClick={() => setErr(null)}>{err}</button>;
  const badges = (p: Player) => <>{room.longest === p.id && <abbr title={t("Plus long sentier : 2 points", "Longest trail: 2 points")}>🥾</abbr>}{room.pack === p.id && <abbr title={t("Plus grande meute : 2 points", "Biggest pack: 2 points")}>🐕</abbr>}</>;
  const head = (p: Player) => (
    <span className="al-head" style={{ borderColor: COLORS[Math.max(0, room.order.indexOf(p.id))] }}>
      {p.look ? <AvatarView avatar={p.look} size="100%" crop="tete" /> : <span aria-hidden="true">{p.bot ? "🤖" : p.name[0].toUpperCase()}</span>}
    </span>
  );

  if (room.phase === "end") {
    const ranked = [...room.players].sort((a, b) => a.place! - b.place!);
    return (
      <div className="al-app over">
        <Confetti origin={crown} />
        {header}
        <main className="al-end">
          <span ref={crown} className="al-crown" aria-hidden="true">👑</span>
          <h2>{room.winners.length === 1 && room.winners[0] === me.id ? t("Tu as gagné !", "You win!") : `${t("Victoire", "Winner")} : ${room.winners.map(nm).join(t(" et ", " and "))}`}</h2>
          {room.timeUp && <p>{t("Temps écoulé : le plus de points gagne.", "Time's up: the most points wins.")}</p>}
          <ol>
            {ranked.map((p) => (
              <li key={p.id} className={p.id === me.id ? "me" : ""}>
                <b>{p.place}</b>{head(p)}
                <span className="al-end-name">{nm(p.id)}<small>{count(p.houses.length, t("hameau", "hamlet"), t("hameaux", "hamlets"))} · {count(p.cities.length, "village", "villages")}{p.feasts ? ` · ${count(p.feasts, t("fête", "feast"), t("fêtes", "feasts"))}` : ""} {badges(p)}</small></span>
                <b className="al-end-pts">{p.points} pts</b>
              </li>
            ))}
          </ol>
          {errBox}
          <RestartIn at={room.restartAt} serverNow={room.serverNow} />
          <div className="al-btns">
            <Link className="al-btn light" href="/alpage">{t("Tables", "Tables")}</Link>
            {room.solo && <button className="al-btn" disabled={busy} onClick={() => run({ action: "replay" })}>{t("Rejouer", "Play again")}</button>}
          </div>
        </main>
        {modals}
      </div>
    );
  }

  const gain = room.gains[me.id];
  const last = room.log[room.log.length - 1]?.[lang === "fr" ? 0 : 1];
  const status =
    rolling ? (myTurn && room.rolled ? t("Les dés roulent…", "The dice are rolling…") : t("🎲 Les dés roulent…", "🎲 The dice are rolling…")) :
    owe ? t(`Le loup ! Rends ${owe} ressources.`, `The wolf! Give back ${owe} resources.`)
    : room.phase === "discard" ? t("On attend ceux qui rendent des ressources…", "Waiting for players to give back resources…")
    : !myTurn ? last
    : room.phase === "setupHouse" ? t("Pose un hameau. Les numéros sont cachés !", "Place a hamlet. The numbers are hidden!")
    : room.phase === "setupRoad" ? t("Pose un chemin à côté.", "Place a path next to it.")
    : room.phase === "roll" ? t("Lance les dés !", "Roll the dice!")
    : room.phase === "wolf" ? t("Choisis où envoyer le loup.", "Choose where to send the wolf.")
    : room.phase === "steal" ? t("À qui voles-tu une ressource ?", "Who do you steal from?")
    : room.freeRoads ? t(`Encore ${room.freeRoads} chemin${room.freeRoads > 1 ? "s" : ""} gratuit${room.freeRoads > 1 ? "s" : ""}.`, `${room.freeRoads} free path${room.freeRoads > 1 ? "s" : ""} left.`)
    : mode ? t("Touche un emplacement clair.", "Tap a highlighted spot.")
    : gain ? <>{t("Tu reçois", "You get")} <ResList set={gain} /></> : t("Échange, construis, puis termine ton tour.", "Trade, build, then end your turn.");

  const confirm = () => {
    if (sel === null || !mode) return;
    run({ action: mode, at: sel });
  };
  const can = (b: Build) => has(me.res, COST[b]) && (b === "road" ? !!s?.roads.length : b === "house" ? !!s?.houses.length : b === "city" ? !!s?.cities.length : room.deck > 0);
  const offer = room.offer;
  const answered = !!offer && (offer.yes.includes(me.id) || offer.no.includes(me.id));

  return (
    <div className="al-app" ref={appRef}>
      {header}
      <section className="al-players" style={{ gridTemplateColumns: `repeat(${order.length}, minmax(0, 1fr))` }} aria-label={t("Joueurs", "Players")}>
        {order.map((p) => (
          <button type="button" key={p.id} data-p={p.id} onClick={() => { setWho(p.id); setPanel("player"); }} aria-label={t(`Voir ${nm(p.id)}`, `See ${nm(p.id)}`)} className={`al-player ${room.current === p.id ? "turn" : ""} ${p.away ? "away" : ""}`}>
            {head(p)}
            <span className="al-name">{nm(p.id)}{p.away && " 💤"}</span>
            <b className="al-pts" title="Points">{p.id === me.id ? me.points : p.points}<small>/{room.target}</small></b>
            <span className="al-mini"><span title={t("Ressources en main", "Resources in hand")}>🎒{Math.max(0, p.cards - roll.pending(p.id))}</span> <span title={t("Cartes Alpage", "Alpine cards")}>🎴{p.alpage}</span> {badges(p)}</span>
          </button>
        ))}
      </section>

      <div className={`al-map ${zoom.zoomed ? "zoomed" : ""}`} {...zoom.map}>
        <div className="al-zoom" ref={zoom.layer}><AlpageBoard room={room} lit={rolling || !room.dice || !(room.rolled || roll.stage) ? 0 : room.dice[0] + room.dice[1]} mode={mode} spots={spots} picked={sel} onPick={(n) => setPicked(n === sel ? null : n)} /></div>
        <div className="al-zoom-btns">
          <button type="button" onClick={() => zoom.by(1.5)} aria-label={t("Agrandir la carte", "Zoom in")}>+</button>
          <button type="button" onClick={() => zoom.by(1 / 1.5)} disabled={!zoom.zoomed} aria-label={t("Réduire la carte", "Zoom out")}>−</button>
          {zoom.zoomed && <button type="button" onClick={zoom.reset} aria-label={t("Voir toute la carte", "See the whole map")}>⤢</button>}
        </div>
        {room.dice && (roll.stage === "roll" || roll.stage === "show") && <DiceRoll key={room.rolls} dice={room.dice} done={roll.stage === "show"} />}
        {room.dice && !roll.stage && room.rolled && <span className="al-dice" role="img" aria-label={`${t("Dés", "Dice")} : ${room.dice[0] + room.dice[1]}`}><Die n={room.dice[0]} /><Die n={room.dice[1]} /></span>}
      </div>

      <footer className="al-foot">
        {errBox}
        <p className={`al-status ${myTurn || owe ? "mine" : ""}`} role="status"><span>{status}</span>{(myTurn || !!owe) && turnLeft !== null && !room.solo && <b className={turnLeft <= 20 ? "low" : ""}>{mmss(turnLeft)}</b>}</p>

        {offer && !myTurn && (
          <div className="al-offer">
            <span>{short(cur)} {t("donne", "gives")} <ResList set={offer.give} /> {t("contre", "for")} <ResList set={offer.get} /></span>
            {answered ? <small>{offer.yes.includes(me.id) ? t("Tu as accepté : à l'autre de choisir.", "You accepted: they choose now.") : t("Tu as refusé.", "You declined.")}</small> : (
              <div className="al-btns">
                <button className="al-btn" disabled={busy || !has(me.res, offer.get)} onClick={() => run({ action: "answer", ok: true })}>{has(me.res, offer.get) ? t("Accepter", "Accept") : t("Il te manque des ressources", "You don't have them")}</button>
                <button className="al-btn light" disabled={busy} onClick={() => run({ action: "answer", ok: false })}>{t("Refuser", "Decline")}</button>
              </div>
            )}
          </div>
        )}
        {offer && myTurn && (
          <div className="al-offer">
            <span>{t("Ton offre :", "Your offer:")} <ResList set={offer.give} /> {t("contre", "for")} <ResList set={offer.get} /></span>
            <div className="al-btns">
              {offer.yes.map((id) => <button key={id} className="al-btn" disabled={busy} onClick={() => run({ action: "close", with: id })}>{t("Échanger avec", "Trade with")} {nm(id)}</button>)}
              <button className="al-btn light" disabled={busy} onClick={() => run({ action: "close" })}>{offer.no.length === room.players.length - 1 ? t("Tout le monde refuse : fermer", "Everyone declined: close") : t("Annuler", "Cancel")}</button>
            </div>
          </div>
        )}

        <div className="al-hand">
          {RES.map((r, i) => { const n = Math.max(0, me.res[i] - roll.pending(me.id, i)); return <span key={r.key} data-r={i} className={n ? "" : "none"} aria-label={`${n} ${r[lang]}`}><ResIcon i={i} size={34} /><b>{n}</b><small>{r[lang]}</small></span>; })}
          <button className={me.cards.some((c) => c.ready) ? "ready" : ""} onClick={() => setPanel("cards")} aria-label={t("Mes cartes Alpage", "My Alpine cards")}><i aria-hidden="true">🎴</i><b>{me.cards.length}</b><small>{t("cartes", "cards")}</small></button>
        </div>

        {!!owe && (
          <>
            <Stepper value={give} set={setGive} max={me.res} />
            <div className="al-btns"><button className="al-btn" disabled={busy || sum(give) !== owe} onClick={() => run({ action: "discard", give })}>{t(`Rendre (${sum(give)}/${owe})`, `Give back (${sum(give)}/${owe})`)}</button></div>
          </>
        )}
        {myTurn && room.phase === "roll" && (
          <div className="al-btns">
            {me.cards.some((c) => c.c === "dog" && c.ready) && <button className="al-btn light" disabled={busy} onClick={() => run({ action: "play", card: "dog" })}>🐕 {t("Jouer mon chien", "Play my dog")}</button>}
            <button className="al-btn" disabled={busy} onClick={() => run({ action: "roll" })}>🎲 {t("Lancer les dés", "Roll the dice")}</button>
          </div>
        )}
        {myTurn && rolling && <div className="al-btns"><button className="al-btn" disabled>🎲 {t("Les dés roulent…", "The dice are rolling…")}</button></div>}
        {myTurn && !rolling && room.phase === "steal" && (
          <div className="al-btns">{s?.victims.map((id) => <button key={id} className="al-btn" disabled={busy} onClick={() => run({ action: "steal", from: id })}>{nm(id)} 🎒{room.players.find((p) => p.id === id)?.cards}</button>)}</div>
        )}
        {mode && (
          <div className="al-btns">
            {build && !room.freeRoads && <button className="al-btn light" onClick={() => { setBuild(null); setPicked(null); }}>{t("Annuler", "Cancel")}</button>}
            <button className="al-btn" disabled={busy || sel === null} onClick={confirm}>{sel === null ? t("Choisis sur le plateau", "Pick on the board") : mode === "wolf" ? t("Envoyer le loup ici", "Send the wolf here") : t("Construire ici", "Build here")}</button>
          </div>
        )}
        {myTurn && room.phase === "main" && !rolling && !mode && !offer && (
          <>
            <div className="al-build">
              {(["road", "house", "city", "card"] as Build[]).map((b) => (
                <button key={b} disabled={busy || !can(b)} onClick={() => (b === "card" ? run({ action: "card" }) : setBuild(b))}><b>{BUILD_NAME[b][lang]}</b><ResList set={COST[b]} size={15} /></button>
              ))}
            </div>
            <div className="al-btns">
              <button className="al-btn light" disabled={busy || !sum(me.res)} onClick={() => setPanel("trade")}>⚖️ {t("Échanger", "Trade")}</button>
              <button className="al-btn" disabled={busy} onClick={() => run({ action: "endTurn" })}>{t("Finir mon tour", "End my turn")}</button>
            </div>
          </>
        )}
      </footer>
      {roll.cards}
      {panel === "player" && who && <PlayerCard room={room} id={who} name={nm(who)} onClose={() => setPanel(null)} />}
      {panel === "trade" && <Trade room={room} busy={busy} err={err} run={run} onClose={() => setPanel(null)} />}
      {panel === "cards" && <Cards room={room} busy={busy} err={err} run={run} onClose={() => setPanel(null)} />}
      {modals}
    </div>
  );
}

/** Fiche d'un joueur : tout ce qui est public (le détail de sa main reste secret, comme dans le vrai jeu). */
function PlayerCard({ room, id, name, onClose }: { room: RoomView; id: string; name: string; onClose: () => void }) {
  const { t } = useLang();
  const p = room.players.find((x) => x.id === id);
  if (!p) return null;
  const mine = room.me?.id === id;
  const rows: [string, string][] = [
    ["🏠 " + t("Hameaux", "Hamlets"), `${p.houses.length} / ${LIMIT.house}`],
    ["🏘️ " + t("Villages", "Villages"), `${p.cities.length} / ${LIMIT.city}`],
    ["🥾 " + t("Chemins posés", "Paths laid"), `${p.roads.length} / ${LIMIT.road}`],
    ["🥾 " + t("Plus long sentier", "Longest trail"), `${p.trail}${room.longest === id ? " · +2 pts" : ""}`],
    ["🐕 " + t("Chiens de berger joués", "Sheepdogs played"), `${p.dogs}${room.pack === id ? " · +2 pts" : ""}`],
  ];
  return (
    <Modal title={name} onClose={onClose}>
      <div className="al-modal">
        <div className="al-facts">
          <div><b>{mine ? room.me!.points : p.points}<small>/{room.target}</small></b>{t("points", "points")}</div>
          <div><b>{p.cards}</b>{p.cards > 1 ? t("ressources", "resources") : t("ressource", "resource")}</div>
          <div><b>{p.alpage}</b>{p.alpage > 1 ? t("cartes Alpage", "Alpine cards") : t("carte Alpage", "Alpine card")}</div>
        </div>
        {mine && p.cards > 0 && <p style={{ textAlign: "center" }}><ResList set={room.me!.res} size={26} /></p>}
        {p.cards > 7 && <p>🐺 {t("Plus de 7 ressources : la moitié sera perdue si un 7 sort.", "More than 7 resources: half will be lost if a 7 is rolled.")}</p>}
        <table className="tally"><tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td className="num"><b>{v}</b></td></tr>)}</tbody></table>
        {!mine && <p className="small muted">{t("Tu vois combien il en a, mais pas lesquelles : sa main est secrète.", "You can see how many they have, but not which: their hand is secret.")}</p>}
      </div>
    </Modal>
  );
}

type Run = (body: Record<string, unknown>, keep?: boolean) => Promise<void>;
type PanelProps = { room: RoomView; busy: boolean; err: string | null; run: Run; onClose: () => void };

function Pick({ value, set, off, rate }: { value: number | null; set: (i: number) => void; off?: (i: number) => boolean; rate?: number[] }) {
  const { lang } = useLang();
  return <div className="al-pick">{RES.map((r, i) => <button key={r.key} type="button" aria-pressed={value === i} className={value === i ? "on" : ""} disabled={off?.(i)} onClick={() => set(i)}><ResIcon i={i} size={34} /><small>{rate ? `${rate[i]} ${r[lang]}` : r[lang]}</small></button>)}</div>;
}

function Trade({ room, busy, err, run, onClose }: PanelProps) {
  const { t } = useLang();
  const me = room.me!;
  const [tab, setTab] = useState<"players" | "bank">("players");
  const [give, setGive] = useState(zero());
  const [get, setGet] = useState(zero());
  const [a, setA] = useState<number | null>(null);
  const [b, setB] = useState<number | null>(null);
  const clash = give.some((n, i) => n && get[i]);
  return (
    <Modal title={`⚖️ ${t("Échanger", "Trade")}`} onClose={onClose}>
      <div className="al-modal">
        <div className="al-tabs" role="tablist">
          <button role="tab" aria-selected={tab === "players"} onClick={() => setTab("players")}>{t("Avec les joueurs", "With players")}</button>
          <button role="tab" aria-selected={tab === "bank"} onClick={() => setTab("bank")}>{t("Avec la réserve", "With the bank")}</button>
        </div>
        {tab === "players" ? (
          <>
            <b>{t("Je donne", "I give")}</b><Stepper value={give} set={setGive} max={me.res} />
            <b>{t("Je veux", "I want")}</b><Stepper value={get} set={setGet} />
            {clash && <p>{t("Tu ne peux pas donner et demander la même ressource.", "You can't give and ask for the same resource.")}</p>}
            <button className="al-btn" disabled={busy || !sum(give) || !sum(get) || clash} onClick={() => run({ action: "offer", give, get })}>{t("Proposer à tous", "Offer to everyone")}</button>
          </>
        ) : (
          <>
            <b>{t("Je donne", "I give")}</b><Pick value={a} set={setA} rate={me.rates} off={(i) => me.res[i] < me.rates[i]} />
            <b>{t("Je veux", "I want")}</b><Pick value={b} set={setB} off={(i) => i === a || !room.bank[i]} />
            {me.res.every((n, i) => n < me.rates[i]) && <p>{t("Tu n'as pas encore assez de ressources pareilles : le nombre qu'il faut est écrit sous chacune.", "You don't have enough identical resources yet: the number needed is shown under each one.")}</p>}
            <button className="al-btn" disabled={busy || a === null || b === null || a === b || me.res[a] < me.rates[a]} onClick={() => run({ action: "bank", give: a, get: b })}>{a === null ? t("Échanger", "Trade") : t(`Échanger ${me.rates[a]} contre 1`, `Trade ${me.rates[a]} for 1`)}</button>
          </>
        )}
        {err && <div className="error">{err}</div>}
      </div>
    </Modal>
  );
}

function Cards({ room, busy, err, run, onClose }: PanelProps) {
  const { t, lang } = useLang();
  const [use, setUse] = useState<Card | null>(null);
  const [one, setOne] = useState<number | null>(null);
  const [two, setTwo] = useState<number | null>(null);
  const cards = room.me!.cards;
  const kinds = [...new Set(cards.map((c) => c.c))];
  const need = use === "harvest" || use === "fair";
  return (
    <Modal title={`🎴 ${t("Mes cartes Alpage", "My Alpine cards")}`} onClose={onClose}>
      <div className="al-modal">
        {!cards.length && <p>{t("Tu n'as pas encore de carte. Achète-en une pendant ton tour.", "You have no cards yet. Buy one during your turn.")}</p>}
        {need ? (
          <>
            <b>{CARD_INFO[use][lang][0]}</b>
            <Pick value={one} set={setOne} />
            {use === "harvest" && <Pick value={two} set={setTwo} />}
            <button className="al-btn" disabled={busy || one === null || (use === "harvest" && two === null)} onClick={() => run({ action: "play", card: use, pick: use === "harvest" ? [one, two] : [one] })}>{t("Jouer la carte", "Play the card")}</button>
            <button className="al-btn light" onClick={() => setUse(null)}>{t("Retour", "Back")}</button>
          </>
        ) : kinds.map((c) => {
          const n = cards.filter((x) => x.c === c).length, ready = cards.some((x) => x.c === c && x.ready);
          return (
            <div key={c} className="al-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/alpage/carte-${c}.webp`} alt="" width={64} height={64} />
              <div><b>{CARD_INFO[c][lang][0]}{n > 1 && ` × ${n}`}</b><p>{CARD_INFO[c][lang][1]}</p></div>
              {c !== "feast" && <button className="al-btn" disabled={busy || !ready} onClick={() => (c === "harvest" || c === "fair" ? setUse(c) : run({ action: "play", card: c }))}>{t("Jouer", "Play")}</button>}
            </div>
          );
        })}
        {cards.some((c) => c.c !== "feast" && !c.ready) && !need && <p>{t("Une carte se joue pendant ton tour, une seule par tour, et pas le tour où tu l'achètes.", "Play cards during your turn, one per turn, and not the turn you buy them.")}</p>}
        {err && <div className="error">{err}</div>}
      </div>
    </Modal>
  );
}
