/**
 * Fabrique des routes API d'un jeu « simple » (salles, rejoindre, actions joueur / formateur).
 */
import { currentStudent, isStaff } from "./auth.ts";
import { body, fail, handle, ok } from "./http.ts";
import { GameError } from "./imposter/logic.ts";
import type { BaseRoom, createRepo } from "./rooms.ts";
import { kv } from "./store.ts";

type Repo<R extends BaseRoom> = ReturnType<typeof createRepo<R>>;
type P = { id: string; token: string; name: string };
type Body = Record<string, unknown> & { action?: string; pid?: string; token?: string };

export type GameDef<R extends BaseRoom & { name: string; players: P[] }> = {
  repo: Repo<R>;
  create: (b: Body, name: string) => R;
  summarize: (r: R) => unknown;
  view: (r: R, viewerId: string | null, admin: boolean) => unknown;
  join: (r: R, name: string) => P;
  leave: (r: R, id: string) => void;
  playerActions: Record<string, (r: R, playerId: string, b: Body) => void>;
  adminActions: Record<string, (r: R, b: Body) => void>;
  defaultName: string;
  /** clé du signal « écran de classe ouvert » : la vue reçoit alors `screenOn` */
  screenKey?: (id: string) => string;
};

/** Durée pendant laquelle l'écran de classe est considéré ouvert après son dernier appel (il interroge chaque seconde). */
const SCREEN_TTL = 6;

async function viewOf<R extends BaseRoom & { name: string; players: P[] }>(g: GameDef<R>, r: R, viewerId: string | null, admin: boolean) {
  const v = g.view(r, viewerId, admin);
  if (!g.screenKey) return v;
  return { ...(v as object), screenOn: !!(await kv.get(g.screenKey(r.id))) };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function roomsRoutes<R extends BaseRoom & { name: string; players: P[] }>(g: GameDef<R>) {
  async function GET(req: Request) {
    return handle(async () => {
      const rooms = await g.repo.listRooms();
      if (new URL(req.url).searchParams.get("admin") === "1" && (await isStaff()))
        return ok({ rooms: rooms.map((r) => g.view(r, null, true)) });
      return ok({ rooms: rooms.map(g.summarize) });
    });
  }
  async function POST(req: Request) {
    return handle(async () => {
      if (!(await isStaff())) return fail("Accès réservé au formateur.", 401);
      const b = await body<Body>(req);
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
      const room = await g.repo.readRoom(id);
      if (!room) return fail("Salle introuvable.", 404);
      const u = new URL(req.url);
      const pid = u.searchParams.get("pid");
      const token = u.searchParams.get("token");
      const me = room.players.find((p) => p.id === pid && p.token === token);
      const admin = u.searchParams.get("admin") === "1" && (await isStaff());
      // l'écran de classe se signale à chaque appel
      if (g.screenKey && u.searchParams.get("screen") === "1" && (await isStaff())) await kv.set(g.screenKey(id), 1, SCREEN_TTL);
      return ok({ room: await viewOf(g, room, me?.id ?? null, admin) });
    });
  }
  async function DELETE(_req: Request, { params }: Ctx) {
    return handle(async () => {
      if (!(await isStaff())) return fail("Accès réservé au formateur.", 401);
      const { id } = await params;
      await g.repo.deleteRoom(id);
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
        return ok({ pid: result.id, token: result.token, room: await viewOf(g, room, result.id, false) });
      }

      // une action qui existe des deux côtés (ex. « reveal ») : sans identifiant joueur, c'est le formateur
      if (action === "leave" || (g.playerActions[action] && (b.pid || !g.adminActions[action]))) {
        const pid = String(b.pid ?? "");
        const { room } = await g.repo.mutateRoom(id, (r) => {
          const me = r.players.find((p) => p.id === pid && p.token === b.token);
          if (!me) throw new GameError("Tu ne fais pas partie de cette salle.");
          if (action === "leave") g.leave(r, pid);
          else g.playerActions[action](r, pid, b);
        });
        return ok({ room: await viewOf(g, room, action === "leave" ? null : pid, false) });
      }

      const adminFn = g.adminActions[action];
      if (adminFn) {
        if (!(await isStaff())) return fail("Accès réservé au formateur.", 401);
        const { room } = await g.repo.mutateRoom(id, (r) => adminFn(r, b));
        return ok({ room: await viewOf(g, room, null, true) });
      }
      return fail("Action inconnue.");
    });
  };
}
