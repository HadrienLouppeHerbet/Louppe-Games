import { isAdmin } from "@/lib/auth";
import { chatDay, chatIndex } from "@/lib/chatArchive";
import { fail, handle, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Archive des tchats (formateur) : sans paramètre, le sommaire ; avec ?game=…&day=AAAA-MM-JJ, les salles de ce jour-là. */
export async function GET(req: Request) {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    const u = new URL(req.url);
    const game = u.searchParams.get("game");
    const day = u.searchParams.get("day");
    if (game && day) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail("Jour invalide.", 400);
      return ok({ rooms: await chatDay(game, day) });
    }
    return ok({ index: await chatIndex() });
  });
}
