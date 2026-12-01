/** Diagnostic des avatars : copie des fichiers sources liés aux avatars, réservée au formateur. */
import { isAdmin } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { DIAGNOSTIC_SOURCES } from "@/lib/avatar/diagnostic-sources.generated";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    return ok({ sources: DIAGNOSTIC_SOURCES });
  });
}
