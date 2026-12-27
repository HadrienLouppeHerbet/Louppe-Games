"use client";
/** Grand Prix de la ferme à plusieurs : créer ou rejoindre une salle, choisir son engin, courir (serveur en direct : lib/kart/live). */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { GameBar } from "@/components/common";
import StudentBar from "@/components/StudentBar";
import { InviteQr, useInvited } from "@/components/Qr";
import { CarPick, CircuitPick, EMOJI, LevelPick } from "@/components/kart/Picks";
import KartRules from "@/components/kart/Rules";
import { landscape } from "@/components/dogshepherd/landscape";
import { useSession } from "@/lib/client";
import { errorEn } from "@/lib/errors-en";
import { useLang } from "@/lib/i18n";
import { MAX_KARTS, MIN_PLAYERS, type KartRoom } from "@/lib/kart/live/protocol";
import { useKartLive, type KartLive } from "@/lib/kart/live/useKartLive";
import { TRACKS } from "@/lib/kart/track";

const Race = dynamic(() => import("@/components/kart/Race"), { ssr: false, loading: () => <div className="kt-game kt-load">🏁</div> });

export default function KartMulti() {
  const { session } = useSession(), { t } = useLang(), live = useKartLive(), { room, start, you } = live;
  const playing = !!(room && start && you && room.status !== "lobby");
  useEffect(() => { if (!playing) landscape(false); }, [playing]);
  useInvited(live.status === "open", (id) => live.send({ t: "join", room: id }));
  if (playing) return <Race key={start.seed} live={live} circuit={TRACKS.find((x) => x.id === start.circuit)!} car="geometrie" level="normal" onQuit={() => live.send({ t: "leave" })} />;
  return (
    <><StudentBar session={session} />
    <main className="container kt-menu">
      <GameBar slug="kart" session={session} rules={<KartRules />} title={t("À plusieurs", "With friends")} back={{ href: "/kart", label: t("Grand Prix de la ferme", "Farm Grand Prix") }} />
      {live.error && live.status !== "refused" && <div className="error" role="alert" onClick={live.clearError}>{t(live.error, errorEn(live.error) ?? live.error)}</div>}
      {live.status === "refused" ? <div className="card center stack"><p>{t("Connecte-toi pour courir à plusieurs.", "Log in to race with others.")}</p><Link href="/" className="btn">{t("Se connecter", "Log in")}</Link></div>
        : live.status !== "open" ? <div className="notice center pulse">{live.status === "connecting" ? t("Connexion…", "Connecting…") : t("Connexion perdue, on réessaie…", "Connection lost, retrying…")}</div>
        : room ? <Lobby live={live} room={room} /> : <Home live={live} />}
    </main></>
  );
}

function Home({ live }: { live: KartLive }) {
  const { t, lang } = useLang(), [name, setName] = useState("");
  const open = live.rooms.filter((r) => r.status === "lobby" && r.players < MAX_KARTS), busy = live.rooms.filter((r) => r.status !== "lobby").length;
  return <>
    <section className="card stack kt-room"><h2>{t("Rejoindre une course", "Join a race")}</h2>
      {open.length ? <ul className="kt-rooms">{open.map((r) => <li key={r.id}><span><b>{r.name}</b><br /><small className="muted">{TRACKS.find((x) => x.id === r.circuit)!.name[lang === "en" ? 1 : 0]} · 👥 {r.players}/{MAX_KARTS} · {r.host}</small></span><button className="btn small" onClick={() => live.send({ t: "join", room: r.id })}>{t("Rejoindre", "Join")}</button></li>)}</ul>
        : <p className="small muted" style={{ margin: 0 }}>{t("Aucune course à rejoindre : crée la tienne, les autres la verront ici.", "No race to join: create yours, the others will see it here.")}</p>}
      {busy > 0 && <p className="small muted" style={{ margin: 0 }}>🏁 {t(`${busy} course${busy > 1 ? "s" : ""} en cours`, `${busy} race${busy > 1 ? "s" : ""} running`)}</p>}
    </section>
    <section className="card stack kt-room"><h2>{t("Créer une course", "Create a race")}</h2>
      <label className="small muted">{t("Nom (facultatif)", "Name (optional)")}<input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder={t("ex. Les fous du volant", "e.g. Wacky racers")} /></label>
      <button className="btn" onClick={() => live.send({ t: "create", name })}>➕ {t("Créer", "Create")}</button>
    </section>
  </>;
}

function Lobby({ live, room }: { live: KartLive; room: KartRoom }) {
  const { t } = useLang(), me = room.players.find((p) => p.id === live.you!.id), host = !!me?.host, here = room.players.filter((p) => p.online).length, few = here < MIN_PLAYERS;
  return <>
    <section className="card stack kt-room"><h2>{room.name} <small>👥 {room.players.length}/{MAX_KARTS}</small></h2>
      {room.players.length < MAX_KARTS && <div style={{ marginBottom: 12 }}><InviteQr slug="kart" id={room.id} /></div>}
      <ul className="kt-rooms">{room.players.map((p) => <li key={p.id}><span>{EMOJI[p.car]} <b>{p.name}</b>{p.host && <> <span className="badge">{t("hôte", "host")}</span></>}</span>{!p.online && <small className="muted">🔌 {t("déconnecté", "offline")}</small>}</li>)}</ul>
    </section>
    <h3>{t("Ton engin", "Your vehicle")}</h3>
    <CarPick value={me?.car ?? "geometrie"} onPick={(car) => live.send({ t: "me", car })} />
    <h3>{t("Le circuit", "The track")}{!host && <small> · {t("choisi par l'hôte", "chosen by the host")}</small>}</h3>
    <CircuitPick value={room.circuit} locked={!host} onPick={(circuit) => live.send({ t: "setup", circuit })} />
    {host && <div className="stack" style={{ marginTop: 14 }}>
      <label className="kt-check"><input type="checkbox" checked={room.bots} onChange={(e) => live.send({ t: "setup", bots: e.target.checked })} />{t("Compléter avec des robots", "Fill up with robots")}</label>
      {room.bots && <LevelPick value={room.level} onPick={(level) => live.send({ t: "setup", level })} />}
    </div>}
    <div className="kt-foot">
      <button className="btn ghost" onClick={() => live.send({ t: "leave" })}>← {t("Quitter la salle", "Leave the room")}</button>
      {host ? <button className="btn" disabled={few} onClick={() => { landscape(true); live.send({ t: "start" }); }}>▶ {t("Lancer la course", "Start the race")}</button> : <span className="pulse">{t("L'hôte va lancer la course…", "The host will start the race…")}</span>}
    </div>
    {host && few && <p className="small muted">{t("Il faut au moins 2 joueurs : dis aux autres d'ouvrir le Grand Prix et de choisir « À plusieurs ».", "You need at least 2 players: tell the others to open the Grand Prix and pick \"With friends\".")}</p>}
  </>;
}
