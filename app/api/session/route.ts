import { adminConfigured, currentStudent, isAdmin, totpEnabled } from "@/lib/auth";
import { handle, ok } from "@/lib/http";
import { usingMemoryStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Who is connected (élève and/or formateur) + platform status. */
export async function GET() {
  return handle(async () =>
    ok({
      student: await currentStudent(),
      admin: await isAdmin(),
      configured: adminConfigured(),
      totp: await totpEnabled(),
      memoryStore: usingMemoryStore,
      production: process.env.NODE_ENV === "production",
    }),
  );
}
