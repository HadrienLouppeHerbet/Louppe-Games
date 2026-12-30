import { currentStudent } from "@/lib/auth";
import { addIdea, myAvis, saveAvis } from "@/lib/avis";
import { body, fail, handle, ok } from "@/lib/http";
import { kv } from "@/lib/store";

export const dynamic = "force-dynamic";
const ONLY = "Réservé aux élèves inscrits.";

/** Mes avis : { mine: { [jeu]: avis } }. */
export async function GET() {
  return handle(async () => {
    const me = await currentStudent();
    return me?.id ? ok({ mine: await myAvis(me.id) }) : fail(ONLY, 401);
  });
}

/** { slug, fun?, duree?, plus?, idee? } : avis sur un jeu · { nouveau } : idée de nouveau jeu. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await currentStudent();
    if (!me?.id) return fail(ONLY, 401);
    if ((await kv.incr(`rl:avis:${me.id}`, 3600)) > 60) return fail("Trop de demandes. Réessaie plus tard.", 429);
    const b = await body<Record<string, unknown>>(req);
    if ("nouveau" in b) { await addIdea(me.id, b.nouveau); return ok({ done: true }); }
    return ok({ avis: await saveAvis(me.id, b.slug, b) });
  });
}
