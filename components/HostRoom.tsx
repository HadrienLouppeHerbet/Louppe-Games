"use client";
/**
 * Salles d'élèves (voir lib/hosted.ts) :
 *  - HostCreate : sur la liste des salles d'un jeu, un élève crée sa propre salle ;
 *  - HostBar : dans la partie, l'élève hôte la lance, la remet en attente, retire un joueur ou la ferme.
 */
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { api, saveCreds, type Session } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { TEMPO, tempoDef, type Speed } from "@/lib/timer";
import { TempoPick } from "@/components/Tempo";
import { InviteQr } from "@/components/Qr";

/** Mêmes valeurs que lib/hosted.ts (le client ne charge pas le module serveur) : 10 salles et 24 h aux échecs. */
const maxHosted = (slug: string) => slug === "chess" ? 10 : 5;
const idleH = (slug: string) => slug === "chess" ? 24 : 2;

const sameName = (a?: string | null, b?: string | null) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** L'élève connecté est-il l'hôte de cette salle ? */
export const amHost = (room: object, session: Session | null) => sameName((room as { host?: string | null }).host, session?.student?.name);

export type HostedSummary = { id: string; name: string; host?: string | null };

export function HostCreate({ slug, session, min, max, def, teams: teamsOpt, extra, onCreated, inline }: {
  slug: string; session: Session | null; min: number; max: number; def: number;
  /** jeu en équipes (Rural Empire : les communes) : choix du nombre d'équipes, jamais plus que de joueurs */
  teams?: { min: number; max: number; def: number };
  /** réglages propres au jeu (Imposteur : imposteurs, catégories), selon le nombre de joueurs choisi */
  extra?: (players: number) => { node: ReactNode; body: Record<string, unknown> };
  /** salle créée : la rejoindre (chaque jeu a sa façon de rejoindre) */
  onCreated: (room: HostedSummary) => Promise<void> | void;
  /** onglet « Créer » de la liste des salles : le formulaire est affiché tout de suite */
  inline?: boolean;
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [players, setPlayers] = useState(def);
  const [teams, setTeams] = useState(teamsOpt?.def ?? 0);
  const teamsMax = teamsOpt ? Math.max(teamsOpt.min, Math.min(teamsOpt.max, players)) : 0;
  const teamCount = Math.min(teams, teamsMax);
  const [speed, setSpeed] = useState<Speed>(tempoDef(slug));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!session?.student) return null;
  const more = extra?.(players);
  const timed = !!TEMPO[slug];

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ rooms: HostedSummary[] }>(`/api/${slug}/rooms`, { body: { ...more?.body, maxPlayers: players, asPlayer: true, ...(timed ? { speed } : {}), ...(teamsOpt ? { teams: teamCount } : {}) } });
      await onCreated(res.rooms[0]);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  if (inline)
    return (
      <form className="stack rl-create" onSubmit={create}>
        <div className="rl-label">{t("Nombre de joueurs", "Number of players")}{max - min > 7 && <> : <b>{players}</b></>}</div>
        {max - min <= 7 ? (
          <div className="rl-chips" role="radiogroup" aria-label={t("Nombre de joueurs", "Number of players")}>
            {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
              <button key={n} type="button" role="radio" aria-checked={players === n} className={players === n ? "active" : ""} onClick={() => setPlayers(n)}>{n}</button>
            ))}
          </div>
        ) : (
          <input type="range" min={min} max={max} value={players} onChange={(e) => setPlayers(Number(e.target.value))} aria-label={t("Nombre de joueurs", "Number of players")} />
        )}
        {teamsOpt && (
          <>
            <div className="rl-label">{t("Nombre de communes", "Number of towns")} : <b>{teamCount}</b></div>
            <input type="range" min={teamsOpt.min} max={teamsMax} value={teamCount} onChange={(e) => setTeams(Number(e.target.value))} aria-label={t("Nombre de communes", "Number of towns")} />
          </>
        )}
        {more?.node}
        {timed && <TempoPick slug={slug} value={speed} onChange={setSpeed} />}
        {err && <div className="error">{err}</div>}
        <button className="btn" disabled={busy}>{busy ? "…" : t("Créer ma salle", "Create my room")}</button>
      </form>
    );

  return (
    <div className="card stack">
      <div className="row between">
        <h2 style={{ margin: 0 }}>🏠 {t("Créer ma salle", "Create my room")}</h2>
        {!open && <button className="btn small" onClick={() => setOpen(true)}>➕ {t("Nouvelle salle", "New room")}</button>}
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        {t(
          `Tu deviens l'hôte : c'est toi qui lances la partie. ${maxHosted(slug)} salles d'élèves au plus dans ce jeu (sans compter celles avec des joueurs virtuels), une par élève ; elle est fermée après ${idleH(slug)} h sans activité.`,
          `You become the host: you start the game. At most ${maxHosted(slug)} student rooms in this game (rooms with virtual players don't count), one per student; it closes after ${idleH(slug)} h without activity.`,
        )}
      </p>
      {open && (
        <form className="stack" onSubmit={create}>
          <label className="small">
            {t("Joueurs", "Players")} : <b>{players}</b>
            <input type="range" min={min} max={max} value={players} onChange={(e) => setPlayers(Number(e.target.value))} style={{ width: "100%" }} />
          </label>
          {timed && <TempoPick slug={slug} value={speed} onChange={setSpeed} />}
          {err && <div className="error">{err}</div>}
          <div className="row">
            <button className="btn" disabled={busy}>{busy ? "…" : t("Créer et rejoindre", "Create and join")}</button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => setOpen(false)}>{t("Annuler", "Cancel")}</button>
          </div>
        </form>
      )}
    </div>
  );
}

export type HostButton = { action: string; label: string; show?: boolean; danger?: boolean; body?: Record<string, unknown> };

/** Barre de l'élève hôte, dans la partie. `act` : l'action du joueur (elle envoie ses identifiants). */
export function HostBar({ slug, room, session, act, buttons = [], minPlayers = 1 }: {
  slug: string;
  room: { id: string; host?: string | null; phase: string; players: { id: string; name: string; bot?: boolean }[] };
  session: Session | null;
  act: (b: Record<string, unknown>) => Promise<void>;
  /** boutons propres au jeu (phase suivante…) */
  buttons?: HostButton[];
  minPlayers?: number;
}) {
  const { t } = useLang();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [kick, setKick] = useState("");
  if (!amHost(room, session)) return null;

  const waiting = room.phase === "lobby" || room.phase === "end";
  async function run(b: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await act(b);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function close() {
    setBusy(true);
    try {
      await api(`/api/${slug}/rooms/${room.id}`, { method: "DELETE" });
      saveCreds(slug, room.id, null);
      router.push(`/${slug}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  const others = room.players.filter((p) => !p.bot && !sameName(p.name, session?.student?.name));

  return (
    <div className="card stack host-bar" style={{ padding: 12 }}>
      <div className="row between">
        <b>🏠 {t("Tu es l'hôte de cette salle", "You host this room")}</b>
        <span className="small muted">{t(`Fermée après ${idleH(slug)} h sans activité`, `Closes after ${idleH(slug)} h without activity`)}</span>
      </div>
      <div className="row">
        {waiting && (
          <button className="btn small" disabled={busy || room.players.length < minPlayers} onClick={() => run({ action: "start" })}>
            ▶ {room.phase === "end" ? t("Rejouer", "Play again") : t("Lancer la partie", "Start the game")}
          </button>
        )}
        {room.phase === "lobby" && (
          <InviteQr slug={slug} id={room.id}><b>{room.players.length} {t(`joueur${room.players.length > 1 ? "s" : ""} dans la salle`, `player${room.players.length > 1 ? "s" : ""} in the room`)}</b></InviteQr>
        )}
        {buttons.filter((b) => b.show !== false).map((b) => (
          <button key={b.action} className={`btn small ${b.danger ? "danger" : "secondary"}`} disabled={busy} onClick={() => run({ ...b.body, action: b.action })}>{b.label}</button>
        ))}
        {!waiting && <button className="btn ghost small" disabled={busy} onClick={() => run({ action: "lobby" })}>↩ {t("Retour au salon", "Back to lobby")}</button>}
        {others.length > 0 && (
          <span className="row" style={{ gap: 4 }}>
            <select value={kick} onChange={(e) => setKick(e.target.value)} style={{ maxWidth: 160 }}>
              <option value="">{t("Retirer un joueur…", "Remove a player…")}</option>
              {others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            {kick && <button className="btn ghost small" disabled={busy} onClick={() => run({ action: "kick", target: kick }).then(() => setKick(""))}>{t("Retirer", "Remove")}</button>}
          </span>
        )}
        {closing ? (
          <>
            <button className="btn danger small" disabled={busy} onClick={close}>{t("Confirmer la fermeture", "Confirm closing")}</button>
            <button className="btn ghost small" disabled={busy} onClick={() => setClosing(false)}>{t("Annuler", "Cancel")}</button>
          </>
        ) : (
          <button className="btn ghost small" disabled={busy} onClick={() => setClosing(true)}>🗑 {t("Fermer la salle", "Close the room")}</button>
        )}
      </div>
      {waiting && room.players.length < minPlayers && <p className="small muted" style={{ margin: 0 }}>{t(`Il faut au moins ${minPlayers} joueurs.`, `At least ${minPlayers} players are needed.`)}</p>}
      {err && <div className="error">{err}</div>}
    </div>
  );
}
