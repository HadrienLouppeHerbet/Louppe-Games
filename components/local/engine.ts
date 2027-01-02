export const loaders = {
  veilleurs: () => import("../../lib/veilleurs/rules.ts"),
  alerte: () => import("../../lib/alerte/rules.ts"),
  affreux: () => import("../../lib/affreux/rules.ts"),
  alpage: () => import("../../lib/alpage/rules.ts"),
  train: () => import("../../lib/train/rules.ts"),
  sillons: () => import("../../lib/sillons/rules.ts"),
  president: () => import("../../lib/president/rules.ts"),
  tarot: () => import("../../lib/tarot/rules.ts"),
  rummy: () => import("../../lib/rummy/rules.ts"),
  chess: () => import("./chess.ts"),
};
import type { GameDef } from "../../lib/gameApi.ts";
type Player = { id: string; name: string; bot?: boolean };
// Les règles et la salle sont toujours chargées ensemble pour un même jeu.
export type Engine = {
  rules: Pick<GameDef<any>, "create" | "join" | "view" | "playerActions" | "adminActions">;
  waits: (room: any) => { who: string[][] };
  advance: (room: any) => boolean;
};
export type Setup = { slug: string; names: string[]; bots: number };
export function begin(engine: Engine, setup: Setup) {
  const { rules } = engine;
  const room = rules.create(
    { maxPlayers: setup.names.length + setup.bots, autoStart: false, speed: "libre", minutes: 0, target: 10 },
    "Local Multi",
  );
  for (const name of setup.names) rules.join(room, name);
  for (let i = 1; i <= setup.bots; i++) {
    let name = "Robot " + i;
    while (setup.names.some((n) => n.toLowerCase() === name.toLowerCase())) name += ".";
    const p: Player = rules.join(room, name);
    p.bot = true;
  }
  if (room.players.length !== setup.names.length + setup.bots) throw Error("Vérifiez les prénoms des joueurs.");
  // Le mode solo des moteurs conserve les robots au lancement, supprime
  // les délais de riposte et permet de rejouer sans hôte. Aux échecs il
  // déclencherait le moteur adverse et empêcherait les offres de nulle.
  if (setup.slug === "chess") room.id = "local";
  room.solo = setup.slug !== "chess";
  rules.adminActions.start(room, {});
  return room;
}
export function actor(engine: Engine, room: any): Player | undefined {
  if (["end", "trickEnd", "roundEnd"].includes(room.phase)) return;
  const id = engine.waits(room).who[0]?.[0];
  const players: Player[] = room.players;
  if (room.offer && room.phase === "main") {
    const { yes, no } = room.offer;
    const responder = players.find((p) => !p.bot && p.id !== id && !yes.includes(p.id) && !no.includes(p.id));
    if (responder) return responder;
  }
  return players.find((p) => p.id === id);
}
