"use client";
import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import type { RoomView } from "@/lib/imposter/logic";

export const nameOf = (room: RoomView, id: string | null | undefined) =>
  room.players.find((p) => p.id === id)?.name ?? "?";

/** Raisons de fin de partie (texte serveur en français) → anglais. */
const END_REASON_EN: Record<string, string> = {
  "L'imposteur a quitté la partie.": "The imposter left the game.",
  "L'imposteur a été démasqué !": "The imposter was unmasked!",
  "Il ne reste que 3 joueurs : l'imposteur a survécu !": "Only 3 players left: the imposter survived!",
  "Le dernier imposteur a quitté la partie.": "The last imposter left the game.",
  "Tous les imposteurs ont été démasqués !": "All the imposters were unmasked!",
};
const endReasonEn = (r: string) =>
  END_REASON_EN[r] ?? r.replace(/^Il ne reste que (d+) joueurs? de l'équipe : les imposteurs ont gagné !$/, (_, n) => `Only ${n} crew member${n === "1" ? "" : "s"} left: the imposters win!`);

/** Imposteurs encore en jeu (compté sans dévoiler qui ils sont). */
export const impostersLeft = (room: RoomView) => room.imposters - room.history.filter((h) => h.wasImposter).length;

/** Ordre de passage de la manche en cours, avec les indices déjà donnés. */
export function OrderPanel({ room }: { room: RoomView }) {
  const { t } = useLang();
  const clues = room.clues.filter((c) => c.round === room.round);
  const idx = room.currentSpeaker ? room.order.indexOf(room.currentSpeaker) : room.order.length;
  return (
    <ol className="order">
      {room.order.map((id, i) => {
        const clue = clues.find((c) => c.playerId === id);
        const cls = id === room.currentSpeaker ? "current" : i < idx ? "done" : "";
        return (
          <li key={id} className={cls}>
            <span style={{ fontWeight: 700 }}>
              {nameOf(room, id)}
              {room.me?.id === id && <span className="muted small"> ({t("toi", "you")})</span>}
            </span>
            {clue && <span className="clue">{clue.text ?? "✓"}</span>}
            {!clue && id === room.currentSpeaker && <span className="clue pulse">{t("en train de jouer…", "playing…")}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** Indices des manches précédentes + résultats des votes. */
export function History({ room }: { room: RoomView }) {
  const { t } = useLang();
  const rounds = Array.from({ length: Math.max(0, room.round) }, (_, i) => i + 1).reverse();
  const past = rounds.filter((r) => r < room.round || room.phase === "end" || room.phase === "reveal");
  if (past.length === 0) return null;
  return (
    <div className="card stack">
      {past.map((r) => {
        const clues = room.clues.filter((c) => c.round === r);
        const elim = room.history.find((h) => h.round === r && !h.kicked);
        const who = elim ? nameOf(room, elim.playerId) : "";
        return (
          <div key={r}>
            <h3>{t("Manche", "Round")} {r}</h3>
            {room.clueMode === "written" && (
              <div className="players" style={{ marginBottom: 8 }}>
                {clues.map((c) => (
                  <span key={c.playerId} className="chip">
                    <span className="muted small">{nameOf(room, c.playerId)} :</span> {c.text}
                  </span>
                ))}
              </div>
            )}
            {elim && (
              <div className="small muted">
                {elim.tie
                  ? t("Égalité — personne n'a été éliminé.", "Tie — nobody was eliminated.")
                  : elim.wasImposter
                    ? room.imposters > 1
                      ? t(`${who} a été éliminé·e (c'était un imposteur !).`, `${who} was voted out (an imposter!).`)
                      : t(`${who} a été éliminé·e (c'était l'imposteur !).`, `${who} was voted out (the imposter!).`)
                    : room.imposters > 1
                      ? t(`${who} a été éliminé·e (ce n'était pas un imposteur).`, `${who} was voted out (not an imposter).`)
                      : t(`${who} a été éliminé·e (ce n'était pas l'imposteur).`, `${who} was voted out (not the imposter).`)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function Tally({ room, votes }: { room: RoomView; votes: Record<string, string> }) {
  const { t } = useLang();
  const entries = Object.entries(votes);
  if (!entries.length) return <p className="muted small">{t("Aucun vote.", "No votes.")}</p>;
  return (
    <table className="tally small">
      <tbody>
        {entries.map(([v, target]) => (
          <tr key={v}>
            <td>{nameOf(room, v)}</td>
            <td className="muted">{t("a voté contre", "voted for")}</td>
            <td style={{ fontWeight: 800 }}>{nameOf(room, target)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Points gagnés pendant toute la partie (affichés seulement à la fin : pendant la partie, ils trahiraient l'imposteur). */
export function Gains({ room }: { room: RoomView }) {
  const { t } = useLang();
  const total: Record<string, number> = {};
  for (const h of room.history) for (const [id, n] of Object.entries((h.gains ?? {}) as Record<string, number>)) total[id] = (total[id] ?? 0) + n;
  const entries = Object.entries(total).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return <p className="small muted" style={{ margin: 0 }}>{t("Personne ne gagne de point dans cette partie.", "Nobody scored in this game.")}</p>;
  return (
    <div className="players" style={{ justifyContent: "center" }}>
      <span className="small muted" style={{ width: "100%", textAlign: "center" }}>{t("Points gagnés dans la partie", "Points earned in this game")}</span>
      {entries.map(([id, n]) => (
        <span key={id} className="chip gain">
          {nameOf(room, id)} <b className="gold">+{n}</b>
        </span>
      ))}
    </div>
  );
}

export function Countdown({ room }: { room: RoomView }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  if (!room.phaseEndsAt) return null;
  // compense le décalage d'horloge entre le serveur et l'appareil
  const offset = room.serverNow - Date.now();
  const left = Math.max(0, Math.ceil((room.phaseEndsAt - (now + offset)) / 1000));
  return <span>{left} s</span>;
}

/** Résultat du dernier vote. */
export function RevealPanel({ room }: { room: RoomView }) {
  const { t } = useLang();
  const last = room.history[room.history.length - 1];
  if (!last) return null;
  const who = nameOf(room, last.playerId);
  return (
    <div className="card center stack">
      <div className="muted">{t(`Manche ${last.round} — résultat du vote`, `Round ${last.round} — vote result`)}</div>
      {last.tie ? (
        <div className="big-result">{t("Égalité ! Personne n'est éliminé.", "It's a tie! Nobody is eliminated.")}</div>
      ) : (
        <>
          <div className="big-result">{t(`${who} est éliminé·e…`, `${who} is eliminated…`)}</div>
          {last.wasImposter ? (
            <div className="big-result" style={{ color: "var(--green)" }}>
              {t(`…et c'était un imposteur ! 🎯 Il en reste ${impostersLeft(room)}.`, `…and was an imposter! 🎯 ${impostersLeft(room)} left.`)}
            </div>
          ) : (
            <div className="big-result" style={{ color: "var(--red)" }}>
              {room.imposters > 1 ? t("…et ce n'était PAS un imposteur 😱", "…and was NOT an imposter 😱") : t("…et ce n'était PAS l'imposteur 😱", "…and was NOT the imposter 😱")}
            </div>
          )}
        </>
      )}
      <Tally room={room} votes={last.votes} />
      <div className="muted">
        {t("Manche suivante dans", "Next round in")} <Countdown room={room} />
      </div>
    </div>
  );
}

export function EndPanel({ room }: { room: RoomView }) {
  const { t, lang } = useLang();
  const crew = room.winner === "crew";
  const ids = room.reveal?.imposterIds ?? [];
  const several = ids.length > 1;
  const imposter = ids.map((id) => nameOf(room, id)).join(lang === "en" ? " and " : " et ");
  const last = room.history[room.history.length - 1];
  const reason = room.endReason && lang === "en" ? endReasonEn(room.endReason) : room.endReason;
  return (
    <div className="card center stack">
      <div>
        <span
          className="stamp-in"
          style={{
            fontFamily: "var(--type)",
            fontSize: "1.6rem",
            letterSpacing: ".12em",
            color: crew ? "var(--green)" : "var(--red)",
            border: `3px solid ${crew ? "var(--green)" : "var(--red)"}`,
            padding: "4px 16px",
            rotate: "-6deg",
          }}
        >
          {crew ? t("AFFAIRE RÉSOLUE", "CASE CLOSED") : t("AFFAIRE NON RÉSOLUE", "CASE UNSOLVED")}
        </span>
      </div>
      <div className="big-result" style={{ color: crew ? "var(--green)" : "var(--red)" }}>
        {crew ? t("Les joueurs ont gagné !", "The players win!") : several ? t("Les imposteurs ont gagné !", "The imposters win!") : t("L'imposteur a gagné !", "The imposter wins!")}
      </div>
      <div className="muted">{reason}</div>
      <div>
        {several ? t("Les imposteurs étaient", "The imposters were") : t("L'imposteur était", "The imposter was")} <b className="gold">{imposter}</b>.
      </div>
      <div>
        {t("Le mot secret était", "The secret word was")} <b className="gold">{room.reveal?.word}</b>
        {room.reveal?.decoy && (
          <>
            {" "}
            ({several ? t("les imposteurs avaient", "the imposters had") : t("l'imposteur avait", "the imposter had")} <b className="gold">{room.reveal.decoy}</b>)
          </>
        )}
        .
      </div>
      {last && !last.kicked && Object.keys(last.votes).length > 0 && <Tally room={room} votes={last.votes} />}
      <Gains room={room} />
    </div>
  );
}
