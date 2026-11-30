import { roomRoutes } from "@/lib/gameApi";
import { ruralGame } from "@/lib/rural/game";

export const dynamic = "force-dynamic";
export const { GET, DELETE } = roomRoutes(ruralGame);
