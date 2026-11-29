import { currentStudent } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { getHistory } from "@/lib/history";
import { changePassword, setAvatar } from "@/lib/school";

export const dynamic = "force-dynamic";

/** Historique des parties de l'élève inscrit (et son crédit… toujours à 0 €). */
export async function GET() {
  return handle(async () => {
    const me = await currentStudent();
    if (!me?.id) return fail("Réservé aux élèves inscrits.", 401);
    return ok({ history: await getHistory(me.id), credit: 0 });
  });
}

/** Profil de l'élève inscrit : { action: "avatar", avatar } ou { action: "password", old, new }. */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await currentStudent();
    if (!me?.id) return fail("Réservé aux élèves inscrits.", 401);
    const b = await body<{ action?: string; avatar?: unknown; old?: string; new?: string }>(req);
    if (b.action === "avatar") return ok({ avatar: await setAvatar(me.id, b.avatar) });
    if (b.action === "password") {
      await changePassword(me.id, String(b.old ?? ""), String(b.new ?? ""));
      return ok({ done: true });
    }
    return fail("Action inconnue.");
  });
}
