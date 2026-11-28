import { isAdmin } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { createRoom, summarize, type ClueMode, type ImposterMode } from "@/lib/imposter/logic";
import { listRooms, saveRoom } from "@/lib/imposter/repo";
import { parseWordList } from "@/lib/imposter/words";

export const dynamic = "force-dynamic";

/** Public list of rooms (for students). */
export async function GET() {
  return handle(async () => ok({ rooms: (await listRooms()).map(summarize) }));
}

/** Teacher creates a room. */
export async function POST(req: Request) {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au professeur.", 401);
    const b = await body<{
      name?: string;
      maxPlayers?: number;
      autoStart?: boolean;
      clueMode?: ClueMode;
      imposterMode?: ImposterMode;
      words?: string;
    }>(req);
    const room = createRoom({
      name: String(b.name ?? ""),
      maxPlayers: Number(b.maxPlayers),
      autoStart: b.autoStart !== false,
      clueMode: b.clueMode === "oral" ? "oral" : "written",
      imposterMode: b.imposterMode === "category" || b.imposterMode === "decoy" ? b.imposterMode : "nothing",
      customWords: parseWordList(String(b.words ?? "")),
    });
    await saveRoom(room);
    return ok({ room: summarize(room) });
  });
}
