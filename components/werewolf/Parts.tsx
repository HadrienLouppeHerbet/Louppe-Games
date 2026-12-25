"use client";
import { useLang, type Lang } from "@/lib/i18n";
import { ROLES, type Role, type RoomView } from "@/lib/werewolf/logic";
import { deathLine, shortNames } from "@/lib/werewolf/story";

export const nameOf = (room: RoomView, id: string | null | undefined) => (id && shortNames(room.players)[id]) || "?";
export const roleName = (role: Role, lang: Lang = "fr") => (lang === "fr" ? ROLES[role].name : ROLES[role].en);

/* eslint-disable @next/next/no-img-element */
export const RoleArt = ({ role, className = "lg-art" }: { role: Role; className?: string }) => <img className={className} src={`/werewolf/${role}.webp`} alt="" draggable={false} />;

/** Les morts du dernier lever du jour ou du dernier vote, en phrases. */
export function newsOf(room: RoomView, lang: Lang) {
  return room.deaths.filter((d) => room.lastDeaths.includes(d.playerId)).map((d) => deathLine(d, nameOf(room, d.playerId), lang));
}

/** Les six rôles et leur pouvoir ; ceux de la partie d'abord. */
export function RolesHelp({ room }: { room: RoomView }) {
  const { t, lang } = useLang();
  const count = (r: Role) => room.composition.filter((x) => x === r).length;
  return (
    <>
      <p>{t("La nuit, les loups-garous dévorent un villageois. Le jour, le village vote pour éliminer un suspect. Le village gagne quand il n'y a plus de loups ; les loups gagnent quand ils sont aussi nombreux que les autres.", "At night, the werewolves eat a villager. During the day, the village votes to eliminate a suspect. The village wins when no werewolf is left; the werewolves win when they are as many as the others.")}</p>
      <ul className="lg-roles">
        {(Object.keys(ROLES) as Role[]).sort((a, b) => Number(!count(a)) - Number(!count(b))).map((r) => (
          <li key={r} className={count(r) ? "" : "off"}>
            <RoleArt role={r} />
            <div><b>{roleName(r, lang)}</b> <span>{count(r) ? `× ${count(r)}` : t("pas dans cette partie", "not in this game")}</span><p>{lang === "fr" ? ROLES[r].text : ROLES[r].textEn}</p></div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** L'histoire de la partie : les morts dans l'ordre ; pour la voyante et le maître du jeu, les visions. */
export function Story({ room }: { room: RoomView }) {
  const { t, lang } = useLang();
  return (
    <>
      {room.deaths.length === 0 && <p>{t("Personne n'est mort pour l'instant.", "Nobody has died yet.")}</p>}
      <ul className="lg-story">
        {room.deaths.map((d) => (
          <li key={d.playerId}><RoleArt role={d.role} /><span><b>{d.cause === "wolves" || d.cause === "poison" ? t(`Nuit ${d.round}`, `Night ${d.round}`) : t(`Jour ${d.round}`, `Day ${d.round}`)}</b>{deathLine(d, nameOf(room, d.playerId), lang)}</span></li>
        ))}
      </ul>
      {room.visions.length > 0 && <h3>{t("Visions de la voyante", "The seer's visions")}</h3>}
      <ul className="lg-story">
        {room.visions.map((v) => <li key={v.round}><RoleArt role={v.role} /><span><b>{t(`Nuit ${v.round}`, `Night ${v.round}`)}</b>{nameOf(room, v.target)} : {roleName(v.role, lang)}</span></li>)}
      </ul>
    </>
  );
}
