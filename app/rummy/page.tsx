"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RoomList } from "@/components/common";
import { RummyRules } from "@/components/rummy/Cards";
import { api, saveCreds, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { TOTAL_ROUNDS } from "@/lib/rummy/logic";

export default function RummyRooms() {
  const { t } = useLang();
  return (
    <RoomList
      hosting={{ min: 2, max: 7, def: 4 }}
      slug="rummy"
      title={`👑 ${t("Rami Royal", "Royal Rummy")}`}
      intro={t("Forme des groupes et des suites, méfie-toi du joker qui change à chaque manche, et finis avec le moins de points !", "Make sets and runs, watch out for the wild card that changes every round, and finish with the fewest points!")}
      rules={<RummyRules />}
      before={<Solo />}
    />
  );
}

/** Mode solo : une partie à 3 contre 2 joueurs virtuels. */
function Solo() {
  const { t } = useLang();
  const router = useRouter();
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function start(rounds: number) {
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ id: string; pid: string; token: string }>("/api/rummy/solo", { body: { rounds } });
      saveCreds("rummy", res.id, { pid: res.pid, token: res.token });
      router.push(`/rummy/${res.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="card stack">
      <h2 style={{ margin: 0 }}>🤖 {t("Mode solo", "Solo mode")}</h2>
      <p className="small muted" style={{ margin: 0 }}>{t("Une partie à 3 joueurs : toi contre 2 robots.", "A 3-player game: you against 2 robots.")}</p>
      {err && <div className="error">{err}</div>}
      {session?.student ? (
        <div className="row">
          <button className="btn" disabled={busy} onClick={() => start(5)}>⚡ {t("Partie rapide (5 manches)", "Quick game (5 rounds)")}</button>
          <button className="btn secondary" disabled={busy} onClick={() => start(TOTAL_ROUNDS)}>👑 {t(`Partie complète (${TOTAL_ROUNDS} manches)`, `Full game (${TOTAL_ROUNDS} rounds)`)}</button>
        </div>
      ) : (
        <p className="small muted" style={{ margin: 0 }}>{t("Connecte-toi pour jouer en solo.", "Log in to play solo.")}</p>
      )}
    </div>
  );
}
