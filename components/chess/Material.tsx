"use client";
/**
 * Score en direct de la partie : chaque pièce sur l'échiquier vaut des points (pion 1, cavalier 3, fou 3, tour 5, dame 9 ;
 * le roi ne compte pas), 39 par camp au départ. Une pièce perdue fait baisser le score de son camp ;
 * une promotion le fait monter. La barre montre la part de chacun, et l'avance du camp qui mène.
 */
import { useMemo } from "react";
import type { RoomView } from "@/lib/chess/logic";
import { material } from "@/lib/chess/material";
import { withoutSurname } from "@/lib/firstName";
import Piece from "./Piece";

/** `compact` : sans la ligne des pièces perdues (écran de classe : elles sont dans les panneaux des joueurs). */
export default function Material({ room, compact }: { room: RoomView; compact?: boolean }) {
  const m = useMemo(() => material(room.fen), [room.fen]);
  const total = m.w + m.b || 1;
  const lead = m.w - m.b;
  const [white, black] = room.players;
  const first = (s?: string) => (s ? withoutSurname(s) : "");
  return (
    <div className="ch-score" aria-label={`Score : blancs ${m.w} points, noirs ${m.b} points`}>
      <div className="ch-score-row">
        <span className="ch-score-side">
          <i /> {first(white?.name) || "Blancs"} <b>{m.w}</b>
          {lead > 0 && <em>+{lead}</em>}
        </span>
        <span className="ch-score-side right">
          {lead < 0 && <em>+{-lead}</em>}
          <b>{m.b}</b> {first(black?.name) || "Noirs"} <i data-black />
        </span>
      </div>
      <div className="ch-score-bar" aria-hidden="true">
        <div style={{ width: `${(m.w / total) * 100}%` }} />
      </div>
      {/* pièces perdues par chaque camp */}
      {!compact && (m.lostW.length > 0 || m.lostB.length > 0) && (
        <div className="ch-score-row ch-lost" aria-hidden="true">
          <span>{m.lostW.map((k, i) => <Piece key={i} type={k} color="w" />)}</span>
          <span className="right">{m.lostB.map((k, i) => <Piece key={i} type={k} color="b" />)}</span>
        </div>
      )}
    </div>
  );
}
