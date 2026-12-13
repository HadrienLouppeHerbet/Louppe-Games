import { currentStudent } from "@/lib/auth";
import { ping } from "@/lib/activity";
import { handle, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Signal de présence (une fois par minute, page visible) : temps passé sur le site des élèves inscrits. */
export async function POST() {
  return handle(async () => {
    const me = await currentStudent();
    if (me?.id) await ping(me.id);
    return ok({});
  });
}
