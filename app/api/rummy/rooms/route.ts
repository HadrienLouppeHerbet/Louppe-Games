import { roomsRoutes } from "@/lib/gameApi";
import { rummyGame } from "@/lib/rummy/game";

export const dynamic = "force-dynamic";
export const { GET, POST } = roomsRoutes(rummyGame);
