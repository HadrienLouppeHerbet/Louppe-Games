"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RoomList } from "@/components/common";
import { TarotRules } from "@/components/tarot/Cards";
import { api, saveCreds, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { DEFAULT_LIVES, MAX_PLAYERS, MIN_PLAYERS } from "@/lib/tarot/logic";

export default function TarotRooms() {
  const { t } = useLang();
  const [lives, setLives] = useState(DEFAULT_LIVES);
  return (
    <RoomList
      slug="tarot"
      title={`🃏 ${t("Tarot africain", "African Tarot")}`}
      hosting={{ min: MIN_PLAYERS, max: MAX_PLAYERS, def: 4, extra: () => ({ node: <LivesPick lives={lives} setLives={setLives} />, body: { lives } }) }}
      rules={<TarotRules />}
      solo={<Solo />}
    />
  );
}

/** Durée d'une partie : le nombre de vies de chacun au départ. */
function LivesPick({ lives, setLives }: { lives: number; setLives: (n: number) => void }) {
  const { t } = useLang();
  const options: [number, string, string][] = [[3, t("Rapide", "Quick"), t("3 vies", "3 lives")], [5, t("Normale", "Normal"), t("5 vies · 10 min max", "5 lives · 10 min max")]];
  return (
    <div className="rl-duo rl-modes" role="radiogroup" aria-label={t("Durée", "Length")}>
      {options.map(([n, label, sub]) => (
        <button key={n} type="button" role="radio" aria-checked={lives === n} className={lives === n ? "active" : ""} onClick={() => setLives(n)}>{label}<small>{sub}</small></button>
      ))}
    </div>
  );
}

/** Mode solo : une partie à 4 contre 3 joueurs virtuels. */
function Solo() {
  const { t } = useLang();
  const router = useRouter();
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [lives, setLives] = useState(DEFAULT_LIVES);

  async function start() {
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ id: string; pid: string; token: string }>("/api/tarot/solo", { body: { lives } });
      saveCreds("tarot", res.id, { pid: res.pid, token: res.token });
      router.push(`/tarot/${res.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="card stack">
      <h2 style={{ margin: 0 }}>🤖 {t("Jouer contre les robots", "Play the robots")}</h2>
      <p className="small muted" style={{ margin: 0 }}>{t("Toi contre 3 robots, pour t'entraîner. Pas de points au classement.", "You against 3 robots, to practise. No leaderboard points.")}</p>
      {err && <div className="error">{err}</div>}
      {session?.student ? (
        <>
          <LivesPick lives={lives} setLives={setLives} />
          <button className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={start}>{busy ? "…" : `▶ ${t("Jouer", "Play")}`}</button>
        </>
      ) : (
        <p className="small muted" style={{ margin: 0 }}>{t("Connecte-toi pour jouer en solo.", "Log in to play solo.")}</p>
      )}
    </div>
  );
}
