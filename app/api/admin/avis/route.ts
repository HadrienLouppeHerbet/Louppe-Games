import { isAdmin } from "@/lib/auth";
import { allAvis, removeAvis, removeIdea } from "@/lib/avis";
import { body, fail, handle, ok } from "@/lib/http";
import { getSchool } from "@/lib/school";

export const dynamic = "force-dynamic";

/** Tous les avis et idées, avec le nom et la classe de l'élève. */
async function all() {
  const [data, school] = await Promise.all([allAvis(), getSchool()]);
  const classes = new Map(school.classes.map((c) => [c.id, c.name]));
  const who = new Map(school.students.map((s) => [s.id, `${s.name}${classes.has(s.classId) ? `, ${classes.get(s.classId)}` : ""}`]));
  const named = <T extends { by: string }>(x: T) => ({ ...x, name: who.get(x.by) ?? "?" });
  return { games: data.games.map((g) => ({ ...g, avis: g.avis.map(named) })), ideas: data.ideas.map(named) };
}

export async function GET() {
  return handle(async () => ((await isAdmin()) ? ok(await all()) : fail("Accès réservé au formateur.", 401)));
}

/** Retirer : { idea } une idée de jeu · { slug, by } l'avis d'un élève. */
export async function POST(req: Request) {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    const b = await body<{ idea?: unknown; slug?: unknown; by?: unknown }>(req);
    if (typeof b.idea === "string") await removeIdea(b.idea);
    else if (typeof b.slug === "string" && typeof b.by === "string") await removeAvis(b.slug, b.by);
    else return fail("Action inconnue.");
    return ok(await all());
  });
}
