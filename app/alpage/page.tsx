"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RoomList } from "@/components/common";
import { AlpageRules } from "@/components/alpage/Rules";
import { api, saveCreds, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { DEFAULT_MINUTES, DEFAULT_TARGET, MAX_PLAYERS, MIN_PLAYERS } from "@/lib/alpage/logic";

export default function AlpageRooms() {
  const { t } = useLang();
  const [target, setTarget] = useState(DEFAULT_TARGET);
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES);
  const [fill, setFill] = useState(false);
  return (
    <RoomList
      slug="alpage"
      title={`🏔️ ${t("Terres d'Alpage", "Alpine Lands")}`}
      hosting={{ min: MIN_PLAYERS, max: MAX_PLAYERS, def: 4, extra: () => ({
        node: (
          <>
            <TargetPick value={target} set={setTarget} />
            <Choice label={t("Durée au plus", "Time limit")} value={minutes} set={setMinutes} options={[[45, "45 min"], [60, "1 h"], [0, t("Sans limite", "No limit")]]} />
            <label className="ct-toggle"><span>{t("Compléter la table avec des robots", "Fill the table with robots")}</span><input type="checkbox" role="switch" checked={fill} onChange={(e) => setFill(e.target.checked)} /></label>
          </>
        ),
        body: { target, minutes, fill },
      }) }}
      rules={<AlpageRules />}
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
function TargetPick({ value, set }: { value: number; set: (n: number) => void }) {
  const { t } = useLang();
  return <Choice label={t("Points pour gagner", "Points to win")} value={value} set={set} options={[[8, t("Courte", "Short"), "8 points"], [10, t("Normale", "Normal"), "10 points"]]} />;
}

/** Mode solo : une partie à 3 contre 2 joueurs virtuels. */
function Solo() {
  const { t } = useLang();
  const router = useRouter();
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [target, setTarget] = useState(8);
  async function start() {
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ id: string; pid: string; token: string }>("/api/alpage/solo", { body: { target } });
      saveCreds("alpage", res.id, { pid: res.pid, token: res.token });
      router.push(`/alpage/${res.id}`);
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
          <TargetPick value={target} set={setTarget} />
          <button className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={start}>{busy ? "…" : `▶ ${t("Jouer", "Play")}`}</button>
        </>
      ) : <p className="small muted" style={{ margin: 0 }}>{t("Connecte-toi pour jouer en solo.", "Log in to play solo.")}</p>}
    </div>
  );
}
