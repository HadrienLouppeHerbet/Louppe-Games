"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RoomList } from "@/components/common";
import { SillonsRules } from "@/components/sillons/Cards";
import { api, saveCreds, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { goalFor, MAX_PLAYERS, MIN_PLAYERS, SOLO_PLAYERS } from "@/lib/sillons/logic";

export default function SillonsRooms() {
  const { t } = useLang();
  const [goal, setGoal] = useState(0); // 0 : distance conseillée selon le nombre de joueurs
  const [fill, setFill] = useState(false);
  return (
    <RoomList
      slug="sillons"
      hosting={{ min: MIN_PLAYERS, max: MAX_PLAYERS, def: 4, extra: () => ({
        node: (
          <>
            <GoalPick value={goal} set={setGoal} auto />
            <label className="ct-toggle"><span>{t("Compléter la table avec des robots", "Fill the table with robots")}</span><input type="checkbox" role="switch" checked={fill} onChange={(e) => setFill(e.target.checked)} /></label>
          </>
        ),
        body: { goal: goal || undefined, fill },
      }) }}
      rules={<SillonsRules />}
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
function GoalPick({ value, set, auto }: { value: number; set: (n: number) => void; auto?: boolean }) {
  const { t } = useLang();
  const list: [number, string, string?][] = [[500, t("Courte", "Short"), "500"], [700, t("Moyenne", "Medium"), "700"], [1000, t("Longue", "Long"), "1000"]];
  return <Choice label={t("Longueur de la course, en sillons", "Race length, in furrows")} value={value} set={set} options={auto ? [[0, "Auto", t("~15 min", "~15 min")], ...list] : list} />;
}

/** Mode solo : une course à 3 contre 2 joueurs virtuels. */
function Solo() {
  const { t } = useLang();
  const router = useRouter();
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [goal, setGoal] = useState(goalFor(SOLO_PLAYERS));
  async function start() {
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ id: string; pid: string; token: string }>("/api/sillons/solo", { body: { goal } });
      saveCreds("sillons", res.id, { pid: res.pid, token: res.token });
      router.push(`/sillons/${res.id}`);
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
          <GoalPick value={goal} set={setGoal} />
          <button className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={start}>{busy ? "…" : `▶ ${t("Jouer", "Play")}`}</button>
        </>
      ) : <p className="small muted" style={{ margin: 0 }}>{t("Connecte-toi pour jouer en solo.", "Log in to play solo.")}</p>}
    </div>
  );
}
