import QRCode from "qrcode";
import { disableTotp, enableTotp, getPendingTotp, isAdmin, setPendingTotp, totpEnabled } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { generateSecret, otpauthUrl, verifyTotp } from "@/lib/totp";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    return ok({ enabled: await totpEnabled() });
  });
}

/** { action: "generate" | "enable" (code) | "disable" } */
export async function POST(req: Request) {
  return handle(async () => {
    if (!(await isAdmin())) return fail("Accès réservé au formateur.", 401);
    const b = await body<{ action?: string; code?: string }>(req);

    if (b.action === "generate") {
      const secret = generateSecret();
      await setPendingTotp(secret);
      const url = otpauthUrl(secret);
      const qr = await QRCode.toDataURL(url, { margin: 1, width: 240 });
      return ok({ secret, qr });
    }
    if (b.action === "enable") {
      const secret = await getPendingTotp();
      if (!secret) return fail("Le QR code a expiré, génère-en un nouveau.");
      if (verifyTotp(secret, String(b.code ?? "")) === null) return fail("Code incorrect. Vérifie l'heure de ton téléphone et réessaie.");
      await enableTotp(secret);
      return ok({ enabled: true });
    }
    if (b.action === "disable") {
      await disableTotp();
      return ok({ enabled: false });
    }
    return fail("Action inconnue.");
  });
}
