import { actionRoute } from "@/lib/gameApi";
import { veilleursGame } from "@/lib/veilleurs/game";

export const dynamic = "force-dynamic";
export const POST = actionRoute(veilleursGame);
