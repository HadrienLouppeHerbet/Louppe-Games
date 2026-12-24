import { roomRoutes } from "@/lib/gameApi";
import { codesGame } from "@/lib/codes/game";

export const dynamic = "force-dynamic";
export const { GET, DELETE } = roomRoutes(codesGame);
