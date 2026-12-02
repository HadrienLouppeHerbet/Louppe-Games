import { currentStudent, isStaff } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import {
  backToLobby,
  castVote,
  GameError,
  joinRoom,
  kickPlayer,
  leaveRoom,
  nextRound,
  resetScores,
  resolveVotes,
  skipTurn,
  startGame,
  submitClue,
  viewFor,
  type Player,
} from "@/lib/imposter/logic";
import { leaveOtherRooms, mutateRoom } from "@/lib/imposter/repo";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
type Body = {
  action?: string;
  pid?: string;
  token?: string;
  name?: string;
  text?: string;
  target?: string;
};

const PLAYER_ACTIONS = new Set(["leave", "clue", "vote"]);
const ADMIN_ACTIONS = new Set(["start", "skip", "forceVote", "nextRound", "kick", "lobby", "resetScores"]);

export async function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    const b = await body<Body>(req);
    const action = String(b.action ?? "");

    if (action === "join") {
      const student = await currentStudent();
      if (!student) return fail("Connecte-toi d'abord avec ton prénom et ton nom.", 401);
      // une seule partie à la fois
      await leaveOtherRooms(student.name, id, true);
      const { room, result } = await mutateRoom(id, (r) => {
        // Same student coming back (closed tab, other device…): give back their seat.
        const existing = r.players.find((p) => p.name.toLowerCase() === student.name.toLowerCase());
        const p = existing ?? joinRoom(r, student.name);
        p.look = student.avatar ?? null;
        return p;
      });
      const p = result as Player;
      await leaveOtherRooms(student.name, id, false);
      return ok({ pid: p.id, token: p.token, room: viewFor(room, p.id, false) });
    }

    if (PLAYER_ACTIONS.has(action)) {
      const pid = String(b.pid ?? "");
      const { room } = await mutateRoom(id, (r) => {
        const me = r.players.find((p) => p.id === pid && p.token === b.token);
        if (!me) throw new GameError("Tu ne fais pas partie de cette salle.");
        if (action === "leave") leaveRoom(r, pid);
        else if (action === "clue") submitClue(r, pid, b.text ?? null);
        else if (action === "vote") castVote(r, pid, String(b.target ?? ""));
      });
      return ok({ room: viewFor(room, action === "leave" ? null : pid, false) });
    }

    if (ADMIN_ACTIONS.has(action)) {
      if (!(await isStaff())) return fail("Accès réservé au formateur.", 401);
      const { room } = await mutateRoom(id, (r) => {
        if (action === "start") startGame(r);
        else if (action === "skip") skipTurn(r);
        else if (action === "forceVote") resolveVotes(r);
        else if (action === "nextRound") nextRound(r);
        else if (action === "kick") kickPlayer(r, String(b.target ?? ""));
        else if (action === "lobby") backToLobby(r);
        else if (action === "resetScores") resetScores(r);
      });
      return ok({ room: viewFor(room, null, true) });
    }

    return fail("Action inconnue.");
  });
}
