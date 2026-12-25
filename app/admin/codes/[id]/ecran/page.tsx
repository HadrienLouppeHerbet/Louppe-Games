"use client";
/** Mission Codée : écran de classe. Les couleurs n'y sont jamais montrées avant qu'un mot soit retourné. */
import { Board } from "@/components/codes/Play";
import { PartyScreen } from "@/components/party/Shell";
import type { RoomView } from "@/lib/codes/logic";

export default function CodesScreen() {
  return (
    <PartyScreen<RoomView> slug="codes" tools={(r, act) => r.phase !== "lobby" && r.phase !== "end" && <button className="btn secondary small" onClick={() => act({ action: "skip" })}>⏭ Passer ce tour</button>}>
      {(r) => <section><Board room={r} /></section>}
    </PartyScreen>
  );
}
