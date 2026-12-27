import { isStaff } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { goneFrom } from "@/lib/rooms";

export const dynamic = "force-dynamic";

/** Élèves qui ont quitté la salle qu'ils jouent (alarme de l'écran de classe) : réservé au formateur. */
export async function GET(req: Request) {
  return handle(async () => {
    if (!(await isStaff())) return fail("Accès réservé au formateur.", 401);
    const u = new URL(req.url), slug = u.searchParams.get("jeu") ?? "", id = u.searchParams.get("salle") ?? "";
    if (!/^[a-z-]{1,20}$/.test(slug) || !/^[\w-]{1,40}$/.test(id)) return fail("Salle introuvable.", 404);
    return ok({ gone: await goneFrom(slug, id) });
  });
}
