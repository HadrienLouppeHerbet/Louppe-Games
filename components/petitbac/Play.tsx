"use client";
import { useEffect, useRef, useState } from "react";
import { nameOf, Scores, short, useLeft, useRun, type Act } from "@/components/party/Shell";
import { Answers, Banner, Cast, gained, grid, Ico, Podium, Sign, Tile, Time, useCat } from "@/components/petitbac/Stage";
import { useLang } from "@/lib/i18n";
import { starts, type RoomView } from "@/lib/petitbac/logic";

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
/** Salon : le plateau vide et les catégories qui attendent. */
export function LobbyStage({ room }: { room: RoomView }) {
  const { t } = useLang(), cat = useCat();
  // eslint-disable-next-line @next/next/no-img-element
  return <section className="pb-lobby"><img src="/petitbac/buzzer.webp" alt="" /><div><h2>{t(`${room.rounds} lettres, ${room.cats.length} catégories`, `${room.rounds} letters, ${room.cats.length} categories`)}</h2><ul>{room.cats.map((c) => <li key={c}>{cat(c).name}</li>)}</ul></div></section>;
}

function Write({ room, act }: { room: RoomView; act: Act }) {
  const { t } = useLang(), cat = useCat(), { run, node, busy } = useRun(act);
  const [a, setA] = useState<string[]>(() => room.cats.map((_, i) => room.mine?.[i] ?? ""));
  const done = room.done.includes(room.me!.id), missing = a.filter((x) => !starts(x, room.letter)).length;
  const left = useLeft(room.endsAt, room.serverNow), sent = useRef(JSON.stringify(a)), last = useRef(a), late = useRef(0.6 + Math.random());
  last.current = a;
  const save = () => { const s = JSON.stringify(last.current); if (s === sent.current) return; sent.current = s; act({ action: "draft", answers: last.current, round: room.round }).catch(() => { sent.current = ""; }); };
  const saver = useRef(save); saver.current = save;
  // brouillon gardé au fur et à mesure, puis juste avant la fin du temps
  useEffect(() => { if (done) return; const i = setInterval(() => saver.current(), 3000); return () => clearInterval(i); }, [done]);
  useEffect(() => { if (!done && left !== null && left <= 2) { const i = setTimeout(() => saver.current(), late.current * 700); return () => clearTimeout(i); } }, [left, done]);
  const buzzed = room.stopBy && room.stopBy !== room.me!.id;
  const help = done ? t(`${room.done.length} sur ${room.players.length} ont fini`, `${room.done.length} of ${room.players.length} are done`)
    : missing ? t(`Encore ${missing} ${missing > 1 ? "cases" : "case"} à remplir avant de buzzer`, `${missing} more ${missing > 1 ? "boxes" : "box"} to fill before you can buzz`) : t("Tout est rempli : buzze !", "All filled in: hit the buzzer!");
  return (
    <form className={`pb-play ${done ? "sent" : ""}`} onSubmit={(e) => { e.preventDefault(); if (!done && !missing) run({ action: "done", answers: a }); }}>
      <div className="pb-left"><Sign letter={room.letter} /><Time room={room} icon />
        <p className={`pb-note ${room.stopBy ? "stop" : ""}`} role="status">{done ? t("C'est envoyé !", "Sent!") : buzzed ? t(`${nameOf(room, room.stopBy)} a buzzé : vite !`, `${nameOf(room, room.stopBy)} buzzed: hurry!`) : t(`Lettre ${room.round} sur ${room.rounds}`, `Letter ${room.round} of ${room.rounds}`)}</p></div>
      <div className="pb-tiles" style={grid(room.cats.length)}>
        {room.cats.map((c, i) => {
          const ok = starts(a[i], room.letter), bad = !ok && a[i].trim().length > 1;
          return (
            <Tile key={c} as="label" name={cat(c).name} state={ok ? "ok" : bad ? "bad" : undefined}>
              <input value={a[i]} readOnly={done} maxLength={40} autoComplete="off" autoCapitalize="sentences" enterKeyHint="next" aria-invalid={bad} placeholder={`${room.letter}…`} onChange={(e) => setA(a.map((x, j) => (j === i ? e.target.value : x)))}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const l = [...e.currentTarget.form!.querySelectorAll("input")]; (l[l.indexOf(e.currentTarget) + 1] ?? e.currentTarget).focus(); } }} />
            </Tile>
          );
        })}
      </div>
      <div className="pb-right">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <button className="pb-buzzer" disabled={!!missing || busy || done}><img src="/petitbac/buzzer.webp" alt="" /><b>{room.stopBy ? t("FINI !", "DONE!") : "STOP !"}</b></button>
        <p className="pb-help">{help}</p>
      </div>
      {node}
      <Cast room={room} />
    </form>
  );
}
/** Liste simple des réponses, pour la page du formateur. */
export function Rows({ room, buttons }: { room: RoomView; buttons?: (r: RoomView["rows"][number]) => React.ReactNode }) {
  const { t } = useLang();
  return <ul className="pb-rows">{room.rows.map((r) => <li key={r.id} className={r.refused ? "no" : ""}><span><small>{short(r.name)}</small><b>{r.text}</b></span>{!r.can ? <em>{t(`ne va pas avec ${room.letter}`, `doesn't fit ${room.letter}`)}</em> : <>{r.contests > 0 && <em>👎 {r.contests}</em>}{buttons?.(r)}</>}</li>)}</ul>;
}
export default function Play({ room, act, host }: { room: RoomView; act: Act; host: boolean }) {
  const { t } = useLang(), cat = useCat(), { run, node, busy } = useRun(act), me = room.me!.id;
  if (room.phase === "write") return <Write key={`${room.gamesPlayed}-${room.round}`} room={room} act={act} />;
  if (room.phase === "end") return <Podium room={room} />;
  const isReady = room.ready.includes(me);
  const foot = (
    <div className="pb-foot">
      {node}
      <button className="pt-btn" disabled={isReady || busy} onClick={() => run({ action: "ready" })}>{isReady ? t("On attend les autres", "Waiting for the others") : room.phase === "vote" ? t("C'est vérifié, suivant", "Checked, next") : t("Continuer", "Continue")}</button>
      <small>{t(`${room.ready.length} prêts sur ${room.players.length}`, `${room.ready.length} ready of ${room.players.length}`)}</small>
    </div>
  );
  if (room.phase === "vote") return (
    <div className="pb-check">
      <Banner room={room} title={cat(room.cats[room.cat]).name} sub={t(`Case ${room.cat + 1} sur ${room.cats.length}`, `Box ${room.cat + 1} of ${room.cats.length}`)} />
      <p className="pb-tip">{t("Une réponse est fausse ? Conteste-la avec la croix.", "Is an answer wrong? Challenge it with the cross.")}{host && <> {t("Le marteau : c'est toi qui tranches.", "The gavel: you decide.")}</>}</p>
      <Answers room={room} buttons={(r) => <span className="pb-acts">
        {host && <button type="button" className="pb-judge" disabled={busy} title={r.refused ? t("Accepter", "Accept") : t("Refuser", "Refuse")} aria-label={r.refused ? t(`Accepter la réponse de ${short(r.name)}`, `Accept ${short(r.name)}'s answer`) : t(`Refuser la réponse de ${short(r.name)}`, `Refuse ${short(r.name)}'s answer`)} onClick={() => run({ action: "judge", target: r.id, ok: r.refused })}><Ico n="judge" /></button>}
        {r.id !== me && <button type="button" className={r.mine ? "on" : ""} aria-pressed={r.mine} disabled={busy} title={t("Contester", "Challenge")} aria-label={t(`Contester la réponse de ${short(r.name)}`, `Challenge ${short(r.name)}'s answer`)} onClick={() => run({ action: "contest", target: r.id, cat: room.cat })}><Ico n="no" /></button>}
      </span>} />
      {foot}
    </div>
  );
  return (
    <div className="pb-check pb-points">
      <Banner room={room} title={t(`+${gained(room, me)} points pour toi`, `+${gained(room, me)} points for you`)} sub={room.round < room.rounds ? t(`Il reste ${room.rounds - room.round} ${room.rounds - room.round > 1 ? "lettres" : "lettre"}`, `${room.rounds - room.round} ${room.rounds - room.round > 1 ? "letters" : "letter"} to go`) : t("C'était la dernière lettre", "That was the last letter")} />
      <div className="pb-cols">
        <div className="pb-tiles" style={grid(room.cats.length)}>{(room.lines[me] ?? []).map((l) => <Tile key={l.cat} name={cat(room.cats[l.cat]).name} state={l.pts ? "ok" : "off"} note={<i>+{l.pts}</i>}><strong>{l.text || "—"}</strong></Tile>)}</div>
        <div className="pt-card"><Scores room={room} note={(id) => <em>+{gained(room, id)}</em>} /></div>
      </div>
      {foot}
    </div>
  );
}
