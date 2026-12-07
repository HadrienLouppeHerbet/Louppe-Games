"use client";

import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import type { RoomView } from "@/lib/mega-splinter/logic";
import { MAX_PLAYERS, MIN_PLAYERS, SLUG } from "@/lib/mega-splinter/track";

const phases = { lobby: "En attente", countdown: "Départ imminent", racing: "En course", end: "Terminée" };
const def: AdminDef<RoomView, Record<string, never>> = {
  slug: SLUG, title: "Mega Splinter", roomWord: "salle", defaults: {}, fields: () => null,
  minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS, defaultPlayers: 4,
  phaseLabel: (room) => phases[room.phase],
  summary: (room) => `${room.players.length}/${room.maxPlayers} pilotes`,
  panel: (room) => <p>{room.players.map((p) => `${p.name}${p.character ? "" : " (choix en attente)"}`).join(", ")}</p>,
};

export default function AdminMegaSplinter() {
  return <SimpleAdmin def={def} />;
}
