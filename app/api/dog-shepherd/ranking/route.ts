import { canSeeRankings, currentStudent, isAdmin, isStaff, NO_RANKING } from "@/lib/auth";
import { contestRanking, inProgress, progress, ranking, removeBest } from "@/lib/dogshepherd/records";
import { CONTEST_MAPS } from "@/lib/dogshepherd/maps";
import { ALL_MODES, MODES, type Mode } from "@/lib/dogshepherd/sim";
import { body, fail, handle, ok } from "@/lib/http";
import { getSchool } from "@/lib/school";

export const dynamic = "force-dynamic";

/**
 * Classements de Dog Shepherd (un par mode : moyenne des 7 cartes, élèves qui les ont toutes réussies),
 * avec le nom et la classe des élèves ; `mine` : la progression de l'élève inscrit connecté ;
 * `pending` (formateur) : les élèves pas encore classés et leur nombre de cartes réussies.
 */
export async function GET() {
  return handle(async () => {
    if (!(await canSeeRankings())) return fail(NO_RANKING, 403);
    const [school, me, staff] = await Promise.all([getSchool(), currentStudent(), isStaff()]);
    const students = new Map(school.students.map((s) => [s.id, s]));
    const classes = new Map(school.classes.map((c) => [c.id, c.name]));
    const who = (id: string) => {
      const s = students.get(id)!;
      return { name: s.name, classe: classes.get(s.classId) ?? "", avatar: s.avatar };
    };
    const modes = Object.fromEntries(
      await Promise.all(MODES.map(async (mode) => [mode, (await ranking(mode)).filter((r) => students.has(r.id)).map((r) => ({ ...r, ...who(r.id) }))])),
    );
    const pending = staff
      ? Object.fromEntries(await Promise.all(MODES.map(async (mode) => [mode, (await inProgress(mode)).filter((r) => students.has(r.id)).map((r) => ({ ...r, ...who(r.id) }))])))
      : null;
    // Concours : un classement par carte (points, puis temps)
    const contest = Object.fromEntries(
      await Promise.all(CONTEST_MAPS.map(async (m) => [m.id, (await contestRanking(m.id)).filter((r) => students.has(r.id)).map((r) => ({ ...r, ...who(r.id) }))])),
    );
    return ok({ modes, contest, me: me?.id ?? null, mine: me?.id ? await progress(me.id) : null, pending });
  });
}

/** Formateur : retire un temps ({ mode, id, map }) ou tous les temps d'un élève dans un mode ({ mode, id }). */
export async function POST(req: Request) {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    const b = await body<{ mode?: string; id?: string; map?: string }>(req);
    const mode = ALL_MODES.find((m) => m === b.mode) as Mode | undefined;
    if (!mode || !b.id) return fail("Temps introuvable.");
    await removeBest(mode, String(b.id), b.map ? String(b.map) : undefined);
    return ok({ done: true });
  });
}
