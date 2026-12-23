"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RoomList } from "@/components/common";
import { PresidentRules } from "@/components/president/Cards";
import { api, saveCreds, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { DEFAULT_ROUNDS, MAX_PLAYERS, MIN_PLAYERS } from "@/lib/president/logic";

export default function PresidentRooms() {
  const { t } = useLang();
  const [rounds, setRounds] = useState(DEFAULT_ROUNDS);
  const [fill, setFill] = useState(false);
  return (
    <RoomList
      slug="president"
      title={`🎩 ${t("Président", "President")}`}
      hosting={{ min: MIN_PLAYERS, max: MAX_PLAYERS, def: 5, extra: () => ({
        node: (
          <>
            <RoundsPick value={rounds} set={setRounds} />
            <label className="ct-toggle"><span>{t("Compléter la table avec des robots", "Fill the table with robots")}</span><input type="checkbox" role="switch" checked={fill} onChange={(e) => setFill(e.target.checked)} /></label>
          </>
        ),
        body: { rounds, fill },
      }) }}
      rules={<PresidentRules />}
      solo={<Solo />}
    />
  );
}

function Choice({ label, value, set, options }: { label: string; value: number; set: (n: number) => void; options: [number, string, string?][] }) {
  return (
    <div className="rl-duo rl-modes" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="radiogroup" aria-label={label}>
      {options.map(([n, text, sub]) => <button key={n} type="button" role="radio" aria-checked={value === n} className={value === n ? "active" : ""} onClick={() => set(n)}>{text}{sub && <small>{sub}</small>}</button>)}
    </div>
  );
}
function RoundsPick({ value, set }: { value: number; set: (n: number) => void }) {
  const { t } = useLang();
  return <Choice label={t("Nombre de manches", "Number of rounds")} value={value} set={set} options={[[3, t("Courte", "Short"), t("3 manches · ~10 min", "3 rounds · ~10 min")], [5, t("Normale", "Normal"), t("5 manches · ~20 min", "5 rounds · ~20 min")], [8, t("Longue", "Long"), t("8 manches · ~30 min", "8 rounds · ~30 min")]]} />;
}

/** Mode solo : une partie à 4 contre 3 joueurs virtuels. */
function Solo() {
  const { t } = useLang();
  const router = useRouter();
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rounds, setRounds] = useState(3);
  async function start() {
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ id: string; pid: string; token: string }>("/api/president/solo", { body: { rounds } });
      saveCreds("president", res.id, { pid: res.pid, token: res.token });
      router.push(`/president/${res.id}`);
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
          <RoundsPick value={rounds} set={setRounds} />
          <button className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={start}>{busy ? "…" : `▶ ${t("Jouer", "Play")}`}</button>
        </>
      ) : <p className="small muted" style={{ margin: 0 }}>{t("Connecte-toi pour jouer en solo.", "Log in to play solo.")}</p>}
    </div>
  );
}
