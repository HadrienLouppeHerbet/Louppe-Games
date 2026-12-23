import { roomsRoutes } from "@/lib/gameApi";
import { tarotGame } from "@/lib/tarot/game";

export const dynamic = "force-dynamic";
export const { GET, POST } = roomsRoutes(tarotGame);
