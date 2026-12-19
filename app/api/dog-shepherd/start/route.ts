import { currentStudent } from "@/lib/auth";
import { DogError, startRun } from "@/lib/dogshepherd/records";
import { TIGHT_NOW } from "@/lib/dogshepherd/sim";
import { body, fail, handle, ok } from "@/lib/http";
import { kv } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Lance une partie de Dog Shepherd : { map, mode, dog } → graine et identifiant de partie. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await currentStudent();
    if (!me) return fail("Connecte-toi d'abord avec ton prénom et ton nom.", 401);
    // au plus 120 parties lancées par heure et par joueur
    if ((await kv.incr(`rl:ds:${me.id ?? me.name}`, 3600)) > 120) return fail("Trop de parties d'un coup. Réessaie plus tard.", 429);
    const b = await body<{ map?: string; mode?: string; dog?: string; tight?: unknown }>(req);
    // page restée ouverte sur une ancienne version : elle placerait les brebis autrement (et plus facilement)
    if (b.mode !== "concours" && b.tight !== TIGHT_NOW) return fail("Le jeu a été mis à jour : recharge la page (F5) pour jouer.");
    try {
      return ok(await startRun(b, me.id ? { id: me.id, name: me.name } : { name: me.name }));
    } catch (e) {
      if (e instanceof DogError) return fail(e.message);
      throw e;
    }
  });
}
