import { roomRoutes } from "@/lib/gameApi";
import { petitbacGame } from "@/lib/petitbac/game";

export const dynamic = "force-dynamic";
export const { GET, DELETE } = roomRoutes(petitbacGame);
