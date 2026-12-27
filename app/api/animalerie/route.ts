import { boards, getSaves, putSave } from "@/lib/animalerie/saves";
import { canSeeRankings, currentStudent, NO_RANKING } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { getSchool } from "@/lib/school";
import { kv } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Mes parties ({ saves, registered }) ; `?classement=1` : la meilleure partie de chaque inscrit, rangée aux pièces gagnées. */
export async function GET(req: Request) {
  return handle(async () => {
    if (new URL(req.url).searchParams.has("classement")) {
      if (!(await canSeeRankings())) return fail(NO_RANKING, 403);
      const [school, me] = await Promise.all([getSchool(), currentStudent()]), students = new Map(school.students.map((s) => [s.id, s])), classes = new Map(school.classes.map((c) => [c.id, c.name]));
      return ok({ rows: (await boards()).flatMap((r) => { const s = students.get(r.id); return s ? [{ ...r, name: s.name, classe: classes.get(s.classId) ?? "", avatar: s.avatar }] : []; }), me: me?.id ?? null });
    }
    const me = await currentStudent();
    return ok({ registered: !!me?.id, saves: me?.id ? await getSaves(me.id) : [] });
  });
}

/** Enregistre ou efface une partie : { slot: 0 à 2, save: sauvegarde ou null }. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await currentStudent();
    if (!me?.id) return fail("Réservé aux élèves inscrits.", 401);
    if ((await kv.incr(`rl:animalerie:${me.id}`, 3600)) > 600) return fail("Trop de demandes. Réessaie plus tard.", 429);
    const b = await body<{ slot?: unknown; save?: unknown }>(req);
    if (b.save === undefined) return fail("Sauvegarde invalide.");
    try { await putSave(me.id, Number(b.slot), b.save); } catch (e) { return fail(e instanceof Error ? e.message : "Sauvegarde invalide."); }
    return ok({ done: true });
  });
}
