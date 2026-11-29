import { NextResponse } from "next/server";
import { errorEn } from "./errors-en.ts";
import { GameError } from "./imposter/logic.ts";
import { NotFound } from "./imposter/repo.ts";

export const ok = (data: unknown, init?: ResponseInit) =>
  NextResponse.json(data, { ...init, headers: { "Cache-Control": "no-store", ...(init?.headers ?? {}) } });

/** Erreur JSON : `error` en français, `errorEn` en anglais quand une traduction existe. */
export const fail = (message: string, status = 400) => ok({ error: message, errorEn: errorEn(message) }, { status });

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof GameError) return fail(e.message, 400);
    if (e instanceof NotFound) return fail(e.message, 404);
    console.error(e);
    return fail(e instanceof Error ? e.message : "Erreur serveur", 500);
  }
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}
