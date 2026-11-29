import { roomsRoutes } from "@/lib/gameApi";
import { trainGame } from "@/lib/train/game";

export const dynamic = "force-dynamic";
export const { GET, POST } = roomsRoutes(trainGame);
