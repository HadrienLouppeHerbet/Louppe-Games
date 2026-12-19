import { getReplay, mapRecords, REPLAY_MODES, type ReplayMode } from "@/lib/dogshepherd/records";
import { fail, handle, ok } from "@/lib/http";
import { getSchool } from "@/lib/school";

export const dynamic = "force-dynamic";

/**
 * Visionnage de Dog Shepherd.
 * - sans paramètre : le record de chaque carte dans chaque mode (Concours compris) (nom et classe de l'élève, partie enregistrée ou non) ;
 * - `?mode=…&map=…` : la partie du record (graine et commandes), pour la rejouer dans le navigateur.
 */
export async function GET(req: Request) {
  return handle(async () => {
    const school = await getSchool();
    const students = new Map(school.students.map((s) => [s.id, s]));
    const classes = new Map(school.classes.map((c) => [c.id, c.name]));
    const who = (id: string) => {
      const s = students.get(id);
      return s ? { name: s.name, classe: classes.get(s.classId) ?? "", avatar: s.avatar ?? null } : null;
    };
    const q = new URL(req.url).searchParams;
    if (q.has("map")) {
      const mode = REPLAY_MODES.find((m) => m === q.get("mode")) as ReplayMode | undefined;
      const r = mode ? await getReplay(mode, String(q.get("map"))) : null;
      const w = r && who(r.sid);
      if (!r || !w) return fail("Pas de partie enregistrée pour ce record.", 404);
      return ok({ map: r.map, mode: r.mode, dog: r.dog, seed: r.seed, tight: r.tight, ticks: r.ticks, points: r.points ?? 0, at: r.at, log: r.log, ...w });
    }
    const all = await mapRecords();
    const records = Object.fromEntries(
      REPLAY_MODES.map((mode) => [mode, all[mode].flatMap(({ sid, ...c }) => {
        const w = who(sid);
        return w ? [{ ...c, ...w }] : [];
      })]),
    );
    return ok({ records });
  });
}
