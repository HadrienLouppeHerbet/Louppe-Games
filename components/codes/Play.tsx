"use client";
import { useEffect, useState } from "react";
import Confetti from "@/components/Confetti";
import { Head, short, useRun, type Act } from "@/components/party/Shell";
import { PASS, TEAMS, type RoomView, type Team } from "@/lib/codes/logic";
import { useLang } from "@/lib/i18n";

export function CodesRules() {
  const { t } = useLang();
  return (
    <>
      <h3>🎯 {t("Le but", "The goal")}</h3>
      <p>{t("Retrouver tous les mots de ton équipe avant l'autre. L'équipe qui commence en a 9, l'autre 8.", "Find all your team's words before the other team. The starting team has 9, the other 8.")}</p>
      <h3>🕶️ {t("Le chef", "The chief")}</h3>
      <p>{t("Lui seul voit la couleur des mots. Il donne un indice d'un seul mot et un nombre : « Mer, 3 » veut dire que 3 mots vont avec « mer ». L'indice ne doit pas ressembler à un mot de la grille. Pendant que son équipe cherche, il ne dit rien !", "Only the chief sees the colours. They give a one-word clue and a number: “Sea, 3” means that 3 words go with “sea”. The clue can't look like a word on the grid. While the team is thinking, the chief stays silent!")}</p>
      <h3>🔎 {t("L'équipe", "The team")}</h3>
      <p>{t("Discutez, puis touchez un mot. Il est retourné quand plus de la moitié de l'équipe l'a choisi. Vous pouvez en essayer un de plus que le nombre donné, ou vous arrêter.", "Discuss, then tap a word. It is flipped when more than half of the team has picked it. You can try one more than the number given, or stop.")}</p>
      <ul>
        <li>{t("Un mot à vous : vous continuez.", "One of yours: keep going.")}</li>
        <li>{t("Un mot neutre ou de l'autre équipe : votre tour est fini.", "A neutral word or one of theirs: your turn is over.")}</li>
        <li>💣 {t("Le mot piégé : vous avez perdu !", "The trap word: you lose!")}</li>
      </ul>
    </>
  );
}
export const useTeam = () => { const { t } = useLang(); return (k: Team) => `${TEAMS[k].emoji} ${t(TEAMS[k].fr, TEAMS[k].en)}`; };

/** Salon : choix de l'équipe, chef volontaire. */
export function TeamPick({ room, act }: { room: RoomView; act: Act }) {
  const { t } = useLang(), team = useTeam(), { run, node, busy } = useRun(act);
  const me = room.me;
  return (
    <div className="card stack">
      <div className="cd-teams">
        {([0, 1] as Team[]).map((k) => (
          <div key={k} className={`cd-team t${k}`}><h3>{team(k)}</h3>
            <p>{room.players.filter((p) => p.team === k).map((p) => `${p.captain ? "🕶️ " : ""}${short(p.name)}`).join(", ") || "—"}</p>
            {me && <button className="btn small" disabled={busy || me.team === k} onClick={() => run({ action: "team", team: k })}>{me.team === k ? t("Ton équipe", "Your team") : t("Choisir", "Choose")}</button>}
          </div>
        ))}
      </div>
      {me && me.team !== null && <label className="ct-toggle"><span>🕶️ {t("Je veux être le chef", "I want to be the chief")}</span><input type="checkbox" role="switch" checked={me.captain} disabled={busy} onChange={(e) => run({ action: "captain", on: e.target.checked })} /></label>}
      {node}
      <p className="small muted" style={{ margin: 0 }}>{t("Sans choix de ta part, l'équipe et le chef sont tirés au sort.", "If you don't choose, team and chief are drawn at random.")}</p>
    </div>
  );
}
export function Bar({ room }: { room: RoomView }) {
  const team = useTeam();
  return <div className="cd-bar">{([0, 1] as Team[]).map((k) => <div key={k} className={`cd-side t${k} ${room.phase !== "end" && room.team === k ? "on" : ""}`}><b>{room.remaining[k]}</b><span>{team(k)}<small>{room.players.filter((p) => p.team === k).map((p) => `${p.captain ? "🕶️" : ""}${short(p.name)}`).join(", ")}</small></span></div>)}</div>;
}
export function Grid({ room, onPick }: { room: RoomView; onPick?: (i: number) => void }) {
  const { t } = useLang();
  const kinds = [t("Renards", "Foxes"), t("Hiboux", "Owls"), t("neutre", "neutral"), t("piège", "trap")];
  return (
    <div className="cd-grid" lang={room.packs.length === 1 && room.packs[0] === "anglais" ? "en" : "fr"}>
      {room.grid.map((g, i) => {
        const votes = room.players.filter((p) => room.votes[p.id] === i), long = Math.max(...g.w.split(/[ -]/).map((w) => w.length));
        return (
          <button key={i} type="button" disabled={!onPick || g.open} aria-pressed={!!room.me && room.votes[room.me.id] === i} aria-label={`${g.w}${g.k !== null ? `, ${kinds[g.k]}` : ""}${g.open ? `, ${t("retourné", "flipped")}` : ""}`}
            className={`cd-card ${g.k !== null ? `k${g.k}` : ""} ${g.open ? "open" : ""} ${long > 11 ? "xl" : long > 8 ? "l" : ""}`} onClick={() => onPick?.(i)}>
            <span>{g.w}</span>{g.k !== null && <i aria-hidden="true">{["🦊", "🦉", "", "💣"][g.k]}</i>}
            {votes.length > 0 && <em>{votes.slice(0, 3).map((p) => short(p.name).slice(0, 8)).join(" ")}{votes.length > 3 && ` +${votes.length - 3}`}</em>}
          </button>
        );
      })}
    </div>
  );
}
export function Status({ room }: { room: RoomView }) {
  const { t } = useLang(), k = room.team;
  if (room.phase === "end") {
    const w = room.winner!;
    return <div className={`cd-status t${w}`}><strong>🏆 {t(`Les ${TEAMS[w].fr} gagnent !`, `${TEAMS[w].en} win!`)} {TEAMS[w].emoji}</strong><span>{{ words: t("Tous leurs mots sont trouvés.", "All their words were found."), trap: t("L'autre équipe a touché le mot piégé.", "The other team hit the trap word."), left: t("L'autre équipe n'a plus assez de joueurs.", "The other team doesn't have enough players left."), stop: "" }[room.reason ?? "words"]}</span></div>;
  }
  return room.clue ? <div className={`cd-status t${k}`}><strong>« {room.clue.word} » · {room.clue.n}</strong><span>{t(`Les ${TEAMS[k].fr} cherchent`, `${TEAMS[k].en} are guessing`)} · {t(`encore ${room.left} essai${room.left > 1 ? "s" : ""}`, `${room.left} tr${room.left > 1 ? "ies" : "y"} left`)}</span></div>
    : <div className={`cd-status t${k}`}><strong>⏳ {t(`Le chef des ${TEAMS[k].fr} prépare un indice`, `The ${TEAMS[k].en}' chief is thinking of a clue…`)}</strong></div>;
}
export function Log({ room }: { room: RoomView }) {
  const { t } = useLang();
  return <ul className="cd-log">{[...room.log].reverse().map((l, i) => <li key={room.log.length - i} className={`t${l.team}`}>{TEAMS[l.team].emoji} {l.clue ? <b>« {l.clue} » {l.n}</b> : l.word ? <>{l.word} {l.kind === l.team ? "✅" : l.kind === 3 ? "💣" : l.kind === 2 ? "⬜" : TEAMS[l.kind as Team].emoji}</> : t("temps écoulé, pas d'indice", "time's up, no clue")}</li>)}</ul>;
}
export default function Play({ room, act }: { room: RoomView; act: Act }) {
  const { t } = useLang(), { run, node, busy } = useRun(act);
  const [word, setWord] = useState(""), [n, setN] = useState(2);
  const me = room.me!, myTurn = me.team === room.team, clue = room.phase === "clue" && myTurn && me.captain, guess = room.phase === "guess" && myTurn && !me.captain;
  useEffect(() => { setWord(""); setN(2); }, [room.phase, room.team]);
  const pass = Object.values(room.votes).filter((v) => v === PASS).length;
  return (
    <div className="cd-play">
      <Bar room={room} />
      <Status room={room} />
      {room.phase === "end" && room.winner === me.team && <Confetti />}
      <Grid room={room} onPick={guess && !busy ? (i) => run({ action: "vote", card: i }) : undefined} />
      {node}
      {clue && (
        <form className="cd-clue" onSubmit={(e) => { e.preventDefault(); run({ action: "clue", word, n }); }}>
          <input value={word} maxLength={24} autoComplete="off" placeholder={t("Ton indice (un seul mot)", "Your clue (a single word)")} aria-label={t("Ton indice", "Your clue")} onChange={(e) => setWord(e.target.value)} />
          <select value={n} aria-label={t("Nombre de mots", "Number of words")} onChange={(e) => setN(Number(e.target.value))}>{Array.from({ length: 9 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
          <button className="pt-btn" disabled={busy || word.trim().length < 2}>{t("Donner", "Give")}</button>
        </form>
      )}
      {guess && <button className={`pt-btn alt ${room.votes[me.id] === PASS ? "on" : ""}`} disabled={busy} onClick={() => run({ action: "vote", card: PASS })}>✋ {t("On s'arrête là", "Stop here")} ({pass}/{room.need})</button>}
      {room.phase !== "end" && <p className="cd-tip">{me.captain ? (clue ? t("Fais deviner tes mots avec un seul indice, et évite le piège 💣.", "Make them guess your words with a single clue, and avoid the trap 💣.") : t("Tu es le chef : garde le secret, ne dis rien !", "You are the chief: keep the secret, say nothing!")) : guess ? t(`Touche un mot : il est retourné quand ${room.need} joueur${room.need > 1 ? "s le choisissent" : " le choisit"}.`, `Tap a word: it is flipped when ${room.need} player${room.need > 1 ? "s pick" : " picks"} it.`) : myTurn ? t("Ton chef prépare un indice.", "Your chief is preparing a clue.") : t("C'est le tour de l'autre équipe.", "It's the other team's turn.")}</p>}
      <div className="pt-card cd-under"><Log room={room} /><div className="cd-me"><Head p={room.players.find((p) => p.id === me.id)!} size={40} /><span>{me.captain ? `🕶️ ${t("Chef des", "Chief of the")} ` : ""}{t(TEAMS[me.team ?? 0].fr, TEAMS[me.team ?? 0].en)}</span></div></div>
    </div>
  );
}
