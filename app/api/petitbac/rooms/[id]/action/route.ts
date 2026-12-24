import { actionRoute } from "@/lib/gameApi";
import { petitbacGame } from "@/lib/petitbac/game";

export const dynamic = "force-dynamic";
export const POST = actionRoute(petitbacGame);
