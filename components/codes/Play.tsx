"use client";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Modal } from "@/components/common";
import Confetti from "@/components/Confetti";
import { short, useRun, type Act } from "@/components/party/Shell";
import { PASS, TEAMS, type RoomView, type Team } from "@/lib/codes/logic";
import { cutWord } from "@/lib/codes/cut";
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
/** « Hugo » : le chef d'une équipe. */
const chief = (r: RoomView, k: Team) => short(r.players.find((p) => p.team === k && p.captain)?.name ?? "?");
/* eslint-disable @next/next/no-img-element */
const TeamHead = ({ k }: { k: Team }) => <img className="cd-head" src={`/codes/tete${k}.webp`} alt="" draggable={false} />;
const Bomb = () => <svg className="cd-head" viewBox="0 0 48 48" aria-hidden="true"><circle cx="21" cy="29" r="15" fill="#3a3650" stroke="#fff" strokeWidth="2.5" /><path d="M31 18l5-5" stroke="#fff" strokeWidth="5" strokeLinecap="round" /><path d="M40 2l1.6 5.4L47 9l-5.4 1.6L40 16l-1.6-5.4L33 9l5.4-1.6z" fill="#ffc93c" /><path d="M12 27a9 9 0 0 1 6-7" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" /></svg>;

/** Salon : choix de l'équipe, chef volontaire. */
export function TeamPick({ room, act }: { room: RoomView; act: Act }) {
  const { t } = useLang(), { run, node, busy } = useRun(act);
  const me = room.me;
  return (
    <div className="card stack">
      <div className="cd-teams">
        {([0, 1] as Team[]).map((k) => (
          <div key={k} className={`cd-team t${k} ${me?.team === k ? "mine" : ""}`}>
            <img src={`/codes/chef${k}.webp`} alt="" draggable={false} />
            <div><h3>{t(TEAMS[k].fr, TEAMS[k].en)}</h3>
              <p>{room.players.filter((p) => p.team === k).map((p) => `${short(p.name)}${p.captain ? ` (${t("chef", "chief")})` : ""}`).join(", ") || t("Personne pour l'instant", "Nobody yet")}</p>
              {me && <button className="btn small" disabled={busy || me.team === k} onClick={() => run({ action: "team", team: k })}>{me.team === k ? t("Ton équipe", "Your team") : t("Choisir", "Choose")}</button>}
            </div>
          </div>
        ))}
      </div>
      {me && me.team !== null && <label className="ct-toggle"><span>{t("Je veux être le chef", "I want to be the chief")}</span><input type="checkbox" role="switch" checked={me.captain} disabled={busy} onChange={(e) => run({ action: "captain", on: e.target.checked })} /></label>}
      {node}
      <p className="small muted" style={{ margin: 0 }}>{t("Sans choix de ta part, l'équipe et le chef sont tirés au sort.", "If you don't choose, team and chief are drawn at random.")}</p>
    </div>
  );
}
/** Une équipe : son chef, les mots qui restent à trouver, ses joueurs. */
function Side({ room, k }: { room: RoomView; k: Team }) {
  const { t } = useLang();
  const total = room.grid.filter((g) => g.k === k && g.open).length + room.remaining[k], left = room.remaining[k];
  const on = room.phase === "end" ? room.winner === k : room.team === k;
  return (
    <section className={`cd-side t${k} ${on ? "on" : ""}`}>
      <img src={`/codes/chef${k}.webp`} alt="" draggable={false} />
      <div className="cd-plate">
        {room.me?.team === k && <span className="cd-mine">{t("Ton équipe", "Your team")}</span>}
        <div className="cd-count"><b>{left}</b><h2>{t(TEAMS[k].fr, TEAMS[k].en)}<small>{t(left > 1 ? "mots à trouver" : "mot à trouver", left > 1 ? "words to find" : "word to find")}</small></h2></div>
        <div className="cd-pips" aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} className={i < total - left ? "on" : ""} />)}</div>
        <p>{t("Chef", "Chief")} : {chief(room, k)}<br />{room.players.filter((p) => p.team === k && !p.captain).map((p) => short(p.name)).join(", ")}</p>
      </div>
    </section>
  );
}
export function Grid({ room, onPick }: { room: RoomView; onPick?: (i: number) => void }) {
  const { t } = useLang();
  const kinds = [t("Renards", "Foxes"), t("Hiboux", "Owls"), t("neutre", "neutral"), t("piège", "trap")];
  return (
    <div className="cd-grid" lang={room.packs.length === 1 && room.packs[0] === "anglais" ? "en" : "fr"}>
      {room.grid.map((g, i) => {
        const votes = room.players.filter((p) => room.votes[p.id] === i), parts = g.w.split(/(?<=[ -])/).map(cutWord);
        const long = Math.max(7, ...parts.map((x) => x.join("").trim().length)), half = Math.max(7, ...parts.flatMap((x) => x.map((y, k) => y.trim().length + (k < x.length - 1 ? 1 : 0))));
        return (
          <button key={i} type="button" disabled={!onPick || g.open} aria-pressed={!!room.me && room.votes[room.me.id] === i} aria-label={`${g.w}${g.k !== null ? `, ${kinds[g.k]}` : ""}${g.open ? `, ${t("retourné", "flipped")}` : ""}${votes.length ? `, ${votes.map((p) => short(p.name)).join(", ")}` : ""}`}
            className={`cd-card ${g.k !== null ? `k${g.k}` : ""} ${g.open ? "open" : ""} ${votes.length ? "voted" : ""}`} style={{ "--len": long, "--half": half } as CSSProperties} onClick={() => onPick?.(i)}>
            {g.k === 3 ? <Bomb /> : g.k !== null && g.k !== 2 && <TeamHead k={g.k} />}
            <span>{parts.map((x) => x.join("\u00AD")).join("")}</span>
            {votes.length > 0 && <em>{votes.slice(0, 2).map((p) => short(p.name).slice(0, 8)).join(" ")}{votes.length > 2 && ` +${votes.length - 2}`}</em>}
          </button>
        );
      })}
    </div>
  );
}
/** La bulle du chef : son indice, ou ce qu'on attend. */
export function Bubble({ room }: { room: RoomView }) {
  const { t } = useLang(), k = room.phase === "end" ? room.winner! : room.team;
  if (room.phase === "end")
    return <div className={`cd-bubble t${k} msg`} role="status"><strong>{t(`Les ${TEAMS[k].fr} gagnent !`, `${TEAMS[k].en} win!`)}</strong><span>{{ words: t("Tous leurs mots sont trouvés.", "All their words were found."), trap: t("L'autre équipe a touché le mot piégé.", "The other team hit the trap word."), left: t("L'autre équipe n'a plus assez de joueurs.", "The other team doesn't have enough players left."), stop: "" }[room.reason ?? "words"]}</span></div>;
  const mine = room.me?.captain && room.me.team === k;
  if (!room.clue)
    return <div className={`cd-bubble t${k} msg`} role="status"><strong>{mine ? t("À toi de donner un indice !", "Your turn to give a clue!") : t(`${chief(room, k)} prépare un indice…`, `${chief(room, k)} is thinking of a clue…`)}</strong></div>;
  const { word, n } = room.clue;
  return (
    <div className={`cd-bubble t${k}`} role="status">
      <div className="cd-word"><span>{t(`${chief(room, k)} dit`, `${chief(room, k)} says`)}</span><strong className={word.length > 14 ? "xl" : word.length > 7 ? "l" : ""}>{word}</strong></div>
      <b className="cd-n" aria-label={t(`${n} mot${n > 1 ? "s" : ""}`, `${n} word${n > 1 ? "s" : ""}`)}>{n}</b>
      <div className="cd-tries"><span>{t(`Encore ${room.left} essai${room.left > 1 ? "s" : ""}`, `${room.left} tr${room.left > 1 ? "ies" : "y"} left`)}</span><div aria-hidden="true">{Array.from({ length: n + 1 }, (_, i) => <i key={i} className={i < room.left ? "on" : ""} />)}</div></div>
    </div>
  );
}
/** Les toits : le ciel prend la couleur de l'équipe qui joue. Sert aux joueurs et à l'écran de classe. */
export function Board({ room, onPick, children }: { room: RoomView; onPick?: (i: number) => void; children?: ReactNode }) {
  return (
    <div className={`cd-play turn${room.phase === "end" ? room.winner : room.team}`}>
      <div className="cd-sky" aria-hidden="true"><i /></div>
      <Side room={room} k={0} />
      <Bubble room={room} />
      <Side room={room} k={1} />
      <Grid room={room} onPick={onPick} />
      {children && <div className="cd-foot">{children}</div>}
    </div>
  );
}
export function Log({ room }: { room: RoomView }) {
  const { t } = useLang();
  if (!room.log.length) return <p>{t("Aucun indice pour l'instant.", "No clue yet.")}</p>;
  const kind = (k: number | undefined) => k === 3 ? t("piège", "trap") : k === 2 ? t("neutre", "neutral") : t(TEAMS[k as Team].fr, TEAMS[k as Team].en);
  return <ul className="cd-log">{[...room.log].reverse().map((l, i) => <li key={room.log.length - i} className={`t${l.team} ${l.clue ? "clue" : ""}`}><TeamHead k={l.team} />{l.clue ? <b>{l.clue} · {l.n}</b> : l.word ? <span>{l.word}<small>{kind(l.kind)}</small></span> : <span>{t("temps écoulé, pas d'indice", "time's up, no clue")}</span>}</li>)}</ul>;
}
export default function Play({ room, act }: { room: RoomView; act: Act }) {
  const { t } = useLang(), { run, node, busy } = useRun(act);
  const [word, setWord] = useState(""), [n, setN] = useState(2), [log, setLog] = useState(false);
  const me = room.me!, myTurn = me.team === room.team, clue = room.phase === "clue" && myTurn && me.captain, guess = room.phase === "guess" && myTurn && !me.captain;
  useEffect(() => { setWord(""); setN(2); }, [room.phase, room.team]);
  const pass = Object.values(room.votes).filter((v) => v === PASS).length;
  return (
    <>
      {room.phase === "end" && room.winner === me.team && <Confetti />}
      <Board room={room} onPick={guess && !busy ? (i) => run({ action: "vote", card: i }) : undefined}>
        {node}
        {room.phase !== "end" && <p className="cd-tip">{me.captain ? (clue ? t("Un seul indice pour plusieurs mots, et évite le piège !", "One clue for several words, and avoid the trap!") : t("Tu es le chef : garde le secret, ne dis rien !", "You are the chief: keep the secret, say nothing!")) : guess ? t(`Touche un mot : à ${room.need} vote${room.need > 1 ? "s" : ""}, il se retourne.`, `Tap a word: with ${room.need} vote${room.need > 1 ? "s" : ""}, it flips.`) : myTurn ? t("Ton chef prépare un indice.", "Your chief is preparing a clue.") : t("C'est le tour de l'autre équipe.", "It's the other team's turn.")}</p>}
        <div className="cd-acts">
          {clue && (
            <form className="cd-clue" onSubmit={(e) => { e.preventDefault(); run({ action: "clue", word, n }); }}>
              <input value={word} maxLength={24} autoComplete="off" placeholder={t("Ton indice", "Your clue")} aria-label={t("Ton indice (un seul mot)", "Your clue (a single word)")} onChange={(e) => setWord(e.target.value)} />
              <select value={n} aria-label={t("Nombre de mots", "Number of words")} onChange={(e) => setN(Number(e.target.value))}>{Array.from({ length: 9 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
              <button className="pt-btn" disabled={busy || word.trim().length < 2}>{t("Donner", "Give")}</button>
            </form>
          )}
          {guess && <button className={`pt-btn cd-stop ${room.votes[me.id] === PASS ? "on" : ""}`} aria-pressed={room.votes[me.id] === PASS} disabled={busy} onClick={() => run({ action: "vote", card: PASS })}>{t("On s'arrête là", "Stop here")} · {pass}/{room.need}</button>}
          <button type="button" className="pt-btn alt cd-hist" onClick={() => setLog(true)} aria-label={t("Tours précédents", "Previous turns")}><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M8 6h12M8 12h12M8 18h12M4 6v.1M4 12v.1M4 18v.1" /></svg></button>
        </div>
      </Board>
      {log && <Modal title={t("Tours précédents", "Previous turns")} onClose={() => setLog(false)}><Log room={room} /></Modal>}
    </>
  );
}
