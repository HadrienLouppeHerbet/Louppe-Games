"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RoomList } from "@/components/common";
import { TrainRules } from "@/components/train/Train";
import { api, saveCreds, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";

export default function TrainRooms() {
  const { t } = useLang();
  return (
    <RoomList
      hosting={{ min: 3, max: 20, def: 5, timed: true }}
      slug="train"
      title={`🤠 ${t("Le Dernier Wagon", "The Last Car")}`}
      intro={t("Programme tes actions en secret, tire sur les autres bandits et reste à bord : à chaque manche, le dernier wagon se détache !", "Secretly program your actions, shoot the other bandits and stay on board: every round, the last car comes loose!")}
      rules={<TrainRules />}
      solo={<Solo />}
    />
  );
}

/** Mode solo : l'élève contre 2 à 5 bandits virtuels. */
function Solo() {
  const { t } = useLang();
  const router = useRouter();
  const { session } = useSession();
  const [bots, setBots] = useState(3);
  const [bonus, setBonus] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function start() {
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ id: string; pid: string; token: string }>("/api/train/solo", { body: { bots, bonus } });
      saveCreds("train", res.id, { pid: res.pid, token: res.token });
      router.push(`/train/${res.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="card stack">
      <h2 style={{ margin: 0 }}>🤖 {t("Jouer contre les robots", "Play the robots")}</h2>
      <p className="small muted" style={{ margin: 0 }}>{t("Toi contre des bandits virtuels, sans chrono, pour t'entraîner. Pas de points au classement.", "You against virtual bandits, no timer, to practise. No leaderboard points.")}</p>
      {err && <div className="error">{err}</div>}
      {session?.student ? (
        <>
          <div className="rl-label">{t("Nombre de robots", "Number of robots")}</div>
          <div className="rl-chips" role="radiogroup" aria-label={t("Nombre de robots", "Number of robots")}>
            {[2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={bots === n} className={bots === n ? "active" : ""} onClick={() => setBots(n)}>{n}</button>
            ))}
          </div>
          <label className="ct-toggle">
            <span>{t("Cartes bonus : Réflexe ⚡ et Cheval 🐎", "Bonus cards: Reflex ⚡ and Horse 🐎")}</span>
            <input type="checkbox" role="switch" checked={bonus} onChange={(e) => setBonus(e.target.checked)} />
          </label>
          <button className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={start}>
            {busy ? "…" : `▶ ${t("Jouer", "Play")}`}
          </button>
        </>
      ) : (
        <p className="small muted" style={{ margin: 0 }}>{t("Connecte-toi pour jouer en solo.", "Log in to play solo.")}</p>
      )}
    </div>
  );
}
