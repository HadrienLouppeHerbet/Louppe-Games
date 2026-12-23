/** Les Affreux : chaque action racontée en une phrase courte, avec son dessin. */
import { cardOf, CHEST, CONTROL, DATA, kind, type Event, type RoomView } from "@/lib/affreux/logic";
import { picOf } from "@/components/affreux/Cards";

type T = (fr: string, en: string) => string;
type P = RoomView["players"][number];
/** « Le château » → « au château » */
export const toPlace = (name: [string, string], t: T) => t(name[0].replace(/^Le /, "au ").replace(/^La /, "à la "), name[1].replace(/^The /, "to the "));
export const inPlace = (name: [string, string], t: T) => t(name[0].replace(/^Le /, "au ").replace(/^La /, "à la "), name[1].replace(/^The /, "in the "));

export type Line = { pic: string; e: string; text: string; /** c'est contre moi */ bad: boolean };
export function tell(ev: Event, players: P[], meId: string, nm: (id?: string | null) => string, t: T): Line | null {
  const a = players.find((p) => p.id === ev.by)?.villain, target = players.find((p) => p.id === ev.target), b = target?.villain;
  if (!a) return null;
  const place = (v: typeof a) => DATA[v!].spots[ev.spot ?? 0].name, name = (v: typeof a, c?: string) => (c ? `« ${cardOf(v!, c).name[t("0", "1") === "0" ? 0 : 1]} »` : "");
  const s = (n = 0) => (n > 1 ? "s" : "");
  const line = (pic: string, e: string, text: string, bad = false): Line => ({ pic, e, text, bad });
  switch (ev.type) {
    case "go": return line(`${a}-lieu${ev.spot}`, "👣", t(`va ${toPlace(place(a), t)}`, `goes ${toPlace(place(a), t)}`));
    case "coins": return line("a-coin", "🪙", t(`gagne ${ev.count} pièce${s(ev.count)}`, `gets ${ev.count} coin${s(ev.count)}`));
    case "throw": return line("a-throw", "🗑️", t(`change ${ev.count} carte${s(ev.count)}`, `swaps ${ev.count} card${s(ev.count)}`));
    case "move": return line(picOf(a, ev.card!), "👣", t(`déplace ${name(a, ev.card)} ${toPlace(place(a), t)}`, `moves ${name(a, ev.card)} ${toPlace(place(a), t)}`));
    case "fight": return line(picOf(a, ev.card!), "💨", t(`chasse ${name(a, ev.card)}`, `drives away ${name(a, ev.card)}`) + (ev.count ? t(` et perd ${ev.count} sbire${s(ev.count)}`, ` and loses ${ev.count} minion${s(ev.count)}`) : ""));
    case "play": {
      const c = cardOf(a, ev.card!), k = kind(ev.card!), pic = picOf(a, ev.card!);
      if (c.type === "ally") return line(pic, c.e, t(`pose ${name(a, ev.card)} ${inPlace(place(a), t)} (force ${c.str})`, `places ${name(a, ev.card)} ${inPlace(place(a), t)} (strength ${c.str})`));
      if (c.type === "goal") return line(pic, c.e, t(`pose ${name(a, ev.card)} : un pas vers son but !`, `places ${name(a, ev.card)}: one step closer to the goal!`));
      if (k === "gold") return line(pic, c.e, t("trouve un trésor : +3 pièces", "finds a treasure: +3 coins"));
      if (k === "chest") return line(pic, c.e, t(`ouvre un coffre : +${CHEST} pièces`, `opens a chest: +${CHEST} coins`));
      if (k === "invite") return line(pic, c.e, t(`invite ${name(a, ev.gone)} ${inPlace(place(a), t)}`, `invites ${name(a, ev.gone)} ${inPlace(place(a), t)}`));
      if (k === "idea") return line(pic, c.e, t("pioche 2 cartes", "draws 2 cards"));
      return line(pic, c.e, t(`balaie ${name(a, ev.gone)}`, `sweeps away ${name(a, ev.gone)}`));
    }
    case "pest": {
      if (!b) return null;
      const c = cardOf(b, ev.card!), k = kind(ev.card!), mine = ev.target === meId, who = nm(ev.target), pic = picOf(b, ev.card!);
      // pour la comtesse, un visiteur de plus est une chance
      if (c.type === "hero" && mine && b === "vampire") return line(pic, c.e, t(`t'envoie ${name(b, ev.card)} ${inPlace(place(b), t)} : à toi de le chasser !`, `sends you ${name(b, ev.card)} ${inPlace(place(b), t)}: scare them off!`));
      if (c.type === "hero") return line(pic, c.e, mine ? t(`t'envoie ${name(b, ev.card)} ${inPlace(place(b), t)} : 2 actions bloquées`, `sends you ${name(b, ev.card)} ${inPlace(place(b), t)}: 2 actions blocked`) : t(`envoie ${name(b, ev.card)} chez ${who}`, `sends ${name(b, ev.card)} to ${who}`), mine);
      if (k === "tax") return line(pic, c.e, mine ? t(`te fait perdre ${ev.count ?? CONTROL} pièce${s(ev.count)}`, `makes you lose ${ev.count ?? CONTROL} coin${s(ev.count)}`) : t(`fait perdre ${ev.count ?? CONTROL} pièce${s(ev.count)} à ${who}`, `makes ${who} lose ${ev.count ?? CONTROL} coin${s(ev.count)}`), mine);
      if (!ev.gone) return line(pic, c.e, mine ? t("essaie de te faire peur : aucun effet", "tries to scare you: no effect") : t(`essaie de faire peur à ${who} : aucun effet`, `tries to scare ${who}: no effect`), mine);
      return line(pic, c.e, mine ? t(`fait fuir ton sbire ${name(b, ev.gone)}`, `scares away your minion ${name(b, ev.gone)}`) : t(`fait fuir ${name(b, ev.gone)} de chez ${who}`, `scares away ${name(b, ev.gone)} from ${who}`), mine);
    }
  }
}
