"use client";
/**
 * Espace formateur, Rami (app/admin/rummy) : inspection d'une table en cours, pensée pour un écran de PC.
 * Le serveur n'envoie les mains qu'au formateur (viewFor(…, admin) dans lib/rummy/logic.ts).
 * Pour chaque joueur : sa main triée par famille, la meilleure façon de la combiner (bestArrangement) et ce qu'elle
 * coûterait si la manche s'arrêtait maintenant. L'ordre que l'élève a choisi sur son téléphone n'est pas connu du serveur.
 */
import { useMemo } from "react";
import { bestArrangement, card, isWild, penalty, rankLabel, SUITS, type RoomView } from "@/lib/rummy/logic";
import { nameOf } from "@/components/rummy/Cards";

const bySuit = (ids: number[]) =>
  [...ids].sort((a, b) => {
    const A = card(a), B = card(b);
    if (A.joker !== B.joker) return A.joker ? 1 : -1;
    return A.suit - B.suit || A.rank - B.rank;
  });

export function AdmCard({ id, wild }: { id: number; wild: number }) {
  const c = card(id);
  const w = isWild(id, wild);
  const title = c.joker ? "Joker" : `${rankLabel(c.rank)} de ${SUITS[c.suit].name}${w ? " (joker de la manche)" : ""}`;
  return (
    <span className={`adm-card ${c.joker ? "jk" : `s${c.suit}`} ${w ? "wild" : ""}`} title={title}>
      <b>{c.joker ? "★" : rankLabel(c.rank)}</b>
      <i>{c.joker ? "🃏" : SUITS[c.suit].symbol}</i>
    </span>
  );
}

type Player = RoomView["players"][number];

function Hand({ p, room }: { p: Player; room: RoomView }) {
  const hand = p.hand ?? [];
  const best = useMemo(() => bestArrangement(hand, room.wildRank), [hand.join(","), room.wildRank]); // eslint-disable-line react-hooks/exhaustive-deps
  const playing = room.current === p.id;
  const out = room.outPlayer === p.id;
  return (
    <div className={`adm-hand ${playing ? "playing" : ""}`}>
      <div className="adm-hand-head">
        <b>{playing ? "▶ " : ""}{p.name}</b>
        {p.bot && <span className="badge">robot</span>}
        {out && <span className="badge green">sorti</span>}
        {playing && <span className="badge gold">{room.phase === "draw" ? "doit piocher" : "doit défausser"}</span>}
        <span className="small muted adm-push">{hand.length} cartes · total {p.total} pts</span>
      </div>
      <div className="adm-row">
        {bySuit(hand).map((id, i) => <AdmCard key={`${id}-${i}`} id={id} wild={room.wildRank} />)}
      </div>
      <div className="adm-row adm-best">
        <span className="small muted">{best.melds.length ? "Meilleure combinaison :" : "Aucune combinaison possible :"}</span>
        {best.melds.map((m, i) => (
          <span key={i} className="adm-meld">{bySuit(m).map((id, j) => <AdmCard key={`${id}-${j}`} id={id} wild={room.wildRank} />)}</span>
        ))}
        {best.melds.length > 0 && best.leftover.length > 0 && (
          <span className="adm-left">{bySuit(best.leftover).map((id, j) => <AdmCard key={`${id}-${j}`} id={id} wild={room.wildRank} />)}</span>
        )}
        <b className={best.penalty === 0 ? "adm-zero" : "adm-pen"}>
          {best.penalty === 0 ? "peut sortir" : `reste ${best.penalty} pts (${best.leftover.map((id) => penalty(id, room.wildRank)).join(" + ")})`}
        </b>
      </div>
    </div>
  );
}

export default function AdminHands({ room }: { room: RoomView }) {
  const playing = room.phase === "draw" || room.phase === "discard";
  return (
    <div className="card stack adm-rummy">
      <div className="row between">
        <h3 style={{ margin: 0 }}>Mains des joueurs</h3>
        <div className="row small" style={{ gap: 14, alignItems: "center" }}>
          <span>Joker de la manche : <b>{rankLabel(room.wildRank)}</b></span>
          <span>Pioche : <b>{room.deckCount}</b></span>
          <span className="row" style={{ gap: 6, alignItems: "center" }}>Défausse : {room.discardTop !== null ? <AdmCard id={room.discardTop} wild={room.wildRank} /> : <i className="muted">vide</i>}</span>
        </div>
      </div>
      {room.outPlayer && playing && <div className="notice small">{nameOf(room, room.outPlayer)} est sorti : dernier tour pour les autres.</div>}
      {!playing && <p className="small muted" style={{ margin: 0 }}>Les mains s'affichent pendant les manches (pas en fin de manche ni en attente).</p>}
      {playing && room.order.map((id) => room.players.find((p) => p.id === id)).filter((p): p is Player => !!p).map((p) => <Hand key={p.id} p={p} room={room} />)}
      {room.log.length > 0 && (
        <details>
          <summary className="small muted">Derniers coups</summary>
          <ul className="small adm-log">{room.log.slice().reverse().map(([fr], i) => <li key={i}>{fr}</li>)}</ul>
        </details>
      )}
    </div>
  );
}
