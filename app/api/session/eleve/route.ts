import { cookies } from "next/headers";
import { makeStudent, STUDENT_COOKIE } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Élève « connexion » : prénom + nom, gardés dans un cookie. */
export async function POST(req: Request) {
  return handle(async () => {
    const b = await body<{ prenom?: string; nom?: string }>(req);
    const s = makeStudent(String(b.prenom ?? ""), String(b.nom ?? ""));
    if (!s) return fail("Indique ton prénom et ton nom.");
    (await cookies()).set(STUDENT_COOKIE, encodeURIComponent(JSON.stringify({ prenom: s.prenom, nom: s.nom })), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return ok({ student: s });
  });
}

export async function DELETE() {
  (await cookies()).delete(STUDENT_COOKIE);
  return ok({ student: null });
}
