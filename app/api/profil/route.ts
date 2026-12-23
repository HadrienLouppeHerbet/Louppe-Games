import { currentStudent } from "@/lib/auth";
import { withOpponents } from "@/lib/chess/replays";
import { body, fail, handle, ok } from "@/lib/http";
import { getHistory } from "@/lib/history";
import { changePassword, setAvatar, setChessSet, setFav, setNewPassword } from "@/lib/school";

export const dynamic = "force-dynamic";

/** Historique des parties de l'élève inscrit. */
export async function GET() {
  return handle(async () => {
    const me = await currentStudent();
    if (!me?.id) return fail("Réservé aux élèves inscrits.", 401);
    return ok({ history: await withOpponents(await getHistory(me.id), me.id) });
  });
}

/** Profil de l'élève inscrit : { action: "avatar", avatar }, { action: "chessSet", set }, { action: "fav", slug, on } ou { action: "password", old, new }. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await currentStudent();
    if (!me?.id) return fail("Réservé aux élèves inscrits.", 401);
    const b = await body<{ action?: string; avatar?: unknown; set?: unknown; slug?: unknown; on?: unknown; old?: string; new?: string }>(req);
    if (b.action === "avatar") return ok({ avatar: await setAvatar(me.id, b.avatar) });
    if (b.action === "chessSet") return ok({ set: await setChessSet(me.id, b.set) });
    if (b.action === "fav") return ok({ favs: await setFav(me.id, b.slug, b.on === true) });
    // après une réinitialisation par le formateur (« 1234 ») : nouveau mot de passe obligatoire
    if (b.action === "newPassword") {
      await setNewPassword(me.id, String(b.new ?? ""));
      return ok({ done: true });
    }
    if (b.action === "password") {
      await changePassword(me.id, String(b.old ?? ""), String(b.new ?? ""));
      return ok({ done: true });
    }
    return fail("Action inconnue.");
  });
}
