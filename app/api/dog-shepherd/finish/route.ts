import { currentStudent } from "@/lib/auth";
import { DogError, finishRun, GAME } from "@/lib/dogshepherd/records";
import { mapById } from "@/lib/dogshepherd/maps";
import { formatTime, MODE_INFO } from "@/lib/dogshepherd/sim";
import { addHistory } from "@/lib/history";
import { body, fail, handle, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Fin d'une partie : { runId, log } → résultat vérifié par le serveur (rejeu) et place au classement. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await currentStudent();
    const b = await body<{ runId?: string; log?: unknown }>(req);
    let res;
    try {
      res = await finishRun(String(b.runId ?? ""), b.log, me);
    } catch (e) {
      if (e instanceof DogError) return fail(e.message);
      throw e;
    }
    if (me?.id && res.mode === "concours") {
      const map = mapById(res.map);
      const rank = res.rank ? ` · ${res.rank}${res.rank === 1 ? "er" : "e"} du classement` : "";
      await addHistory(me.id, {
        game: GAME,
        room: `Concours · ${map?.name.fr ?? res.map}`,
        at: Date.now(),
        result: (res.score ?? 0) > 0 ? "win" : "lose",
        players: 1,
        detail: `⭐ ${res.score ?? 0} points · ${formatTime(res.ticks)}${rank}`,
        detailEn: `⭐ ${res.score ?? 0} points · ${formatTime(res.ticks)}${res.rank ? ` · #${res.rank} on the leaderboard` : ""}`,
        points: 0,
        ...(res.rank ? { place: res.rank } : {}),
      }).catch((e) => console.error("historique", e));
    } else if (me?.id) {
      const map = mapById(res.map);
      const mode = MODE_INFO[res.mode];
      const where = `${mode.fr} · ${map?.name.fr ?? res.map}`;
      const whereEn = `${mode.en} · ${map?.name.en ?? res.map}`;
      const time = formatTime(res.ticks);
      // classé : sa place (moyenne des 7 cartes) ; sinon sa progression dans le mode
      const rank = res.rank ? ` · ${res.rank}${res.rank === 1 ? "er" : "e"} du classement` : ` · ${res.done}/${res.maps} cartes réussies`;
      const rankEn = res.rank ? ` · #${res.rank} on the leaderboard` : ` · ${res.done}/${res.maps} maps done`;
      await addHistory(me.id, {
        game: GAME,
        room: where,
        at: Date.now(),
        result: res.perfect ? "win" : res.saved > 0 ? "draw" : "lose",
        players: 1,
        detail: `🐑 ${res.saved}/${res.total} · ${time}${res.perfect ? rank : " · pas classé (brebis perdues)"}`,
        detailEn: `🐑 ${res.saved}/${res.total} · ${time}${res.perfect ? rankEn : " · not ranked (sheep lost)"}`,
        points: 0,
        ...(res.rank ? { place: res.rank } : {}),
      }).catch((e) => console.error("historique", e));
    }
    return ok({ ...res, registered: !!me?.id });
  });
}
