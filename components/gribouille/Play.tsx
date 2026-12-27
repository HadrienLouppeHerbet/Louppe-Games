"use client";
import { useEffect, useState } from "react";
import { Modal } from "@/components/common";
import { nameOf, useRun, type Act } from "@/components/party/Shell";
import type { RoomView } from "@/lib/gribouille/logic";
import { useLang } from "@/lib/i18n";
import { Board, Crowd, End, Feed, Figure, Mask, Result, useKeyboard, useMedia, Word } from "./Fence";
import Sketch, { Paper } from "./Sketch";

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

export default function Play({ room, act }: { room: RoomView; act: Act }) {
  const { t } = useLang();
  const { run, node, busy } = useRun(act);
  const [text, setText] = useState(""), [all, setAll] = useState(false);
  const wide = useMedia("(min-width: 1200px) and (min-height: 560px), (min-width: 700px) and (max-width: 999px) and (min-height: 560px)"), keys = useKeyboard();
  const me = room.players.find((p) => p.id === room.me!.id)!, mine = room.drawer === me.id, found = room.found.find((f) => f.id === me.id), drawer = room.players.find((p) => p.id === room.drawer), who = nameOf(room, room.drawer);
  useEffect(() => { setText(""); }, [room.turn]);
  if (room.phase === "end") return <End room={room} />;
  const guessing = room.phase === "draw" && !mine && !found, others = room.players.length - (mine ? 1 : 2);
  const kb = keys && guessing ? keys : null;
  const told = found ? t(`Trouvé ! +${found.pts}`, `Got it! +${found.pts}`) : guessing && room.near ? <><b>{room.near}</b> : {t("tu y es presque !", "so close!")}</> : null;
  return (
    <div className={`gb-wall ${room.phase} ${mine ? "mine" : ""} ${kb ? "kb" : ""}`} style={kb ? { top: kb.top, height: kb.height } : undefined}>
      <Crowd room={room} cap={wide && others > 4 ? 6 : 4} />
      {room.phase === "pick" ? (
        <Paper className="gb-pick">
          {mine ? <><h2>{t("À toi de dessiner ! Choisis ton mot :", "Your turn to draw! Choose your word:")}</h2>{room.choices.map((w, i) => <button key={w} type="button" className="pt-btn" disabled={busy} onClick={() => run({ action: "choose", index: i })}>{w.replace("|", " / ")}</button>)}</>
            : <h2>{t(`${who} choisit un mot…`, `${who} is choosing a word…`)}</h2>}
        </Paper>
      ) : (
        <>
          <Sketch roomId={room.id} k={room.draw} live={room.phase === "draw"} mine={mine} />
          {room.phase === "reveal" ? (room.word && <Word before={t("C'était", "It was")} word={room.word} />) : mine ? <Word before={t("Dessine", "Draw")} word={room.word!} /> : found ? <Word word={room.word!} /> : <Mask mask={room.mask ?? ""} drawer={drawer} />}
          {room.phase === "reveal" && <Result room={room} />}
          {guessing && (
            <form className="gb-guess" onSubmit={async (e) => { e.preventDefault(); const v = text.trim(); if (!v) return; setText(""); if (!(await run({ action: "guess", text: v }))) setText((n) => n || v); }}>
              <input value={text} maxLength={40} autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="off" enterKeyHint="send" placeholder={t("Ta réponse", "Your answer")} aria-label={t("Ta réponse", "Your answer")} onChange={(e) => setText(e.target.value)} />
              {/* le clavier du téléphone reste ouvert d'une réponse à l'autre */}
              <button className="pt-btn" disabled={!text.trim()} onMouseDown={(e) => e.preventDefault()}>{t("Envoyer", "Send")}</button>
            </form>
          )}
        </>
      )}
      {node}
      <div className="gb-front">
        {drawer && <Figure p={drawer} side="l" paints name={mine ? t("Toi", "You") : who} say={room.phase === "reveal" && room.drawerPts > 0 ? `+${room.drawerPts}` : null} tone="ok" />}
        <button type="button" className="gb-all" onClick={() => setAll(true)}>{t("Tous les points", "All the points")}<small>{t(`Dessin ${room.turn} sur ${room.turns}`, `Drawing ${room.turn} of ${room.turns}`)}</small></button>
        {!mine && <Figure p={me} side="r" name={t("Toi", "You")} say={told} tone={found ? "ok" : "near"} />}
      </div>
      {all && <Modal title={t("Tous les points", "All the points")} onClose={() => setAll(false)}><div className="pt-card gb-board"><Board room={room} />{room.feed.length > 0 && <><h3>{t("Les réponses", "The answers")}</h3><Feed room={room} /></>}</div></Modal>}
    </div>
  );
}
