import { currentStudent, isStaff } from "@/lib/auth";
import { isHost, unregisterHosted } from "@/lib/hosted";
import { fail, handle, ok } from "@/lib/http";
import { viewFor } from "@/lib/imposter/logic";
import { deleteRoom, getRoom, readRoom } from "@/lib/imposter/repo";
import { markSeen } from "@/lib/presence";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Room state, filtered for whoever asks (player, teacher or spectator). */
export async function GET(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    const room = await readRoom(id);
    if (!room) return fail("Salle introuvable.", 404);
    const u = new URL(req.url);
    const pid = u.searchParams.get("pid");
    const token = u.searchParams.get("token");
    const player = room.players.find((p) => p.id === pid && p.token === token);
    const admin = u.searchParams.get("admin") === "1" && (await isStaff());
    if (player) await markSeen("imposter", id);
    return ok({ room: { ...viewFor(room, player?.id ?? null, admin), host: room.host ?? null } });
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
    await unregisterHosted("imposter", id);
    return ok({ deleted: true });
  });
}
