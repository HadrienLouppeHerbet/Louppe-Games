import { isStaff } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { viewFor } from "@/lib/werewolf/logic";
import { deleteRoom, getRoom } from "@/lib/werewolf/repo";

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
    return ok({ room: viewFor(room, valid ? pid : null, admin) });
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => {
    if (!(await isStaff())) return fail("Accès réservé au formateur.", 401);
    const { id } = await params;
    await deleteRoom(id);
    return ok({ deleted: true });
  });
}
