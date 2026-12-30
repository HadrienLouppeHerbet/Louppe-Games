import { currentStudent } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { newsFor, sawNews } from "@/lib/newsSeen";
import { findStudent } from "@/lib/school";

export const dynamic = "force-dynamic";

/** Numéros des nouveautés (lib/news.ts) sorties depuis le dernier passage de l'élève inscrit. */
export async function GET() {
  return handle(async () => {
    const me = await currentStudent(), st = me?.id ? await findStudent(me.id) : null;
    return st ? ok({ news: await newsFor(st.id, st.createdAt) }) : fail("Réservé aux élèves inscrits.", 401);
  });
}

/** L'élève a fermé la fenêtre : on ne la lui remontre plus. */
export async function POST() {
  return handle(async () => {
    const me = await currentStudent();
    if (!me?.id) return fail("Réservé aux élèves inscrits.", 401);
    await sawNews(me.id);
    return ok({ done: true });
  });
}
