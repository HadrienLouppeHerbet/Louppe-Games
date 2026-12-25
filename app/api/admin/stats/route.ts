import { isAdmin } from "@/lib/auth";
import { dashboard } from "@/lib/dashboard";
import { fail, handle, ok } from "@/lib/http";
import { themeStats } from "@/lib/themeStats";

export const dynamic = "force-dynamic";

/** Tableau de bord du formateur (7 et 30 derniers jours) et thèmes choisis par les joueurs. */
export async function GET() {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    const [board, themes] = await Promise.all([dashboard(), themeStats()]);
    return ok({ ...board, themes });
  });
}
