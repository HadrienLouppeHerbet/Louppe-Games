/** Loup-Garou : les phrases du récit (noms courts, rôles avec leur article, morts racontées). */
import { withoutSurname } from "../firstName.ts";
import type { Lang } from "../i18n";
import type { Death, Role } from "./logic.ts";

/** Prénoms affichés ; deux élèves du même prénom : « Tom G. » et « Tom P. ». */
export function shortNames(players: { id: string; name: string }[]): Record<string, string> {
  const first = players.map((p) => withoutSurname(p.name));
  return Object.fromEntries(players.map((p, i) => {
    const rest = p.name.trim().slice(first[i].length).trim();
    return [p.id, rest && first.some((f, j) => j !== i && f.toLowerCase() === first[i].toLowerCase()) ? `${first[i]} ${rest[0]}.` : first[i]];
  }));
}

const WITH: Record<Role, [string, string]> = {
  wolf: ["un loup-garou", "a werewolf"],
  villager: ["un villageois", "a villager"],
  seer: ["la voyante", "the seer"],
  witch: ["la sorcière", "the witch"],
  hunter: ["le chasseur", "the hunter"],
  girl: ["la petite fille", "the little girl"],
};
export const aRole = (role: Role, lang: Lang = "fr") => WITH[role][lang === "fr" ? 0 : 1];

/** « Les loups ont dévoré Lucas. C'était un villageois. » */
export function deathLine(d: Pick<Death, "cause" | "role">, name: string, lang: Lang = "fr") {
  const how = {
    wolves: [`Les loups ont dévoré ${name}.`, `The werewolves ate ${name}.`],
    poison: [`La sorcière a empoisonné ${name}.`, `The witch poisoned ${name}.`],
    vote: [`Le village a éliminé ${name}.`, `The village voted ${name} out.`],
    hunter: [`Le chasseur a emporté ${name}.`, `The hunter took ${name} down.`],
    kicked: [`${name} a quitté la partie.`, `${name} left the game.`],
  }[d.cause];
  return lang === "fr" ? `${how[0]} C'était ${aRole(d.role)}.` : `${how[1]} They were ${aRole(d.role, "en")}.`;
}
