import { cookies } from "next/headers";
import {
  ADMIN_COOKIE,
  adminConfigured,
  checkPassword,
  checkTotp,
  clearStudentSession,
  clientIp,
  loginBlocked,
  loginFailed,
} from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Connexion formateur : { password } ou { code } (appli d'authentification). */
export async function POST(req: Request) {
  return handle(async () => {
    const { password, code } = await body<{ password?: string; code?: string }>(req);
    if (!adminConfigured()) return fail("ADMIN_PASSWORD n'est pas configuré sur Vercel.", 500);
    const ip = clientIp(req);
    if (await loginBlocked(ip)) return fail("Trop de tentatives. Réessaie dans 15 minutes.", 429);

    const session = code ? await checkTotp(String(code)) : checkPassword(String(password ?? ""));
    if (!session) {
      await loginFailed(ip);
      await new Promise((r) => setTimeout(r, 600));
      return fail(code ? "Code incorrect ou expiré." : "Mot de passe incorrect.", 401);
    }
    (await cookies()).set(ADMIN_COOKIE, session, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    await clearStudentSession(); // se connecter en admin ferme la session joueur
    return ok({ admin: true });
  });
}

export async function DELETE() {
  (await cookies()).delete(ADMIN_COOKIE);
  return ok({ admin: false });
}
