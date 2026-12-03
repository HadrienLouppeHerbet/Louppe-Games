/** Partie de test de Rural Empire : le formateur joue seul sa commune contre des communes jouées par des IA. */
import { currentStudent, isStaff } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { repo } from "@/lib/rural2/game";
import { createSolo } from "@/lib/rural2/logic";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return handle(async () => {
    if (!(await isStaff())) return fail("La partie de test est réservée au formateur.", 401);
    const student = await currentStudent();
    const name = student?.name ?? "Formateur";
    const b = await body<{ teams?: number; rounds?: number; territory?: string }>(req);
    // une seule partie de test par personne : l'ancienne est supprimée
    for (const r of await repo.listRooms())
      if (r.solo && r.players.some((p) => !p.bot && p.name.toLowerCase() === name.toLowerCase())) await repo.deleteRoom(r.id);
    const { room, me } = createSolo(name, b);
    me.look = student?.avatar ?? null;
    await repo.saveRoom(room);
    return ok({ id: room.id, pid: me.id, token: me.token });
  });
}
