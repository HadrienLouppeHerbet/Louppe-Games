import { currentStudent, isStaff } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { repo } from "@/lib/chess/game";
import { createSolo } from "@/lib/chess/logic";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return handle(async () => {
    const student = await currentStudent();
    if (!student) return fail("Connecte-toi d'abord avec ton prénom et ton nom.", 401);
    const b = await body<{ level?: number; color?: string }>(req);
    // une seule partie solo par élève : l'ancienne est supprimée
    const name = student.name.toLowerCase();
    for (const r of await repo.listRooms())
      if (r.solo && r.players.some((p) => !p.bot && p.name.toLowerCase() === name)) await repo.deleteRoom(r.id);
    const { room, me } = createSolo(student.name, b.level, b.color);
    me.look = student.avatar ?? null;
    me.staff = await isStaff();
    await repo.saveRoom(room);
    return ok({ id: room.id, pid: me.id, token: me.token });
  });
}
