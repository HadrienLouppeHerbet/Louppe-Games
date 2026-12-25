import { actionRoute } from "@/lib/gameApi";
import { alerteGame } from "@/lib/alerte/game";

export const dynamic = "force-dynamic";
export const POST = actionRoute(alerteGame);
