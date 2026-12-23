import { roomsRoutes } from "@/lib/gameApi";
import { affreuxGame } from "@/lib/affreux/game";

export const dynamic = "force-dynamic";
export const { GET, POST } = roomsRoutes(affreuxGame);
