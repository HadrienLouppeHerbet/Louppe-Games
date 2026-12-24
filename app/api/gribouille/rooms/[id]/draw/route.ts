/** Dessin en direct : le dessinateur envoie ses traits, les autres lisent la suite (`from` : ce qu'ils ont déjà). */
import { addDrawing, readDrawing } from "@/lib/gribouille/store";
import { body, handle, ok } from "@/lib/http";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
export async function GET(req: Request, { params }: Ctx) {
  const q = new URL(req.url).searchParams;
  return handle(async () => ok(await readDrawing((await params).id, q.get("k") ?? "", Number(q.get("from")) || 0)));
}
export async function POST(req: Request, { params }: Ctx) {
  return handle(async () => ok(await addDrawing((await params).id, await body(req))));
}
