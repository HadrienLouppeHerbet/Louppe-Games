"use client";
import { TempoBadge } from "@/components/Tempo";
import type { Speed } from "@/lib/timer";
import FavButton, { favsOf } from "@/components/FavButton";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Cover, Deco, LibHead } from "@/components/Library";
import StudentBar from "@/components/StudentBar";
import { api, loadCreds, POLL, roomPollMs, saveCreds, useAdminAway, usePoll, useSession, type Session } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import AvatarView from "@/components/AvatarView";
import type { AvatarConfig } from "@/lib/avatar/avatar";
import { CATEGORIES, LAST_CAT, PLAYED_GAMES as GAMES } from "@/lib/games";
import TeacherPanel from "@/components/TeacherPanel";
import { HostCreate } from "@/components/HostRoom";
import { InviteQr } from "@/components/Qr";
import { useGameSounds } from "@/components/Sound";

/** Nombre de places à partir duquel une salle est « sans limite » (L'Imposteur, NO_LIMIT). */
const NO_LIMIT = 99;

type Summary = { id: string; name: string; players: number; maxPlayers: number; phase: string; solo?: boolean; host?: string | null };

/** Fenêtre modale simple (Échap / clic dehors pour fermer), posée sur la page entière et non dans le panneau qui l'ouvre. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const { t } = useLang();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return createPortal(
    <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card stack modal-box">
        <div className="row between">
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="btn ghost small" onClick={onClose} aria-label={t("Fermer", "Close")}>✕</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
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

/**
 * Bandeau commun à la page de tous les jeux : retour à la catégorie, nom, image, « Règles », « Favori »,
 * puis les boutons propres au jeu (`extra` : visionnage, classement…). `back` et `title` : pour une sous-page du jeu.
 */
export function GameBar({ slug, session, rules, extra, back, title }: {
  slug: string; session: Session | null; rules: React.ReactNode; extra?: React.ReactNode; back?: { href: string; label: string }; title?: string;
}) {
  const { lang } = useLang();
  const game = GAMES.find((g) => g.slug === slug)!;
  const home = useBackCat(slug, session);
  return (
    <section className="rl-banner">
      <div className="rl-banner-text">
        <Link className="rl-back" href={back?.href ?? home.href}>‹ {back?.label ?? home.label}</Link>
        <h1>{title ?? (lang === "fr" ? game.name : game.en.name)}</h1>
        <div className="rl-tools">
          <RulesButton>{rules}</RulesButton>
          <FavButton slug={slug} session={session} />
          {extra}
        </div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {game.image && <img src={game.image} alt="" />}
    </section>
  );
}

/** Retour vers la catégorie d'où l'on vient. */
function useBackCat(slug: string, session: Session | null) {
  const { t, lang } = useLang();
  const game = GAMES.find((g) => g.slug === slug)!;
  // la catégorie d'où l'on vient (favoris et « Je joue seul » compris), sinon celle du jeu
  const [cat, setCat] = useState<string>(game.category);
  useEffect(() => {
    if (!session) return;
    let from: string | null = null;
    try {
      from = sessionStorage.getItem(LAST_CAT);
    } catch {}
    if ((from === "favoris" && favsOf(session).includes(slug)) || (from === "seul" && game.alone)) setCat(from);
  }, [session, slug, game]);
  const label = cat === "favoris" ? t("Mes favoris", "My favourites") : cat === "seul" ? t("Je joue seul", "Playing alone") : CATEGORIES.find((c) => c.key === cat)![lang];
  return { href: `/jeux?cat=${cat}`, label };
}

export type RoomTab = "join" | "create" | "solo";

/**
 * Page de lancement d'un jeu : sa couverture, puis « Rejoindre », « Créer une salle » et « Avec des robots ».
 * Ordinateur : les panneaux sont côte à côte ; téléphone : un onglet pour chacun (`tab` : celui affiché).
 */
export function PlayPage({ slug, session, rules, extra, tab, setTab, openCount, join, create, solo, children }: {
  slug: string; session: Session | null; rules: React.ReactNode; extra?: React.ReactNode;
  tab: RoomTab; setTab: (t: RoomTab) => void;
  /** salles qui attendent des joueurs */
  openCount: number;
  join: React.ReactNode; create?: React.ReactNode; solo?: React.ReactNode;
  /** message d'erreur, fenêtres */
  children?: React.ReactNode;
}) {
  const { t, lang } = useLang();
  const game = GAMES.find((g) => g.slug === slug)!;
  const txt = lang === "fr" ? game : game.en;
  const panes = [
    { id: "join" as const, short: t("Rejoindre", "Join"), title: t("Rejoindre", "Join"), node: join },
    { id: "create" as const, short: t("Créer", "Create"), title: t("Créer une salle", "Create a room"), node: create },
    { id: "solo" as const, short: t("Robots", "Robots"), title: t("Avec des robots", "With robots"), node: solo },
  ].filter((p) => p.node);
  return (
    <>
      <StudentBar session={session} />
      <main className={`lib lib-play rl-on-${tab}`} data-panes={panes.map((p) => p.id).join(" ")}>
        <i className="book" aria-hidden="true" />
        <LibHead title={txt.name} back={useBackCat(slug, session)}>
          <p className="play-short lib-short">{txt.short}</p>
          <div className="lib-tools">
            <RulesButton>{rules}</RulesButton>
            <FavButton slug={slug} session={session} />
            {extra}
          </div>
        </LibHead>
        <span className="frame play-cover"><Cover game={game} /></span>
        <p className="play-short play-short-m">{txt.short}</p>
        <div className="lib-tabs" role="tablist">
          {panes.map((p) => (
            <button key={p.id} type="button" role="tab" aria-selected={tab === p.id} onClick={() => setTab(p.id)}>
              {p.short} {p.id === "join" && openCount > 0 && <span className="rl-count">{openCount}</span>}
            </button>
          ))}
        </div>
        {panes.map((p) => (
          <section key={p.id} className={`pan pane pane-${p.id} ${tab === p.id ? "on" : ""}`} aria-label={p.title}>
            <h2>{p.title}</h2>
            <div className="pane-in">{p.node}</div>
          </section>
        ))}
        {children}
        <Deco />
      </main>
    </>
  );
}

/**
 * Page « liste des salles » d'un jeu (PlayPage) :
 * « Rejoindre » (les salles), « Créer » (sa salle d'élève, ou le lien formateur) et « Robots » (`solo`, si le jeu en a).
 * `extra` : boutons propres au jeu, à la suite de « Règles » et « Favori ».
 */
export function RoomList({ slug, rules, extra, solo, hosting, create }: {
  slug: string;
  /** résumé du jeu : plus affiché ici (il est dans les règles), gardé pour mémoire */
  intro?: React.ReactNode;
  rules: React.ReactNode; extra?: React.ReactNode;
  /** onglet « Robots » : partie contre des joueurs virtuels */
  solo?: React.ReactNode;
  /** les élèves peuvent créer leur propre salle (nombre de joueurs : min, max, par défaut) */
  hosting?: { min: number; max: number; def: number; teams?: { min: number; max: number; def: number }; extra?: (players: number) => { node: React.ReactNode; body: Record<string, unknown> } };
  /** onglet « Créer » propre au jeu (remplace le formulaire commun) ; `join` : rejoindre la salle créée */
  create?: (join: (room: { id: string }) => Promise<void>) => React.ReactNode;
}) {
  const router = useRouter();
  const { session, reload } = useSession();
  useAdminAway(session, `/admin/${slug}`);
  const { t } = useLang();
  const { data, error, refresh } = usePoll(() => api<{ rooms: Summary[] }>(`/api/${slug}/rooms`), POLL.list);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  /** salle de l'élève hôte dont la suppression attend confirmation */
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const myName = session?.student?.name;
  const isMyRoom = (r: Summary) => !!r.host && !!myName && r.host.trim().toLowerCase() === myName.trim().toLowerCase();

  /** quitter une table en attente depuis la liste (pour en rejoindre une autre) */
  async function leave(room: Pick<Summary, "id">) {
    const c = loadCreds(slug, room.id);
    setErr(null);
    setBusy(room.id);
    try {
      if (c) await api(`/api/${slug}/rooms/${room.id}/action`, { body: { action: "leave", pid: c.pid, token: c.token } }).catch(() => {});
      saveCreds(slug, room.id, null);
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  /** l'élève hôte supprime sa propre salle */
  async function remove(room: Pick<Summary, "id">) {
    setErr(null);
    setBusy(room.id);
    try {
      await api(`/api/${slug}/rooms/${room.id}`, { method: "DELETE" });
      saveCreds(slug, room.id, null);
      setConfirmDel(null);
      await refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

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
  const openCount = rooms.filter((r) => r.phase === "lobby" && r.players < r.maxPlayers).length;
  const canCreate = !!hosting || !!session?.staff;
  const [picked, setTab] = useState<RoomTab | null>(null);
  // par défaut : « Rejoindre » s'il y a une salle ouverte, sinon « Créer »
  const tab: RoomTab = picked ?? (data && openCount === 0 && canCreate ? "create" : "join");

  return (
    <PlayPage slug={slug} session={session} rules={rules} extra={extra} tab={tab} setTab={setTab} openCount={openCount} solo={solo}
      create={canCreate && session && (
          <div className="stack">
            {/* un formateur qui a un nom de joueur crée sa table comme un élève (il en est l'hôte) */}
            {session?.student && create ? (
              create(join)
            ) : session?.student && hosting ? (
              <HostCreate slug={slug} session={session} {...hosting} onCreated={join} inline />
            ) : session?.staff ? (
              <TeacherPanel slug={slug} session={session} reload={reload} />
            ) : (
              <p className="muted" style={{ margin: 0 }}>{t("Connecte-toi pour créer ta salle.", "Log in to create your room.")}</p>
            )}
          </div>
      )}
      join={
        <div>
          {error && <div className="error">{error.message}</div>}
          {!data && !error && <p className="muted pulse">{t("Chargement…", "Loading…")}</p>}
          {data && rooms.length === 0 && <p className="muted">{hosting && session?.student ? t("Aucune salle n'est ouverte pour l'instant. Attends ton formateur ou crée ta salle !", "No room is open yet. Wait for your teacher or create your room!") : t("Aucune salle n'est ouverte pour l'instant. Attends ton formateur !", "No room is open yet. Wait for your teacher!")}</p>}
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
                <div className="rl-room-btns">
                  {isMyRoom(r) && !r.solo && (confirmDel === r.id ? (
                    <>
                      <button className="btn danger small" disabled={busy !== null} onClick={() => remove(r)}>{t("Supprimer ?", "Delete?")}</button>
                      <button className="btn ghost small" disabled={busy !== null} onClick={() => setConfirmDel(null)}>{t("Non", "No")}</button>
                    </>
                  ) : (
                    <button className="btn ghost small" disabled={busy !== null} title={t("Supprimer ma salle", "Delete my room")} onClick={() => setConfirmDel(r.id)}>🗑 {t("Supprimer", "Delete")}</button>
                  ))}
                  {mine && r.phase === "lobby" && !isMyRoom(r) && (
                    <button className="btn ghost small" disabled={busy !== null} onClick={() => leave(r)}>{busy === r.id ? "…" : t("Quitter", "Leave")}</button>
                  )}
                  {mine ? (
                    <button className="btn small" onClick={() => router.push(`/${slug}/${r.id}`)}>{t("Revenir", "Go back")}</button>
                  ) : (
                    <button className="btn small" disabled={!open || busy !== null} onClick={() => join(r)}>
                      {busy === r.id ? "…" : open ? t("Rejoindre", "Join") : full && r.phase === "lobby" ? t("Complète", "Full") : t("En cours", "Started")}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {data && rooms.length === 0 && hosting && session?.student && (
            <button className="btn phone-only" style={{ marginTop: 8 }} onClick={() => setTab("create")}>{t("Créer ma salle", "Create my room")}</button>
          )}
        </div>
      }>
      {err && <div className="error lib-error" role="alert">{err}</div>}
    </PlayPage>
  );
}

/** Hook commun d'un écran de partie : identifiants, polling, actions. `quick` : moments à suivre de plus près. */
export function useGameRoom<V extends { me: unknown }>(slug: string, id: string, quick?: (room: V) => boolean) {
  const [creds, setCreds] = useState<{ pid: string; token: string } | null | undefined>(undefined);
  useEffect(() => setCreds(loadCreds(slug, id)), [slug, id]);
  const url = `/api/${slug}/rooms/${id}` + (creds ? `?pid=${creds.pid}&token=${creds.token}` : "");
  const [ms, setMs] = useState(POLL.play);
  const poll = usePoll(creds === undefined ? null : () => api<{ room: V }>(url).then((d) => d.room), ms);
  useGameSounds(slug, poll.data);
  const phase = (poll.data as { phase?: unknown } | null)?.phase;
  const hurry = !!poll.data && !!quick?.(poll.data);
  useEffect(() => setMs(hurry ? POLL.bot : roomPollMs(phase)), [phase, hurry]);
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

/** Fin de partie : « Nouvelle partie dans 20 s » (relance automatique, lib/roomOrder.ts). */
export function RestartIn({ at, serverNow, className }: { at?: number | null; serverNow?: number; className?: string }) {
  const { t } = useLang();
  if (!at) return null;
  return (
    <p className={`center restart-in ${className ?? ""}`}>
      🔁 {t("Nouvelle partie dans", "New game in")} <b><Countdown endsAt={at} serverNow={serverNow ?? Date.now()} /></b>
    </p>
  );
}

/** au-delà de ce nombre de places, on ne dessine que les joueurs présents (plus une place libre) */
const SEATS_MAX = 10;

/**
 * Salle d'attente commune : la table vue de dessus, les joueurs assis autour (la place libre en pointillés),
 * le nombre de joueurs au centre, puis rejoindre / quitter.
 */
export function Lobby({ players, maxPlayers, autoStart, meId, canJoin, onJoin, onLeave, extra, host, speed, game }: {
  players: { id: string; name: string; look?: AvatarConfig | null; bot?: boolean }[]; maxPlayers: number; autoStart: boolean; meId: string | null;
  canJoin: boolean; onJoin: () => Promise<void>; onLeave: () => Promise<void>; extra?: React.ReactNode;
  /** salle d'élève : l'élève hôte lance la partie */
  host?: string | null;
  /** jeu de la salle : son illustration au centre de la table */
  game?: string;
  /** tempo choisi à la création (lib/timer.ts) */
  speed?: Speed;
}) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const roomId = useParams<{ id?: string }>().id;
  const art = GAMES.find((g) => g.slug === game)?.image;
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
  const unlimited = maxPlayers >= NO_LIMIT;
  const full = !unlimited && players.length >= maxPlayers;
  const left = maxPlayers - players.length;

  // moi en haut de la table, les autres dans l'ordre d'arrivée
  const mine = players.findIndex((p) => p.id === meId);
  const ordered = mine > 0 ? [...players.slice(mine), ...players.slice(0, mine)] : players;
  const seatCount = !unlimited && maxPlayers <= SEATS_MAX ? maxPlayers : Math.min(SEATS_MAX, players.length + (full ? 0 : 1));
  const shown = ordered.slice(0, seatCount);
  const seats: (typeof players[number] | null)[] = Array.from({ length: seatCount }, (_, i) => shown[i] ?? null);
  const hidden = players.length - seats.filter(Boolean).length;

  const title = full
    ? t("La table est complète !", "The table is full!")
    : unlimited
      ? t(`${players.length} joueur${players.length > 1 ? "s" : ""} dans la salle`, `${players.length} player${players.length > 1 ? "s" : ""} in the room`)
      : left === 1
        ? t("Plus qu'un joueur !", "Just one more player!")
        : t(`Encore ${left} joueurs`, `${left} more players`);
  const sub = full
    ? (host ? t(`${host} (l'hôte) va lancer la partie…`, `${host} (the host) will start the game…`) : t("Le formateur va lancer la partie…", "Your teacher will start the game…"))
    : autoStart && !unlimited
      ? t("La partie démarre dès que la table est complète.", "The game starts as soon as the table is full.")
      : (host ? t(`${host} (l'hôte) lancera la partie.`, `${host} (the host) will start the game.`) : t("Le formateur lancera la partie.", "Your teacher will start the game."));

  return (
    <div className="lobby stack">
      {/* tout joueur de la salle peut inviter, pas seulement l'hôte ou le formateur */}
      {meId && game && roomId && !full && (
        <div className="center" style={{ marginBottom: 34 }}>
          <InviteQr slug={game} id={roomId} className="btn"><b>{players.length} {t(`joueur${players.length > 1 ? "s" : ""} dans la salle`, `player${players.length > 1 ? "s" : ""} in the room`)}</b></InviteQr>
        </div>
      )}
      <div className="lobby-stage">
        <div className="lobby-table">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {art && <img src={art} alt="" />}
          <b>{unlimited ? players.length : `${players.length} / ${maxPlayers}`}</b>
          <span>{t("joueurs à table", "players at the table")}</span>
        </div>
        {seats.map((p, i) => {
          const a = -Math.PI / 2 + (i * 2 * Math.PI) / seats.length;
          const style = { left: `${50 + 41 * Math.cos(a)}%`, top: `${50 + 43 * Math.sin(a)}%` };
          if (!p)
            return (
              <div key={`free${i}`} className="lobby-seat free" style={style}>
                <span className="lobby-head" aria-hidden="true">?</span>
                <span className="lobby-name">{t("Place libre", "Free seat")}</span>
              </div>
            );
          const me = p.id === meId;
          return (
            <div key={p.id} className={`lobby-seat ${me ? "me" : ""}`} style={style}>
              <span className="lobby-head">{p.look ? <AvatarView avatar={p.look} size="100%" crop="tete" /> : <span aria-hidden="true">{p.bot ? "🤖" : p.name[0]}</span>}</span>
              <span className="lobby-name">{me ? t("Toi", "You") : p.name.split(" ")[0]}</span>
            </div>
          );
        })}
        {hidden > 0 && <div className="lobby-more">+{hidden}</div>}
      </div>

      <div className="card center lobby-status">
        <b>{title}</b>
        <div className="small muted pulse">{sub}</div>
      </div>
      {extra}
      {game && speed && <TempoBadge slug={game} speed={speed} />}
      {meId ? (
        <button className="btn ghost small" style={{ alignSelf: "center" }} disabled={busy} onClick={() => run(onLeave)}>{t("Quitter la table", "Leave the table")}</button>
      ) : canJoin && !full ? (
        <button className="btn" style={{ alignSelf: "center" }} disabled={busy} onClick={() => run(onJoin)}>{t("Rejoindre cette table", "Join this table")}</button>
      ) : null}
      {err && <div className="error">{err}</div>}
    </div>
  );
}
