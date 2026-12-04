import { currentStudent, isStaff } from "@/lib/auth";
import { isHost, unregisterHosted } from "@/lib/hosted";
import { fail, handle, ok } from "@/lib/http";
import { viewFor } from "@/lib/werewolf/logic";
import { deleteRoom, getRoom } from "@/lib/werewolf/repo";
import { markSeen } from "@/lib/presence";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    const room = await getRoom(id);
    if (!room) return fail("Salle introuvable.", 404);
    const u = new URL(req.url);
    const pid = u.searchParams.get("pid");
    const token = u.searchParams.get("token");
    const valid =
      (room.gm && room.gm.id === pid && room.gm.token === token) || room.players.some((p) => p.id === pid && p.token === token);
    const admin = u.searchParams.get("admin") === "1" && (await isStaff());
    if (valid) await markSeen("werewolf", id);
    return ok({ room: { ...viewFor(room, valid ? pid : null, admin), host: room.host ?? null } });
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    if (!(await isStaff())) {
      // l'hôte ferme sa salle d'élève
      const room = await getRoom(id);
      if (!room || !isHost(room, (await currentStudent())?.name)) return fail("Accès réservé au formateur.", 401);
    }
    await deleteRoom(id);
    await unregisterHosted("werewolf", id);
    return ok({ deleted: true });
  });
}
