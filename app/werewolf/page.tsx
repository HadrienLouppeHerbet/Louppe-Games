"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import StudentBar from "@/components/StudentBar";
import TeacherPanel from "@/components/TeacherPanel";
import { HostCreate } from "@/components/HostRoom";
import { api, loadCreds, saveCreds, useAdminAway, usePoll, useSession, POLL } from "@/lib/client";
import type { RoomSummary } from "@/lib/werewolf/logic";
import { useLang } from "@/lib/i18n";

type JoinRes = { askGm?: boolean; pid?: string; token?: string };

export default function WerewolfRooms() {
  const router = useRouter();
  const { session, reload } = useSession();
  useAdminAway(session, "/admin/werewolf");
  const { t } = useLang();
  const { data, error } = usePoll(() => api<{ rooms: RoomSummary[] }>("/api/werewolf/rooms"), POLL.list);
  const [busy, setBusy] = useState<string | null>(null);
  const [ask, setAsk] = useState<RoomSummary | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function join(room: RoomSummary, wantGm?: boolean) {
    setErr(null);
    setBusy(room.id);
    try {
      const res = await api<JoinRes>(`/api/werewolf/rooms/${room.id}/action`, { body: { action: "join", wantGm } });
      if (res.askGm) {
        setAsk(room);
        setBusy(null);
        return;
      }
      saveCreds("werewolf", room.id, { pid: res.pid!, token: res.token! });
      router.push(`/werewolf/${room.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setAsk(null);
      setBusy(null);
    }
  }

  const rooms = data?.rooms ?? [];

  return (
    <>
      <StudentBar session={session} back={{ href: "/jeux", label: t("← Jeux", "← Games") }} />
      <main className="container narrow stack">
        <div className="center">
          <h1>🐺 {t("Loup-Garou", "Werewolf")}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {t(
              "La nuit, les loups-garous dévorent un villageois. Le jour, le village vote pour démasquer les loups. Qui survivra ?",
              "At night, the werewolves eat a villager. During the day, the village votes to unmask them. Who will survive?",
            )}
          </p>
        </div>
        {err && <div className="error">{err}</div>}
        <TeacherPanel slug="werewolf" session={session} reload={reload} />
        <HostCreate slug="werewolf" session={session} min={5} max={20} def={8} onCreated={(r) => join(r as RoomSummary)} />
        <div className="card">
          <h2>{t("Villages", "Villages")}</h2>
          {error && <div className="error">{error.message}</div>}
          {!data && !error && <p className="muted pulse">{t("Chargement…", "Loading…")}</p>}
          {data && rooms.length === 0 && <p className="muted">{session?.student && !session.staff ? t("Aucune salle n'est ouverte pour l'instant. Attends ton formateur ou crée ta salle !", "No room is open yet. Wait for your teacher or create your room!") : t("Aucune salle n'est ouverte pour l'instant. Attends ton formateur !", "No room is open yet. Wait for your teacher!")}</p>}
          {rooms.map((r) => {
            const mine = !!loadCreds("werewolf", r.id);
            const full = r.players >= r.maxPlayers && r.hasGm;
            const open = r.phase === "lobby" && !full;
            return (
              <div key={r.id} className="room-item">
                <div>
                  <div style={{ fontWeight: 800 }}>{r.name}{r.host && <span className="badge" style={{ marginLeft: 6 }}>🏠 {t("hôte", "host")} : {r.host}</span>}</div>
                  <div className="small muted">
                    {r.players}/{r.maxPlayers} {t("joueurs", "players")} · {r.hasGm ? t("MJ présent", "GM ready") : t("pas encore de MJ", "no GM yet")} ·{" "}
                    {r.phase === "lobby" ? (full ? t("complète", "full") : t("en attente", "waiting")) : r.phase === "end" ? t("terminée", "finished") : t("en cours", "in progress")}
                  </div>
                </div>
                {mine ? (
                  <button className="btn small" onClick={() => router.push(`/werewolf/${r.id}`)}>{t("Revenir", "Go back")}</button>
                ) : (
                  <button className="btn small" disabled={!open || busy !== null} onClick={() => join(r)}>
                    {busy === r.id ? "…" : open ? t("Rejoindre", "Join") : full && r.phase === "lobby" ? t("Complète", "Full") : t("En cours", "Started")}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </main>

      {ask && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="gm-q">
          <div className="card stack center" style={{ maxWidth: 420, width: "100%" }}>
            <div style={{ fontSize: "3rem" }}>🎩</div>
            <h2 id="gm-q" style={{ margin: 0 }}>{t("Es-tu le maître du jeu ?", "Are you the game master?")}</h2>
            <p className="muted" style={{ margin: 0 }}>
              {t(
                "Le maître du jeu ne joue pas : il raconte l'histoire, réveille les rôles la nuit et anime le vote. Il n'y en a qu'un par village.",
                "The game master doesn't play: they tell the story, wake up the roles at night and run the vote. There is only one per village.",
              )}
            </p>
            <div className="row" style={{ justifyContent: "center" }}>
              <button className="btn" disabled={busy !== null} onClick={() => join(ask, true)}>{t("Oui, je suis le MJ", "Yes, I'm the GM")}</button>
              <button className="btn secondary" disabled={busy !== null} onClick={() => join(ask, false)}>{t("Non, je joue", "No, I'm playing")}</button>
            </div>
            <button className="btn ghost small" style={{ alignSelf: "center" }} onClick={() => setAsk(null)}>{t("Annuler", "Cancel")}</button>
          </div>
        </div>
      )}
    </>
  );
}
