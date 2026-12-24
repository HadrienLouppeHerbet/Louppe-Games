import { roomRoutes } from "@/lib/gameApi";
import { gribouilleGame } from "@/lib/gribouille/game";

export const dynamic = "force-dynamic";
export const { GET, DELETE } = roomRoutes(gribouilleGame);
