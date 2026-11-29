import { actionRoute } from "@/lib/gameApi";
import { rummyGame } from "@/lib/rummy/game";

export const dynamic = "force-dynamic";
export const POST = actionRoute(rummyGame);
