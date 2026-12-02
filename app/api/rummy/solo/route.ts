/** Mode solo du rami : l'élève lance une partie contre 2 joueurs virtuels. */
import { currentStudent, isStaff } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { repo } from "@/lib/rummy/game";
import { createSolo, TOTAL_ROUNDS } from "@/lib/rummy/logic";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return handle(async () => {
    const student = await currentStudent();
    if (!student) return fail("Connecte-toi d'abord avec ton prénom et ton nom.", 401);
    const b = await body<{ rounds?: number }>(req);
    const rounds = Math.min(TOTAL_ROUNDS, Math.max(1, Math.floor(Number(b.rounds) || TOTAL_ROUNDS)));
    // une seule partie solo par élève : l'ancienne est supprimée
    const name = student.name.toLowerCase();
    for (const r of await repo.listRooms())
      if (r.solo && r.players.some((p) => !p.bot && p.name.toLowerCase() === name)) await repo.deleteRoom(r.id);
    const { room, me } = createSolo(student.name, rounds);
    me.look = student.avatar ?? null;
    me.staff = await isStaff();
    await repo.saveRoom(room);
    return ok({ id: room.id, pid: me.id, token: me.token });
  });
}
