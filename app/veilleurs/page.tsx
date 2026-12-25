"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RoomList } from "@/components/common";
import { VeilleursRules } from "@/components/veilleurs/Rules";
import { api, saveCreds, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { LEVEL_IDS, LEVELS, MAX_PLAYERS, MIN_PLAYERS, type LevelId } from "@/lib/veilleurs/logic";

export default function VeilleursRooms() {
  const { t } = useLang();
  const [fill, setFill] = useState(false);
  const [level, setLevel] = useState<LevelId>("douce");
  return (
    <RoomList
      slug="veilleurs"
      hosting={{ min: MIN_PLAYERS, max: MAX_PLAYERS, def: 4, extra: () => ({
        node: (
          <>
            <Level value={level} set={setLevel} />
            <label className="ct-toggle"><span>{t("Compléter la table avec des robots", "Fill the table with robots")}</span><input type="checkbox" role="switch" checked={fill} onChange={(e) => setFill(e.target.checked)} /></label>
          </>
        ),
        body: { fill, level },
      }) }}
      rules={<VeilleursRules />}
      solo={<Solo />}
    />
  );
}

function Choice<T extends string | number>({ label, value, set, options }: { label: string; value: T; set: (n: T) => void; options: [T, string, string?][] }) {
  return (
    <div className="rl-duo rl-modes" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="radiogroup" aria-label={label}>
      {options.map(([n, text, sub]) => <button key={n} type="button" role="radio" aria-checked={value === n} className={value === n ? "active" : ""} onClick={() => set(n)}>{text}{sub && <small>{sub}</small>}</button>)}
    </div>
  );
}

const FEEL: Record<LevelId, [string, string]> = { douce: ["pour débuter", "to begin"], longue: ["difficile", "hard"], noire: ["très difficile", "very hard"] };
function Level({ value, set }: { value: LevelId; set: (l: LevelId) => void }) {
  const { t, lang } = useLang();
  const L = lang === "fr" ? 0 : 1;
  return <Choice label={t("Difficulté", "Difficulty")} value={value} set={set} options={LEVEL_IDS.map((l) => [l, `${LEVELS[l].e} ${LEVELS[l].name[L]}`, FEEL[l][L]])} />;
}

/** Mode solo : avec 1 à 3 joueurs virtuels. */
function Solo() {
  const { t } = useLang();
  const router = useRouter();
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [bots, setBots] = useState(1);
  const [level, setLevel] = useState<LevelId>("douce");
  async function start() {
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ id: string; pid: string; token: string }>("/api/veilleurs/solo", { body: { bots, level } });
      saveCreds("veilleurs", res.id, { pid: res.pid, token: res.token });
      router.push(`/veilleurs/${res.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <div className="card stack">
      <h2 style={{ margin: 0 }}>🤖 {t("Jouer avec des robots", "Play with robots")}</h2>
      <p className="small muted" style={{ margin: 0 }}>{t("Ils sont dans ton équipe. Pas de limite de temps. Pas de points au classement.", "They are on your team. No time limit. No leaderboard points.")}</p>
      {err && <div className="error">{err}</div>}
      {session?.student ? (
        <>
          <Choice label={t("Nombre de robots", "Number of robots")} value={bots} set={setBots} options={[1, 2, 3].map((n) => [n, t(`${n} robot${n > 1 ? "s" : ""}`, `${n} robot${n > 1 ? "s" : ""}`)])} />
          <Level value={level} set={setLevel} />
          <button className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={start}>{busy ? "…" : `▶ ${t("Jouer", "Play")}`}</button>
        </>
      ) : <p className="small muted" style={{ margin: 0 }}>{t("Connecte-toi pour jouer en solo.", "Log in to play solo.")}</p>}
    </div>
  );
}
