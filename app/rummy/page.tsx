"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RoomList } from "@/components/common";
import { RummyRules } from "@/components/rummy/Cards";
import AvatarView from "@/components/AvatarView";
import { api, saveCreds, useSession, type Session } from "@/lib/client";
import { DEFAULT_AVATAR } from "@/lib/avatar/avatar";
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
      create={(join) => <CreateTable join={join} />}
    />
  );
}

const MIN_SEATS = 2;
const MAX_SEATS = 7;

/** Onglet « Créer » : la table vue de dessus, on ajoute ou retire des places, puis la durée. */
function CreateTable({ join }: { join: (room: { id: string }) => Promise<void> }) {
  const { t } = useLang();
  const { session } = useSession();
  const [seats, setSeats] = useState(4);
  const [rounds, setRounds] = useState(5);
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!session?.student) return null;
  const me: NonNullable<Session["student"]> = session.student;

  async function open() {
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ rooms: { id: string }[] }>("/api/rummy/rooms", { body: { maxPlayers: seats, rounds, autoStart: auto, asPlayer: true } });
      await join(res.rooms[0]);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  // places autour de la table : la tienne en haut, les autres réparties sur l'ellipse
  const spots = Array.from({ length: seats }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / seats;
    return { left: 50 + 41 * Math.cos(a), top: 50 + 41 * Math.sin(a) };
  });

  return (
    <div className="stack ct">
      <div className="ct-hint">{t("Ajoute ou retire des places autour de ta table", "Add or remove seats around your table")}</div>
      <div className="ct-scene">
        <div className="lobby-table ct-table">
          <div className="ct-count">
            <button type="button" aria-label={t("Retirer une place", "Remove a seat")} disabled={seats <= MIN_SEATS} onClick={() => setSeats(seats - 1)}>−</button>
            <b>{seats}</b>
            <button type="button" className="plus" aria-label={t("Ajouter une place", "Add a seat")} disabled={seats >= MAX_SEATS} onClick={() => setSeats(seats + 1)}>+</button>
          </div>
          <span>{t(`places · ${MIN_SEATS} à ${MAX_SEATS}`, `seats · ${MIN_SEATS} to ${MAX_SEATS}`)}</span>
        </div>
        {spots.map((p, i) =>
          i === 0 ? (
            <div key={i} className="ct-me" style={{ left: `${p.left}%`, top: `${p.top}%` }}>
              <span className="ct-head"><AvatarView avatar={me.avatar ?? DEFAULT_AVATAR} size="100%" crop="tete" /></span>
              <b>{t("Toi · hôte", "You · host")}</b>
            </div>
          ) : (
            <span key={i} className="ct-empty" style={{ left: `${p.left}%`, top: `${p.top}%` }} aria-hidden="true" />
          ),
        )}
      </div>
      <div className="rl-duo rl-modes" role="radiogroup" aria-label={t("Durée", "Length")}>
        <button type="button" role="radio" aria-checked={rounds === 5} className={rounds === 5 ? "active" : ""} onClick={() => setRounds(5)}>
          {t("Rapide", "Quick")}<small>{t("5 manches · ~20 min", "5 rounds · ~20 min")}</small>
        </button>
        <button type="button" role="radio" aria-checked={rounds === TOTAL_ROUNDS} className={rounds === TOTAL_ROUNDS ? "active" : ""} onClick={() => setRounds(TOTAL_ROUNDS)}>
          {t("Complète", "Full")}<small>{t(`${TOTAL_ROUNDS} manches · ~45 min`, `${TOTAL_ROUNDS} rounds · ~45 min`)}</small>
        </button>
      </div>
      <label className="ct-toggle">
        <span>{t("Lancer dès que la table est pleine", "Start as soon as the table is full")}</span>
        <input type="checkbox" role="switch" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
      </label>
      {err && <div className="error">{err}</div>}
      <button className="btn ct-go" disabled={busy} onClick={open}>{busy ? "…" : t("Ouvrir ma table", "Open my table")}</button>
    </div>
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
