import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminConfigured, checkPassword, isAdmin } from "@/lib/auth";
import { usingMemoryStore } from "@/lib/store";
import { body, fail, handle, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  return ok({
    admin: await isAdmin(),
    configured: adminConfigured(),
    memoryStore: usingMemoryStore,
    production: process.env.NODE_ENV === "production",
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const { password } = await body<{ password?: string }>(req);
    if (!adminConfigured()) return fail("ADMIN_PASSWORD n'est pas configuré sur Vercel.", 500);
    const session = checkPassword(String(password ?? ""));
    if (!session) {
      await new Promise((r) => setTimeout(r, 600));
      return fail("Mot de passe incorrect.", 401);
    }
    (await cookies()).set(ADMIN_COOKIE, session, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return ok({ admin: true });
  });
}

export async function DELETE() {
  (await cookies()).delete(ADMIN_COOKIE);
  return ok({ admin: false });
}
