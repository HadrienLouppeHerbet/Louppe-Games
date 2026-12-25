import { roomRoutes } from "@/lib/gameApi";
import { veilleursGame } from "@/lib/veilleurs/game";

export const dynamic = "force-dynamic";
export const { GET, DELETE } = roomRoutes(veilleursGame);
