import { isAdmin } from "@/lib/auth";
import { dashboard } from "@/lib/dashboard";
import { fail, handle, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Tableau de bord du formateur (7 et 30 derniers jours). */
export async function GET() {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    return ok(await dashboard());
  });
}
