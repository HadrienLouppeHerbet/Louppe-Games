import { adminConfigured, currentStudent, isAdmin, isStaffClass, totpEnabled } from "@/lib/auth";
import { handle, ok } from "@/lib/http";
import { usingMemoryStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Who is connected (élève and/or formateur) + platform status. */
export async function GET() {
  return handle(async () => {
    const student = await currentStudent();
    const admin = await isAdmin();
    return ok({
      student,
      admin,
      /** peut créer et piloter les salles (formateur, ou élève de la classe Formateur) */
      staff: admin || isStaffClass(student?.classe),
      configured: adminConfigured(),
      totp: await totpEnabled(),
      memoryStore: usingMemoryStore,
      production: process.env.NODE_ENV === "production",
    });
  });
}
