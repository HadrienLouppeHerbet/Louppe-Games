import { currentStudent, isStaff } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { deleteList, getLists, saveList } from "@/lib/party/lists";

export const dynamic = "force-dynamic";
export async function GET() {
  return handle(async () => ((await isStaff()) || (await currentStudent()) ? ok({ lists: await getLists() }) : fail("Connecte-toi d'abord avec ton prénom et ton nom.", 401)));
}
export async function POST(req: Request) {
  return handle(async () => {
    if (!(await isStaff())) return fail("Accès réservé au formateur.", 401);
    const b = await body(req);
    return ok({ lists: b.action === "delete" ? await deleteList(b.id) : await saveList(b) });
  });
}
