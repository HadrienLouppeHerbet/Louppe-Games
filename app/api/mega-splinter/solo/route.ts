import { currentStudent } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { megaSplinter } from "@/lib/mega-splinter/game";
import { createSolo } from "@/lib/mega-splinter/logic";
import { withLock } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return handle(async () => {
    const student = await currentStudent();
    if (!student) return fail("Connecte-toi d'abord avec ton prénom et ton nom.", 401);
    const { bots, character } = await body<{ bots?: unknown; character?: unknown }>(req);
    const name = student.name.toLowerCase();
    return withLock(`mega-splinter:solo:${name}`, async () => {
      const { room, me } = createSolo(student.name, bots, character);
      for (const previous of await megaSplinter.repo.listRooms()) {
        if (previous.solo && previous.players.some((p) => !p.botSpeed && p.name.toLowerCase() === name)) {
          await megaSplinter.repo.deleteRoom(previous.id);
        }
      }
      await megaSplinter.repo.saveRoom(room);
      return ok({ id: room.id, pid: me.id, token: me.token });
    });
  });
}
