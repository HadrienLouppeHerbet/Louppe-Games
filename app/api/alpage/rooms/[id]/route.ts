import { roomRoutes } from "@/lib/gameApi";
import { alpageGame } from "@/lib/alpage/game";

export const dynamic = "force-dynamic";
export const { GET, DELETE } = roomRoutes(alpageGame);
