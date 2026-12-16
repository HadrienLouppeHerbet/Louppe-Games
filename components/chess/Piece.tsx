"use client";
import type { Color, PieceSymbol } from "chess.js";
import { pieceSrc, type ChessSet } from "@/lib/chess/sets";
import { useChessSet } from "./chessSet";
import "./board.css"; // taille des pièces, aussi hors de l'échiquier (menu, règles)

// thème choisi par l'élève sur son profil (par défaut : les blancs sont des chiens, les noirs des chats)
export const names = { k: "Roi", q: "Dame", r: "Tour", b: "Fou", n: "Cavalier", p: "Pion" };

/** `set` : thème imposé (aperçus du profil) ; sinon celui de l'élève. */
export default function Piece({ type, color, set }: { type: PieceSymbol; color: Color; set?: ChessSet }) {
  const mine = useChessSet();
  return <img className="ch-piece" src={pieceSrc(set ?? mine, color, type)} alt="" aria-hidden="true" draggable={false}/>;
}
