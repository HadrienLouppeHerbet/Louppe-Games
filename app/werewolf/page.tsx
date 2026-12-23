"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { GameBar } from "@/components/common";
import WerewolfRules from "@/components/werewolf/Rules";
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
  const { data, error, refresh } = usePoll(() => api<{ rooms: RoomSummary[] }>("/api/werewolf/rooms"), POLL.list);
  const [busy, setBusy] = useState<string | null>(null);
  const [ask, setAsk] = useState<RoomSummary | null>(null);
  const [err, setErr] = useState<string | null>(null);
  /** salle de l'élève hôte dont la suppression attend confirmation */
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const myName = session?.student?.name;
  const isMyRoom = (r: RoomSummary) => !!r.host && !!myName && r.host.trim().toLowerCase() === myName.trim().toLowerCase();

  /** quitter un village en attente depuis la liste (pour en rejoindre un autre) */
  async function leave(room: RoomSummary) {
    const c = loadCreds("werewolf", room.id);
    setErr(null);
    setBusy(room.id);
    try {
      if (c) await api(`/api/werewolf/rooms/${room.id}/action`, { body: { action: "leave", pid: c.pid, token: c.token } }).catch(() => {});
      saveCreds("werewolf", room.id, null);
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  /** l'élève hôte supprime sa propre salle */
  async function remove(room: RoomSummary) {
    setErr(null);
    setBusy(room.id);
    try {
      await api(`/api/werewolf/rooms/${room.id}`, { method: "DELETE" });
      saveCreds("werewolf", room.id, null);
      setConfirmDel(null);
      await refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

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
  const openCount = rooms.filter((r) => r.phase === "lobby" && !(r.players >= r.maxPlayers && r.hasGm)).length;
  const [picked, setTab] = useState<"join" | "create" | null>(null);
  // par défaut, comme les autres jeux : « Rejoindre » s'il y a une salle ouverte, sinon « Créer »
  const tab = picked ?? (data && openCount === 0 ? "create" : "join");

  return (
    <>
      <StudentBar session={session} />
      <main className={`container narrow stack rl-page rl-on-${tab}`}>
        <GameBar slug="werewolf" session={session} rules={<WerewolfRules />} />
        {err && <div className="error">{err}</div>}
        <div className="rl-tabs" role="tablist">
          <button role="tab" aria-selected={tab === "join"} className={tab === "join" ? "active" : ""} onClick={() => setTab("join")}>
            {t("Rejoindre", "Join")} {openCount > 0 && <span className="rl-count">{openCount}</span>}
          </button>
          <button role="tab" aria-selected={tab === "create"} className={tab === "create" ? "active" : ""} onClick={() => setTab("create")}>{t("Créer", "Create")}</button>
        </div>
        {tab === "create" && (session?.student ? (
          <div className="card stack"><HostCreate slug="werewolf" session={session} min={5} max={20} def={8} onCreated={(r) => join(r as RoomSummary)} inline /></div>
        ) : session?.staff ? (
          <TeacherPanel slug="werewolf" session={session} reload={reload} />
        ) : (
          <p className="card muted">{t("Connecte-toi pour créer ta salle.", "Log in to create your room.")}</p>
        ))}
        {tab === "join" && <div className="card">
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
                <div className="rl-room-btns">
                  {isMyRoom(r) && (confirmDel === r.id ? (
                    <>
                      <button className="btn danger small" disabled={busy !== null} onClick={() => remove(r)}>{t("Supprimer ?", "Delete?")}</button>
                      <button className="btn ghost small" disabled={busy !== null} onClick={() => setConfirmDel(null)}>{t("Non", "No")}</button>
                    </>
                  ) : (
                    <button className="btn ghost small" disabled={busy !== null} onClick={() => setConfirmDel(r.id)}>🗑 {t("Supprimer", "Delete")}</button>
                  ))}
                  {mine && r.phase === "lobby" && !isMyRoom(r) && (
                    <button className="btn ghost small" disabled={busy !== null} onClick={() => leave(r)}>{busy === r.id ? "…" : t("Quitter", "Leave")}</button>
                  )}
                  {mine ? (
                    <button className="btn small" onClick={() => router.push(`/werewolf/${r.id}`)}>{t("Revenir", "Go back")}</button>
                  ) : (
                    <button className="btn small" disabled={!open || busy !== null} onClick={() => join(r)}>
                      {busy === r.id ? "…" : open ? t("Rejoindre", "Join") : full && r.phase === "lobby" ? t("Complète", "Full") : t("En cours", "Started")}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>}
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
