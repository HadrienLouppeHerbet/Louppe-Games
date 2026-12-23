"use client";
/**
 * Écran de classe des échecs : panneau d'un joueur, à côté de l'échiquier (blancs à gauche, noirs à droite).
 * Nom, niveau, à qui le tour, score en direct (valeur des pièces encore sur l'échiquier), pièces qu'il a prises
 * à l'adversaire et ses derniers coups ; en fin de partie, le résultat et l'évolution du niveau.
 */
import type { PieceSymbol } from "chess.js";
import type { RoomView } from "@/lib/chess/logic";
import { VALUES } from "@/lib/chess/material";
import Piece from "./Piece";
import { withoutSurname as short } from "@/lib/firstName";
import { fmt, type Time } from "./useClock";
import { TimeLeft } from "./Board";

/** coups montrés dans le panneau (les plus récents) */
const LAST_MOVES = 8;
const PIECE = /^[KQRBN]/;

type Props = {
  room: RoomView;
  /** 0 : blancs, 1 : noirs */
  i: 0 | 1;
  m: { w: number; b: number; lostW: PieceSymbol[]; lostB: PieceSymbol[] };
  turn: boolean;
  check: boolean;
  rating?: number | null;
  /** temps de réflexion (lib/chess/clock.ts) */
  time?: Time | null;
};

export default function ScreenSide({ room, i, m, turn, check, rating, time }: Props) {
  const p = room.players[i];
  const color = i ? "b" : "w";
  const mine = i ? m.b : m.w;
  const lead = mine - (i ? m.w : m.b);
  // pièces qu'il a prises : celles que l'adversaire a perdues
  const taken = i ? m.lostW : m.lostB;
  const takenPts = taken.reduce((s, k) => s + VALUES[k], 0);
  const e = p && room.elo?.[p.id];
  const end = room.phase === "end";
  const result = !end ? null : !room.winner ? "Partie nulle" : room.winner === p?.id ? "🏆 Victoire" : "Défaite";
  const moves = room.moves.map((san, k) => ({ san, k })).filter(({ k }) => k % 2 === i).slice(-LAST_MOVES);
  const last = room.moves.length - 1;

  return (
    <aside className={`ch-side ${i ? "black" : "white"} ${turn ? "turn" : ""} ${end && room.winner === p?.id ? "won" : ""}`} aria-label={`${i ? "Noirs" : "Blancs"} : ${p ? short(p.name) : "en attente"}`}>
      <div className="ch-side-head">
        <i data-black={i === 1} />
        <span>{i ? "Noirs" : "Blancs"}</span>
        {turn && <em>{check ? "Échec ! À lui" : "À lui de jouer"}</em>}
      </div>
      <b className="ch-side-name">{p?.bot ? "🤖 " : ""}{p ? short(p.name) : "En attente…"}</b>
      {e ? (
        <div className="ch-side-level">
          cote {e.before} → <b>{e.after}</b> ({e.after >= e.before ? "+" : "−"}{Math.abs(e.after - e.before)})
        </div>
      ) : typeof rating === "number" ? (
        <div className="ch-side-level">cote {rating}</div>
      ) : null}
      {result && <div className={`ch-side-result ${room.winner === p?.id ? "win" : ""}`}>{result}</div>}

      {room.left && <TimeLeft ms={room.left[i]} run={room.phase === "play" && turn} />}
      {time && (
        <div className="ch-side-block">
          <small>Temps de réflexion</small>
          <div className="ch-side-time">
            <b>{fmt(time.total)}</b>
            {room.phase === "play" && <em className={time.on ? "on" : "off"}>{time.on ? "sur la page" : "pas sur la page"}</em>}
          </div>
          <span className="ch-side-split">sur la page {fmt(time.here)} · ailleurs {fmt(time.away)}</span>
        </div>
      )}

      <div className="ch-side-block">
        <small>Score</small>
        <div className="ch-side-score">
          <b>{mine}</b>
          {lead > 0 && <em>+{lead}</em>}
        </div>
      </div>

      <div className="ch-side-block">
        <small>
          Pièces prises {taken.length > 0 && <>· {taken.length} ({takenPts} pt{takenPts > 1 ? "s" : ""})</>}
        </small>
        <div className="ch-side-taken">
          {taken.length ? taken.map((k, n) => <Piece key={n} type={k} color={i ? "w" : "b"} />) : <span className="ch-side-none">aucune</span>}
        </div>
      </div>

      <div className="ch-side-block ch-side-moves">
        <small>Ses coups{moves.length ? ` · ${Math.ceil((room.moves.length - i) / 2)}` : ""}</small>
        {moves.length ? (
          <ol>
            {moves.map(({ san, k }) => (
              <li key={k} className={k === last ? "last" : ""}>
                <span className="n">{Math.floor(k / 2) + 1}.</span>
                <Piece type={(PIECE.test(san) ? san[0].toLowerCase() : san.startsWith("O-O") ? "k" : "p") as PieceSymbol} color={color} />
                {PIECE.test(san) ? san.slice(1) : san}
              </li>
            ))}
          </ol>
        ) : (
          <span className="ch-side-none">pas encore joué</span>
        )}
      </div>
    </aside>
  );
}
