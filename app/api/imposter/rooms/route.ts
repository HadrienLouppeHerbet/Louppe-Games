import { currentStudent, isStaff } from "@/lib/auth";
import { createHosted, hostedName, purgeHosted } from "@/lib/hosted";
import { body, fail, handle, ok } from "@/lib/http";
import { createRoom, summarize, viewFor, type ClueMode, type ImposterMode, type Room } from "@/lib/imposter/logic";
import { listRooms, readRoom, saveRoom } from "@/lib/imposter/repo";
import { cleanCategories, frenchWordsForCategories, parseWordList, wordsForCategories } from "@/lib/imposter/words";
import { withIdle } from "@/lib/presence";

export const dynamic = "force-dynamic";

/** Public list of rooms (students), or full views of every room (teacher, ?admin=1). */
export async function GET(req: Request) {
  return handle(async () => {
    await purgeHosted();
    const rooms = await listRooms();
    if (new URL(req.url).searchParams.get("admin") === "1" && (await isStaff())) {
      // apply pending time-based transitions (end of reveal screen)
      const fresh = await Promise.all(rooms.map((r) => (r.phase === "reveal" ? readRoom(r.id) : r)));
      return ok({ rooms: await Promise.all(fresh.filter((r): r is Room => !!r).map((r) => withIdle("imposter", r, { ...viewFor(r, null, true), host: r.host ?? null }))) });
    }
    return ok({ rooms: rooms.map((r) => ({ ...summarize(r), host: r.host ?? null })) });
  });
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Teacher creates one or several rooms. */
export async function POST(req: Request) {
  return handle(async () => {
    const staff = await isStaff();
    const student = staff ? null : await currentStudent();
    if (!staff && !student) return fail("Connecte-toi d'abord avec ton prénom et ton nom.", 401);
    const b = await body<{
      name?: string;
      count?: number;
      maxPlayers?: number;
      autoStart?: boolean;
      clueMode?: ClueMode;
      englishOnly?: boolean;
      imposterMode?: ImposterMode;
      imposterCount?: number;
      words?: string;
      presetName?: string | null;
      /** salle d'élève : catégories de mots choisies (aucune : toutes) */
      categories?: string[];
    }>(req);
    const options = {
      maxPlayers: Number(b.maxPlayers),
      autoStart: b.autoStart !== false,
      clueMode: b.clueMode === "oral" ? ("oral" as const) : ("written" as const),
      imposterMode: b.imposterMode === "category" || b.imposterMode === "decoy" ? b.imposterMode : ("nothing" as const),
      imposterCount: Math.floor(Number(b.imposterCount) || 1),
      englishOnly: b.englishOnly === true,
      customWords: parseWordList(String(b.words ?? "")),
      presetName: b.presetName ? String(b.presetName) : null,
    };
    // catégories de la liste intégrée (aucune : toutes) ; une liste de mots personnelle passe avant
    const catWords = wordsForCategories(cleanCategories(b.categories));
    if (!options.customWords.length) options.customWords = catWords;
    if (student) {
      // un élève crée une salle temporaire dont il est l'hôte (lancée par lui) : mots EN FRANÇAIS des catégories
      // choisies ; les mots anglais et la vérification « anglais uniquement » sont réservés aux salles du formateur
      const customWords = frenchWordsForCategories(cleanCategories(b.categories));
      const room = await createHosted("imposter", student.name, async () => {
        const r = createRoom({ ...options, name: hostedName(b.name, student.name), autoStart: false, customWords, presetName: null, englishOnly: false });
        r.host = student.name;
        await saveRoom(r);
        return r;
      });
      return ok({ rooms: [{ ...summarize(room), host: student.name }] });
    }
    const count = Math.min(10, Math.max(1, Math.floor(Number(b.count) || 1)));
    const base = String(b.name ?? "").trim() || "Groupe";

    let names = [base];
    if (count > 1) {
      // continue numbering after existing rooms, e.g. "Groupe 4", "Groupe 5"…
      const re = new RegExp(`^${escapeRe(base)} (\\d+)$`, "i");
      const used = (await listRooms()).map((r) => Number(re.exec(r.name)?.[1] ?? 0));
      const start = Math.max(0, ...used) + 1;
      names = Array.from({ length: count }, (_, i) => `${base} ${start + i}`);
    }

    const rooms = names.map((name) => createRoom({ ...options, name }));
    for (const r of rooms) await saveRoom(r);
    return ok({ rooms: rooms.map(summarize) });
  });
}
