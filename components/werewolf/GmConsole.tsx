"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Modal, RestartIn } from "@/components/common";
import { useRun } from "@/components/party/Shell";
import { useLang } from "@/lib/i18n";
import { MIN_PLAYERS, type Role, type RoomView } from "@/lib/werewolf/logic";
import Fire from "./Fire";
import { nameOf, newsOf, RoleArt, roleName, Story } from "./Parts";

type Act = (body: Record<string, unknown>) => Promise<void>;

/** Le maître du jeu : le texte à lire en haut, il touche un joueur puis valide. Sert à l'élève MJ et au formateur. */
export default function GmConsole({ room, act, teacher }: { room: RoomView; act: Act; teacher?: boolean }) {
  const { t, lang } = useLang(), { run, node, busy } = useRun(act);
  const [pick, setPick] = useState<string | null>(null), [save, setSave] = useState(false), [memo, setMemo] = useState(false);
  // nouvelle étape : on repart de zéro
  useEffect(() => { setPick(null); setSave(false); }, [room.phase, room.nightStep, room.round, room.hunterPending]);

  const alive = room.players.filter((p) => p.alive), name = (id: string | null) => nameOf(room, id);
  const has = (role: string) => room.players.some((p) => p.role === role);

  if (room.phase === "lobby")
    return (
      <div className="stack">
        <div className="card stack">
          <p style={{ margin: 0 }}>{t("Attends que tout le monde soit là.", "Wait until everyone is here.")} {room.autoStart ? t("La partie démarre automatiquement quand la salle est complète.", "The game starts automatically when the room is full.") : ""}</p>
          <button className="btn" disabled={busy || room.players.length < MIN_PLAYERS} onClick={() => run({ action: "start" })}>{t(`Lancer la partie (${room.players.length} joueurs)`, `Start the game (${room.players.length} players)`)}</button>
          {node}
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>{t(`Joueurs (${room.players.length})`, `Players (${room.players.length})`)}</h3>
          {room.players.map((p) => <div key={p.id} className="row between lg-line"><b>{p.name}</b><button className="btn ghost small" disabled={busy} onClick={() => run({ action: "kick", target: p.id })}>{t("Retirer", "Remove")}</button></div>)}
        </div>
      </div>
    );

  const step = room.phase === "night" ? room.nightStep : room.phase, victim = room.night?.victim ?? null;
  const targets = alive.filter((p) => step === "seer" ? p.role !== "seer" : step === "wolves" ? p.role !== "wolf" : step === "witch" ? !!room.potions?.poison && p.role !== "witch" : step === "day" || step === "hunter").map((p) => p.id);
  // le jour, quand tout le monde a voté : le plus désigné est proposé d'office
  const top = Object.entries(room.tally).sort((a, b) => b[1] - a[1]);
  const lead = step === "day" && Object.keys(room.votes).length >= alive.length && top.length > 0 && top[0][1] !== top[1]?.[1] ? top[0][0] : null;
  const target = pick && targets.includes(pick) ? pick : lead;

  const go = (action: string, label: (n: string) => string) => (
    <button className="pt-btn" disabled={busy || !target} onClick={() => run({ action, target })}>{target ? label(name(target)) : t("Touche un joueur", "Tap a player")}</button>
  );
  const none = (action: string, label: string) => <button className="pt-btn alt" disabled={busy} onClick={() => run({ action, target: null })}>{label}</button>;
  const skip = <button className="pt-btn alt" disabled={busy} onClick={() => run({ action: "skip" })}>{t("Passer cette étape", "Skip this step")}</button>;

  let script: ReactNode = null, tools: ReactNode = null;
  if (step === "seer") {
    script = <>{room.round === 1 && t("La nuit tombe sur le village. ", "Night falls on the village. ")}{t("Tout le monde ferme les yeux. ", "Everyone closes their eyes. ")}<b>{t("Voyante, réveille-toi", "Seer, wake up")}</b> {t("et désigne le joueur dont tu veux connaître le rôle.", "and point to the player whose role you want to know.")}</>;
    tools = <>{go("seer", (n) => t(`Montrer le rôle de ${n}`, `Show ${n}'s role`))}{skip}<p>{t("Le rôle s'affiche en secret sur le téléphone de la voyante.", "The role appears secretly on the seer's phone.")}</p></>;
  } else if (step === "wolves") {
    script = <>{has("seer") ? t("Voyante, rendors-toi. ", "Seer, go back to sleep. ") : t("Tout le monde ferme les yeux. ", "Everyone closes their eyes. ")}<b>{t("Loups-garous, réveillez-vous", "Werewolves, wake up")}</b> {t("et choisissez votre victime en silence.", "and silently choose your victim.")}</>;
    tools = <>{go("wolves", (n) => t(`Les loups dévorent ${n}`, `The werewolves eat ${n}`))}{skip}</>;
  } else if (step === "witch") {
    script = <>{t("Loups-garous, rendormez-vous.", "Werewolves, go back to sleep.")} <b>{t("Sorcière, réveille-toi.", "Witch, wake up.")}</b> {t("Ton téléphone te montre la victime de cette nuit.", "Your phone shows you tonight's victim.")} {t("Veux-tu utiliser une potion ?", "Do you want to use a potion?")}</>;
    tools = (
      <>
        {victim && <p>{t("Victime des loups", "The werewolves' victim")} : <b>{name(victim)}</b></p>}
        {room.potions?.heal && victim && <button type="button" className={`pt-btn alt ${save ? "on" : ""}`} aria-pressed={save} onClick={() => setSave(!save)}>{save ? t(`${name(victim)} va survivre`, `${name(victim)} will survive`) : t(`Potion de vie : sauver ${name(victim)}`, `Healing potion: save ${name(victim)}`)}</button>}
        {room.potions?.poison && <p>{target ? <>{t("Potion de mort", "Death potion")} : <b>{name(target)}</b></> : t("Potion de mort : touche un joueur pour l'empoisonner.", "Death potion: tap a player to poison them.")}</p>}
        <button className="pt-btn" disabled={busy} onClick={() => run({ action: "witch", save, poison: target })}>{save || target ? t("Valider le choix de la sorcière", "Confirm the witch's choice") : t("Elle ne fait rien", "They do nothing")}</button>
      </>
    );
  } else if (step === "done") {
    script = <>{room.players.some((p) => p.role === "witch" && p.alive) && t("Sorcière, rendors-toi. ", "Witch, go back to sleep. ")}{t("La nuit se termine…", "The night is ending…")}</>;
    tools = <button className="pt-btn" disabled={busy} onClick={() => run({ action: "dawn" })}>{t("Lever le jour", "Start the day")}</button>;
  } else if (step === "day") {
    script = <><b>{t("Le village se réveille.", "The village wakes up.")}</b> {newsOf(room, lang).join(" ") || t("Personne n'est mort cette nuit !", "Nobody died tonight!")} {t("Débattez, puis votez sur vos téléphones.", "Discuss, then vote on your phones.")}</>;
    tools = <><p><b>{t(`${Object.keys(room.votes).length} votes sur ${alive.length}.`, `${Object.keys(room.votes).length} of ${alive.length} voted.`)}</b> {t("En cas d'égalité, c'est toi qui tranches.", "If there's a tie, you decide.")}</p>{go("lynch", (n) => t(`Éliminer ${n}`, `Eliminate ${n}`))}{none("lynch", t("Personne", "Nobody"))}</>;
  } else if (step === "hunter") {
    script = <><b>{name(room.hunterPending)}</b> {t("était le chasseur ! Avant de mourir, il tire une dernière flèche : qui emporte-t-il ?", "was the hunter! Before dying, they shoot one last arrow: who do they take down?")}</>;
    tools = <>{go("hunter", (n) => t(`Le chasseur emporte ${n}`, `The hunter takes ${n} down`))}{none("hunter", t("Il ne tire sur personne", "Shoots nobody"))}</>;
  } else {
    tools = <><button className="pt-btn" disabled={busy} onClick={() => run({ action: "start" })}>{t("Rejouer (nouveaux rôles)", "Play again (new roles)")}</button><button className="pt-btn alt" disabled={busy} onClick={() => run({ action: "lobby" })}>{t("Retour au salon", "Back to the lobby")}</button></>;
  }
  const night = room.phase === "night", when = night ? t(`Nuit ${room.round}`, `Night ${room.round}`) : t(`Jour ${room.round}`, `Day ${room.round}`);

  return (
    <>
      <Fire room={room} night={night || (step === "end" && room.winner === "wolves")}
        say={step === "end"
          ? <>{newsOf(room, lang).length > 0 && <p>{newsOf(room, lang).join(" ")}</p>}<h2>{room.winner === "wolves" ? t("Les loups-garous ont gagné !", "The werewolves win!") : t("Le village a gagné !", "The village wins!")}</h2><RestartIn at={room.restartAt} serverNow={room.serverNow} /></>
          : <><small>{when} · {t("à lire à voix haute", "read out loud")}</small><p className="lg-read">{script}</p></>}
        marks={{ roles: true, awake: ({ seer: "seer", wolves: "wolf", witch: "witch" } as Record<string, Role>)[step ?? ""] ?? null, votes: step === "day", chosen: target, pick: step === "end" || step === "done" ? undefined : { can: (id) => targets.includes(id), on: (id) => setPick(pick === id ? null : id), label: (n) => t(`Choisir ${n}`, `Choose ${n}`) } }}>
        <div className="lg-foot">
          {node}
          <section className="lg-panel lg-note lg-tools">{tools}<button type="button" className="lg-memo" onClick={() => setMemo(true)}>{t("Aide-mémoire", "Cheat sheet")}</button></section>
        </div>
      </Fire>
      {memo && (
        <Modal title={t("Aide-mémoire", "Cheat sheet")} onClose={() => setMemo(false)}>
          <h3 style={{ margin: 0 }}>{t(`Joueurs (${alive.length} en vie)`, `Players (${alive.length} alive)`)}</h3>
          <div>
            {room.players.map((p) => (
              <div key={p.id} className={`row between lg-line ${p.alive ? "" : "out"}`}>
                <span className="row" style={{ gap: 8 }}>{p.role && <RoleArt role={p.role} />}<b>{p.name}</b>{p.role && <span className="small">{roleName(p.role, lang)}</span>}</span>
                {teacher && p.alive && <button className="btn ghost small" disabled={busy} onClick={() => run({ action: "kick", target: p.id })}>{t("Retirer", "Remove")}</button>}
              </div>
            ))}
          </div>
          {room.potions && has("witch") && <p style={{ margin: 0 }}>{t(`Sorcière : potion de vie ${room.potions.heal ? "encore là" : "utilisée"}, potion de mort ${room.potions.poison ? "encore là" : "utilisée"}.`, `Witch: healing potion ${room.potions.heal ? "still there" : "used"}, death potion ${room.potions.poison ? "still there" : "used"}.`)}</p>}
          <Story room={room} />
        </Modal>
      )}
    </>
  );
}
