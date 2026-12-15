import type { Color, PieceSymbol } from "chess.js";
import "./board.css"; // taille des pièces, aussi hors de l'échiquier (menu, règles)

// les blancs sont des chiens, les noirs des chats (images dans public/chess/pieces)
export const names = { k: "Roi", q: "Dame", r: "Tour", b: "Fou", n: "Cavalier", p: "Pion" };

export default function Piece({ type, color }: { type: PieceSymbol; color: Color }) {
  return <img className="ch-piece" src={`/chess/pieces/${color}${type}.webp`} alt="" aria-hidden="true" draggable={false}/>;
}
