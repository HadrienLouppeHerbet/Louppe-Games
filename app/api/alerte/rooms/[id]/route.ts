import { roomRoutes } from "@/lib/gameApi";
import { alerteGame } from "@/lib/alerte/game";

export const dynamic = "force-dynamic";
export const { GET, DELETE } = roomRoutes(alerteGame);
