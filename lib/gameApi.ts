/**
 * Fabrique des routes API d'un jeu « simple » (salles, rejoindre, actions joueur / formateur).
 * Les élèves peuvent aussi créer une salle temporaire dont ils sont l'hôte (voir hosted.ts).
 */
import { currentStudent, isStaff } from "./auth.ts";
import { addChat, chatFor, clearChat, type ChatMessage } from "./chat.ts";
import { markSeen, withIdle } from "./presence.ts";
import { createHosted, hostedName, isHost, notHost, purgeHosted, touchHosted, unregisterHosted } from "./hosted.ts";
import { body, fail, handle, ok } from "./http.ts";
import { GameError } from "./imposter/logic.ts";
import type { BaseRoom, createRepo } from "./rooms.ts";
import { standbyView, type Holder } from "./standby.ts";
import { kv } from "./store.ts";

type Repo<R extends BaseRoom> = ReturnType<typeof createRepo<R>>;
type P = { id: string; token: string; name: string };
type Body = Record<string, unknown> & { action?: string; pid?: string; token?: string };
/** salle d'élève : nom de l'élève hôte */
type Hostable = { host?: string | null };
type WithChat = { chat?: ChatMessage[] | null };

export type GameDef<R extends BaseRoom & { name: string; players: P[] }> = {
  repo: Repo<R>;
  create: (b: Body, name: string) => R;
  summarize: (r: R) => unknown;
  view: (r: R, viewerId: string | null, admin: boolean) => unknown;
  join: (r: R, name: string) => P;
  leave: (r: R, id: string) => void;
  playerActions: Record<string, (r: R, playerId: string, b: Body) => void>;
  adminActions: Record<string, (r: R, b: Body) => void>;
  /** actions du formateur que l'élève hôte d'une salle d'élève peut aussi faire (rien qui dévoile un secret) */
  hostActions?: string[];
  defaultName: string;
  /** clé du signal « écran de classe ouvert » : la vue reçoit alors `screenOn` */
  screenKey?: (id: string) => string;
  /** passage d'un joueur (son écran interroge la salle) */
  seen?: (r: R, playerId: string) => Promise<void>;
  /** champs de la vue calculés avec le stockage (ex. temps des joueurs aux échecs) */
  extra?: (r: R) => Promise<object>;
};

/** Durée pendant laquelle l'écran de classe est considéré ouvert après son dernier appel (il interroge toutes les 2 s, voir POLL.screen). */
const SCREEN_TTL = 6;

const hostOf = (r: unknown) => (r as Hostable).host ?? null;

async function viewOf<R extends BaseRoom & { name: string; players: P[] }>(g: GameDef<R>, r: R, viewerId: string | null, admin: boolean) {
  // tchat de la salle : les joueurs et le formateur
  const v = { ...standbyView(r as R & Holder, g.view(r, viewerId, admin) as object), ...(g.extra ? await g.extra(r) : {}), host: hostOf(r), chat: chatFor(r as R & WithChat, !!viewerId || admin) };
  if (!g.screenKey) return v;
  return { ...v, screenOn: !!(await kv.get(g.screenKey(r.id))) };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function roomsRoutes<R extends BaseRoom & { name: string; players: P[] }>(g: GameDef<R>) {
  async function GET(req: Request) {
    return handle(async () => {
      await purgeHosted();
      const rooms = await g.repo.listRooms();
      if (new URL(req.url).searchParams.get("admin") === "1" && (await isStaff()))
        return ok({ rooms: await Promise.all(rooms.map((r) => withIdle(g.repo.prefix, r, { ...(g.view(r, null, true) as object), host: hostOf(r) }))) });
      return ok({ rooms: rooms.map((r) => ({ ...(g.summarize(r) as object), host: hostOf(r) })) });
    });
  }
  async function POST(req: Request) {
    return handle(async () => {
      const b = await body<Body>(req);
      // un élève (ou un formateur qui joue : `asPlayer`) crée une salle temporaire dont il est l'hôte
      if (b.asPlayer === true || !(await isStaff())) {
        const student = await currentStudent();
        if (!student) return fail("Connecte-toi d'abord avec ton prénom et ton nom.", 401);
        const room = await createHosted(g.repo.prefix, student.name, async () => {
          const r = g.create({ ...b, autoStart: b.autoStart === true }, hostedName(b.name, student.name));
          (r as R & Hostable).host = student.name;
          await g.repo.saveRoom(r);
          return r;
        });
        return ok({ rooms: [{ ...(g.summarize(room) as object), host: student.name }] });
      }
      const count = Math.min(10, Math.max(1, Math.floor(Number(b.count) || 1)));
      const base = String(b.name ?? "").trim() || g.defaultName;
      let names = [base];
      if (count > 1) {
        const re = new RegExp(`^${escapeRe(base)} (\\d+)$`, "i");
        const used = (await g.repo.listRooms()).map((r) => Number(re.exec(r.name)?.[1] ?? 0));
        const start = Math.max(0, ...used) + 1;
        names = Array.from({ length: count }, (_, i) => `${base} ${start + i}`);
      }
      const rooms = names.map((n) => g.create(b, n));
      for (const r of rooms) await g.repo.saveRoom(r);
      return ok({ rooms: rooms.map(g.summarize) });
    });
  }
  return { GET, POST };
}

type Ctx = { params: Promise<{ id: string }> };

export function roomRoutes<R extends BaseRoom & { name: string; players: P[] }>(g: GameDef<R>) {
  async function GET(req: Request, { params }: Ctx) {
    return handle(async () => {
      const { id } = await params;
      const u = new URL(req.url);
      const pid = u.searchParams.get("pid");
      const token = u.searchParams.get("token");
      const room = await g.repo.readRoom(id, pid && token ? { pid, token } : null);
      if (!room) return fail("Salle introuvable.", 404);
      const me = room.players.find((p) => p.id === pid && p.token === token);
      const admin = u.searchParams.get("admin") === "1" && (await isStaff());
      // salle active : un joueur l'a ouverte (lib/presence.ts)
      if (me) await markSeen(g.repo.prefix, id);
      if (me && g.seen) await g.seen(room, me.id);
      // l'écran de classe se signale à chaque appel
      if (g.screenKey && u.searchParams.get("screen") === "1" && (await isStaff())) await kv.set(g.screenKey(id), 1, SCREEN_TTL);
      return ok({ room: await viewOf(g, room, me?.id ?? null, admin) });
    });
  }
  async function DELETE(_req: Request, { params }: Ctx) {
    return handle(async () => {
      const { id } = await params;
      if (!(await isStaff())) {
        // l'hôte ferme sa salle d'élève
        const room = await g.repo.getRoom(id);
        if (!room || !isHost(room as Hostable, (await currentStudent())?.name)) return fail("Accès réservé au formateur.", 401);
      }
      await g.repo.deleteRoom(id);
      await unregisterHosted(g.repo.prefix, id);
      return ok({ deleted: true });
    });
  }
  return { GET, DELETE };
}

export function actionRoute<R extends BaseRoom & { name: string; players: P[] }>(g: GameDef<R>) {
  return async function POST(req: Request, { params }: Ctx) {
    return handle(async () => {
      const { id } = await params;
      const b = await body<Body>(req);
      const action = String(b.action ?? "");
      const viewer = b.pid && b.token ? { pid: String(b.pid), token: String(b.token) } : null;

      if (action === "join") {
        const student = await currentStudent();
        if (!student) return fail("Connecte-toi d'abord avec ton prénom et ton nom.", 401);
        // formateur (session formateur ouverte ou élève de la classe Formateur) : marqué « formateur » (ex. tchat des tables entre formateurs)
        const staff = await isStaff();
        const { room, result } = await g.repo.mutateRoom(id, (r) => {
          const p = g.join(r, student.name);
          (p as P & { look?: unknown }).look = student.avatar ?? null;
          (p as P & { staff?: boolean }).staff = staff;
          return p;
        });
        await touchHosted(g.repo.prefix, room as R & Hostable);
        // une seule table à la fois : il quitte les autres tables en attente de ce jeu
        const same = (n: string) => n.trim().toLowerCase() === student.name.trim().toLowerCase();
        for (const other of await g.repo.listRooms()) {
          if (other.id === id || (other as { phase?: unknown }).phase !== "lobby") continue;
          const p = other.players.find((x) => same(x.name) && !(x as P & { bot?: boolean }).bot);
          if (p)
            await g.repo.mutateRoom(other.id, (r) => {
              if ((r as { phase?: unknown }).phase === "lobby" && r.players.some((x) => x.id === p.id)) g.leave(r, p.id);
            }).catch(() => {});
        }
        return ok({ pid: result.id, token: result.token, room: await viewOf(g, room, result.id, false) });
      }

      // tchat de la salle : tout joueur de la salle
      if (action === "chat") {
        const pid = String(b.pid ?? "");
        const { room } = await g.repo.mutateRoom(id, (r) => {
          const me = r.players.find((p) => p.id === pid && p.token === b.token);
          if (!me) throw new GameError("Tu ne fais pas partie de cette salle.");
          addChat(r as R & WithChat, me as typeof me & { staff?: boolean }, b.text);
        }, viewer);
        await touchHosted(g.repo.prefix, room as R & Hostable);
        return ok({ room: await viewOf(g, room, pid, false) });
      }

      // une action qui existe des deux côtés (ex. « reveal ») : sans identifiant joueur, c'est le formateur
      if (action === "leave" || (g.playerActions[action] && (b.pid || !g.adminActions[action]))) {
        const pid = String(b.pid ?? "");
        const { room } = await g.repo.mutateRoom(id, (r) => {
          const me = r.players.find((p) => p.id === pid && p.token === b.token);
          if (!me) throw new GameError("Tu ne fais pas partie de cette salle.");
          if (action === "leave") g.leave(r, pid);
          else g.playerActions[action](r, pid, b);
        }, viewer);
        await touchHosted(g.repo.prefix, room as R & Hostable);
        return ok({ room: await viewOf(g, room, action === "leave" ? null : pid, false) });
      }

      // effacer le tchat : le formateur, ou l'hôte d'une salle d'élève
      const adminFn = action === "chatClear" ? (r: R) => clearChat(r as R & WithChat) : g.adminActions[action];
      if (adminFn) {
        if (await isStaff()) {
          const { room } = await g.repo.mutateRoom(id, (r) => adminFn(r, b));
          return ok({ room: await viewOf(g, room, null, true) });
        }
        // l'hôte d'une salle d'élève : seulement les actions prévues, et il garde sa vue de joueur
        const student = await currentStudent();
        if (!student || !(g.hostActions?.includes(action) || action === "chatClear")) return fail("Accès réservé au formateur.", 401);
        const { room } = await g.repo.mutateRoom(id, (r) => {
          if (!isHost(r as R & Hostable, student.name)) notHost();
          adminFn(r, b);
        }, viewer);
        await touchHosted(g.repo.prefix, room as R & Hostable);
        const me = room.players.find((p) => p.id === b.pid && p.token === b.token);
        return ok({ room: await viewOf(g, room, me?.id ?? null, false) });
      }
      return fail("Action inconnue.");
    });
  };
}
