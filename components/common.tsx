"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import StudentBar from "@/components/StudentBar";
import { api, loadCreds, POLL, roomPollMs, saveCreds, usePoll, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { Who } from "@/components/AvatarView";
import TeacherPanel from "@/components/TeacherPanel";
import { HostCreate } from "@/components/HostRoom";

/** Nombre de places à partir duquel une salle est « sans limite » (L'Imposteur, NO_LIMIT). */
const NO_LIMIT = 99;

type Summary = { id: string; name: string; players: number; maxPlayers: number; phase: string; solo?: boolean; host?: string | null };

/** Fenêtre modale simple (Échap / clic dehors pour fermer). */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const { t } = useLang();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card stack modal-box">
        <div className="row between">
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="btn ghost small" onClick={onClose} aria-label={t("Fermer", "Close")}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function RulesButton({ children }: { children: React.ReactNode }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn ghost small" onClick={() => setOpen(true)}>📜 {t("Règles", "Rules")}</button>
      {open && <Modal title={`📜 ${t("Règles du jeu", "Game rules")}`} onClose={() => setOpen(false)}><div className="rules">{children}</div></Modal>}
    </>
  );
}

/** Page « liste des salles » d'un jeu. `tools` remplace le bouton Règles si fourni ; `before` s'affiche au-dessus des salles (ex. mode solo). */
export function RoomList({ slug, title, intro, rules, tools, before, hosting }: {
  slug: string; title: React.ReactNode; intro: React.ReactNode; rules?: React.ReactNode; tools?: React.ReactNode; before?: React.ReactNode;
  /** les élèves peuvent créer leur propre salle (nombre de joueurs : min, max, par défaut) */
  hosting?: { min: number; max: number; def: number; timed?: boolean };
}) {
  const router = useRouter();
  const { session, reload } = useSession();
  const { t } = useLang();
  const { data, error } = usePoll(() => api<{ rooms: Summary[] }>(`/api/${slug}/rooms`), POLL.list);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function join(room: Pick<Summary, "id">) {
    setErr(null);
    setBusy(room.id);
    try {
      const res = await api<{ pid: string; token: string }>(`/api/${slug}/rooms/${room.id}/action`, { body: { action: "join" } });
      saveCreds(slug, room.id, { pid: res.pid, token: res.token });
      router.push(`/${slug}/${room.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(null);
    }
  }

  // les parties solo des autres élèves ne sont pas affichées
  const rooms = (data?.rooms ?? []).filter((r) => !r.solo || !!loadCreds(slug, r.id));
  return (
    <>
      <StudentBar session={session} back={{ href: "/jeux", label: t("← Jeux", "← Games") }} />
      <main className="container narrow stack">
        <div className="center">
          <h1>{title}</h1>
          <p className="muted" style={{ margin: "0 0 10px" }}>{intro}</p>
          <div className="row" style={{ justifyContent: "center" }}>{tools ?? <RulesButton>{rules}</RulesButton>}</div>
        </div>
        {err && <div className="error">{err}</div>}
        <TeacherPanel slug={slug} session={session} reload={reload} />
        {hosting && <HostCreate slug={slug} session={session} {...hosting} onCreated={join} />}
        {before}
        <div className="card">
          <h2>{t("Salles", "Rooms")}</h2>
          {error && <div className="error">{error.message}</div>}
          {!data && !error && <p className="muted pulse">{t("Chargement…", "Loading…")}</p>}
          {data && rooms.length === 0 && <p className="muted">{hosting && session?.student && !session.staff ? t("Aucune salle n'est ouverte pour l'instant. Attends ton formateur ou crée ta salle !", "No room is open yet. Wait for your teacher or create your room!") : t("Aucune salle n'est ouverte pour l'instant. Attends ton formateur !", "No room is open yet. Wait for your teacher!")}</p>}
          {rooms.map((r) => {
            const mine = !!loadCreds(slug, r.id);
            const full = r.players >= r.maxPlayers;
            const open = r.phase === "lobby" && !full;
            return (
              <div key={r.id} className="room-item">
                <div>
                  <div style={{ fontWeight: 800 }}>{r.name}{r.host && <span className="badge" style={{ marginLeft: 6 }}>🏠 {t("hôte", "host")} : {r.host}</span>}</div>
                  <div className="small muted">
                    {r.maxPlayers >= NO_LIMIT ? `${r.players} ${t("joueurs, sans limite", "players, no limit")}` : `${r.players}/${r.maxPlayers} ${t("joueurs", "players")}`} ·{" "}
                    {r.phase === "lobby" ? (full ? t("complète", "full") : t("en attente", "waiting")) : r.phase === "end" ? t("terminée", "finished") : t("en cours", "in progress")}
                  </div>
                </div>
                {mine ? (
                  <button className="btn small" onClick={() => router.push(`/${slug}/${r.id}`)}>{t("Revenir", "Go back")}</button>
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
    </>
  );
}

/** Hook commun d'un écran de partie : identifiants, polling, actions. */
export function useGameRoom<V extends { me: unknown }>(slug: string, id: string) {
  const [creds, setCreds] = useState<{ pid: string; token: string } | null | undefined>(undefined);
  useEffect(() => setCreds(loadCreds(slug, id)), [slug, id]);
  const url = `/api/${slug}/rooms/${id}` + (creds ? `?pid=${creds.pid}&token=${creds.token}` : "");
  const [ms, setMs] = useState(POLL.play);
  const poll = usePoll(creds === undefined ? null : () => api<{ room: V }>(url).then((d) => d.room), ms);
  const phase = (poll.data as { phase?: unknown } | null)?.phase;
  useEffect(() => setMs(roomPollMs(phase)), [phase]);
  useEffect(() => {
    if (poll.data && creds && !poll.data.me) {
      // la réponse peut dater d'avant l'inscription : on revérifie avec les identifiants avant de les oublier
      api<{ room: V }>(`/api/${slug}/rooms/${id}?pid=${creds.pid}&token=${creds.token}`)
        .then((d) => {
          if (!d.room.me) {
            saveCreds(slug, id, null);
            setCreds(null);
          } else poll.setData(d.room);
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poll.data, creds, slug, id]);
  async function act(body: Record<string, unknown>) {
    const res = await api<{ room: V }>(`/api/${slug}/rooms/${id}/action`, { body: { ...body, pid: creds?.pid, token: creds?.token } });
    poll.setData(res.room);
  }
  async function join() {
    const res = await api<{ pid: string; token: string; room?: V }>(`/api/${slug}/rooms/${id}/action`, { body: { action: "join" } });
    const c = { pid: res.pid, token: res.token };
    saveCreds(slug, id, c);
    setCreds(c);
    if (res.room) poll.setData(res.room);
  }
  return { room: poll.data, error: poll.error, act, join, forget: () => saveCreds(slug, id, null) };
}

/** Compte à rebours à partir d'une échéance serveur. */
export function Countdown({ endsAt, serverNow }: { endsAt: number | null; serverNow: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  if (!endsAt) return null;
  const offset = serverNow - Date.now();
  return <>{Math.max(0, Math.ceil((endsAt - (now + offset)) / 1000))} s</>;
}

/** Salon commun : joueurs présents, rejoindre / quitter. */
export function Lobby({ players, maxPlayers, autoStart, meId, canJoin, onJoin, onLeave, extra, host }: {
  players: { id: string; name: string }[]; maxPlayers: number; autoStart: boolean; meId: string | null;
  canJoin: boolean; onJoin: () => Promise<void>; onLeave: () => Promise<void>; extra?: React.ReactNode;
  /** salle d'élève : l'élève hôte lance la partie */
  host?: string | null;
}) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setErr(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const full = players.length >= maxPlayers;
  return (
    <div className="card stack center">
      <div className="big-result">{maxPlayers >= NO_LIMIT ? players.length : `${players.length} / ${maxPlayers}`}</div>
      <p className="muted pulse" style={{ margin: 0 }}>
        {full
          ? (host ? t(`La salle est complète — ${host} (l'hôte) va lancer la partie…`, `The room is full — ${host} (the host) will start the game…`) : t("La salle est complète — le formateur va lancer la partie…", "The room is full — your teacher will start the game…"))
          : autoStart
            ? t("En attente des joueurs… La partie démarre quand la salle est complète.", "Waiting for players… The game starts when the room is full.")
            : (host ? t(`En attente des joueurs… ${host} (l'hôte) lancera la partie.`, `Waiting for players… ${host} (the host) will start the game.`) : t("En attente des joueurs… Le formateur lancera la partie.", "Waiting for players… Your teacher will start the game."))}
      </p>
      <div className="players" style={{ justifyContent: "center" }}>
        {players.map((p) => <span key={p.id} className={`chip ${meId === p.id ? "me" : ""}`}><Who p={p} /></span>)}
      </div>
      {extra}
      {meId ? (
        <button className="btn ghost small" style={{ alignSelf: "center" }} disabled={busy} onClick={() => run(onLeave)}>{t("Quitter la salle", "Leave the room")}</button>
      ) : canJoin && !full ? (
        <button className="btn" style={{ alignSelf: "center" }} disabled={busy} onClick={() => run(onJoin)}>{t("Rejoindre cette salle", "Join this room")}</button>
      ) : null}
      {err && <div className="error">{err}</div>}
    </div>
  );
}
