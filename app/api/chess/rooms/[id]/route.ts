import { roomRoutes } from "@/lib/gameApi";
import { chessGame } from "@/lib/chess/game";

export const dynamic = "force-dynamic";
export const { GET, DELETE } = roomRoutes(chessGame);
