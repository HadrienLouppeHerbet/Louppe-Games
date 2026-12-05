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
      solo={<Solo />}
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
  const [rounds, setRounds] = useState(5);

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
      <h2 style={{ margin: 0 }}>🤖 {t("Jouer contre les robots", "Play the robots")}</h2>
      <p className="small muted" style={{ margin: 0 }}>{t("Toi contre 2 robots, pour t'entraîner. Pas de points au classement.", "You against 2 robots, to practise. No leaderboard points.")}</p>
      {err && <div className="error">{err}</div>}
      {session?.student ? (
        <>
          <div className="rl-duo rl-modes" role="radiogroup" aria-label={t("Durée", "Length")}>
            <button type="button" role="radio" aria-checked={rounds === 5} className={rounds === 5 ? "active" : ""} onClick={() => setRounds(5)}>
              {t("Rapide", "Quick")}<small>{t("5 manches · ~20 min", "5 rounds · ~20 min")}</small>
            </button>
            <button type="button" role="radio" aria-checked={rounds === TOTAL_ROUNDS} className={rounds === TOTAL_ROUNDS ? "active" : ""} onClick={() => setRounds(TOTAL_ROUNDS)}>
              {t("Complète", "Full")}<small>{t(`${TOTAL_ROUNDS} manches · ~45 min`, `${TOTAL_ROUNDS} rounds · ~45 min`)}</small>
            </button>
          </div>
          <button className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={() => start(rounds)}>
            {busy ? "…" : `▶ ${t("Jouer", "Play")}`}
          </button>
        </>
      ) : (
        <p className="small muted" style={{ margin: 0 }}>{t("Connecte-toi pour jouer en solo.", "Log in to play solo.")}</p>
      )}
    </div>
  );
}
