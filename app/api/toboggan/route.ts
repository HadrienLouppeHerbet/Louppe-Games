import { canSeeRankings, currentStudent, isStaff, NO_RANKING } from "@/lib/auth";
import { isSoon } from "@/lib/games";
import { body, fail, handle, ok } from "@/lib/http";
import { getSchool } from "@/lib/school";
import { kv } from "@/lib/store";
import { boards, choose, finishRun, getSave, mapParam, startRun } from "@/lib/toboggan/saves";

export const dynamic = "force-dynamic";

/** Jeu pas encore ouvert : réservé au formateur sur le site en ligne. */
const closed = async () => isSoon("toboggan") && process.env.NODE_ENV === "production" && !(await isStaff());
const SOON = "Ce jeu arrive bientôt.";

/** Ma cagnotte ({ save, registered }) ; `?classement=<carte>` : la plus longue descente de chaque inscrit sur cette carte. */
export async function GET(req: Request) {
  return handle(async () => {
    if (await closed()) return fail(SOON, 403);
    const q = new URL(req.url).searchParams;
    if (q.has("classement")) {
      if (!(await canSeeRankings())) return fail(NO_RANKING, 403);
      const [school, me] = await Promise.all([getSchool(), currentStudent()]), students = new Map(school.students.map((s) => [s.id, s])), classes = new Map(school.classes.map((c) => [c.id, c.name]));
      return ok({ rows: (await boards(mapParam(q.get("classement")))).flatMap((r) => { const s = students.get(r.id); return s ? [{ ...r, name: s.name, classe: classes.get(s.classId) ?? "" }] : []; }), me: me?.id ?? null });
    }
    const me = await currentStudent();
    return ok({ registered: !!me?.id, save: me?.id ? await getSave(me.id) : null });
  });
}

/** { do: "start", map } · { do: "finish", run, dist, coins } · { do: "pick", kind: "skin" | "map", id, buy } */
export async function POST(req: Request) {
  return handle(async () => {
    if (await closed()) return fail(SOON, 403);
    const me = await currentStudent();
    if (!me?.id) return fail("Réservé aux élèves inscrits.", 401);
    if ((await kv.incr(`rl:toboggan:${me.id}`, 3600)) > 1200) return fail("Trop de demandes. Réessaie plus tard.", 429);
    const b = await body<Record<string, unknown>>(req);
    try {
      if (b.do === "start") return ok(await startRun(me.id, b.map));
      if (b.do === "finish") return ok(await finishRun(me.id, b.run, b.dist, b.coins));
      if (b.do === "pick" && (b.kind === "skin" || b.kind === "map")) return ok({ save: await choose(me.id, b.kind, b.id, b.buy === true) });
    } catch (e) { return fail(e instanceof Error ? e.message : "Demande invalide."); }
    return fail("Demande invalide.");
  });
}
