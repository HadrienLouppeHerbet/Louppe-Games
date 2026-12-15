"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RoomList } from "@/components/common";
import { RuralRules } from "@/components/rural/Rural";
import { api, saveCreds, useSession } from "@/lib/client";
import { gameMinutes, MAX_ROUNDS, MIN_ROUNDS, ROUND_OPTIONS } from "@/lib/rural/logic";
import { DEFAULT_ROUNDS, MAX_TEAMS, MIN_TEAMS, RULES, TERRITORIES, TERRITORY_IDS } from "@/lib/rural/config";

export default function RuralRooms() {
  const { session } = useSession();
  // salle d'élève : durée et achats par an choisis dès la création (modifiables ensuite dans le salon)
  const [rounds, setRounds] = useState(DEFAULT_ROUNDS);
  const [maxPurchases, setMaxPurchases] = useState<number>(RULES.maxPurchases);
  const extra = () => ({
    node: (
      <>
        <div className="rl-label">Durée de la partie : <b>{rounds} ans</b> <span className="muted">(≈ {gameMinutes(rounds)} min au rythme normal)</span></div>
        <input type="range" min={MIN_ROUNDS} max={MAX_ROUNDS} value={rounds} onChange={(e) => setRounds(Number(e.target.value))} aria-label="Durée de la partie (années)" />
        <div className="rl-label">Achats maximum par an : <b>{maxPurchases} bâtiment{maxPurchases > 1 ? "s" : ""}</b></div>
        <input type="range" min={1} max={3} value={maxPurchases} onChange={(e) => setMaxPurchases(Number(e.target.value))} aria-label="Achats maximum par an" />
      </>
    ),
    body: { rounds, maxPurchases },
  });
  return (
    <RoomList
      hosting={{ min: 2, max: 30, def: 8, timed: true, teams: { min: MIN_TEAMS, max: MAX_TEAMS, def: 3 }, extra }}
      slug="rural"
      title="🚜 Rural Empire"
      intro="En équipe, dirigez une commune rurale : construisez, attirez des habitants et trouvez le bon équilibre entre économie, services et environnement."
      rules={<RuralRules />}
      solo={session?.staff ? <Solo /> : undefined}
    />
  );
}

/** Partie de test (formateur) : sa commune contre des communes jouées par des IA. */
function Solo() {
  const router = useRouter();
  const [teams, setTeams] = useState(3);
  const [rounds, setRounds] = useState(DEFAULT_ROUNDS);
  const [territory, setTerritory] = useState<string>("campagne");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function start() {
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ id: string; pid: string; token: string }>("/api/rural/solo", { body: { teams, rounds, territory } });
      saveCreds("rural", res.id, { pid: res.pid, token: res.token });
      router.push(`/rural/${res.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="card stack">
      <h2 style={{ margin: 0 }}>🧪 Partie de test</h2>
      <p className="small muted" style={{ margin: 0 }}>
        Votre commune contre des IA ; vous passez vous-même chaque phase.
      </p>
      <div className="rl-selects">
        <label className="small">Communes
          <select value={teams} onChange={(e) => setTeams(Number(e.target.value))}>
            {Array.from({ length: Math.min(6, MAX_TEAMS) - MIN_TEAMS + 1 }, (_, i) => MIN_TEAMS + i).map((n) => <option key={n} value={n}>{n} (+{n - 1} IA)</option>)}
          </select>
        </label>
        <label className="small">Années
          <select value={rounds} onChange={(e) => setRounds(Number(e.target.value))}>
            {ROUND_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="small">Territoire
          <select value={territory} onChange={(e) => setTerritory(e.target.value)}>
            {TERRITORY_IDS.map((l) => <option key={l} value={l}>{TERRITORIES[l].emoji} {TERRITORIES[l].name}</option>)}
          </select>
        </label>
      </div>
      {err && <div className="error">{err}</div>}
      <button className="btn" style={{ justifyContent: "center", width: "100%" }} disabled={busy} onClick={start}>🤖 Lancer la partie de test</button>
    </div>
  );
}
