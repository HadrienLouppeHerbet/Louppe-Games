/**
 * Niveau 4e : avant de révéler sa carte, le joueur complète une phrase en anglais
 * qui décrit ce que son bandit va faire, puis la dit à voix haute.
 */
import type { Card } from "./logic.ts";

export type Phrase = { before: string; after: string; answer: string; options: string[] };

type State = { car: number; floor: 0 | 1; dir: -1 | 1; stunned: boolean; status: string };

function build(before: string, answer: string, after: string, wrong: string[]): Omit<Phrase, "options"> & { wrong: string[] } {
  return { before, answer, after, wrong };
}

/** La phrase correspondant à la carte jouée dans la situation actuelle du bandit. */
export function phraseFor(card: Card, p: State, lastCar: number, seed: number): Phrase {
  let q;
  if (p.status === "ejected")
    q = card === "horse"
      ? build("I", "ride", "my horse back to the train!", ["fall", "climb", "turn"])
      : build("I", "fall", "behind the train…", ["ride", "climb", "shoot"]);
  else if (p.stunned)
    q = card === "reflex"
      ? build("I", "jump", "up and shoot!", ["turn", "ride", "fall"])
      : build("I", "get", "up.", ["shoot", "ride", "turn"]);
  else
    switch (card) {
      case "move": {
        const dest = p.car + p.dir;
        q = dest < 0 || dest > lastCar
          ? build("I", "jump", "off the train!", ["climb", "turn", "shoot"])
          : p.dir === -1
            ? build("I", "move", "forward.", ["go back", "jump", "shoot"])
            : build("I", "move", "to the next car.", ["turn", "shoot", "ride"]);
        break;
      }
      case "floor":
        q = p.floor === 0
          ? build("I", "climb", "up onto the roof.", ["shoot", "turn", "ride"])
          : build("I", "climb", "down into the car.", ["shoot", "turn", "ride"]);
        break;
      case "turn":
        q = build("I", "turn", "around.", ["shoot", "climb", "ride"]);
        break;
      case "shoot":
        q = build("I", "shoot", "at the bandit in front of me.", ["climb", "ride", "turn"]);
        break;
      case "reflex":
        q = build("I", "dive", "to the floor to dodge!", ["climb", "ride", "shoot"]);
        break;
      case "horse":
        q = build("I", "ride", "a horse to the locomotive.", ["climb", "turn", "shoot"]);
        break;
    }
  // ordre des réponses mélangé, mais stable pour une même carte
  const options = [q.answer, ...q.wrong];
  let s = (seed * 9301 + 49297) % 233280;
  for (let i = options.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return { before: q.before, after: q.after, answer: q.answer, options };
}
