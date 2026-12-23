import { roomRoutes } from "@/lib/gameApi";
import { sillonsGame } from "@/lib/sillons/game";

export const dynamic = "force-dynamic";
export const { GET, DELETE } = roomRoutes(sillonsGame);
