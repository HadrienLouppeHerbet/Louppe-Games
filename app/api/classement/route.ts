import { canSeeRankings, currentStudent, NO_RANKING } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { backfillPointsOnce } from "@/lib/history";
import { leaderboard } from "@/lib/points";

export const dynamic = "force-dynamic";

/** Classement des élèves inscrits (réservé aux inscrits et au formateur) ; `me` : l'élève inscrit connecté, pour surligner sa ligne. */
export async function GET() {
  return handle(async () => {
    if (!(await canSeeRankings())) return fail(NO_RANKING, 403);
    await backfillPointsOnce();
    const [rows, me] = await Promise.all([leaderboard(), currentStudent()]);
    return ok({ rows, me: me?.id ?? null, registered: !!me?.id });
  });
}
