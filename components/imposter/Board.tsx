"use client";
import { useLeft } from "@/components/party/Shell";
import { useLang } from "@/lib/i18n";
import type { RoomView } from "@/lib/imposter/logic";

export const nameOf = (room: RoomView, id: string | null | undefined) =>
  room.players.find((p) => p.id === id)?.name ?? "?";

/** Raisons de fin de partie (texte serveur en français) → anglais. */
const END_REASON_EN: Record<string, string> = {
  "L'imposteur a quitté la partie.": "The imposter left the game.",
  "L'imposteur a été démasqué !": "The imposter was unmasked!",
  "Il ne reste que 3 joueurs : l'imposteur a survécu !": "Only 3 players left: the imposter survived!",
  "Partie à 3, une seule manche : l'imposteur n'a pas été démasqué !": "Three players, one round: the imposter was not unmasked!",
  "Le dernier imposteur a quitté la partie.": "The last imposter left the game.",
  "Tous les imposteurs ont été démasqués !": "All the imposters were unmasked!",
};
const endReasonEn = (r: string) =>
  END_REASON_EN[r] ?? r.replace(/^Il ne reste que (\d+) joueurs? de l'équipe : les imposteurs ont gagné !$/, (_, n) => `Only ${n} crew member${n === "1" ? "" : "s"} left: the imposters win!`);

/** Imposteurs encore en jeu (compté sans dévoiler qui ils sont). */
export const impostersLeft = (room: RoomView) => room.imposters - room.history.filter((h) => h.wasImposter).length;

/** Indices des manches précédentes + résultats des votes. */
export function History({ room, bare }: { room: RoomView; /** dans une fenêtre : sans son propre cadre */ bare?: boolean }) {
  const { t } = useLang();
  const rounds = Array.from({ length: Math.max(0, room.round) }, (_, i) => i + 1).reverse();
  const past = rounds.filter((r) => r < room.round || room.phase === "end" || room.phase === "reveal");
  if (past.length === 0) return null;
  return (
    <div className={bare ? "stack" : "card stack"}>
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

/** Points gagnés pendant toute la partie (montrés seulement à la fin : pendant la partie, ils trahiraient l'imposteur). */
export function gainsOf(room: RoomView) {
  const total: Record<string, number> = {};
  for (const h of room.history) for (const [id, n] of Object.entries((h.gains ?? {}) as Record<string, number>)) total[id] = (total[id] ?? 0) + n;
  return total;
}

export function Countdown({ room }: { room: RoomView }) {
  const left = useLeft(room.phaseEndsAt, room.serverNow);
  return left === null ? null : <span>{left} s</span>;
}

export function useEndReason(room: RoomView) {
  const { lang } = useLang();
  return room.endReason && lang === "en" ? endReasonEn(room.endReason) : room.endReason;
}
