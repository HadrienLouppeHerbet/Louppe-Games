"use client";
import { useEffect, useRef, useState } from "react";
import { EndBoard, nameOf, Scores, short, useLeft, useRun, type Act } from "@/components/party/Shell";
import { useLang } from "@/lib/i18n";
import { CATS, starts, type Cat, type RoomView } from "@/lib/petitbac/logic";

export const useCat = () => {
  const { t } = useLang();
  return (c: string) => { const k = CATS[c as Cat]; return k ? { name: t(k[0], k[1]), icon: k[2] as string } : { name: c, icon: "✏️" }; };
};
export function PetitBacRules() {
  const { t } = useLang();
  return (
    <>
      <h3>🎯 {t("Le but", "The goal")}</h3>
      <p>{t("Trouver, pour chaque catégorie, un mot qui commence par la lettre tirée.", "Find, for each category, a word starting with the drawn letter.")}</p>
      <h3>✍️ {t("Écrire", "Writing")}</h3>
      <p>{t("Tu as 1 min 30 (tempo normal). Les articles sont permis : « la girafe » marche pour G. Quand tu as tout rempli, appuie sur « Stop ! » : les autres n'ont plus que 15 secondes.", "You have 1 min 30 (normal pace). Articles are fine: “the giraffe” works for G. When everything is filled in, press “Stop!”: the others only have 15 seconds left.")}</p>
      <h3>🧐 {t("Vérifier ensemble", "Checking together")}</h3>
      <p>{t("Les réponses s'affichent catégorie par catégorie. Une réponse te semble fausse ? Conteste-la : elle est refusée si plus de la moitié des autres joueurs la contestent. L'hôte et le formateur peuvent trancher.", "Answers are shown one category at a time. Does one look wrong? Challenge it: it is refused if more than half of the other players challenge it. The host and the teacher can decide.")}</p>
      <h3>🏆 {t("Les points", "The points")}</h3>
      <ul>
        <li>{t("10 points pour une réponse que personne d'autre n'a", "10 points for an answer nobody else has")}</li>
        <li>{t("5 points si quelqu'un a la même", "5 points if somebody has the same")}</li>
        <li>{t("15 points si tu es le seul à avoir trouvé dans cette catégorie", "15 points if you are the only one with an answer in that category")}</li>
      </ul>
    </>
  );
}

function Write({ room, act }: { room: RoomView; act: Act }) {
  const { t } = useLang(), cat = useCat(), { run, node, busy } = useRun(act);
  const [a, setA] = useState<string[]>(() => room.cats.map((_, i) => room.mine?.[i] ?? ""));
  const done = room.done.includes(room.me!.id), full = a.every((x) => starts(x, room.letter));
  const left = useLeft(room.endsAt, room.serverNow), sent = useRef(JSON.stringify(a)), last = useRef(a), late = useRef(0.6 + Math.random());
  last.current = a;
  const save = () => { const s = JSON.stringify(last.current); if (s === sent.current) return; sent.current = s; act({ action: "draft", answers: last.current, round: room.round }).catch(() => { sent.current = ""; }); };
  const saver = useRef(save); saver.current = save;
  // brouillon gardé au fur et à mesure, puis juste avant la fin du temps
  useEffect(() => { const i = setInterval(() => saver.current(), 3000); return () => clearInterval(i); }, []);
  useEffect(() => { if (left !== null && left <= 2) { const i = setTimeout(() => saver.current(), late.current * 700); return () => clearTimeout(i); } }, [left]);
  if (done) return <div className="pt-card center pb-wait"><h2>✋ {t("C'est envoyé !", "Sent!")}</h2><p>{t("On attend les autres", "Waiting for the others")} : {room.done.length} / {room.players.length}</p></div>;
  return (
    <form className="pb-sheet" onSubmit={(e) => { e.preventDefault(); run({ action: "done", answers: a }); }}>
      <div className="pb-letter" aria-label={t(`Lettre ${room.letter}`, `Letter ${room.letter}`)}>{room.letter}</div>
      {room.stopBy && <div className="pb-stop" role="status">✋ {t(`${nameOf(room, room.stopBy)} a dit « Stop ! » : dépêche-toi !`, `${nameOf(room, room.stopBy)} said “Stop!”: hurry up!`)}</div>}
      {room.cats.map((c, i) => {
        const ok = starts(a[i], room.letter), bad = a[i].trim().length > 1 && !ok;
        return (
          <label key={c} className={`pb-line ${ok ? "ok" : bad ? "bad" : ""}`}><span>{cat(c).icon} {cat(c).name}</span>
            <input value={a[i]} maxLength={40} autoComplete="off" placeholder={`${room.letter}…`} onChange={(e) => setA(a.map((x, j) => (j === i ? e.target.value : x)))} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const f = e.currentTarget.form!, l = [...f.querySelectorAll("input")]; (l[i + 1] ?? l[0]).focus(); } }} />
            <i aria-hidden="true">{ok ? "✓" : bad ? "✗" : ""}</i></label>
        );
      })}
      {node}
      <button className="pt-btn pb-go" disabled={!full || busy}>✋ {room.stopBy ? t("J'ai fini !", "I'm done!") : t("Stop !", "Stop!")}</button>
      {!full && <small className="center">{t(`Remplis tout avec des mots en ${room.letter} pour pouvoir dire « Stop ! ».`, `Fill everything with words starting with ${room.letter} to say “Stop!”.`)}</small>}
    </form>
  );
}
export function Rows({ room, buttons }: { room: RoomView; buttons?: (r: RoomView["rows"][number]) => React.ReactNode }) {
  const { t } = useLang();
  return <ul className="pb-rows">{room.rows.map((r) => <li key={r.id} className={r.refused ? "no" : ""}><span><small>{short(r.name)}</small><b>{r.text}</b></span>{!r.can ? <em>{t(`ne va pas avec ${room.letter}`, `doesn't fit ${room.letter}`)}</em> : <>{r.contests > 0 && <em>👎 {r.contests}</em>}{buttons?.(r)}</>}</li>)}</ul>;
}
export default function Play({ room, act, host }: { room: RoomView; act: Act; host: boolean }) {
  const { t } = useLang(), cat = useCat(), { run, node, busy } = useRun(act), me = room.me!.id;
  if (room.phase === "write") return <Write key={`${room.gamesPlayed}-${room.round}`} room={room} act={act} />;
  if (room.phase === "end") return <EndBoard room={room} winners={room.winners} />;
  const isReady = room.ready.includes(me), go = <button className="pt-btn" disabled={isReady || busy} onClick={() => run({ action: "ready" })}>{isReady ? t("On attend les autres", "Waiting for the others") : room.phase === "vote" ? t("Vérifié, suivant", "Checked, next") : t("Continuer", "Continue")} ({room.ready.length}/{room.players.length})</button>;
  if (room.phase === "vote") {
    const c = cat(room.cats[room.cat]);
    return (
      <div className="pb-vote">
        <div className="pt-card">
          <h2>{c.icon} {c.name} <span className="pb-mini">{room.letter}</span></h2>
          <p className="pb-tip">{t("Une réponse fausse ? Conteste-la.", "Is an answer wrong? Challenge it.")} <small>{room.cat + 1}/{room.cats.length}</small></p>
          <Rows room={room} buttons={(r) => <span className="pb-acts">
            {r.id !== me && <button aria-pressed={r.mine} className={r.mine ? "on" : ""} disabled={busy} onClick={() => run({ action: "contest", target: r.id, cat: room.cat })}>{r.mine ? t("Contestée", "Challenged") : t("Contester", "Challenge")}</button>}
            {host && <button disabled={busy} aria-label={r.refused ? t("Accepter la réponse", "Accept the answer") : t("Refuser la réponse", "Refuse the answer")} onClick={() => run({ action: "judge", target: r.id, ok: r.refused })}>{r.refused ? "✅" : "❌"}</button>}
          </span>} />
        </div>
        {node}{go}
      </div>
    );
  }
  const lines = room.lines[me] ?? [];
  return (
    <div className="pb-vote">
      <div className="pt-card">
        <h2>{t("Tes points", "Your points")} : +{lines.reduce((n, l) => n + l.pts, 0)}</h2>
        <ul className="pb-rows">{lines.map((l) => <li key={l.cat} className={l.pts ? "" : "no"}><span><small>{cat(room.cats[l.cat]).icon} {cat(room.cats[l.cat]).name}</small><b>{l.text || "—"}</b></span><strong>{l.pts}</strong></li>)}</ul>
      </div>
      <div className="pt-card"><Scores room={room} note={(id) => <em>+{(room.lines[id] ?? []).reduce((n, l) => n + l.pts, 0)}</em>} /></div>
      {node}{go}
    </div>
  );
}
