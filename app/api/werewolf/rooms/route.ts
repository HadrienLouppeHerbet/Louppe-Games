import { currentStudent, isStaff } from "@/lib/auth";
import { createHosted, hostedName, purgeHosted } from "@/lib/hosted";
import { body, fail, handle, ok } from "@/lib/http";
import { createRoom, summarize, viewFor, type Config } from "@/lib/werewolf/logic";
import { listRooms, saveRoom } from "@/lib/werewolf/repo";
import { withIdle } from "@/lib/presence";

export const dynamic = "force-dynamic";

/** Liste publique (élèves) ou vues complètes (formateur, ?admin=1). */
export async function GET(req: Request) {
  return handle(async () => {
    await purgeHosted();
    const rooms = await listRooms();
    if (new URL(req.url).searchParams.get("admin") === "1" && (await isStaff()))
      return ok({ rooms: await Promise.all(rooms.map((r) => withIdle("werewolf", r, { ...viewFor(r, null, true), host: r.host ?? null }))) });
    return ok({ rooms: rooms.map((r) => ({ ...summarize(r), host: r.host ?? null })) });
  });
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function POST(req: Request) {
  return handle(async () => {
    const staff = await isStaff();
    const student = staff ? null : await currentStudent();
    if (!staff && !student) return fail("Connecte-toi d'abord avec ton prénom et ton nom.", 401);
    const b = await body<{ name?: string; count?: number; maxPlayers?: number; autoStart?: boolean; config?: Partial<Config> }>(req);
    const count = Math.min(10, Math.max(1, Math.floor(Number(b.count) || 1)));
    const base = String(b.name ?? "").trim() || "Village";
    let names = [base];
    if (count > 1) {
      const re = new RegExp(`^${escapeRe(base)} (\\d+)$`, "i");
      const used = (await listRooms()).map((r) => Number(re.exec(r.name)?.[1] ?? 0));
      const start = Math.max(0, ...used) + 1;
      names = Array.from({ length: count }, (_, i) => `${base} ${start + i}`);
    }
    const c = b.config ?? {};
    const config: Partial<Config> = {
      wolves: c.wolves == null || (c.wolves as unknown) === "" ? null : Number(c.wolves),
      seer: c.seer !== false,
      witch: c.witch !== false,
      hunter: c.hunter !== false,
      girl: c.girl === true,
    };
    if (student) {
      // un élève crée une salle temporaire dont il est l'hôte
      const room = await createHosted("werewolf", student.name, async () => {
        const r = createRoom({ name: hostedName(b.name, student.name), maxPlayers: Number(b.maxPlayers), autoStart: false, config });
        r.host = student.name;
        await saveRoom(r);
        return r;
      });
      return ok({ rooms: [{ ...summarize(room), host: student.name }] });
    }
    const rooms = names.map((name) => createRoom({ name, maxPlayers: Number(b.maxPlayers), autoStart: b.autoStart !== false, config }));
    for (const r of rooms) await saveRoom(r);
    return ok({ rooms: rooms.map(summarize) });
  });
}
