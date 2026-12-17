import { currentStudent, isAdmin } from "@/lib/auth";
import { getGame, listGames } from "@/lib/chess/replays";
import { fail, handle, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Parties d'échecs jouées à deux, à revoir (élèves connectés et formateur).
 * - sans paramètre : la liste (prénoms, classes, résultat) ;
 * - `?id=…` : une partie avec ses coups.
 */
export async function GET(req: Request) {
  return handle(async () => {
    const me = await currentStudent();
    if (!me && !(await isAdmin())) return fail("Connecte-toi pour revoir les parties.", 401);
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return ok({ games: await listGames(me?.id) });
    const game = await getGame(id, me?.id);
    return game ? ok({ game }) : fail("Cette partie n'est plus enregistrée.", 404);
  });
}
