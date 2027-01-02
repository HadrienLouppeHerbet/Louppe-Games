import {
  createRoom,
  join,
  start,
  view,
  play,
  resign,
  offerDraw,
  acceptDraw,
  refuseDraw,
  type Room,
} from "../../lib/chess/logic.ts";
export const rules = {
  create: () => createRoom("Local Multi", false),
  join,
  view,
  adminActions: { start },
  playerActions: { move: play, resign, drawOffer: offerDraw, drawAccept: acceptDraw, drawRefuse: refuseDraw },
};
export function waits(r: Room) {
  const p = r.drawOffer ? r.players.find((p) => p.id !== r.drawOffer) : r.players[r.moves.length % 2];
  return { who: p ? [[p.id]] : [] };
}
export const advance = () => false;
