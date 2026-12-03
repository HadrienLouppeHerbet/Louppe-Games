import { roomRoutes } from "@/lib/gameApi";
import { ruralGame } from "@/lib/rural2/game";

export const dynamic = "force-dynamic";
export const { GET, DELETE } = roomRoutes(ruralGame);
