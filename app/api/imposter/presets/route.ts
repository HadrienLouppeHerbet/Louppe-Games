import { isStaff } from "@/lib/auth";
import { body, fail, handle, ok } from "@/lib/http";
import { deletePreset, listPresets, PresetError, savePreset, type Preset } from "@/lib/imposter/presets";

export const dynamic = "force-dynamic";

const guard = async (fn: () => Promise<Response>) =>
  handle(async () => {
    if (!(await isStaff())) return fail("Accès réservé au formateur.", 401);
    try {
      return await fn();
    } catch (e) {
      if (e instanceof PresetError) return fail(e.message);
      throw e;
    }
  });

export async function GET() {
  return guard(async () => ok({ presets: await listPresets() }));
}

/** Crée ou met à jour (si `id`) une configuration. */
export async function POST(req: Request) {
  return guard(async () => ok({ preset: await savePreset(await body<Partial<Preset>>(req)) }));
}

export async function DELETE(req: Request) {
  return guard(async () => {
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return fail("Configuration manquante.");
    await deletePreset(id);
    return ok({ deleted: true });
  });
}
