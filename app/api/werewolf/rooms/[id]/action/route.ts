import { currentStudent, isStaff } from "@/lib/auth";
import { addChat, clearChat, type ChatMessage } from "@/lib/chat";
import { archiveChat } from "@/lib/chatArchive";
import { isHost, touchHosted } from "@/lib/hosted";
import { body, fail, handle, ok } from "@/lib/http";
import { GameError } from "@/lib/imposter/logic";
import {
  backToLobby, dawn, hunterShoot, join, kick, leave, lynch, seerLook, skipStep, startGame, viewFor, vote, witchAct, wolvesKill,
  type Room,
} from "@/lib/werewolf/logic";
import { listRooms, mutateRoom } from "@/lib/werewolf/repo";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
type Body = { action?: string; pid?: string; token?: string; text?: string; wantGm?: boolean; target?: string | null; save?: boolean; poison?: string | null };

/** Actions que l'élève hôte d'une salle d'élève peut faire, même sans être maître du jeu (rien de secret). */
const HOST_ACTIONS = new Set(["start", "kick", "lobby", "chatClear"]);

/** Actions du maître du jeu (aussi autorisées au formateur). */
const GM_ACTIONS: Record<string, (r: Room, b: Body) => void> = {
  start: (r) => startGame(r),
  seer: (r, b) => seerLook(r, String(b.target ?? "")),
  wolves: (r, b) => wolvesKill(r, String(b.target ?? "")),
  witch: (r, b) => witchAct(r, !!b.save, b.poison || null),
  skip: (r) => skipStep(r),
  dawn: (r) => dawn(r),
  lynch: (r, b) => lynch(r, b.target || null),
  hunter: (r, b) => hunterShoot(r, b.target || null),
  kick: (r, b) => kick(r, String(b.target ?? "")),
  lobby: (r) => backToLobby(r),
  chatClear: (r) => clearChat(r),
};

export async function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    const b = await body<Body>(req);
    const action = String(b.action ?? "");

    if (action === "join") {
      const student = await currentStudent();
      if (!student) return fail("Connecte-toi d'abord avec ton prénom et ton nom.", 401);
      const wantGm = typeof b.wantGm === "boolean" ? b.wantGm : undefined;
      const { room, result } = await mutateRoom(id, (r) => {
        const res = join(r, student.name, wantGm);
        if (res.kind !== "ask") {
          const p = r.players.find((x) => x.id === res.id);
          if (p) p.look = student.avatar ?? null;
        }
        return res;
      });
      if (result.kind === "ask") return ok({ askGm: true });
      await touchHosted("werewolf", room);
      // une seule table à la fois : il quitte les autres tables en attente
      const same = (n: string) => n.trim().toLowerCase() === student.name.trim().toLowerCase();
      for (const other of await listRooms()) {
        if (other.id === id || other.phase !== "lobby") continue;
        // joueur ou maître du jeu de l'autre table
        const p = other.players.find((x) => same(x.name)) ?? (other.gm && same(other.gm.name) ? other.gm : null);
        if (p)
          await mutateRoom(other.id, (r) => {
            if (r.phase === "lobby" && (r.players.some((x) => x.id === p.id) || r.gm?.id === p.id)) leave(r, p.id);
          }).catch(() => {});
      }
      return ok({ pid: result.id, token: result.token, room: { ...viewFor(room, result.id, false), host: room.host ?? null } });
    }

    const admin = await isStaff();
    const studentName = admin ? null : (await currentStudent())?.name;
    const { room, result } = await mutateRoom(id, (r) => {
      const isGm = !!r.gm && r.gm.id === b.pid && r.gm.token === b.token;
      const player = r.players.find((p) => p.id === b.pid && p.token === b.token);
      if (action === "leave") {
        if (!isGm && !player) throw new GameError("Tu ne fais pas partie de cette salle.");
        return leave(r, String(b.pid));
      }
      // tchat de la salle : joueurs et maître du jeu
      if (action === "chat") {
        const who = player ?? (isGm ? r.gm : null);
        if (!who) throw new GameError("Tu ne fais pas partie de cette salle.");
        return addChat(r, who, b.text);
      }
      if (action === "vote") {
        if (!player) throw new GameError("Tu ne fais pas partie de cette salle.");
        return vote(r, player.id, String(b.target ?? ""));
      }
      const fn = GM_ACTIONS[action];
      if (!fn) throw new GameError("Action inconnue.");
      const host = isHost(r, studentName) && HOST_ACTIONS.has(action);
      if (!isGm && !admin && !host) throw new GameError("Action réservée au maître du jeu.");
      fn(r, b);
    });
    if (action === "chat") await archiveChat("werewolf", room, result as ChatMessage);
    await touchHosted("werewolf", room);
    return ok({ room: { ...viewFor(room, admin && !b.pid ? null : b.pid ?? null, admin && !b.pid), host: room.host ?? null } });
  });
}
