"use client";
/** L'écran d'un joueur (ou d'un spectateur) pendant la partie. */
import { useState } from "react";
import { RestartIn } from "@/components/common";
import Confetti from "@/components/Confetti";
import { useRun, type Act } from "@/components/party/Shell";
import { useLang } from "@/lib/i18n";
import { ROLES, type RoomView } from "@/lib/werewolf/logic";
import { aRole } from "@/lib/werewolf/story";
import Fire from "./Fire";
import { nameOf, newsOf, RoleArt } from "./Parts";

const Eye = ({ off }: { off: boolean }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" /><circle cx="12" cy="12" r="2.6" />{off && <path d="M4 20L20 4" />}</svg>
);

/** Ma carte : mon rôle et ce que lui seul sait. Tout se cache d'un coup, pour les voisins trop curieux. */
function MyRole({ room, hidden, toggle }: { room: RoomView; hidden: boolean; toggle: () => void }) {
  const { t, lang } = useLang();
  const me = room.me!, role = me.role!, end = room.phase === "end";
  const pack = room.players.filter((p) => role === "wolf" && p.role === "wolf" && p.id !== me.id);
  const visions = role === "seer" ? [...room.visions].reverse() : [];
  let text = lang === "fr" ? ROLES[role].text : ROLES[role].textEn;
  if (role === "wolf" && pack.length) text = t(`Ta meute : ${pack.map((p) => nameOf(room, p.id)).join(", ")}.`, `Your pack: ${pack.map((p) => nameOf(room, p.id)).join(", ")}.`);
  if (room.witchInfo) text = `${room.witchInfo.victim ? t(`Cette nuit, les loups ont attaqué ${nameOf(room, room.witchInfo.victim)}.`, `Tonight, the werewolves attacked ${nameOf(room, room.witchInfo.victim)}.`) : t("Cette nuit, les loups n'ont attaqué personne.", "Tonight, the werewolves attacked nobody.")} ${t("Montre ton choix au maître du jeu.", "Show your choice to the game master.")}`;
  else if (role === "witch" && room.potions) text = room.potions.heal && room.potions.poison ? text : t(`Potion de vie : ${room.potions.heal ? "encore là" : "utilisée"}. Potion de mort : ${room.potions.poison ? "encore là" : "utilisée"}.`, `Healing potion: ${room.potions.heal ? "still there" : "used"}. Death potion: ${room.potions.poison ? "still there" : "used"}.`);
  const dead = !me.alive && !end;
  return (
    <section className={`lg-panel lg-card ${hidden ? "hid" : ROLES[role].team} ${me.alive || end ? "" : "dead"}`}>
      {hidden ? <span className="lg-art lg-q" aria-hidden="true">?</span> : <RoleArt role={role} />}
      <div>
        <h2>{hidden ? t("Rôle caché", "Hidden role") : <>{t(me.alive ? "Tu es " : "Tu étais ", me.alive ? "You are " : "You were ")}<span>{aRole(role, lang)}</span></>}</h2>
        {dead ? <p>{t("Tu es hors du jeu. Chut ! Regarde la suite.", "You are out of the game. Shh! Watch what happens.")}</p>
          : hidden ? <p>{t("Touche l'œil pour le revoir.", "Tap the eye to see it again.")}</p>
          : visions.length ? <p>{visions.slice(0, 2).map((v) => <span key={v.round}>{t(`${nameOf(room, v.target)} est `, `${nameOf(room, v.target)} is `)}<b>{aRole(v.role, lang)}</b>.</span>)}</p>
          : <p>{text}</p>}
      </div>
      <button type="button" className="lg-eye" aria-pressed={hidden} aria-label={hidden ? t("Montrer mon rôle", "Show my role") : t("Cacher mon rôle", "Hide my role")} onClick={toggle}><Eye off={!hidden} /></button>
    </section>
  );
}

export default function Player({ room, act }: { room: RoomView; act: Act }) {
  const { t, lang } = useLang(), { run, node, busy } = useRun(act);
  const [hidden, setHidden] = useState(false);
  const me = room.me, news = newsOf(room, lang), night = room.phase === "night", gm = room.gmName?.split(" ")[0] ?? t("Le maître du jeu", "The game master");
  const canVote = room.phase === "day" && !!me?.alive, voters = room.players.filter((p) => p.alive).length, votes = Object.keys(room.votes).length;
  const mine = me?.role && room.winner ? (ROLES[me.role].team === "wolves") === (room.winner === "wolves") : false;
  const told = news.length > 0 && <p>{news.join(" ")}</p>;

  let say = null;
  if (night) say = <>{told}<h2>{me?.alive ? t("Ferme les yeux", "Close your eyes") : t("Le village dort", "The village sleeps")}</h2>{me?.alive && <p>{t(`${gm} va t'appeler quand ce sera ton tour.`, `${gm} will call you when it is your turn.`)}</p>}</>;
  else if (room.phase === "day") say = <><p>{news.length ? news.join(" ") : t("Le village se réveille. Personne n'est mort cette nuit !", "The village wakes up. Nobody died tonight!")}</p><h2>{t("Qui est un loup-garou ?", "Who is a werewolf?")}</h2></>;
  else if (room.phase === "hunter") say = <>{told}<h2>{me?.id === room.hunterPending ? t("Montre au maître du jeu qui tu emportes", "Show the game master who you take down") : t(`${nameOf(room, room.hunterPending)} va emporter quelqu'un…`, `${nameOf(room, room.hunterPending)} will take someone down…`)}</h2></>;
  else say = <>{told}<h2>{room.winner === "wolves" ? t("Les loups-garous ont gagné !", "The werewolves win!") : t("Le village a gagné !", "The village wins!")}</h2><RestartIn at={room.restartAt} serverNow={room.serverNow} /></>;

  return (
    <>
      {room.phase === "end" && mine && <Confetti />}
      <Fire room={room} night={night || (room.phase === "end" && room.winner === "wolves")} say={say}
        marks={{
          votes: room.phase === "day", asleep: night, roles: room.phase === "end", chosen: room.phase === "day" ? room.myVote : room.phase === "hunter" ? room.hunterPending : null,
          secret: (id) => (!hidden && room.phase !== "end" && id !== me?.id ? (room.players.find((p) => p.id === id && p.alive)?.role ?? null) : null),
          pick: canVote ? { can: (id) => id !== me!.id && !!room.players.find((p) => p.id === id)?.alive, on: (id) => { if (!busy) run({ action: "vote", target: id }); }, label: (name) => t(`Voter contre ${name}`, `Vote against ${name}`) } : undefined,
        }}>
        <div className="lg-foot">
          {node}
          {me?.role && <MyRole room={room} hidden={hidden} toggle={() => setHidden(!hidden)} />}
          {!me && <section className="lg-panel lg-note"><p>{t("Tu regardes ce village en spectateur.", "You are watching this village as a spectator.")}</p></section>}
          {room.phase === "day" && (
            <section className="lg-panel lg-note lg-count">
              <h2>{t(`${votes} vote${votes > 1 ? "s" : ""} sur ${voters}`, `${votes} of ${voters} voted`)}</h2>
              {canVote && <p>{room.myVote ? t("Touche un autre joueur pour changer.", "Tap another player to change.") : t("Touche un joueur pour voter.", "Tap a player to vote.")}</p>}
            </section>
          )}
        </div>
      </Fire>
    </>
  );
}
