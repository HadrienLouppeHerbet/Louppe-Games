import { roomsRoutes } from "@/lib/gameApi";
import { sillonsGame } from "@/lib/sillons/game";

export const dynamic = "force-dynamic";
export const { GET, POST } = roomsRoutes(sillonsGame);
