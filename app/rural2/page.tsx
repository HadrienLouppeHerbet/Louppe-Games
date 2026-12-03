"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RoomList } from "@/components/common";
import { RuralRules } from "@/components/rural2/Rural";
import { api, saveCreds, useSession } from "@/lib/client";
import { DEFAULT_ROUNDS, MAX_TEAMS, MIN_TEAMS, TERRITORIES, TERRITORY_IDS } from "@/lib/rural2/config";

export default function RuralRooms() {
  const { session } = useSession();
  return (
    <RoomList
      hosting={{ min: 2, max: 30, def: 8, timed: true }}
      slug="rural2"
      title="🚜 Rural Empire"
      intro="En équipe, dirigez une commune rurale : construisez, attirez des habitants et trouvez le bon équilibre entre économie, services et environnement."
      rules={<RuralRules />}
      before={session?.staff ? <Solo /> : undefined}
    />
  );
}

/** Partie de test (formateur) : sa commune contre des communes jouées par des IA. */
function Solo() {
  const router = useRouter();
  const [teams, setTeams] = useState(3);
  const [rounds, setRounds] = useState(5);
  const [territory, setTerritory] = useState<string>("campagne");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function start() {
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ id: string; pid: string; token: string }>("/api/rural2/solo", { body: { teams, rounds, territory } });
      saveCreds("rural2", res.id, { pid: res.pid, token: res.token });
      router.push(`/rural2/${res.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="card stack">
      <h2 style={{ margin: 0 }}>🧪 Partie de test contre des IA</h2>
      <p className="small muted" style={{ margin: 0 }}>
        Réservé au formateur. Vous dirigez seul votre commune, les autres sont jouées par des IA. Vous passez vous-même chaque phase. Avec 3 communes, les trois territoires sont en jeu.
      </p>
      <div className="row">
        <label className="small">Communes{" "}
          <select value={teams} onChange={(e) => setTeams(Number(e.target.value))}>
            {Array.from({ length: Math.min(6, MAX_TEAMS) - MIN_TEAMS + 1 }, (_, i) => MIN_TEAMS + i).map((n) => <option key={n} value={n}>{n} (vous + {n - 1} IA)</option>)}
          </select>
        </label>
        <label className="small">Années{" "}
          <select value={rounds} onChange={(e) => setRounds(Number(e.target.value))}>
            {[3, 5, DEFAULT_ROUNDS, 10].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="small">Votre territoire{" "}
          <select value={territory} onChange={(e) => setTerritory(e.target.value)}>
            {TERRITORY_IDS.map((l) => <option key={l} value={l}>{TERRITORIES[l].emoji} {TERRITORIES[l].name}</option>)}
          </select>
        </label>
      </div>
      {err && <div className="error">{err}</div>}
      <div className="row">
        <button className="btn" disabled={busy} onClick={start}>🤖 Lancer la partie de test</button>
      </div>
    </div>
  );
}
