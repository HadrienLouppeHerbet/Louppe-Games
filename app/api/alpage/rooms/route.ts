import { roomsRoutes } from "@/lib/gameApi";
import { alpageGame } from "@/lib/alpage/game";

export const dynamic = "force-dynamic";
export const { GET, POST } = roomsRoutes(alpageGame);
