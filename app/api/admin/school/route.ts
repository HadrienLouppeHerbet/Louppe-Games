import { isAdmin, makeStudent } from "@/lib/auth";
import { deleteAvis } from "@/lib/avis";
import { deleteNewsSeen } from "@/lib/newsSeen";
import { deleteHistory } from "@/lib/history";
import { deletePoints } from "@/lib/points";
import { deleteToboggan } from "@/lib/toboggan/saves";
import { deleteDogRecords } from "@/lib/dogshepherd/records";
import { deleteKartRecords } from "@/lib/kart/records";
import { deleteRating } from "@/lib/chess/rating";
import { forgetInGames } from "@/lib/chess/replays";
import { body, fail, handle, ok } from "@/lib/http";
import { adminList, createClass, deleteClass, deleteStudent, moveStudent, renameClass, renameStudent, resetPassword } from "@/lib/school";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    return ok(await adminList());
  });
}

/** Actions du formateur sur les classes et les élèves inscrits. */
export async function POST(req: Request) {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    const b = await body<{ action?: string; id?: string; name?: string; classId?: string; prenom?: string; nom?: string }>(req);
    const id = String(b.id ?? "");
    switch (b.action) {
      case "createClass":
        await createClass(String(b.name ?? ""));
        break;
      case "renameClass":
        await renameClass(id, String(b.name ?? ""));
        break;
      case "deleteClass":
        await deleteClass(id);
        break;
      case "resetPassword":
        return ok({ ...(await adminList()), password: await resetPassword(id) });
      case "renameStudent": {
        const s = makeStudent(String(b.prenom ?? ""), String(b.nom ?? ""));
        if (!s) return fail("Indique le prénom (2 lettres au moins) et le nom.");
        await renameStudent(id, s);
        break;
      }
      case "moveStudent":
        await moveStudent(id, String(b.classId ?? ""));
        break;
      case "deleteStudent":
        await deleteStudent(id);
        await deleteHistory(id);
        await deletePoints(id);
        await deleteToboggan(id);
        await deleteAvis(id);
        await deleteNewsSeen(id);
        await deleteDogRecords(id);
        await deleteKartRecords(id);
        await deleteRating(id);
        await forgetInGames(id);
        break;
      default:
        return fail("Action inconnue.");
    }
    return ok(await adminList());
  });
}
