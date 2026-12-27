"use client";
/**
 * Partie en pause : elle attend un joueur qui a quitté l'écran (lib/standby.ts). Le jeu ne joue jamais à sa place.
 * Affiché par-dessus le jeu, pour les joueurs (RoomChat), l'écran de classe et la page du formateur (`inline`).
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { withoutSurname } from "@/lib/firstName";
import { useLang } from "@/lib/i18n";

export default function StandbyNote({ room, inline }: { room: object; inline?: boolean }) {
  const { t } = useLang();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const { standby } = room as { standby?: string[] };
  if (!standby?.length || !ready) return null;
  const names = standby.map(withoutSurname);
  const list = (and: string) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}` : names[0]);
  const many = names.length > 1;
  const note = (
    <div className={`standby ${inline ? "standby-in" : ""}`} role="status">
      <b>⏸ {t("Partie en pause", "Game paused")}</b>
      <span>{t(`${list("et")} ${many ? "ont" : "a"} quitté l'écran. La partie reprend à ${many ? "leur" : "son"} retour.`, `${list("and")} left the screen. The game resumes when ${many ? "they are all" : "they are"} back.`)}</span>
    </div>
  );
  return inline ? note : createPortal(note, document.body);
}
