"use client";
import { useEffect, useRef, useState } from "react";
import { EndBoard, nameOf, Scores, short, useRun, type Act } from "@/components/party/Shell";
import type { RoomView } from "@/lib/gribouille/logic";
import { useLang } from "@/lib/i18n";
import Sketch from "./Sketch";

export function GribouilleRules() {
  const { t } = useLang();
  return (
    <>
      <h3>🎯 {t("Le but", "The goal")}</h3>
      <p>{t("Deviner les dessins des autres le plus vite possible, et bien dessiner quand c'est ton tour.", "Guess the others' drawings as fast as you can, and draw well when it's your turn.")}</p>
      <h3>✏️ {t("Quand tu dessines", "When you draw")}</h3>
      <ol>
        <li>{t("Choisis un mot parmi trois (15 secondes).", "Choose one of three words (15 seconds).")}</li>
        <li>{t("Dessine-le avec le doigt ou la souris. Pas de lettres, pas de chiffres !", "Draw it with your finger or the mouse. No letters, no numbers!")}</li>
      </ol>
      <h3>💡 {t("Quand tu devines", "When you guess")}</h3>
      <p>{t("Écris ta réponse sous le dessin, autant de fois que tu veux. Les accents et le pluriel ne comptent pas. Si tu es à une lettre près, le jeu te le dit, à toi seul.", "Type your answer under the drawing, as many times as you like. Accents and plurals don't matter. If you are one letter away, the game tells only you.")}</p>
      <p>{t("Des lettres du mot apparaissent à la moitié du temps, puis vers la fin.", "Letters of the word appear halfway through, then near the end.")}</p>
      <h3>🏆 {t("Les points", "The points")}</h3>
      <p>{t("Trouver : 50 à 100 points selon ta vitesse, et 20 de plus pour le premier. Le dessinateur gagne jusqu'à 100 points : tout si tout le monde trouve, la moitié si la moitié trouve.", "Guessing: 50 to 100 points depending on your speed, plus 20 for the first. The drawer earns up to 100 points: all of it if everyone guesses, half if half do.")}</p>
    </>
  );
}
const say = (w: string) => { const [a, b] = w.split("|"); return b ? <>{a} <small>({b})</small></> : a; };
/** « 6 lettres » et les tirets du mot */
export function Mask({ mask }: { mask: string }) {
  return <span className="gb-mask" aria-label={`${mask.replace(/[^_\p{L}\d]/gu, "").length} lettres`}>{mask.split(" ").map((w, i) => <span key={i}>{[...w].map((c, j) => <i key={j}>{c === "_" ? " " : c}</i>)}<small>{[...w].length}</small></span>)}</span>;
}
export function Feed({ room }: { room: RoomView }) {
  const { t } = useLang();
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => { if (ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [room.feed.length, room.draw]);
  return <ul className="gb-feed" ref={ref} aria-live="polite">{room.feed.map((f, i) => <li key={i} className={f.ok ? "ok" : ""}><b>{short(f.name)}</b> {f.ok ? t("a trouvé !", "got it!") : f.text}</li>)}</ul>;
}
export function Result({ room }: { room: RoomView }) {
  const { t } = useLang();
  const why = { found: t("Tout le monde a trouvé !", "Everyone got it!"), time: t("Temps écoulé !", "Time's up!"), idle: t("Pas de dessin : on passe.", "No drawing: moving on."), left: t("Le dessinateur est parti.", "The drawer left."), skip: t("Tour passé.", "Turn skipped.") }[room.reason ?? "time"];
  return <div className="pt-card gb-result"><small>{why}</small><strong>{room.word && say(room.word)}</strong>{room.found.length > 0 && <p>{room.found.map((f) => `${nameOf(room, f.id)} +${f.pts}`).join(" · ")}{room.drawerPts > 0 && ` · ✏️ ${nameOf(room, room.drawer)} +${room.drawerPts}`}</p>}</div>;
}
export function Gallery({ room }: { room: RoomView }) {
  const { t } = useLang();
  if (!room.gallery.length) return null;
  return <div className="pt-card"><h3>🖼️ {t("Les dessins de la partie", "The drawings of this game")}</h3><div className="gb-gallery">{room.gallery.map((g) => <figure key={g.key}><Sketch roomId={room.id} k={g.key} /><figcaption><b>{g.word}</b> {short(g.name)}</figcaption></figure>)}</div></div>;
}

export default function Play({ room, act }: { room: RoomView; act: Act }) {
  const { t } = useLang();
  const { run, node, busy } = useRun(act);
  const [text, setText] = useState("");
  const me = room.me!.id, mine = room.drawer === me, found = room.found.find((f) => f.id === me), who = nameOf(room, room.drawer);
  useEffect(() => setText(""), [room.turn]);
  if (room.phase === "end") return <EndBoard room={room} winners={room.winners}><Gallery room={room} /></EndBoard>;
  return (
    <div className="gb-play">
      <aside className="pt-card gb-side"><Scores room={room} note={(id) => id === room.drawer ? <em>✏️</em> : room.found.some((f) => f.id === id) ? <em>✅</em> : null} /></aside>
      <section className="gb-main">
        {room.phase === "pick" ? (
          <div className="pt-card gb-pick">
            {mine ? <><h2>✏️ {t("À toi de dessiner ! Choisis ton mot :", "Your turn to draw! Choose your word:")}</h2>{room.choices.map((w, i) => <button key={w} className="pt-btn" disabled={busy} onClick={() => run({ action: "choose", index: i })}>{say(w)}</button>)}</>
              : <h2>⏳ {t(`${who} choisit un mot…`, `${who} is choosing a word…`)}</h2>}
          </div>
        ) : (
          <>
            {room.phase === "reveal" ? <Result room={room} /> : (
              <div className="gb-word">{mine ? <>{t("Dessine :", "Draw:")} <strong>{say(room.word!)}</strong></> : found ? <>✅ <strong>{say(room.word!)}</strong> +{found.pts}</> : <><span>{t(`${who} dessine`, `${who} is drawing`)}</span><Mask mask={room.mask ?? ""} /></>}</div>
            )}
            <Sketch roomId={room.id} k={room.draw} live={room.phase === "draw"} mine={mine} />
            {room.phase === "draw" && !mine && !found && (
              <form className="gb-guess" onSubmit={async (e) => { e.preventDefault(); const v = text.trim(); if (!v) return; setText(""); if (!(await run({ action: "guess", text: v }))) setText(v); }}>
                <input value={text} maxLength={40} autoComplete="off" autoCapitalize="off" enterKeyHint="send" placeholder={t("Ta réponse…", "Your answer…")} aria-label={t("Ta réponse", "Your answer")} onChange={(e) => setText(e.target.value)} />
                <button className="pt-btn" disabled={!text.trim()}>{t("OK", "OK")}</button>
              </form>
            )}
            {room.near && !found && room.phase === "draw" && <div className="gb-near">🔥 {t(`« ${room.near} » : tu y es presque !`, `“${room.near}”: so close!`)}</div>}
            {node}
          </>
        )}
      </section>
      <aside className="pt-card gb-talk"><Feed room={room} /></aside>
    </div>
  );
}
