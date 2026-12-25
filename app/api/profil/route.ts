import { currentStudent, updateGuest } from "@/lib/auth";
import { isChessSet } from "@/lib/chess/sets";
import { withOpponents } from "@/lib/chess/replays";
import { body, fail, handle, ok } from "@/lib/http";
import { getHistory } from "@/lib/history";
import { changePassword, setAvatar, setChessSet, setFav, setNewPassword, setTheme } from "@/lib/school";
import { countGuestTheme } from "@/lib/themeStats";
import { isTheme } from "@/lib/themes";

export const dynamic = "force-dynamic";

/** Historique des parties de l'élève inscrit. */
export async function GET() {
  return handle(async () => {
    const me = await currentStudent();
    if (!me?.id) return fail("Réservé aux élèves inscrits.", 401);
    return ok({ history: await withOpponents(await getHistory(me.id), me.id) });
  });
}

/**
 * Pour tous (un invité garde ses choix dans son cookie) : { action: "theme", theme }, { action: "chessSet", set }.
 * Élève inscrit : { action: "avatar", avatar }, { action: "fav", slug, on } ou { action: "password", old, new }.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const me = await currentStudent();
    if (!me) return fail("Connecte-toi d'abord avec ton prénom et ton nom.", 401);
    const b = await body<{ action?: string; avatar?: unknown; theme?: unknown; set?: unknown; slug?: unknown; on?: unknown; old?: string; new?: string }>(req);
    if (!me.id) {
      if (b.action === "theme" && isTheme(b.theme)) {
        const before = await updateGuest({ theme: b.theme });
        await countGuestTheme(before?.theme, b.theme);
        return ok({ theme: b.theme });
      }
      if (b.action === "chessSet" && isChessSet(b.set)) {
        await updateGuest({ chessSet: b.set });
        return ok({ set: b.set });
      }
      return fail("Réservé aux élèves inscrits.", 401);
    }
    if (b.action === "theme") return ok({ theme: await setTheme(me.id, b.theme) });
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
