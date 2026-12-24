import { currentStudent } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { KartError, startRun } from "@/lib/kart/records";
import { kv } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Lance une course : { circuit, car, level, rules } → graine et identifiant. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await currentStudent();
    if (!me) return fail("Connecte-toi d'abord avec ton prénom et ton nom.", 401);
    if ((await kv.incr(`rl:kart:${me.id ?? me.name}`, 3600)) > 120) return fail("Trop de parties d'un coup. Réessaie plus tard.", 429);
    try {
      return ok(await startRun(await body(req), me.id ?? null));
    } catch (e) {
      if (e instanceof KartError) return fail(e.message);
      throw e;
    }
  });
}
