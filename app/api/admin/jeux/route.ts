import { isAdmin } from "@/lib/auth";
import { allGameStats } from "@/lib/gameStats";
import { fail, handle, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

/** « Stats par jeu » du formateur : les chiffres de tous les jeux, sans aucun nom d'élève. */
export async function GET() {
  return handle(async () => ((await isAdmin()) ? ok({ games: await allGameStats() }) : fail("Accès réservé au formateur.", 401)));
}
