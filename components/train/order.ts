import type { RoomView } from "@/lib/train/logic";

/** Ordre de jeu de la manche : à partir du premier joueur, sans les éliminés. */
export function playOrder(room: Pick<RoomView, "order" | "firstPlayer" | "players">) {
  const n = room.order.length, start = Math.max(0, room.order.indexOf(room.firstPlayer ?? ""));
  return Array.from({ length: n }, (_, i) => room.players.find((p) => p.id === room.order[(start + i) % n])!).filter((p) => p && p.status !== "eliminated");
}
