import { currentStudent, isStaff } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { leaderboard } from "@/lib/imposter/logic";
import { listRooms } from "@/lib/imposter/repo";

export const dynamic = "force-dynamic";

/** Classement de tous les joueurs des salles actives (réservé aux connectés). */
export async function GET() {
  return handle(async () => {
    if (!(await currentStudent()) && !(await isStaff())) return fail("Connecte-toi pour voir le classement.", 401);
    return ok({ rows: leaderboard(await listRooms()) });
  });
}
