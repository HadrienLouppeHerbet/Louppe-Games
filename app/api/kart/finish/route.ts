import { currentStudent } from "@/lib/auth";
import { addHistory } from "@/lib/history";
import { body, fail, handle, ok } from "@/lib/http";
import { circuitOf, formatCs, LEVEL_NAMES } from "@/lib/kart/race";
import { finishRun, GAME, KartError, ranking } from "@/lib/kart/records";
import { getSchool } from "@/lib/school";

export const dynamic = "force-dynamic";

/** Arrivée : { runId, log } → course rejouée par le serveur, record et place au classement du circuit. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await currentStudent(), b = await body<{ runId?: string; log?: unknown }>(req);
    let res;
    try {
      res = await finishRun(String(b.runId ?? ""), b.log, me);
    } catch (e) {
      if (e instanceof KartError) return fail(e.message);
      throw e;
    }
    if (me?.id) {
      const ids = new Set((await getSchool()).students.map((s) => s.id));
      res.rank = (await ranking(res.circuit)).filter((r) => ids.has(r.id)).findIndex((r) => r.id === me.id) + 1 || null;
      const name = circuitOf(res.circuit)!.name, nth = res.place === 1 ? "1er" : `${res.place}e`;
      await addHistory(me.id, {
        game: GAME, room: `Solo · ${name[0]}`, at: Date.now(), result: res.place === 1 ? "win" : "lose", players: 1, points: 0, place: res.place,
        detail: `🏁 ${formatCs(res.time)} · ${nth} sur 6 (${LEVEL_NAMES[res.level][0].toLowerCase()})${res.record ? " · record battu" : ""}`,
        detailEn: `🏁 ${formatCs(res.time)} · #${res.place} of 6 (${LEVEL_NAMES[res.level][1].toLowerCase()})${res.record ? " · new best time" : ""}`,
      }).catch((e) => console.error("historique", e));
    }
    return ok({ ...res, registered: !!me?.id });
  });
}
