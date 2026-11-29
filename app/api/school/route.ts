import { handle, ok } from "@/lib/http";
import { publicList } from "@/lib/school";

export const dynamic = "force-dynamic";

/** Classes et élèves inscrits (pour l'écran de connexion). */
export async function GET() {
  return handle(async () => ok(await publicList()));
}
