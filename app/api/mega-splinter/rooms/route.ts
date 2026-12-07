import { roomsRoutes } from "@/lib/gameApi";
import { megaSplinter } from "@/lib/mega-splinter/game";

export const dynamic = "force-dynamic";
export const { GET, POST } = roomsRoutes(megaSplinter);
