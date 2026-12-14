import { currentStudent } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { repo } from "@/lib/chess/game";
import { getRating } from "@/lib/chess/rating";
import { START } from "@/lib/chess/elo";
import { getSchool } from "@/lib/school";

export const dynamic = "force-dynamic";

/** Niveau aux échecs : le sien, ou celui des joueurs d'une salle (`?room=`). */
export async function GET(req: Request) {
  return handle(async () => {
    const roomId = new URL(req.url).searchParams.get("room");
    if (!roomId) {
      const me = await currentStudent();
      if (!me) return fail("Connecte-toi d'abord avec ton prénom et ton nom.", 401);
      return ok({ rating: me.id ? await getRating(me.id) : START });
    }
    const room = await repo.getRoom(roomId);
    if (!room) return fail("Salle introuvable.", 404);
    const school = await getSchool();
    const ratings: Record<string, number | null> = {};
    for (const p of room.players) {
      if (p.bot) { ratings[p.id] = null; continue; }
      const id = school.students.find((s) => s.name.toLowerCase() === p.name.toLowerCase())?.id;
      ratings[p.id] = id ? await getRating(id) : START;
    }
    return ok({ ratings });
  });
}
