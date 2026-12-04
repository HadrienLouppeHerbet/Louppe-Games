import { currentStudent } from "@/lib/auth";
import { handle, ok } from "@/lib/http";
import { backfillPointsOnce } from "@/lib/history";
import { leaderboard } from "@/lib/points";

export const dynamic = "force-dynamic";

/** Classement des élèves inscrits (visible par tous) ; `me` : l'élève inscrit connecté, pour surligner sa ligne. */
export async function GET() {
  return handle(async () => {
    await backfillPointsOnce();
    const [rows, me] = await Promise.all([leaderboard(), currentStudent()]);
    return ok({ rows, me: me?.id ?? null, registered: !!me?.id });
  });
}
