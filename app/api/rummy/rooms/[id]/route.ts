import { roomRoutes } from "@/lib/gameApi";
import { rummyGame } from "@/lib/rummy/game";

export const dynamic = "force-dynamic";
export const { GET, DELETE } = roomRoutes(rummyGame);
