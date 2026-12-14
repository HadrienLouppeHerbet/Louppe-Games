import { actionRoute } from "@/lib/gameApi";
import { chessGame } from "@/lib/chess/game";

export const dynamic = "force-dynamic";
export const POST = actionRoute(chessGame);
