/** Tag-Tag : ticket de spectateur pour le serveur `ds-live` (espace formateur, écran de classe). Formateurs seulement. */
import { randomBytes } from "node:crypto";
import { isStaff } from "@/lib/auth";
import { makeTicket } from "@/lib/dogshepherd/live/ticket";
import { fail, handle, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST() {
  return handle(async () => {
    if (!(await isStaff())) return fail("Accès réservé au formateur.", 401);
    // identifiant « watch:… » : le serveur en direct en fait un spectateur (lib/tagtag/server.ts)
    return ok({ ticket: makeTicket({ id: `watch:${randomBytes(6).toString("hex")}`, name: "Formateur", staff: true }) });
  });
}
