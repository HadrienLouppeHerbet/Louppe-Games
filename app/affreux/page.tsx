"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RoomList } from "@/components/common";
import { AffreuxRules } from "@/components/affreux/Cards";
import { api, saveCreds, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { MAX_PLAYERS, MIN_PLAYERS } from "@/lib/affreux/logic";

export default function AffreuxRooms() {
  const { t } = useLang();
  const [fill, setFill] = useState(false);
  return (
    <RoomList
      slug="affreux"
      hosting={{ min: MIN_PLAYERS, max: MAX_PLAYERS, def: 3, extra: () => ({
        node: (
          <>
            <label className="ct-toggle"><span>{t("Compléter la table avec des robots", "Fill the table with robots")}</span><input type="checkbox" role="switch" checked={fill} onChange={(e) => setFill(e.target.checked)} /></label>
          </>
        ),
        body: { fill },
      }) }}
      rules={<AffreuxRules />}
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

/** Mode solo : contre 1 ou 2 joueurs virtuels. */
function Solo() {
  const { t } = useLang();
  const router = useRouter();
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [bots, setBots] = useState(2);
  async function start() {
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ id: string; pid: string; token: string }>("/api/affreux/solo", { body: { bots } });
      saveCreds("affreux", res.id, { pid: res.pid, token: res.token });
      router.push(`/affreux/${res.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <div className="card stack">
      <h2 style={{ margin: 0 }}>🤖 {t("Jouer contre les robots", "Play the robots")}</h2>
      <p className="small muted" style={{ margin: 0 }}>{t("Pour t'entraîner, sans limite de temps. Pas de points au classement.", "To practise, with no time limit. No leaderboard points.")}</p>
      {err && <div className="error">{err}</div>}
      {session?.student ? (
        <>
          <Choice label={t("Nombre de robots", "Number of robots")} value={bots} set={setBots} options={[[1, t("1 robot", "1 robot"), t("~15 min", "~15 min")], [2, t("2 robots", "2 robots"), t("~20 min", "~20 min")]]} />
          <button className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={start}>{busy ? "…" : `▶ ${t("Jouer", "Play")}`}</button>
        </>
      ) : <p className="small muted" style={{ margin: 0 }}>{t("Connecte-toi pour jouer en solo.", "Log in to play solo.")}</p>}
    </div>
  );
}
