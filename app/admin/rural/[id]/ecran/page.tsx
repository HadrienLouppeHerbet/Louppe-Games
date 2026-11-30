"use client";
/**
 * Rural Empire : écran collectif à projeter (vue spectateur : les plans et les votes individuels
 * restent cachés, seuls les compteurs s'affichent).
 */
import QRCode from "qrcode";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Who } from "@/components/AvatarView";
import { Board, EventCard, PhaseBar, ProfileCard, Ranking, score1, TeamName, teamById } from "@/components/rural/Rural";
import { api, usePoll, useSession } from "@/lib/client";
import { BUILDINGS, EVENTS, type BuildingId } from "@/lib/rural/config";
import type { RoomView, TeamView } from "@/lib/rural/logic";

export default function RuralScreen() {
  const { id } = useParams<{ id: string }>();
  const { session } = useSession();
  const { data: room, error } = usePoll(() => api<{ room: RoomView }>(`/api/rural/rooms/${id}`).then((d) => d.room), 1000);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  useEffect(() => {
    if (session && !session.admin) window.location.href = "/?formateur=1";
  }, [session]);
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});

  if (error) return <div className="screen"><div className="error">{(error as Error).message}</div></div>;
  if (!room) return <div className="screen"><p className="muted pulse center">Chargement…</p></div>;

  const counter = (t: TeamView) => {
    const n = t.members.length;
    if (room.phase === "discussion") return <div className="re-counter">📝 {t.plans} plan{t.plans > 1 ? "s" : ""} proposé{t.plans > 1 ? "s" : ""}</div>;
    if (room.phase === "vote") return <div className={`re-counter ${t.voted >= n ? "full" : ""}`}>🗳️ {t.voted} / {n} votes</div>;
    if (room.phase === "build") {
      const tr = room.pending?.find((x) => x.teamId === t.id);
      return <div className="re-counter">{tr?.bought.length ? `🏗️ ${tr.bought.map((b) => BUILDINGS[b.b].emoji + " " + BUILDINGS[b.b].name).join(" + ")}` : "🚫 Pas de construction"}</div>;
    }
    if (room.phase === "summary") {
      const last = room.rounds.at(-1)?.teams.find((x) => x.teamId === t.id);
      const prev = room.rounds.at(-2)?.teams.find((x) => x.teamId === t.id);
      if (!last) return null;
      const d = last.score - (prev?.score ?? last.score);
      return <div className="re-counter">💶 +{Math.round((last.income + last.eventMoney) / 1000)} k€{last.popGain ? ` · 👥 +${last.popGain}` : ""}{prev ? ` · ⭐ ${d >= 0 ? "+" : ""}${score1(d)}` : ""}</div>;
    }
    return null;
  };

  return (
    <div className="screen re-screen">
      <header className="screen-head">
        <h1>🚜 {room.name}</h1>
        <div className="row">
          <button className="btn secondary small" onClick={toggleFull}>{full ? "↙ Quitter le plein écran" : "⛶ Plein écran"}</button>
        </div>
      </header>

      {room.phase === "lobby" && <WaitingRoom room={room} />}

      {room.phase !== "lobby" && room.phase !== "end" && (
        <>
          <PhaseBar room={room} />
          <section className="screen-banner">
            {room.phase === "event" && room.event && (
              <>
                <EventCard event={room.event} big />
                {room.profile && <ProfileCard profile={room.profile} />}
              </>
            )}
            {room.phase === "discussion" && <div className="screen-big">💬 Concertation : discutez en équipe et proposez vos plans sur vos téléphones</div>}
            {room.phase === "vote" && <div className="screen-big">🗳️ Vote : choisissez le plan de votre commune</div>}
            {room.phase === "build" && <div className="screen-big">🏗️ Construction des plans votés</div>}
            {room.phase === "summary" && (
              <>
                <div className="screen-big">📊 Bilan de l'année {room.round}</div>
                {room.profile && <ProfileCard profile={room.profile} to={room.rounds.at(-1)?.profileTo ?? null} room={room} />}
                <div className="row screen-sub" style={{ justifyContent: "center", gap: 18 }}>
                  {[...room.teams].sort((a, b) => b.score - a.score).map((t, i) => (
                    <span key={t.id}><b>{i + 1}.</b> <TeamName team={t} /> <span className="re-score">{score1(t.score)}</span></span>
                  ))}
                </div>
              </>
            )}
            {room.paused !== null && <div className="screen-big">⏸ Pause</div>}
          </section>
          <Board room={room} extra={counter} />
        </>
      )}

      {room.phase === "end" && <Debrief room={room} />}
    </div>
  );
}

function WaitingRoom({ room }: { room: RoomView }) {
  const [qr, setQr] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = `${window.location.origin}/rural/${room.id}`;
    setUrl(u);
    QRCode.toString(u, { type: "svg", margin: 1, errorCorrectionLevel: "M" })
      .then((s) => setQr(s.replace("<svg", '<svg width="100%" height="100%"')))
      .catch(() => setQr(null));
  }, [room.id]);
  return (
    <>
      <section className="screen-banner">
        <div className="screen-big">📱 Rejoignez la salle « {room.name} » sur votre téléphone</div>
        <div className="row" style={{ justifyContent: "center", gap: 28 }}>
          <div style={{ width: "min(30vh, 260px)", aspectRatio: "1", background: "#fff", borderRadius: 14, padding: 8, lineHeight: 0 }} dangerouslySetInnerHTML={qr ? { __html: qr } : undefined} />
          <div className="stack" style={{ textAlign: "left" }}>
            <div className="screen-sub">Scannez le QR code, ou allez dans <b>Jeux → Rural Empire</b>.</div>
            <div className="screen-sub" style={{ wordBreak: "break-all" }}>{url.replace(/^https?:\/\//, "")}</div>
            <div className="screen-big">{room.players.length} / {room.maxPlayers} élèves</div>
          </div>
        </div>
      </section>
      <div className={`re-board n${room.teams.length}`}>
        {room.teams.map((t) => (
          <div key={t.id} className="re-commune" style={{ ["--team" as string]: t.color }}>
            <div className="re-commune-head"><TeamName team={t} big /></div>
            <div className="players">
              {room.players.filter((p) => p.teamId === t.id).map((p) => <span key={p.id} className="chip"><Who p={p} /></span>)}
              {!t.members.length && <span className="muted">En attente d'élèves…</span>}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/** Débriefing : classement, évolution des scores, constructions, événements, questions. */
function Debrief({ room }: { room: RoomView }) {
  const built = (t: TeamView) => {
    const n = new Map<BuildingId, number>();
    for (const b of t.slots) if (b) n.set(b, (n.get(b) ?? 0) + 1);
    return [...n.entries()];
  };
  return (
    <>
      <section className="screen-banner">
        <div className="screen-big" style={{ fontSize: "clamp(2rem, 4vw, 3.8rem)" }}>
          🏆 {room.winners.map((w) => teamById(room, w)!).map((t) => `${t.symbol} ${t.name}`).join(" et ")} {room.winners.length > 1 ? "remportent" : "remporte"} la partie !
        </div>
      </section>
      <div className="split-even">
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Classement final</h2>
          <Ranking room={room} final />
        </div>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Évolution des scores</h2>
          <div style={{ overflowX: "auto" }}>
            <table className="re-evolution">
              <thead>
                <tr><th>Année</th>{room.teams.map((t) => <th key={t.id} title={t.name}>{t.symbol}</th>)}<th>Événement</th></tr>
              </thead>
              <tbody>
                {room.rounds.map((r) => (
                  <tr key={r.round}>
                    <td>{r.round}</td>
                    {room.teams.map((t) => <td key={t.id}>{score1(r.teams.find((x) => x.teamId === t.id)?.score ?? 0)}</td>)}
                    <td style={{ textAlign: "left" }}>{EVENTS[r.event].emoji} {EVENTS[r.event].name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Ce que chaque commune a construit</h2>
        {room.teams.map((t) => (
          <div key={t.id} className="row" style={{ padding: "6px 0", borderBottom: "1px solid var(--navy-600)" }}>
            <TeamName team={t} />
            <span>{built(t).map(([b, n]) => `${BUILDINGS[b].emoji} ${BUILDINGS[b].name}${n > 1 ? ` ×${n}` : ""}`).join(" · ") || "rien"}</span>
            <span className="muted">· 👥 {t.population} habitants</span>
          </div>
        ))}
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>💬 À vous la parole</h2>
        <ul className="re-debrief">
          <li>Quels atouts ruraux ont été les plus utiles à votre commune ?</li>
          <li>Pourquoi certaines familles ont-elles choisi une commune plutôt qu'une autre ?</li>
          <li>Quels services manquaient dans votre commune ?</li>
          <li>Comment concilier agriculture, tourisme et environnement ?</li>
          <li>Les mêmes avantages existent-ils dans toutes les campagnes ?</li>
        </ul>
        <p className="muted" style={{ marginBottom: 0 }}>
          ⚠️ Le jeu simplifie la réalité : une commune ne finance pas seule toutes ces activités, et les effets économiques ou écologiques dépendent du contexte. La campagne n'est pas « meilleure » que la ville : ses atouts dépendent des besoins des habitants.
        </p>
      </div>
    </>
  );
}
