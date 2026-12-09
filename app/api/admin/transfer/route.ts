import { isAdmin } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { exportAll, importAll } from "@/lib/transfer";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Export de toute la base (noms des élèves en clair) : un fichier à télécharger. */
export async function GET() {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    const day = new Date().toISOString().slice(0, 10);
    return new Response(JSON.stringify(await exportAll()), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="louppe-games-export-${day}.json"`,
        "Cache-Control": "no-store",
      },
    });
  });
}

/** Import d'un export : remplace toute la base. Refusé sur Vercel (l'ancien site). */
export async function POST(req: Request) {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    if (process.env.VERCEL) return fail("L'import se fait sur le nouveau serveur, pas sur l'ancien site.", 403);
    return ok(await importAll(await body(req)));
  });
}
