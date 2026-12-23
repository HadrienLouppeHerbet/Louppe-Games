import { roomRoutes } from "@/lib/gameApi";
import { presidentGame } from "@/lib/president/game";

export const dynamic = "force-dynamic";
export const { GET, DELETE } = roomRoutes(presidentGame);
