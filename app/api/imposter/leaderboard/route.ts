import { canSeeRankings, NO_RANKING } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { leaderboard } from "@/lib/imposter/logic";
import { listRooms } from "@/lib/imposter/repo";

export const dynamic = "force-dynamic";

/** Classement de tous les joueurs des salles actives (réservé aux inscrits et au formateur). */
export async function GET() {
  return handle(async () => {
    if (!(await canSeeRankings())) return fail(NO_RANKING, 403);
    return ok({ rows: leaderboard(await listRooms()) });
  });
}
