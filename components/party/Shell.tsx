"use client";
/** Cadre commun des jeux d'ambiance : page de la salle, écran de partie plein écran, chrono, classement, écran de classe. */
import Link from "next/link";
import Alarm from "@/components/Alarm";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import AvatarView from "@/components/AvatarView";
import { Lobby, Modal, RulesButton, useGameRoom } from "@/components/common";
import Confetti from "@/components/Confetti";
import { amHost, HostBar, type HostButton } from "@/components/HostRoom";
import RoomChat from "@/components/RoomChat";
import { ScreenQr } from "@/components/Qr";
import { SoundButton } from "@/components/Sound";
import StudentBar from "@/components/StudentBar";
import type { AvatarConfig } from "@/lib/avatar/avatar";
import { api, POLL, usePoll, useSession } from "@/lib/client";
import { withoutSurname } from "@/lib/firstName";
import { PLAYED_GAMES } from "@/lib/games";
import { useLang } from "@/lib/i18n";
import type { Speed } from "@/lib/timer";

export type PP = { id: string; name: string; look: AvatarConfig | null; score: number };
export type PartyV = { id: string; name: string; phase: string; players: PP[]; maxPlayers: number; autoStart: boolean; speed: Speed; endsAt: number | null; serverNow: number; me: { id: string } | null };
export type Act = (b: Record<string, unknown>) => Promise<void>;
export const short = withoutSurname;
export const nameOf = (r: PartyV, id: string | null) => short(r.players.find((p) => p.id === id)?.name ?? "?");

/** Secondes restantes, à l'heure du serveur. */
export function useLeft(endsAt: number | null, serverNow: number) {
  const offset = useMemo(() => serverNow - Date.now(), [serverNow]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(i);
  }, []);
  return endsAt === null ? null : Math.max(0, Math.ceil((endsAt - now - offset) / 1000));
}
export function Clock({ room }: { room: Pick<PartyV, "endsAt" | "serverNow"> }) {
  const s = useLeft(room.endsAt, room.serverNow);
  return s === null ? null : <span className={`pt-clock ${s <= 10 ? "low" : ""}`} role="timer">⏱ {s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : s}</span>;
}
/** Lance une action, garde le message d'erreur à afficher. */
export function useRun(act: Act) {
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const run = async (b: Record<string, unknown>) => {
    setErr(null); setBusy(true);
    try { await act(b); return true; } catch (e) { setErr((e as Error).message); return false; } finally { setBusy(false); }
  };
  return { run, busy, err, node: err && <button type="button" className="pt-err" onClick={() => setErr(null)}>{err}</button> };
}
export function Head({ p, size = 34 }: { p: Pick<PP, "name" | "look">; size?: number }) {
  return <span className="pt-head" style={{ width: size, height: size }}>{p.look ? <AvatarView avatar={p.look} size="100%" crop="tete" /> : <span aria-hidden="true">{p.name[0]}</span>}</span>;
}
export function Scores({ room, note }: { room: PartyV; note?: (id: string) => ReactNode }) {
  const list = [...room.players].sort((a, b) => b.score - a.score);
  return <ol className="pt-scores">{list.map((p) => <li key={p.id} className={p.id === room.me?.id ? "me" : ""}><i>{1 + list.filter((o) => o.score > p.score).length}</i><Head p={p} size={30} /><span>{short(p.name)}</span>{note?.(p.id)}<b>{p.score}</b></li>)}</ol>;
}
/** Podium de fin. */
export function EndBoard({ room, winners, children, confetti = true }: { room: PartyV; winners: string[]; children?: ReactNode; confetti?: boolean }) {
  const { t } = useLang();
  const won = room.players.filter((p) => winners.includes(p.id));
  return (
    <div className="pt-end">
      {confetti && !!won.length && <Confetti />}
      <div className="pt-card pt-win">
        <div className="pt-crown">{won.slice(0, 4).map((p) => <Head key={p.id} p={p} size={72} />)}</div>
        <h2>{won.length ? `🏆 ${won.map((p) => short(p.name)).join(", ")}` : t("Partie terminée", "Game over")}</h2>
      </div>
      {children}
      <div className="pt-card"><Scores room={room} /></div>
    </div>
  );
}

/** Page d'une salle : salon commun, puis `play` en plein écran. */
export function PartyRoom<V extends PartyV>({ slug, min, rules, quick, buttons, play, lobby, quiet, info }: {
  slug: string; min: number; rules: ReactNode; quick: (r: V) => boolean;
  /** boutons de l'hôte pendant la partie */
  buttons: (r: V) => HostButton[]; play: (r: V, act: Act, host: boolean) => ReactNode;
  lobby?: (r: V, act: Act) => ReactNode;
  /** moments sans tchat (on pourrait y donner la réponse) */
  quiet: (r: V) => boolean; info: (r: V) => ReactNode;
}) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const { t, lang } = useLang();
  const { room, error, act, join, forget } = useGameRoom<V>(slug, id, quick);
  const [host, setHost] = useState(false), [help, setHelp] = useState(false);
  const notFound = (error as { status?: number } | null)?.status === 404;
  const game = PLAYED_GAMES.find((g) => g.slug === slug)!;
  const leave = async () => { await act({ action: "leave" }); forget(); router.push(`/${slug}`); };

  if (room?.me && room.phase !== "lobby") {
    const boss = amHost(room, session);
    return (
      <div className={`pt-app pt-${slug}`}>
        <header className="pt-top">
          <Link className="pt-back" href={`/${slug}`} aria-label={t("Retour", "Back")}>‹</Link>
          <h1>{lang === "fr" ? game.name : game.en.name}<small>{info(room)}</small></h1>
          <Clock room={room} />
          <SoundButton className="pt-ico" />
          <button className="pt-ico" onClick={() => setHelp(true)} aria-label={t("Règles", "Rules")}>?</button>
          <button className="pt-ico" onClick={() => setHost(true)} aria-label={boss ? t("Gérer la salle", "Manage the room") : t("Quitter", "Leave")}>{boss ? "⚙" : "🚪"}</button>
        </header>
        <main className="pt-body">
          {error && !notFound && <div className="pt-err">{t("Problème de connexion", "Connection problem")}</div>}
          {notFound ? <div className="pt-card center"><p>{t("Cette salle est fermée.", "This room is closed.")}</p><Link className="pt-btn" href={`/${slug}`}>{t("Retour", "Back")}</Link></div> : play(room, act, boss)}
          {room.phase === "end" && boss && <button className="pt-btn" onClick={() => act({ action: "start" }).catch(() => setHost(true))}>🔁 {t("Rejouer", "Play again")}</button>}
        </main>
        {!quiet(room) && <RoomChat game={slug} room={room} act={act} />}
        {help && <Modal title={`📜 ${t("Règles du jeu", "Game rules")}`} onClose={() => setHelp(false)}><div className="rules">{rules}</div></Modal>}
        {host && (
          <Modal title={boss ? t("Ma salle", "My room") : t("Quitter la partie ?", "Leave the game?")} onClose={() => setHost(false)}>
            {boss && <HostBar slug={slug} room={room} session={session} act={act} minPlayers={min} buttons={room.phase === "end" ? [] : buttons(room)} />}
            {!boss && <p>{t("Tu ne pourras pas revenir dans cette partie.", "You won't be able to come back to this game.")}</p>}
            {!boss && <button className="btn danger" onClick={() => leave().catch(() => {})}>{t("Quitter", "Leave")}</button>}
          </Modal>
        )}
      </div>
    );
  }
  return (
    <>
      <StudentBar session={session} back={{ href: `/${slug}`, label: t("← Salles", "← Rooms") }} />
      <main className="container stack" style={{ maxWidth: 1100 }}>
        {notFound && <div className="card center"><h2>{t("Cette salle n'existe plus.", "This room doesn't exist anymore.")}</h2><Link className="btn" href={`/${slug}`}>{t("Retour", "Back")}</Link></div>}
        {error && !notFound && <div className="error">{t("Problème de connexion", "Connection problem")} : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}
        {room && !notFound && (
          <>
            <div className="row between"><h1 style={{ margin: 0, fontSize: "clamp(2rem, 6vw, 3rem)" }}>{room.name}</h1><RulesButton>{rules}</RulesButton></div>
            <HostBar slug={slug} room={room} session={session} act={act} minPlayers={min} />
            {room.phase === "lobby" && lobby?.(room, act)}
            {room.phase === "lobby" ? (
              <Lobby speed={room.speed} players={room.players} maxPlayers={room.maxPlayers} autoStart={room.autoStart} host={(room as { host?: string | null }).host} meId={room.me?.id ?? null}
                canJoin={!!session?.student} game={slug} onJoin={join} onLeave={leave} extra={<div className="small muted center">{info(room)}</div>} />
            ) : (
              <div className="card center stack"><h2 style={{ margin: 0 }}>{t("Cette partie a déjà commencé.", "This game has already started.")}</h2><Link className="btn" href={`/${slug}`}>{t("Retour aux salles", "Back to rooms")}</Link></div>
            )}
            <RoomChat game={slug} room={room} act={act} />
          </>
        )}
      </main>
    </>
  );
}

/** Écran de classe : vue publique (aucun secret), à projeter. `tools` : boutons du formateur. */
export function PartyScreen<V extends PartyV>({ slug, tools, children }: { slug: string; tools?: (r: V, act: Act) => ReactNode; children: (r: V) => ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const { session } = useSession();
  const { data: room, error, refresh } = usePoll(() => api<{ room: V }>(`/api/${slug}/rooms/${id}`).then((d) => d.room), POLL.bot);
  const [full, setFull] = useState(false);
  const act: Act = async (b) => { await api(`/api/${slug}/rooms/${id}/action`, { body: b }); await refresh(); };
  const { run, node } = useRun(act);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  useEffect(() => { if (session && !session.staff) window.location.href = "/?formateur=1"; }, [session]);
  if (!session?.staff) return null;
  if (error) return <div className="screen"><div className="error">{error.message}</div></div>;
  if (!room) return <div className="screen"><p className="muted pulse center">Chargement…</p></div>;
  const game = PLAYED_GAMES.find((g) => g.slug === slug)!;
  return (
    <div className={`screen pt-screen pt-${slug}`}>
      <header className="screen-head">
        <h1>{game.name} · {short(room.name)}</h1>
        <div className="row">
          <Clock room={room} />
          {tools?.(room, async (b) => { await run(b); })}
          <Alarm slug={slug} id={id} />
          <button className="btn secondary small" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}>{full ? "↙ Quitter le plein écran" : "⛶ Plein écran"}</button>
        </div>
      </header>
      {node}
      {room.phase === "lobby" ? (
        <section className="screen-banner">
          <div className="screen-big">📱 Rejoignez la salle « {short(room.name)} » sur votre appareil</div>
          <ScreenQr slug={slug} id={room.id} />
          <div className="screen-sub">{room.players.length} / {room.maxPlayers} joueurs{room.players.length ? " · " + room.players.map((p) => short(p.name)).join(", ") : ""}</div>
        </section>
      ) : children(room)}
    </div>
  );
}
/** Lien vers l'écran de classe, dans l'espace formateur. */
export const ScreenLink = ({ slug, id }: { slug: string; id: string }) => (
  <div className="card row between"><span className="small">Pour projeter la partie au tableau :</span><Link className="btn" href={`/admin/${slug}/${id}/ecran`} target="_blank">📺 Écran de classe</Link></div>
);
