import { isAdmin } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { playerList, playerStats } from "@/lib/playerStats";

export const dynamic = "force-dynamic";

/** Formateur : sans `id`, la liste des élèves inscrits (recherche) ; avec `?id=`, les statistiques de cet élève. */
export async function GET(req: Request) {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return ok({ players: await playerList() });
    const stats = await playerStats(id);
    if (!stats) return fail("Élève introuvable.", 404);
    return ok(stats);
  });
}
