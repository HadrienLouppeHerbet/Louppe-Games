import { currentStudent, isStaff } from "@/lib/auth";
import { addChat, clearChat, type ChatMessage } from "@/lib/chat";
import { archiveChat } from "@/lib/chatArchive";
import { isHost, notHost, touchHosted } from "@/lib/hosted";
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
import { checkEnglish } from "@/lib/imposter/english";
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

const PLAYER_ACTIONS = new Set(["leave", "clue", "vote", "chat"]);
const ADMIN_ACTIONS = new Set(["start", "skip", "forceVote", "nextRound", "kick", "lobby", "resetScores", "chatClear"]);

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
      await touchHosted("imposter", room);
      return ok({ pid: p.id, token: p.token, room: { ...viewFor(room, p.id, false), host: room.host ?? null } });
    }

    if (PLAYER_ACTIONS.has(action)) {
      const pid = String(b.pid ?? "");
      let msg: ChatMessage | null = null;
      const { room } = await mutateRoom(id, (r) => {
        const me = r.players.find((p) => p.id === pid && p.token === b.token);
        if (!me) throw new GameError("Tu ne fais pas partie de cette salle.");
        if (action === "leave") leaveRoom(r, pid);
        else if (action === "clue") submitClue(r, pid, b.text ?? null, r.englishOnly ? checkEnglish : undefined);
        else if (action === "vote") castVote(r, pid, String(b.target ?? ""));
        else if (action === "chat") msg = addChat(r, me, b.text);
      });
      if (action === "chat") await archiveChat("imposter", room, msg);
      await touchHosted("imposter", room);
      return ok({ room: { ...viewFor(room, action === "leave" ? null : pid, false), host: room.host ?? null } });
    }

    if (ADMIN_ACTIONS.has(action)) {
      // formateur, ou élève hôte de cette salle d'élève (il garde sa vue de joueur : le mot reste secret)
      const staff = await isStaff();
      const student = staff ? null : await currentStudent();
      if (!staff && !student) return fail("Accès réservé au formateur.", 401);
      const { room } = await mutateRoom(id, (r) => {
        if (student && !isHost(r, student.name)) notHost();
        if (action === "start") startGame(r);
        else if (action === "skip") skipTurn(r);
        else if (action === "forceVote") resolveVotes(r);
        else if (action === "nextRound") nextRound(r);
        else if (action === "kick") kickPlayer(r, String(b.target ?? ""));
        else if (action === "lobby") backToLobby(r);
        else if (action === "resetScores") resetScores(r);
        else if (action === "chatClear") clearChat(r);
      });
      if (staff) return ok({ room: { ...viewFor(room, null, true), host: room.host ?? null } });
      await touchHosted("imposter", room);
      const me = room.players.find((p) => p.id === b.pid && p.token === b.token);
      return ok({ room: { ...viewFor(room, me?.id ?? null, false), host: room.host ?? null } });
    }

    return fail("Action inconnue.");
  });
}
