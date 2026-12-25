import { canSeeRankings, currentStudent, isAdmin, NO_RANKING } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { ranking, removeBest } from "@/lib/kart/records";
import { TRACKS } from "@/lib/kart/track";
import { getSchool } from "@/lib/school";

export const dynamic = "force-dynamic";

/** Classement de chaque circuit (meilleur temps de chaque élève inscrit). */
export async function GET() {
  return handle(async () => {
    if (!(await canSeeRankings())) return fail(NO_RANKING, 403);
    const [school, me] = await Promise.all([getSchool(), currentStudent()]);
    const students = new Map(school.students.map((s) => [s.id, s])), classes = new Map(school.classes.map((c) => [c.id, c.name]));
    const circuits = Object.fromEntries(await Promise.all(TRACKS.map(async (t) => [t.id, (await ranking(t.id, students)).map((r) => {
      const s = students.get(r.id)!;
      return { ...r, name: s.name, classe: classes.get(s.classId) ?? "", avatar: s.avatar };
    })])));
    return ok({ circuits, me: me?.id ?? null });
  });
}

/** Formateur : retire un temps ({ circuit, id }). */
export async function POST(req: Request) {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    const b = await body<{ circuit?: string; id?: string }>(req);
    if (!b.circuit || !b.id) return fail("Temps introuvable.");
    await removeBest(String(b.circuit), String(b.id));
    return ok({ done: true });
  });
}
