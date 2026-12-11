/** Dog Shepherd en direct : ticket pour se connecter au serveur `ds-live` (élève connecté, ou formateur qui joue). */
import { currentStudent, isStaffClass } from "@/lib/auth";
import { makeTicket } from "@/lib/dogshepherd/live/ticket";
import { fail, handle, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST() {
  return handle(async () => {
    const me = await currentStudent();
    if (!me) return fail("Connecte-toi d'abord avec ton prénom et ton nom.", 401);
    if (me.mustChange) return fail("Change d'abord ton mot de passe.", 403);
    // invité (pas inscrit) : identifié par son nom
    const id = me.id ?? `invite:${me.name.toLowerCase()}`;
    return ok({ ticket: makeTicket({ id, name: me.name, staff: isStaffClass(me.classe) }) });
  });
}
