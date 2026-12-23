"use client";
/**
 * Rural Empire : écran collectif à projeter (vue spectateur : les idées, votes et placements en cours
 * restent cachés, seuls les compteurs et les décisions définitives s'affichent).
 */
import QRCode from "qrcode";
import { StepTimer } from "@/components/StepTimer";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import AvatarView, { Who } from "@/components/AvatarView";
import {
  BuildingIcon, EventCard, Indicators, IsoMap, PhaseBar, ProfileCard, Ranking, Resources, signed, TeamName, teamById, TerritoryBadge, TerritoryComparison,
} from "@/components/rural/Rural";
import { api, usePoll, useSession, POLL } from "@/lib/client";
import { BUILDINGS, EVENTS, IND_INFO, INDICATORS, PHASE_INFO, PROFILES, TERRITORIES, TERRITORY_IDS, type ProfileId } from "@/lib/rural/config";
import { concerned, type RoomView, type Team, type TeamView } from "@/lib/rural/logic";

export default function RuralScreen() {
  const { id } = useParams<{ id: string }>();
  const { session } = useSession();
  const { data: room, error } = usePoll(() => api<{ room: RoomView }>(`/api/rural/rooms/${id}`).then((d) => d.room), POLL.screen);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  useEffect(() => {
    if (session && !session.staff) window.location.href = "/?formateur=1";
  }, [session]);
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});

  if (error) return <div className="screen"><div className="error">{(error as Error).message}</div></div>;
  if (!room) return <div className="screen"><p className="muted pulse center">Chargement…</p></div>;

  const info = room.phase in PHASE_INFO ? PHASE_INFO[room.phase as keyof typeof PHASE_INFO] : null;

  return (
    <div className={`screen re-screen ${room.phase !== "lobby" && room.phase !== "end" ? "re-show" : ""}`}>
      <header className="screen-head">
        <h1>🚜 {room.name}</h1>
        <button className="btn secondary small" onClick={toggleFull}>{full ? "↙ Quitter le plein écran" : "⛶ Plein écran"}</button>
      </header>

      {room.phase === "lobby" && <WaitingRoom room={room} />}

      {room.phase !== "lobby" && room.phase !== "end" && (
        <>
          <div className="re-show-top">
            <PhaseBar room={room} />
            <StepTimer slug="rural" timer={room.timer} serverNow={room.serverNow} speed={room.settings.speed ?? "normal"} lobby={false} canManage={false} act={async () => {}} />
          </div>
          {info && <div className="re-show-todo">{info.emoji} {info.name} — {info.todo}</div>}
          <PhaseScreen room={room} />
          {room.paused && <div className="re-show-pause">⏸ Pause</div>}
        </>
      )}

      {room.phase === "end" && <Debrief room={room} />}
    </div>
  );
}

/** Durée d'affichage de chaque commune dans le diaporama. */
const SLIDE_MS = 12000;

/**
 * Pendant l'année : une seule commune en grand (carte, élèves, état de l'étape), les communes défilent chacune à leur tour ;
 * à côté, ce qu'il faut toujours voir (événement, habitants présentés, nouveaux arrivants, classement).
 */
function PhaseScreen({ room }: { room: RoomView }) {
  // étape Événement : seulement l'événement, en grand, sans les cartes des communes
  if (room.phase === "event" && room.event) return <EventStage room={room} event={room.event} />;
  // étape Bilan : trois sections (podium, plus belle progression, commune la plus riche) au lieu du diaporama
  if (room.phase === "summary") return <SummaryStage room={room} />;
  return <Slideshow room={room} />;
}

/** Nombre d'élèves montrés en exemple (événement, habitants) au lieu de la liste des communes. */
const EXAMPLES = 4;

/**
 * Quelques élèves en exemple (4 au plus) parmi ceux des communes données : les vrais élèves passent avant les IA,
 * le tirage dépend de l'année et de `salt`, il ne change donc pas à chaque rafraîchissement.
 */
function Examples({ room, teamIds, label, salt = "", size = 40 }: { room: RoomView; teamIds: string[]; label: React.ReactNode; salt?: string; size?: number }) {
  const teams = new Map(room.teams.filter((t) => teamIds.includes(t.id)).map((t) => [t.id, t]));
  const pool = room.players.filter((p) => p.teamId && teams.has(p.teamId));
  const seed = (id: string) => [...`${room.round}:${salt}:${id}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const shown = [...pool].sort((a, b) => Number(!!a.bot) - Number(!!b.bot) || seed(a.id) - seed(b.id)).slice(0, EXAMPLES);
  const more = pool.length - shown.length;
  if (!shown.length) return null;
  return (
    <>
      {label}
      {shown.map((p) => (
        <span key={p.id} className="re-show-event-who" style={{ ["--team" as string]: teams.get(p.teamId!)!.color }}>
          <Who p={p} size={size} />
        </span>
      ))}
      {more > 0 && <span className="re-show-event-more">et {more} autre{more > 1 ? "s" : ""}</span>}
    </>
  );
}

/** Étape Événement : l'affiche de l'année au centre de l'écran et quelques élèves concernés en exemple. */
function EventStage({ room, event }: { room: RoomView; event: NonNullable<RoomView["event"]> }) {
  const hit = room.teams.filter((t) => concerned(t as unknown as Team, event)).map((t) => t.id);
  const ex = <Examples room={room} teamIds={hit} label="⚠️ Par exemple, concernés :" />;
  return (
    <div className="re-show-event">
      <EventCard event={event} big />
      <div className="re-show-event-teams">{hit.length ? ex : "✅ Personne n'est concerné pour l'instant"}</div>
    </div>
  );
}

/* ------------------------------ Bilan de l'année ------------------------------ */

type Rep = RoomView["players"][number];

/**
 * L'élève qui représente la commune : l'architecte de l'année (en solo, c'est l'élève de la commune),
 * sinon un membre tiré au hasard (le tirage dépend de l'année : il ne change pas à chaque rafraîchissement).
 */
function repOf(room: RoomView, team: TeamView): Rep | null {
  const ms = room.players.filter((p) => p.teamId === team.id);
  const placer = ms.find((p) => p.id === team.placer);
  if (placer) return placer;
  if (!ms.length) return null;
  const seed = [...`${room.round}:${team.id}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const humans = ms.filter((p) => !p.bot);
  const pool = humans.length ? humans : ms;
  return pool[seed % pool.length];
}

/** Visage de l'élève qui représente la commune (initiale dans la couleur de la commune s'il n'a pas d'avatar). */
function RepFace({ rep, team, size }: { rep: Rep | null; team: TeamView; size: number }) {
  return (
    <span className="re-sum-face" style={{ width: size, height: size, ["--team" as string]: team.color }}>
      {rep?.look ? <AvatarView avatar={rep.look} size="100%" crop="tete" /> : <span className="re-sum-initial" style={{ fontSize: size * 0.42 }}>{(rep?.name ?? team.name).slice(0, 1)}</span>}
    </span>
  );
}

/** Nom de l'élève et de sa commune, sous le visage. */
function RepName({ rep, team }: { rep: Rep | null; team: TeamView }) {
  return (
    <span className="re-sum-who">
      <b>{rep?.name ?? "—"}</b>
      <TeamName team={team} />
    </span>
  );
}

function SummaryStage({ room }: { room: RoomView }) {
  const order = [...room.teams].sort((a, b) => b.score - a.score);
  const last = room.rounds.at(-1);
  const gainOf = (t: TeamView) => {
    const x = last?.teams.find((y) => y.teamId === t.id);
    return x?.after ? x.after.score - x.before.score : 0;
  };
  const best = [...room.teams].sort((a, b) => gainOf(b) - gainOf(a) || b.score - a.score)[0];
  const rich = [...room.teams].sort((a, b) => b.budget - a.budget || b.score - a.score)[0];
  const podium = order.slice(0, 3);
  const rest = order.slice(3);
  return (
    <div className="re-sum">
      {/* 1. podium : scène, projecteurs et confettis */}
      <section className="re-sum-card podium">
        <div className="re-sum-decor" aria-hidden="true">
          <span className="spot l" /><span className="spot r" />
          {["🎉", "✨", "🎊", "✨", "🎉", "🎊"].map((e, i) => <i key={i} style={{ left: `${8 + i * 16}%`, animationDelay: `${i * 0.4}s` }}>{e}</i>)}
        </div>
        <h2>🏆 Le classement</h2>
        <div className="re-sum-podium">
          {[1, 0, 2].map((i) => {
            const t = podium[i];
            if (!t) return <div key={i} className="re-sum-step empty" />;
            const rep = repOf(room, t);
            return (
              <div key={t.id} className={`re-sum-step s${i + 1}`} style={{ ["--team" as string]: t.color }}>
                {i === 0 && <span className="re-sum-crown" aria-hidden="true">👑</span>}
                <RepFace rep={rep} team={t} size={i === 0 ? 130 : 100} />
                <RepName rep={rep} team={t} />
                <div className="re-sum-block"><span>{i + 1}</span><small>{t.score} pts</small></div>
              </div>
            );
          })}
        </div>
        {rest.length > 0 && (
          <ol className="re-sum-rest" start={4}>
            {rest.map((t) => <li key={t.id}><TeamName team={t} /> <b>{t.score} pts</b></li>)}
          </ol>
        )}
      </section>

      {/* 2. plus belle progression de l'année : ciel étoilé et flèches qui montent */}
      {best && (
        <section className="re-sum-card rise" style={{ ["--team" as string]: best.color }}>
          <div className="re-sum-decor" aria-hidden="true">
            {["⭐", "📈", "🚀", "⭐", "📈", "✨"].map((e, i) => <i key={i} style={{ left: `${6 + i * 16}%`, animationDelay: `${i * 0.5}s` }}>{e}</i>)}
          </div>
          <h2>🚀 La plus belle progression</h2>
          <div className="re-sum-hero">
            <RepFace rep={repOf(room, best)} team={best} size={210} />
            <RepName rep={repOf(room, best)} team={best} />
            <div className="re-sum-big">{gainOf(best) >= 0 ? "+" : ""}{gainOf(best)} <small>points cette année</small></div>
          </div>
        </section>
      )}

      {/* 3. commune la plus riche : coffre et pièces d'or */}
      {rich && (
        <section className="re-sum-card gold" style={{ ["--team" as string]: rich.color }}>
          <div className="re-sum-decor" aria-hidden="true">
            {["🪙", "💰", "🪙", "💶", "🪙", "💰"].map((e, i) => <i key={i} style={{ left: `${6 + i * 16}%`, animationDelay: `${i * 0.45}s` }}>{e}</i>)}
          </div>
          <h2>💰 La commune la plus riche</h2>
          <div className="re-sum-hero">
            <RepFace rep={repOf(room, rich)} team={rich} size={210} />
            <RepName rep={repOf(room, rich)} team={rich} />
            <div className="re-sum-big">{Math.round(rich.budget / 1000)} k€ <small>dans les caisses</small></div>
          </div>
        </section>
      )}
    </div>
  );
}

function Slideshow({ room }: { room: RoomView }) {
  const n = room.teams.length;
  const [idx, setIdx] = useState(0);
  const [tick, setTick] = useState(0);
  const go = useCallback((d: number) => { setIdx((i) => (i + d + n) % n); setTick((t) => t + 1); }, [n]);
  useEffect(() => {
    if (n < 2) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % n), SLIDE_MS);
    return () => clearInterval(id);
  }, [n, tick]);
  // flèches du clavier (ou télécommande de présentation) : commune précédente / suivante
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "PageDown") go(1);
      if (e.key === "ArrowLeft" || e.key === "PageUp") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);
  const team = room.teams[Math.min(idx, n - 1)];
  const side = <SidePanel room={room} team={team} />;
  return (
    <div className="re-show-main">
      {team && (
        <section className="re-slide" style={{ ["--team" as string]: team.color }}>
          <Slide key={team.id} room={room} team={team} />
          {n > 1 && (
            <div className="re-slide-dots" aria-label="Communes">
              {room.teams.map((t, i) => (
                <button key={t.id} type="button" className={i === idx ? "on" : ""} style={{ ["--team" as string]: t.color }} title={t.name} aria-label={t.name} onClick={() => { setIdx(i); setTick((x) => x + 1); }} />
              ))}
            </div>
          )}
        </section>
      )}
      {side}
    </div>
  );
}

/** Une commune en plein écran. */
function Slide({ room, team }: { room: RoomView; team: TeamView }) {
  const pend = room.pending?.find((x) => x.teamId === team.id);
  const fresh = room.phase === "settle" || room.phase === "placement" ? team.buildings.filter((b) => pend?.bought.includes(b.b)).map((b) => b.id) : [];
  const players = room.players.filter((p) => p.teamId === team.id);
  return (
    <div className="re-slide-body">
      <div className="re-slide-head">
        <TeamName team={team} big />
        <TerritoryBadge land={team.territory} />
        {room.event && (concerned(team as unknown as Team, room.event) ? <span className="re-slide-hit">⚠️ {EVENTS[room.event].name}</span> : null)}
        <span style={{ marginLeft: "auto" }}><Resources team={team} /></span>
      </div>
      <div className="re-slide-players">
        {players.map((p) => <span key={p.id} className="chip"><Who p={p} size={34} /></span>)}
        {!players.length && <span className="muted">Aucun élève</span>}
      </div>
      <div className="re-slide-map">
        <IsoMap territory={team.territory} variant={team.variant} buildings={team.buildings} fresh={fresh} style={{ width: "100%", height: "100%", maxWidth: "none" }} people={team.population} />
        {room.phase === "settle" && <Arrivals arrivals={pend?.arrivals ?? []} />}
      </div>
      <div className="re-slide-foot">
        <TeamStatus room={room} team={team} />
        <Indicators ind={team.stats.ind} compact />
      </div>
    </div>
  );
}

/** Étape Installation : les habitants qui rejoignent la commune, en cercles posés sur la carte. */
function Arrivals({ arrivals }: { arrivals: { profile: ProfileId | null; people: number }[] }) {
  if (!arrivals.length) return <div className="re-arrivals"><div className="re-arrivals-none">Personne n'arrive cette année</div></div>;
  return (
    <div className="re-arrivals">
      {arrivals.map((a, i) => {
        const p = a.profile ? PROFILES[a.profile] : null;
        return (
          <div key={i} className="re-arrival" style={{ animationDelay: `${i * 0.25}s` }}>
            <span className="re-arrival-face">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p?.art ? <img src={`/games/rural/profils/${a.profile}.webp`} alt="" /> : <span>{p ? p.emoji : "🚚"}</span>}
              <b className="re-arrival-count">+{a.people}</b>
            </span>
            <span className="re-arrival-name">{p ? p.name : "Des citadins"}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Où en est la commune dans l'étape (compteurs seulement : idées, votes et placements restent secrets). */
function TeamStatus({ room, team: t }: { room: RoomView; team: TeamView }) {
  const n = t.members.length;
  if (room.phase === "proposals" || room.phase === "discussion") return <div className="re-counter">💡 {t.plans} / {n} idées</div>;
  if (room.phase === "vote") return <div className={`re-counter ${t.voted >= n ? "full" : ""}`}>🗳️ {t.voted} / {n} votes</div>;
  const pend = room.pending?.find((x) => x.teamId === t.id);
  if (room.phase === "placement")
    return (
      <div className={`re-counter ${pend?.bought.length && !t.reserveCount ? "full" : ""}`}>
        {!pend?.bought.length ? "🚫 Rien acheté" : t.reserveCount ? <>📍 {t.placerName ?? "Placement"} place… {pend.bought.map((b) => <BuildingIcon key={b} b={b} size={30} />)}</> : "✅ Construit !"}
      </div>
    );
  if (room.phase === "settle") {
    const people = pend?.arrivals.reduce((s, a) => s + a.people, 0) ?? 0;
    return (
      <div className={`re-counter ${people ? "full" : ""}`}>
        {pend?.arrivals.length ? pend.arrivals.map((a, i) => <span key={i}>{a.profile ? PROFILES[a.profile].emoji : "🚚"} </span>) : "Personne n'arrive"} {people ? `+${people} habitants` : ""}
      </div>
    );
  }
  if (room.phase === "summary") {
    const last = room.rounds.at(-1)?.teams.find((x) => x.teamId === t.id);
    if (!last?.after) return null;
    return (
      <div className="re-counter">
        💶 +{Math.round((last.income + (last.grant ?? 0) + last.eventMoney) / 1000)} k€ · 👥 +{last.after.population - last.before.population} · ⭐ {signed(last.after.score - last.before.score)}
        <span className="small">{INDICATORS.map((k) => { const d = last.after!.ind[k] - last.before.ind[k]; return d ? <span key={k}> {IND_INFO[k].emoji}{signed(d)}</span> : null; })}</span>
      </div>
    );
  }
  return null;
}

/** Ce qui reste toujours affiché à côté du diaporama : l'événement de l'année et les infos de l'étape. */
function SidePanel({ room, team }: { room: RoomView; team?: TeamView }) {
  // étape Installation : pas de panneau (ni événement), la carte prend toute la largeur
  if (room.phase === "settle") return null;
  const blocks: React.ReactNode[] = [];
  if (room.event) {
    const hit = room.teams.filter((t) => concerned(t as unknown as Team, room.event!));
    blocks.push(
      <div key="ev" className="re-side-block">
        <EventCard event={room.event} big={room.phase === "event"} />
        <div className="re-side-teams">
          {hit.length ? <Examples room={room} teamIds={hit.map((t) => t.id)} label="⚠️ Par exemple :" size={26} /> : "✅ Personne n'est concerné"}
        </div>
      </div>,
    );
  }
  // habitants qui voudraient s'installer : étape 2 (Habitants), et encore aux étapes 3 (Mon idée), 4 (Concertation :
  // comparez vos idées) et 5 (Vote), pour choisir, comparer et voter les bâtiments
  if (room.phase === "profiles" || room.phase === "proposals" || room.phase === "discussion" || room.phase === "vote")
    blocks.push(
      <div key="pr" className="re-side-block">
        <h3>Ils voudraient s'installer</h3>
        {room.profiles.map((p, i) => {
          const ok = room.teams.filter((t) => t.checks[i]?.ok);
          return (
            <div key={p} className="stack" style={{ gap: 4 }}>
              <ProfileCard profile={p} />
              <div className="re-side-teams">{ok.length ? <Examples room={room} teamIds={ok.map((t) => t.id)} label="✅ Par exemple, chez :" salt={p} size={26} /> : "❌ Aucune commune ne l'accueille pour l'instant"}</div>
            </div>
          );
        })}
      </div>,
    );
  // étape Placement : à la place des habitants, les bâtiments achetés par la commune affichée dans le diaporama
  if (room.phase === "placement" && team) blocks.push(<BoughtBlock key="bt" room={room} team={team} />);
  if (room.phase === "summary")
    blocks.push(
      <div key="sm" className="re-side-block">
        <h3>🏆 Classement</h3>
        <Ranking room={room} />
      </div>,
    );
  if (!blocks.length) return null;
  return <aside className="re-show-side">{blocks}</aside>;
}

/** Étape Placement : ce que la commune affichée a acheté cette année, et où en est la construction. */
function BoughtBlock({ room, team }: { room: RoomView; team: TeamView }) {
  const bought = room.pending?.find((x) => x.teamId === team.id)?.bought ?? [];
  const built = Math.max(0, bought.length - team.reserveCount);
  return (
    <div className="re-side-block re-bought" style={{ ["--team" as string]: team.color }}>
      <h3>🏗️ Achetés par <TeamName team={team} /></h3>
      {bought.length ? (
        <>
          <ul className="re-bought-list">
            {bought.map((b, i) => (
              <li key={i}>
                <BuildingIcon b={b} size={96} />
                <b>{BUILDINGS[b].name}</b>
              </li>
            ))}
          </ul>
          <div className={`re-counter ${built >= bought.length ? "full" : ""}`}>
            {built >= bought.length ? "✅ Tout est construit !" : <>📍 {team.placerName ?? "L'architecte"} place… {built} / {bought.length} construit{built > 1 ? "s" : ""}</>}
          </div>
        </>
      ) : (
        <p className="muted">🚫 Rien acheté cette année : la commune économise.</p>
      )}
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
            <div className="re-commune-head"><TeamName team={t} big /> <TerritoryBadge land={t.territory} /></div>
            <IsoMap territory={t.territory} variant={t.variant} buildings={[]} />
            <div className="small">👍 {TERRITORIES[t.territory].plus.join(" · ")}</div>
            <div className="small">👎 {TERRITORIES[t.territory].minus.join(" · ")}</div>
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

/** Débriefing : classement, évolution, comparaison des territoires (support de cours), questions. */
function Debrief({ room }: { room: RoomView }) {
  const lands = new Set(room.teams.map((t) => t.territory));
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
              <thead><tr><th>Année</th>{room.teams.map((t) => <th key={t.id} title={t.name}>{t.symbol}</th>)}<th>Événement</th></tr></thead>
              <tbody>
                {room.rounds.map((r) => (
                  <tr key={r.round}>
                    <td>{r.round}</td>
                    {room.teams.map((t) => <td key={t.id}>{r.teams.find((x) => x.teamId === t.id)?.after?.score ?? "–"}</td>)}
                    <td style={{ textAlign: "left" }}>{EVENTS[r.event].emoji} {EVENTS[r.event].name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>🗺️ Trois territoires ruraux, trois situations</h2>
        <TerritoryComparison room={room} />
        {lands.size < TERRITORY_IDS.length && <p className="small muted">Tous les territoires n'étaient pas en jeu : la comparaison porte sur ceux qui l'étaient.</p>}
      </div>
      <div className="re-board">
        {room.teams.map((t) => (
          <div key={t.id} className="re-commune" style={{ ["--team" as string]: t.color }}>
            <div className="re-commune-head"><TeamName team={t} /> <TerritoryBadge land={t.territory} /> <span className="re-score">⭐ {t.score}</span></div>
            <IsoMap territory={t.territory} variant={t.variant} buildings={t.buildings} people={t.population} />
            <div className="small">{[...new Set(t.buildings.map((b) => b.b))].map((b) => `${BUILDINGS[b].emoji} ${BUILDINGS[b].name}`).join(" · ") || "rien"}</div>
          </div>
        ))}
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>💬 À vous la parole</h2>
        <ul className="re-debrief">
          <li>Campagne, montagne, littoral : quels atouts et quelles contraintes pour chacun ? Les espaces ruraux sont-ils tous pareils ?</li>
          <li>Pourquoi la mobilité (bus, gare) compte-t-elle autant à la campagne ?</li>
          <li>Pourquoi est-il difficile de se soigner dans certains villages ? Qu'avez-vous construit pour y répondre ?</li>
          <li>Le tourisme a-t-il aidé votre commune ? Quelles nuisances a-t-il apportées ?</li>
          <li>À quoi sert la fibre et le numérique pour attirer des habitants ?</li>
          <li>Avez-vous manqué de place ? Où était-il impossible ou risqué de construire ?</li>
          <li>Quels conflits d'usage avez-vous rencontrés (usine et logements, concerts et maison de retraite, espaces protégés…) ?</li>
          <li>Qu'est-ce qui rend une commune attirante pour une famille, des retraités, une télétravailleuse ?</li>
        </ul>
        <p className="muted" style={{ marginBottom: 0 }}>
          ⚠️ Le jeu simplifie la réalité : une commune ne finance pas seule tous ces équipements, et les chiffres sont des valeurs de jeu, pas des données réelles.
        </p>
      </div>
    </>
  );
}
