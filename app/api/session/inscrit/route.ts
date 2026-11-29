import { clientIp, makeStudent, setStudentSession } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { checkStudentPassword, findStudent, register } from "@/lib/school";
import { kv } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Élève inscrit :
 * - { action: "login", studentId, password }
 * - { action: "register", prenom, nom, classId, password }
 */
export async function POST(req: Request) {
  return handle(async () => {
    const b = await body<{ action?: string; studentId?: string; password?: string; prenom?: string; nom?: string; classId?: string }>(req);
    const password = String(b.password ?? "");

    if (b.action === "register") {
      const s = makeStudent(String(b.prenom ?? ""), String(b.nom ?? ""));
      if (!s) return fail("Indique ton prénom et ton nom.");
      const ip = clientIp(req);
      if ((await kv.incr(`rl:register:${ip}`, 3600)) > 40) return fail("Trop d'inscriptions depuis cet appareil. Réessaie plus tard.", 429);
      const st = await register(s, String(b.classId ?? ""), password);
      await setStudentSession(st, st.id);
      return ok({ student: { prenom: st.prenom, nom: st.nom, name: st.name } });
    }

    const id = String(b.studentId ?? "");
    const st = await findStudent(id);
    if (!st) return fail("Choisis ton nom dans la liste.");
    const rl = `rl:eleve:${id}`;
    if (((await kv.get<number>(rl)) ?? 0) >= 10) return fail("Trop d'essais. Réessaie dans 15 minutes ou demande à ton formateur de réinitialiser ton mot de passe.", 429);
    if (!checkStudentPassword(st, password)) {
      await kv.incr(rl, 900);
      await new Promise((r) => setTimeout(r, 500));
      return fail("Mot de passe incorrect.", 401);
    }
    await kv.del(rl);
    await setStudentSession(st, st.id);
    return ok({ student: { prenom: st.prenom, nom: st.nom, name: st.name } });
  });
}
