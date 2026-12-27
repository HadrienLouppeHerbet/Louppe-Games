"use client";
/**
 * Dog Shepherd à plusieurs (2 à 4, en direct) : créer une salle (Coop ou Duel, nombre de joueurs) ou en rejoindre une (liste),
 * salle d'attente (chien, équipe ; l'hôte choisit la carte et la difficulté, puis lance), partie (LivePlay).
 * Connexion au serveur en direct : lib/dogshepherd/live/useLive.ts.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { GameBar } from "@/components/common";
import DogRules from "@/components/dogshepherd/Rules";
import StudentBar from "@/components/StudentBar";
import { InviteQr, useInvited } from "@/components/Qr";
import LivePlay from "@/components/dogshepherd/LivePlay";
import { landscape } from "@/components/dogshepherd/landscape";
import { TEAM_COLORS } from "@/components/dogshepherd/render";
import { HandChoice } from "@/components/dogshepherd/hand";
import { useAdminAway, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { DUEL_MAPS, MAPS } from "@/lib/dogshepherd/maps";
import { MAX_PLAYERS, MIN_PLAYERS, type LiveKind, type LiveRoom } from "@/lib/dogshepherd/live/protocol";
import { useLive } from "@/lib/dogshepherd/live/useLive";
import { DOGS, DUEL, MODE_INFO, MODES, sheepCount } from "@/lib/dogshepherd/sim";

export default function DogShepherdMulti() {
  const { session } = useSession();
  useAdminAway(session, "/admin/dog-shepherd");
  const { t } = useLang();
  const live = useLive();
  const { room, start, you } = live;
  useInvited(live.status === "open", (id) => live.send({ t: "join", room: id }));

  // une partie démarre : plein écran en paysage sur téléphone (le geste vient du clic « Lancer » de l'hôte ;
  // pour les autres joueurs, le navigateur peut refuser : ils tournent leur téléphone eux-mêmes)
  const playing = !!(room && start && room.status !== "lobby");
  useEffect(() => {
    if (!playing) landscape(false);
  }, [playing]);

  if (playing && you)
    return (
      <main className="ds-page ds-playing">
        <LivePlay live={live} start={start!} room={room!} you={you.id} onQuit={() => live.send({ t: "leave" })} />
      </main>
    );

  return (
    <>
      <StudentBar session={session} />
      <main className="container ds-page">
        <GameBar slug="dog-shepherd" session={session} rules={<DogRules />} title={t("Multijoueur", "Multiplayer")} back={{ href: "/dog-shepherd", label: "Dog Shepherd" }} />
        {live.error && (
          <div className="error" onClick={live.clearError} role="alert">
            {live.error}
          </div>
        )}
        {live.status === "refused" ? (
          <div className="card center stack">
            <p>{t("Connecte-toi pour jouer à plusieurs.", "Log in to play with others.")}</p>
            <Link href="/" className="btn">{t("Se connecter", "Log in")}</Link>
          </div>
        ) : live.status !== "open" ? (
          <div className="notice center pulse">{live.status === "connecting" ? t("Connexion…", "Connecting…") : t("Connexion perdue, on réessaie…", "Connection lost, retrying…")}</div>
        ) : room ? (
          <Lobby live={live} room={room} you={you!.id} />
        ) : (
          <Home live={live} />
        )}
      </main>
    </>
  );
}

/* ---------------------------------- accueil ---------------------------------- */

function Home({ live }: { live: ReturnType<typeof useLive> }) {
  const { t } = useLang();
  const [name, setName] = useState("");
  const [size, setSize] = useState(2);
  const open = live.rooms.filter((r) => r.status === "lobby" && r.players < r.size);
  const create = (kind: LiveKind) => live.send({ t: "create", kind, size, name });
  return (
    <>
      <section className="card stack">
        <h2 className="ds-step">{t("Créer une salle", "Create a room")}</h2>
        <SizePicker size={size} onPick={setSize} />
        <div className="ds-choices ds-players">
          <button className="ds-choice ds-mode" onClick={() => create("coop")}>
            <span className="ds-bigicon">🤝</span>
            <b className="ds-dogname">{t("Coop", "Co-op")}</b>
            <span className="small muted">{t("Rentrez les brebis ensemble, le plus vite possible.", "Bring the sheep in together, as fast as you can.")}</span>
          </button>
          <button className="ds-choice ds-mode" onClick={() => create("duel")}>
            <span className="ds-bigicon">⚔️</span>
            <b className="ds-dogname">{t("Duel", "Duel")}</b>
            <span className="small muted">
              {t(
                `Chaque équipe a son enclos : la première à ${Math.floor(DUEL.sheep / 2) + 1} brebis sur ${DUEL.sheep} gagne.`,
                `Each team has its own pen: the first to ${Math.floor(DUEL.sheep / 2) + 1} of ${DUEL.sheep} sheep wins.`,
              )}
            </span>
          </button>
        </div>
        <label className="small muted">
          {t("Nom de la salle (facultatif)", "Room name (optional)")}
          <input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder={t("ex. Les bergers du fond", "e.g. Back-row shepherds")} />
        </label>
      </section>

      <section className="card stack">
        <h2 className="ds-step">{t("Rejoindre une salle", "Join a room")}</h2>
        {open.length ? (
          <ul className="ds-roomlist">
            {open.map((r) => (
              <li key={r.id}>
                <span>
                  <b>{r.name}</b> <span className="badge">{r.kind === "duel" ? t("Duel", "Duel") : t("Coop", "Co-op")}</span>
                  <span className="small muted"> · 👥 {r.players}/{r.size} · {r.host}</span>
                </span>
                <button className="btn small" onClick={() => live.send({ t: "join", room: r.id })}>{t("Rejoindre", "Join")}</button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted" style={{ margin: 0 }}>{t("Aucune salle à rejoindre pour l'instant : crée la tienne, elle apparaîtra ici pour les autres.", "No room to join yet: create yours, it will show up here for the others.")}</p>
        )}
      </section>
    </>
  );
}

/** Nombre de joueurs de la salle (2 à 4) ; `min` : pas moins que les joueurs déjà là. */
function SizePicker({ size, min = MIN_PLAYERS, onPick }: { size: number; min?: number; onPick: (n: number) => void }) {
  const { t } = useLang();
  return (
    <div className="row ds-size">
      <span className="small muted">{t("Nombre de joueurs", "Number of players")}</span>
      {Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i).map((n) => (
        <button key={n} className={`btn small ${size === n ? "" : "ghost"}`} aria-pressed={size === n} disabled={n < min} onClick={() => onPick(n)}>
          {n}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------ salle d'attente ------------------------------ */

function Lobby({ live, room, you }: { live: ReturnType<typeof useLive>; room: LiveRoom; you: string }) {
  const { t, lang } = useLang();
  const me = room.players.find((p) => p.id === you);
  const host = !!me?.host;
  const duel = room.kind === "duel";
  const maps = duel ? DUEL_MAPS : MAPS;
  const teams = [0, 1].map((tm) => room.players.filter((p) => p.team === tm).length);
  const why =
    room.players.length < room.size
      ? t(`En attente des joueurs (${room.players.length}/${room.size}).`, `Waiting for players (${room.players.length}/${room.size}).`)
      : room.players.some((p) => !p.online)
        ? t("Un joueur n'est plus connecté.", "A player is offline.")
        : duel && teams.some((n) => n === 0)
          ? t("Il faut au moins un joueur dans chaque équipe.", "Each team needs at least one player.")
          : null;
  const sheep = duel ? sheepCount("duel", room.size) : sheepCount(room.level, room.size);

  return (
    <>
      <section className="card stack">
        <div className="row between">
          <h2 className="ds-step" style={{ margin: 0 }}>
            {room.name} <span className="badge">{duel ? t("Duel", "Duel") : t("Coop", "Co-op")}</span>
          </h2>
          <span className="ds-code" title={t("Joueurs dans la salle", "Players in the room")}>
            👥 <b>{room.players.length}/{room.size}</b>
          </span>
        </div>
        {room.players.length < room.size && <div style={{ marginBottom: 12 }}><InviteQr slug="dog-shepherd" id={room.id} /></div>}
        <ul className="ds-roomlist">
          {room.players.map((p) => (
            <li key={p.id} style={duel ? { borderLeft: `4px solid ${TEAM_COLORS[p.team]}` } : undefined}>
              <span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/dog-shepherd/sprites/${p.dog}/est_arret.webp`} alt="" className="ds-dog-mini" />
                <b>{p.name}</b>
                {p.host && <span className="badge">{t("hôte", "host")}</span>}
                {!p.online && <span className="small muted"> · 🔌 {t("déconnecté", "offline")}</span>}
                <span className="small muted"> · {DOGS.find((d) => d.id === p.dog)?.name}</span>
              </span>
              {duel && <span className="small" style={{ color: TEAM_COLORS[p.team] }}>{p.team === 0 ? t("Rouges", "Red") : t("Bleus", "Blue")}</span>}
            </li>
          ))}
        </ul>
        <p className="small muted" style={{ margin: 0 }}>
          {sheep} {t("brebis", "sheep")}
          {!duel && room.size > 1 && t(" (+ 50 % par chien en plus)", " (+50% per extra dog)")}
          {duel && room.size === 3 && t(" · 2 contre 1", " · 2 against 1")}
        </p>
        {host && <SizePicker size={room.size} min={room.players.length} onPick={(n) => live.send({ t: "setup", size: n })} />}
      </section>

      <section className="card stack">
        <h2 className="ds-step">{t("Ton chien", "Your dog")}</h2>
        <div className="ds-choices ds-modes4">
          {DOGS.map((d) => (
            <button key={d.id} className={`ds-choice ${me?.dog === d.id ? "active" : ""}`} aria-pressed={me?.dog === d.id} onClick={() => live.send({ t: "me", dog: d.id })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/dog-shepherd/sprites/${d.id}/est_arret.webp`} alt="" className="ds-dog" />
              <b className="ds-dogname">{d.name}</b>
            </button>
          ))}
        </div>
        {duel && (
          <>
            <h2 className="ds-step">{t("Ton équipe", "Your team")}</h2>
            <div className="ds-choices ds-players">
              {[0, 1].map((tm) => (
                <button key={tm} className={`ds-choice ${me?.team === tm ? "active" : ""}`} aria-pressed={me?.team === tm} onClick={() => live.send({ t: "me", team: tm })} style={{ borderColor: TEAM_COLORS[tm] }}>
                  <b className="ds-dogname" style={{ color: TEAM_COLORS[tm] }}>{tm === 0 ? t("Rouges", "Red") : t("Bleus", "Blue")}</b>
                  <span className="small muted">{teams[tm]} {t("joueur(s)", "player(s)")}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="card stack">
        <h2 className="ds-step">{t("La partie", "The game")} {!host && <span className="small muted">· {t("choisie par l'hôte", "chosen by the host")}</span>}</h2>
        {!duel && (
          <div className="ds-choices">
            {MODES.map((m) => (
              <button key={m} className={`ds-choice ds-mode ${room.level === m ? "active" : ""}`} aria-pressed={room.level === m} disabled={!host} onClick={() => live.send({ t: "setup", level: m })}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/dog-shepherd/modes/${m}.webp`} alt="" className="ds-modeimg" />
                <b className="ds-dogname">{MODE_INFO[m][lang]}</b>
              </button>
            ))}
          </div>
        )}
        <div className="ds-maps">
          {maps.map((m) => (
            <button key={m.id} className={`ds-map ${room.map === m.id ? "active" : ""}`} aria-pressed={room.map === m.id} disabled={!host} onClick={() => live.send({ t: "setup", map: m.id })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/dog-shepherd/cartes/${m.image ?? m.id}/terrain.webp`} alt="" loading="lazy" />
              <span>{m.name[lang]}</span>
            </button>
          ))}
        </div>
        <HandChoice />
        <div className="ds-nav">
          <button className="btn ghost" onClick={() => live.send({ t: "leave" })}>← {t("Quitter la salle", "Leave the room")}</button>
          {host ? (
            <button
              className="btn"
              disabled={!!why}
              title={why ?? undefined}
              onClick={() => {
                landscape(true);
                live.send({ t: "start" });
              }}
            >
              ▶ {t("Lancer la partie", "Start the game")}
            </button>
          ) : (
            <span className="small muted pulse">{t("En attente de l'hôte…", "Waiting for the host…")}</span>
          )}
        </div>
        {host && why && <p className="small muted center" style={{ margin: 0 }}>{why}</p>}
      </section>
    </>
  );
}
