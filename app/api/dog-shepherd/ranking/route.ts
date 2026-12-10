import { currentStudent, isAdmin } from "@/lib/auth";
import { ranking, removeBest } from "@/lib/dogshepherd/records";
import { MODES, type Mode } from "@/lib/dogshepherd/sim";
import { body, fail, handle, ok } from "@/lib/http";
import { getSchool } from "@/lib/school";

export const dynamic = "force-dynamic";

/** Classements par temps de Dog Shepherd (un par mode), avec le nom et la classe des élèves. */
export async function GET() {
  return handle(async () => {
    const [school, me] = await Promise.all([getSchool(), currentStudent()]);
    const students = new Map(school.students.map((s) => [s.id, s]));
    const classes = new Map(school.classes.map((c) => [c.id, c.name]));
    const modes = Object.fromEntries(
      await Promise.all(
        MODES.map(async (mode) => [
          mode,
          (await ranking(mode))
            .filter((r) => students.has(r.id))
            .map((r) => {
              const s = students.get(r.id)!;
              return { ...r, name: s.name, classe: classes.get(s.classId) ?? "", avatar: s.avatar };
            }),
        ]),
      ),
    );
    return ok({ modes, me: me?.id ?? null });
  });
}

/** Formateur : retire un temps du classement ({ mode, id }). */
export async function POST(req: Request) {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    const b = await body<{ mode?: string; id?: string }>(req);
    const mode = MODES.find((m) => m === b.mode) as Mode | undefined;
    if (!mode || !b.id) return fail("Temps introuvable.");
    await removeBest(mode, String(b.id));
    return ok({ done: true });
  });
}
