"use client";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import { Chess, SQUARES, type Square, type Move } from "chess.js";
import type { RoomView } from "@/lib/chess/logic";
import { victoryImage } from "@/lib/chess/victory";
import Piece, { names } from "./Piece";
import Fireworks from "./Fireworks";
import Material from "./Material";
import ScreenSide from "./ScreenSide";
import { material } from "@/lib/chess/material";
import { withoutSurname as short } from "@/lib/firstName";
import { SoundButton } from "@/components/Sound";
import { fmt, useClock, type Time } from "./useClock";
import { KINDS, type Kind } from "@/lib/chess/review";
import { useLang } from "@/lib/i18n";
import "./board.css";

type Act = (b: Record<string, unknown>) => Promise<void>;
/**
 * `screen` : écran de classe, l'échiquier en grand à projeter (vue spectateur) ; les infos des joueurs (niveau, score,
 * pièces prises, coups joués) sont sur les côtés, blancs à gauche et noirs à droite (ScreenSide).
 * `replay` : partie revue coup par coup (ReplayPlayer) ; la pièce glisse (« glide ») ou non quand on recule (« still »).
 * `onReview` : ouvre le bilan de la partie une fois finie ; `mark` : dans le bilan, nom du dernier coup et flèche du meilleur.
 */
export type Mark = {kind: Kind; square: string; best: {from: string; to: string} | null};
export default function Board({room, act, screen, replay, onReview, mark}: {room: RoomView; act?: Act; screen?: boolean; replay?: "glide" | "still"; onReview?: () => void; mark?: Mark | null}) {
  const {t: tr} = useLang();
  const canReview = !!onReview && room.phase === "end" && room.moves.length > 1;
  const pos = useMemo(() => new Chess(room.fen), [room.fen]);
  const [picked, pick] = useState<Square | null>(null);
  const [promo, promote] = useState<Move[]>([]);
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  // coup en cours d'envoi : la pièce glisse déjà vers sa case
  const [going, go] = useState<{from: Square; to: Square; rook?: [Square, Square]} | null>(null);
  const [glided, setGlided] = useState(-1); // ce coup-là a déjà glissé : pas de 2e animation
  const flip = !!room.me && room.players[1]?.id === room.me.id;
  const order = flip ? [...SQUARES].reverse() : SQUARES;
  const active = room.players[pos.turn() === "w" ? 0 : 1];
  const mine = !!act && room.phase === "play" && !!room.me && room.me.id === active?.id;
  const options = useMemo(() => picked && mine ? pos.moves({square:picked,verbose:true}) : [], [picked,mine,pos]);
  // roques possibles pour le roi choisi : point sur la case d'arrivée du roi (comme ses autres coups) et rond sur la tour ;
  // toucher l'une ou l'autre fait le roque
  const castles = options.filter(m => m.flags.includes("k") || m.flags.includes("q"));
  const rookOf = (m: {from: string; flags: string}): [Square, Square] => {
    const row = m.from[1], king = m.flags.includes("k");
    return [(king ? "h" : "a") + row, (king ? "f" : "d") + row] as [Square, Square];
  };
  const checked = pos.inCheck();
  const score = useMemo(() => material(room.fen), [room.fen]);
  const winner = room.players.find(p => p.id === room.winner);
  const drawBy = room.players.find(p => p.id === room.drawOffer);
  const opponent = room.players.find(p => p.id !== room.me?.id);
  // temps de réflexion de chaque joueur, sur la page ou ailleurs (lib/chess/clock.ts)
  const timeOf = useClock(room, active?.id);
  const thinking = room.botIn !== null && room.phase === "play";
  // fin de partie gagnée : écran de victoire et feu d'artifice 2 s après « Échec et mat »
  const trophy = room.phase === "end" && !replay ? victoryImage(room.players, room.winner) : null;
  const [party, setParty] = useState(false);
  useEffect(() => {
    if (!trophy) return setParty(false);
    const t = setTimeout(() => setParty(true), 2000);
    return () => clearTimeout(t);
  }, [trophy]);
  // contre le robot : redemander la salle quand son temps de réflexion est passé
  useEffect(() => {
    if (room.botIn === null || !act) return;
    const t = setTimeout(() => { act({action:"robot"}).catch(() => {}); }, room.botIn + 150);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.botIn, room.moves.length]);
  // niveau aux échecs des joueurs (parties à deux)
  const [ratings, setRatings] = useState<Record<string, number | null>>({});
  useEffect(() => {
    if (room.solo || room.id === "local" || replay) return;
    api<{ratings: Record<string, number | null>}>("/api/chess/rating?room=" + room.id).then(d => setRatings(d.ratings)).catch(() => {});
  }, [room.id, room.solo, replay, room.players.map(p => p.id).join(), room.phase]);
  // dernier coup : la pièce glisse de sa case de départ à sa case d'arrivée
  const [from, to] = room.last;
  const at = (s?: string) => order.indexOf(s as Square);
  const slide = from && to && replay !== "still" && glided !== room.moves.length ? { dx: at(from) % 8 - at(to) % 8, dy: Math.floor(at(from) / 8) - Math.floor(at(to) / 8) } : null;
  const moved = to ? pos.get(to as Square) : undefined;
  const mover = room.moves.length ? room.players[(room.moves.length - 1) % 2] : undefined;
  const san = room.moves[room.moves.length - 1] ?? "";
  const castled = san.startsWith("O-O-O") ? "Grand roque" : san.startsWith("O-O") ? "Petit roque" : "";
  // au roque, la tour glisse aussi
  const lastRook = castled && from ? rookOf({from, flags: castled === "Petit roque" ? "k" : "q"}) : null;
  const rookSlide = lastRook && slide ? { dx: at(lastRook[0]) % 8 - at(lastRook[1]) % 8, dy: 0 } : null;
  const lastText = moved && mover ? `${mover.bot ? "Le robot" : short(mover.name)} : ${castled || `${names[moved.type]} ${from} → ${to}`}` : "";
  async function send(body: Record<string,unknown>) {
    if (!act || busy) return;
    wait(true); report(""); pick(null); promote([]);
    try { await act(body); }
    catch (e) { report((e as Error).message); }
    finally { wait(false); go(null); }
  }
  function move(m: Move) {
    go({from:m.from, to:m.to, rook: m.flags.includes("k") || m.flags.includes("q") ? rookOf(m) : undefined}); setGlided(room.moves.length + 1);
    return send({action:"move", from:m.from, to:m.to, promotion:m.promotion, ply:room.moves.length});
  }
  function tap(s: Square) {
    if (!mine || busy || promo.length) return;
    // roi choisi puis sa tour touchée : roque de ce côté
    const castle = castles.find(m => rookOf(m)[0] === s);
    const legal = castle ? [castle] : options.filter(m => m.to === s);
    if (legal.length > 1) promote(legal);
    else if (legal.length) void move(legal[0]);
    else pick(s !== picked && pos.get(s)?.color === pos.turn() ? s : null);
  }
  function player(i: number) {
    const p = room.players[i];
    const e = p && room.elo?.[p.id];
    const level = p && ratings[p.id];
    return <div className="ch-player">
      <span><i data-black={i===1}/> {p && short(p.name)}{!e && typeof level === "number" && <small> · cote {level}</small>}</span>
      <small>{e ? `cote ${e.before} → ${e.after} (${e.after >= e.before ? "+" : "−"}${Math.abs(e.after - e.before)})` : <>{i ? "Noirs" : "Blancs"} {room.phase==="play" && p===active ? " •" : ""}</>}</small>
      {p && room.left && <TimeLeft ms={room.left[i]} run={room.phase === "play" && p === active}/>}
      {p && <TimeLine t={timeOf(p.id)} live={room.phase === "play"}/>}
    </div>;
  }
  const table = <section className={"ch-table" + (screen ? " ch-screen" : "")}>
    {room.me && act && !screen && !replay && <SoundButton className="ch-sound" />}
    <div className="ch-status" role="status">{room.phase === "end" ? (winner ? short(winner.name) + " gagne · " : "Partie nulle · ") + room.reason :
      busy ? "Coup en cours…" : (checked ? "Échec ! " : "") + (mine ? "À toi de jouer" : thinking ? "Le robot réfléchit…" : "Au tour de " + short(active?.name ?? ""))}</div>
    {/* score en direct : valeur des pièces de chaque camp (sur l'écran de classe, les pièces prises sont dans les panneaux) */}
    {room.phase !== "lobby" && <Material room={room} compact={screen}/>}
    {/* match nul proposé : l'adversaire répond, celui qui l'a proposé peut le retirer, l'écran de classe l'affiche */}
    {drawBy && <div className="ch-draw" role="status">
      {room.me?.id === drawBy.id ? <>Tu as proposé le match nul · en attente de {short(opponent?.name ?? "")}</>
        : <><b>🤝 {short(drawBy.name)} propose le match nul</b>{!room.me && " · en attente de la réponse"}</>}
      {act && room.me && <span>
        {room.me.id === drawBy.id ? <button className="btn small ghost" disabled={busy} onClick={()=>send({action:"drawRefuse"})}>Retirer</button>
          : <><button className="btn small" disabled={busy} onClick={()=>send({action:"drawAccept"})}>Accepter</button>
            <button className="btn small ghost" disabled={busy} onClick={()=>send({action:"drawRefuse"})}>Refuser</button></>}
      </span>}
    </div>}
    {!screen && player(flip ? 0 : 1)}
    {/* écran de classe : l'échiquier prend toute la place qui reste (components/chess/board.css, .ch-fit) */}
    <Fit on={!!screen}>
    <div className="ch-board" aria-label="Échiquier">
      {order.map((s,i) => {
        const p = pos.get(s);
        const legal = options.find(m=>m.to===s);
        const rookCastle = castles.some(m => rookOf(m)[0] === s);
        const dest = going && p ? going.from === s ? going.to : going.rook?.[0] === s ? going.rook[1] : null : null;
        const glide = dest ? { dx: at(dest) % 8 - i % 8, dy: Math.floor(at(dest) / 8) - Math.floor(i / 8) } : null;
        const label = p ? names[p.type] + (p.color==="w" ? " · blancs" : " · noirs") : "vide";
        return <button type="button" key={s} onClick={()=>tap(s)}
          aria-label={s+" · "+label+(legal ? legal.captured ? " · prise possible" : " · déplacement possible" : rookCastle ? " · roque possible" : "")}
          aria-pressed={picked===s} disabled={!mine || busy || !!promo.length}
          className={["ch-square",(Math.floor(i/8)+i)%2 ? "wood" : "",s===from ? "last-from" : "",s===to ? "last-to" : "", picked===s ? "chosen" : "",
            checked && p?.type==="k" && p.color===pos.turn() ? "check" : "",legal ? legal.captured ? "capture" : "target" : "", rookCastle ? "castle" : "", glide ? "going" : "", going?.to===s ? "taken" : ""].join(" ")}>
          {p && (glide ? <span className="ch-go" style={{"--dx":glide.dx,"--dy":glide.dy} as React.CSSProperties}><Piece type={p.type} color={p.color}/></span>
            : s===lastRook?.[1] && rookSlide ? <span key={"r"+room.moves.length} className="ch-move" style={{"--dx":rookSlide.dx,"--dy":rookSlide.dy} as React.CSSProperties}><Piece type={p.type} color={p.color}/></span>
            : s===to && slide ? <span key={room.moves.length} className="ch-move" style={{"--dx":slide.dx,"--dy":slide.dy} as React.CSSProperties}><Piece type={p.type} color={p.color}/></span>
            : <Piece type={p.type} color={p.color}/>)}
          {mark?.square===s && <em className={"ch-mark k-"+mark.kind} aria-hidden="true">{KINDS[mark.kind].sign}</em>}
          {i%8===0 && <small>{s[1]}</small>}{i>=56 && <small className="file">{s[0]}</small>}
        </button>;
      })}
      {mark?.best && <Arrow from={at(mark.best.from)} to={at(mark.best.to)}/>}
      {!!promo.length && <div role="dialog" aria-label="Promotion" className="ch-promo">
        <b>Choisis ta nouvelle pièce</b>
        {promo.map(m=><button type="button" key={m.promotion} aria-label={names[m.promotion!]} onClick={()=>move(m)}><Piece type={m.promotion!} color={pos.turn()}/></button>)}
        <button type="button" onClick={()=>promote([])}>Annuler</button>
      </div>}
    </div>
    </Fit>
    {!screen && player(flip ? 1 : 0)}
    {party && trophy && <div className="ch-win" role="dialog" aria-label="Victoire" onClick={()=>setParty(false)}>
      <figure>
        <picture>
          {trophy.includes("scuba") && <source media="(prefers-reduced-motion: reduce)" srcSet={trophy.replace(".webp", "-fixe.webp")}/>}
          <img src={trophy} alt={short(winner?.name ?? "") + " gagne"}/>
        </picture>
        <figcaption>{short(winner?.name ?? "")} gagne · {room.reason}</figcaption>
        <div className="ch-win-btns">
          {canReview && <button type="button" className="btn" onClick={onReview}>📊 {tr("Bilan de la partie","Game review")}</button>}
          <button type="button" className={"btn" + (canReview ? " secondary" : "")} onClick={()=>setParty(false)}>{tr("Voir l'échiquier","See the board")}</button>
        </div>
      </figure>
      <Fireworks/>
    </div>}
    {error && <div className="error">{error}</div>}
    <div className="ch-tip">{picked ? names[pos.get(picked)!.type] + " · " + (options.length ? castles.length ? "Choisis une case marquée, ou touche ta tour pour roquer" : "Choisis une case marquée" : "Aucun déplacement possible") :
      lastText ? "Dernier coup · " + lastText : room.phase==="play" && mine ? "Touche une pièce pour voir ses déplacements." : ""}</div>
    {!screen && !replay && <div className="row">
      {room.moves.length>0 && <details><summary>Coups ({room.moves.length})</summary>
        <p>{room.moves.map((m,i)=>(i%2===0 ? (1+i/2)+". " : "")+m).join(" ")}</p></details>}
      {room.me && act && room.phase === "play" && !room.solo && !drawBy && <button className="btn small ghost" disabled={busy} onClick={()=>{if(confirm("Proposer le match nul à ton adversaire ?")) void send({action:"drawOffer"});}}>Match nul</button>}
      {room.me && act && room.phase === "play" && <button className="btn small ghost" disabled={busy} onClick={()=>{if(confirm("Abandonner la partie et donner la victoire à ton adversaire ?")) void send({action:"resign"});}}>Abandonner</button>}
      {canReview && <button type="button" className="btn" onClick={onReview}>📊 {tr("Bilan de la partie","Game review")}</button>}
      {room.me && act && room.phase==="end" && room.solo && <button className="btn secondary" disabled={busy} onClick={()=>send({action:"replay"})}>Rejouer</button>}
    </div>}
  </section>;
  if (!screen) return table;
  const side = (i: 0 | 1) => <ScreenSide room={room} i={i} m={score} rating={room.players[i] && ratings[room.players[i].id]} time={timeOf(room.players[i]?.id)}
    turn={room.phase === "play" && active === room.players[i]} check={checked}/>;
  return <div className="ch-stage">{side(0)}{table}{side(1)}</div>;
}

/** Flèche du meilleur coup (bilan), d'une case à l'autre : numéros de case à l'écran, de 0 à 63. */
function Arrow({from, to}: {from: number; to: number}) {
  const x1 = from % 8 + .5, y1 = Math.floor(from / 8) + .5, x2 = to % 8 + .5, y2 = Math.floor(to / 8) + .5;
  const l = Math.hypot(x2 - x1, y2 - y1), a = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
  return <svg className="ch-arrow" viewBox="0 0 8 8" aria-hidden="true"><path transform={`translate(${x1} ${y1}) rotate(${a})`}
    d={`M.12 -.1H${l - .42}V-.28L${l - .04} 0L${l - .42} .28V.1H.12A.1 .1 0 0 1 .12 -.1Z`}/></svg>;
}

/** Temps d'un joueur sous son nom : total, part passée ailleurs que sur la page, et s'il est sur la page en ce moment. */
/** Partie avec un temps limité : ce qu'il lui reste (avance entre deux réponses du serveur). */
export function TimeLeft({ms, run}: {ms: number; run: boolean}) {
  const [got, setGot] = useState(() => Date.now());
  const [, tick] = useState(0);
  useEffect(() => setGot(Date.now()), [ms]);
  useEffect(() => { if (!run) return; const t = setInterval(() => tick(n => n + 1), 250); return () => clearInterval(t); }, [run]);
  const s = Math.ceil(Math.max(0, ms - (run ? Date.now() - got : 0)) / 1000);
  return <b className={"ch-left" + (run ? " run" : "") + (s <= 30 ? " low" : "")} title="Temps restant">⏳ {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</b>;
}

function TimeLine({t, live}: {t: Time | null; live: boolean}) {
  if (!t) return null;
  return <small className="ch-time" title="Temps de réflexion sur ses coups">
    ⏱ {fmt(t.total)}{t.away >= 1000 && <> · dont {fmt(t.away)} hors de la page</>}
    {live && <em className={t.on ? "on" : "off"}>{t.on ? "sur la page" : "pas sur la page"}</em>}
  </small>;
}

function Fit({on, children}: {on: boolean; children: React.ReactNode}) {
  return on ? <div className="ch-fit">{children}</div> : <>{children}</>;
}
