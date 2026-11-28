import { isAdmin } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { viewFor } from "@/lib/imposter/logic";
import { deleteRoom, readRoom } from "@/lib/imposter/repo";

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
    const admin = u.searchParams.get("admin") === "1" && (await isAdmin());
    return ok({ room: viewFor(room, player?.id ?? null, admin) });
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    const { id } = await params;
    await deleteRoom(id);
    return ok({ deleted: true });
  });
}
