import { isAdmin } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { createRoom, summarize, viewFor, type ClueMode, type ImposterMode, type Room } from "@/lib/imposter/logic";
import { listRooms, readRoom, saveRoom } from "@/lib/imposter/repo";
import { parseWordList } from "@/lib/imposter/words";

export const dynamic = "force-dynamic";

/** Public list of rooms (students), or full views of every room (teacher, ?admin=1). */
export async function GET(req: Request) {
  return handle(async () => {
    const rooms = await listRooms();
    if (new URL(req.url).searchParams.get("admin") === "1" && (await isAdmin())) {
      // apply pending time-based transitions (end of reveal screen)
      const fresh = await Promise.all(rooms.map((r) => (r.phase === "reveal" ? readRoom(r.id) : r)));
      return ok({ rooms: fresh.filter((r): r is Room => !!r).map((r) => viewFor(r, null, true)) });
    }
    return ok({ rooms: rooms.map(summarize) });
  });
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Teacher creates one or several rooms. */
export async function POST(req: Request) {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    const b = await body<{
      name?: string;
      count?: number;
      maxPlayers?: number;
      autoStart?: boolean;
      clueMode?: ClueMode;
      imposterMode?: ImposterMode;
      imposterCount?: number;
      words?: string;
      presetName?: string | null;
    }>(req);
    const count = Math.min(10, Math.max(1, Math.floor(Number(b.count) || 1)));
    const base = String(b.name ?? "").trim() || "Groupe";

    let names = [base];
    if (count > 1) {
      // continue numbering after existing rooms, e.g. "Groupe 4", "Groupe 5"…
      const re = new RegExp(`^${escapeRe(base)} (\\d+)$`, "i");
      const used = (await listRooms()).map((r) => Number(re.exec(r.name)?.[1] ?? 0));
      const start = Math.max(0, ...used) + 1;
      names = Array.from({ length: count }, (_, i) => `${base} ${start + i}`);
    }

    const customWords = parseWordList(String(b.words ?? ""));
    const rooms = names.map((name) =>
      createRoom({
        name,
        maxPlayers: Number(b.maxPlayers),
        autoStart: b.autoStart !== false,
        clueMode: b.clueMode === "oral" ? "oral" : "written",
        imposterMode: b.imposterMode === "category" || b.imposterMode === "decoy" ? b.imposterMode : "nothing",
        imposterCount: Math.floor(Number(b.imposterCount) || 1),
        customWords,
        presetName: b.presetName ? String(b.presetName) : null,
      }),
    );
    for (const r of rooms) await saveRoom(r);
    return ok({ rooms: rooms.map(summarize) });
  });
}
