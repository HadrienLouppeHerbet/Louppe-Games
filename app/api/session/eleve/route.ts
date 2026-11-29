import { clearStudentSession, makeStudent, setStudentSession } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { isRegisteredName } from "@/lib/school";

export const dynamic = "force-dynamic";

/** Élève invité : prénom + nom, gardés dans un cookie. */
export async function POST(req: Request) {
  return handle(async () => {
    const b = await body<{ prenom?: string; nom?: string }>(req);
    const s = makeStudent(String(b.prenom ?? ""), String(b.nom ?? ""));
    if (!s) return fail("Indique ton prénom et ton nom.");
    if (await isRegisteredName(s.name)) return fail("Ce nom est celui d'un élève inscrit : connecte-toi dans « Élève inscrit » avec ton mot de passe.");
    await setStudentSession(s);
    return ok({ student: s });
  });
}

export async function DELETE() {
  await clearStudentSession();
  return ok({ student: null });
}
