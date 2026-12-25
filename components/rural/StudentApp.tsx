"use client";
/**
 * Rural Empire : écran élève pendant une année (refonte 2026-12, maquettes validées étape par étape).
 * Tout tient sur un écran de téléphone, sans défilement : en-tête de la commune, contenu de l'étape,
 * ligne du temps en bas (un point par étape, nom de l'étape en cours, année, chrono).
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "@/components/common";
import { SoundButton } from "@/components/Sound";
import { HostBar } from "@/components/HostRoom";
import { StepTimer } from "@/components/StepTimer";
import type { Session } from "@/lib/client";
import {
  Board, BuildingIcon, cellCenter, EventCard, forecast, IsoMap, kEuros, MAP_VIEW, nextPhaseName, profileHelp, RuralRules,
} from "@/components/rural/Rural";
import { BUILDINGS, EVENTS, IND_INFO, INDICATORS, MAPS, PHASE_INFO, PROFILES, TERRAINS, TERRITORIES, YEAR_PHASES, phasesFor, type BuildingId, type Ind, type ProfileId } from "@/lib/rural/config";
import { cellsFor, checkProfile, computeStats, preview, type Dir, type Placed } from "@/lib/rural/board";
import { available, concerned, eventMoney, exposedBuildings, planCost, priceOf, type ProposalView, type RoomView, type Team, type TeamView } from "@/lib/rural/logic";

type Act = (b: Record<string, unknown>) => Promise<void>;
type Phase = (typeof YEAR_PHASES)[number];

/* ------------------------------ petits utilitaires ------------------------------ */

function useRun(act: Act) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function run(body: Record<string, unknown>) {
    setBusy(true);
    setErr(null);
    try {
      await act(body);
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, err, run, setErr };
}

const money = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v)).toLocaleString("fr-FR")} €`;
const kSigned = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v / 1000))} k€`;
const sgn = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}`;
const plural = (n: number, one: string, many = `${one}s`) => (n > 1 ? many : one);
/** retire l'emoji en tête d'un libellé (les conditions des habitants en ont un) */
const noEmoji = (s: string) => s.replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]️?\s*/gu, "").replace(/^[^\p{L}\p{N}]+/u, "");
const indText = (fx: Partial<Record<Ind, number>>) => Object.entries(fx).map(([k, v]) => `${IND_INFO[k as Ind].name} ${sgn(v!)}`).join(" · ");
const fxText = (b: BuildingId) => {
  const B = BUILDINGS[b];
  return [indText(B.effects), B.capacity ? `${B.capacity} places` : "", B.income ? `+${kEuros(B.income)}/an` : ""].filter(Boolean).join(" · ");
};
const eventImg = (id: string) => `/games/rural/evenements/${id}.webp`;
const profileImg = (p: ProfileId) => `/games/rural/profils/${p}.webp`;
const AVATAR_COLORS = ["#f2c35b", "#8fc7f2", "#c9a7f2", "#f2a7a7", "#8fdc8a", "#f2cfa0", "#a7e0f2", "#e6b3e0"];

/** Portrait d'un habitant (illustration, sinon emoji). */
function Portrait({ p, size, className, gray }: { p: ProfileId; size: number; className?: string; gray?: boolean }) {
  const P = PROFILES[p];
  if (P.art)
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={`ra-portrait ${className ?? ""} ${gray ? "gray" : ""}`} src={profileImg(p)} alt="" width={size} height={size} />;
  return <span className={`ra-portrait emoji ${className ?? ""} ${gray ? "gray" : ""}`} style={{ width: size, height: size, fontSize: size * 0.6 }} aria-hidden="true">{P.emoji}</span>;
}

/** Ce que l'événement de l'année change pour la commune (pour l'en-tête et l'étape 1). */
function eventFor(room: RoomView, team: TeamView) {
  if (!room.event) return null;
  const ev = room.event;
  const E = EVENTS[ev];
  const hit = concerned(team as unknown as Team, ev);
  const m = hit ? eventMoney(team as unknown as Team, ev) : 0;
  const ind = hit && E.ind ? E.ind : null;
  const exposed = hit && E.exposed ? exposedBuildings(team, E.exposed.terrain) : [];
  const indSum = ind ? Object.values(ind).reduce((s, v) => s + v!, 0) : 0;
  const good = hit && (m > 0 || indSum > 0 || !!E.discount || !!E.people);
  const bad = hit && (m < 0 || indSum < 0);
  const chip = !hit ? E.name : m ? `${E.name} · ${money(m)}` : ind ? `${E.name} · ${indText(ind)}` : E.name;
  return { ev, E, hit, money: m, ind, exposed, good, bad, chip };
}

/* ------------------------------ cadre commun ------------------------------ */

export function RuralStudentApp({ room, team, act, session, canManage }: { room: RoomView; team: TeamView; act: Act; session: Session | null; canManage: boolean }) {
  const phase = room.phase as Phase;
  const [menu, setMenu] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
  // pendant les achats (idée, concertation, vote) : rappel des habitants de l'année et de leurs conditions
  const buying = phase === "proposals" || phase === "discussion" || phase === "vote";
  const ev = eventFor(room, team);
  const sub = `${kEuros(team.budget)} · ${team.population}/${team.stats.capacity} hab. · ${team.score} points`;
  const head: Record<Phase, { title: string; sub: string }> = {
    event: { title: team.name, sub: `${TERRITORIES[team.territory].name} · ${MAPS[team.territory][team.variant]?.name ?? ""}` },
    profiles: { title: team.name, sub },
    proposals: { title: "Mon idée", sub: `Choisis ${room.settings.maxPurchases > 1 ? `1 à ${room.settings.maxPurchases} bâtiments` : "1 bâtiment"}` },
    discussion: { title: team.name, sub },
    vote: { title: team.name, sub },
    placement: { title: "Placement", sub: `Architecte de l'année : ${team.placer === room.me?.id ? "toi" : team.placerName ?? "?"}` },
    settle: { title: team.name, sub },
    summary: { title: `Bilan · année ${room.round}`, sub: `${team.name} · ${TERRITORIES[team.territory].name}` },
  };
  const h = head[phase];
  return (
    <div className="ra-app" style={{ ["--team" as string]: team.color }}>
      <header className="ra-head">
        <span className="ra-team-dot" aria-hidden="true" />
        <div className="ra-head-text">
          <span className="ra-head-title">{h.title}</span>
          <span className="ra-head-sub">{h.sub}</span>
        </div>
        {ev && phase !== "event" && (
          <button type="button" className={`ra-event-chip ${ev.bad ? "bad" : ev.good ? "good" : "calm"}`} onClick={() => setEventOpen(true)}>{ev.chip}</button>
        )}
        {buying && room.profiles.length > 0 && (
          <button type="button" className="ra-event-chip calm ra-people-chip" onClick={() => setPeopleOpen(true)} aria-label="Rappel : les habitants de l'année et leurs conditions">
            👥 Habitants {team.checks.filter((c) => c?.ok).length}/{room.profiles.length}
          </button>
        )}
        <button type="button" className="ra-icon-btn" aria-label="Menu" onClick={() => setMenu(true)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
      </header>
      {room.paused && <div className="ra-paused">⏸ Le jeu est en pause.</div>}
      <div className="ra-body">
        {phase === "event" && <StepEvent room={room} team={team} />}
        {phase === "profiles" && <StepProfiles room={room} team={team} />}
        {phase === "proposals" && <StepIdea room={room} team={team} act={act} />}
        {phase === "discussion" && <StepCompare room={room} team={team} act={act} />}
        {phase === "vote" && <StepVote room={room} team={team} act={act} />}
        {phase === "placement" && <StepPlacement key={room.round} room={room} team={team} act={act} />}
        {phase === "settle" && <StepSettle room={room} team={team} />}
        {phase === "summary" && <StepSummary room={room} team={team} />}
      </div>
      <Timeline room={room} act={act} />
      {eventOpen && room.event && (
        <Modal title="Événement de l'année" onClose={() => setEventOpen(false)}>
          <EventCard event={room.event} team={team} />
        </Modal>
      )}
      {peopleOpen && (
        <Modal title="Les habitants de l'année" onClose={() => setPeopleOpen(false)}>
          <PeopleReminder room={room} team={team} />
        </Modal>
      )}
      {menu && <AppMenu room={room} team={team} act={act} session={session} canManage={canManage} onClose={() => setMenu(false)} />}
    </div>
  );
}

/** Ligne du temps : un point par étape, le nom de l'étape en cours, l'année et le chrono (ou « suivant » en partie de test). */
function Timeline({ room, act }: { room: RoomView; act: Act }) {
  const phases = phasesFor(room.oneEach);
  const idx = phases.indexOf(room.phase as Phase);
  const last = phases.length - 1;
  const { busy, run } = useRun(act);
  return (
    <footer className="ra-foot">
      <div className="ra-year"><span>Année</span><b>{room.round}/{room.settings.rounds}</b></div>
      <div className="ra-line" role="img" aria-label={`Étape ${idx + 1} sur ${phases.length} : ${PHASE_INFO[room.phase as Phase].name}`}>
        <div className="ra-line-track" />
        <div className="ra-line-done" style={{ width: `calc((100% - 12px) * ${idx} / ${last})` }} />
        <div className="ra-dots">
          {phases.map((p, i) => (
            <div key={p} className="ra-dot-slot">
              <div className={`ra-dot ${i === idx ? "on" : i < idx ? "done" : ""}`} />
              {i === idx && <div className={`ra-dot-label ${i === 0 ? "start" : i === last ? "end" : ""}`}>{PHASE_INFO[p].name}</div>}
            </div>
          ))}
        </div>
      </div>
      {room.solo || room.selfPaced ? (
        <button type="button" className="ra-next" disabled={busy} onClick={() => run({ action: "soloNext" })} aria-label={`Passer à : ${nextPhaseName(room)}`}>Suivant ▸</button>
      ) : (
        <Chrono room={room} />
      )}
    </footer>
  );
}

function Chrono({ room }: { room: RoomView }) {
  const [now, setNow] = useState(Date.now());
  const [offset] = useState(() => room.serverNow - Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  const t = room.timer;
  if (!t) return <div className="ra-chrono" />;
  const left = Math.max(0, Math.ceil((t.endsAt !== null ? t.endsAt - (now + offset) : t.left ?? 0) / 1000));
  return (
    <div className={`ra-chrono ${!t.paused && left <= 10 ? "urgent" : ""}`} aria-label="Temps restant">
      {t.paused ? (
        <span aria-hidden="true">⏸</span>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f2c35b" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2" /><path d="M9 2h6" /></svg>
      )}
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
    </div>
  );
}

/** Menu ☰ : consigne de l'étape, chrono de l'hôte, partie de test, règles, retour aux salles. */
function AppMenu({ room, team, act, session, canManage, onClose }: { room: RoomView; team: TeamView; act: Act; session: Session | null; canManage: boolean; onClose: () => void }) {
  const info = PHASE_INFO[room.phase as Phase];
  const [rules, setRules] = useState(false);
  const [all, setAll] = useState(false);
  const { busy, err, run } = useRun(act);
  return (
    <Modal title="Menu" onClose={onClose}>
      <div className="stack" style={{ gap: 12 }}>
        <div className="re-hint">
          <div className="re-hint-todo"><b>{info.name}</b> — {info.todo}</div>
          <div className="re-hint-tuto small">🎓 {info.tuto}</div>
        </div>
        {team.placerName && <div className="small">🏗️ Architecte de l'année : <b>{team.placer === room.me?.id ? "toi" : team.placerName}</b></div>}
        {!room.solo && !room.selfPaced && (
          <StepTimer slug="rural" timer={room.timer} serverNow={room.serverNow} speed={room.settings.speed ?? "normal"} lobby={false} canManage={canManage} act={act} skipLabel="Étape suivante" />
        )}
        {(room.solo || room.selfPaced) && (
          <div className="row">
            <button className="btn" disabled={busy} onClick={() => run({ action: "soloNext" })}>⏭ Passer à : {nextPhaseName(room)}</button>
            <button className="btn ghost small" onClick={() => setAll(!all)}>🤖 {all ? "Cacher" : "Voir"} toutes les communes</button>
          </div>
        )}
        {err && <div className="error">{err}</div>}
        {all && <Board room={room} meTeam={room.me?.teamId} />}
        <HostBar slug="rural" room={room} session={session} act={act} minPlayers={2} buttons={[]} />
        <div className="row">
          <SoundButton label />
          <button className="btn ghost small" onClick={() => setRules(!rules)}>📜 {rules ? "Cacher les règles" : "Règles du jeu"}</button>
          <Link className="btn ghost small" href="/rural">← Salles</Link>
          <Link className="btn ghost small" href="/jeux">Tous les jeux</Link>
        </div>
        {rules && <div className="rules"><RuralRules /></div>}
      </div>
    </Modal>
  );
}

/* ------------------------------ 1. Événement : l'affiche de l'année ------------------------------ */

function StepEvent({ room, team }: { room: RoomView; team: TeamView }) {
  const ev = eventFor(room, team);
  if (!ev) return null;
  const { E } = ev;
  const isPlacer = team.placer === room.me?.id;
  const res = [
    { v: kEuros(team.budget), l: "budget" },
    { v: `${team.population}/${team.stats.capacity}`, l: "habitants" },
    { v: String(team.stats.freeLand), l: "parcelles" },
    { v: String(team.score), l: "points" },
  ];
  const where = E.land ? `${TERRITORIES[E.land].name.toLowerCase()} seulement` : "toutes les communes";
  return (
    <>
      <div className="ra-res">
        {res.map((r) => <div key={r.l}><b>{r.v}</b><span>{r.l}</span></div>)}
      </div>
      <main className="ra-main" style={{ paddingTop: 0 }}>
        <article className="ra-poster">
          <div className="ra-poster-art">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {E.art ? <img src={eventImg(ev.ev)} alt="" /> : <span className="ra-poster-emoji" aria-hidden="true">{E.emoji}</span>}
            <span className="ra-poster-tag">Événement de l'année · {where}</span>
          </div>
          <div className="ra-poster-body">
            <h1>{E.name}</h1>
            <p>{E.text}</p>
            <div className={`ra-impact ${ev.bad ? "bad" : ev.good ? "good" : ev.hit ? "calm" : "free"}`}>
              <b>{!ev.hit ? "Ta commune n'est pas concernée pour l'instant" : ev.bad ? "Ta commune est concernée" : ev.good ? "Bonne nouvelle pour ta commune" : "Ta commune est concernée"}</b>
              {ev.exposed.length > 0 && E.exposed && (
                <span>{ev.exposed.length} {plural(ev.exposed.length, "bâtiment")} au bord : {[...new Set(ev.exposed.map((p) => BUILDINGS[p.b].name.toLowerCase()))].join(", ")} ({TERRAINS[E.exposed.terrain].name.toLowerCase()})</span>
              )}
              {ev.ind && <span>{indText(ev.ind)} cette année</span>}
              {ev.money !== 0 && <span className="ra-impact-big">{money(ev.money)} à la fin de l'année</span>}
              {!ev.hit && (E.with || E.without) && <span>Ça peut changer si vous construisez cette année.</span>}
            </div>
            <div className="ra-poster-note">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2" /></svg>
              Les effets arrivent à la fin de l'année : vous avez l'année pour vous préparer.
            </div>
          </div>
        </article>
        {team.placerName && (
          <div className="ra-strip">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#f2c35b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 21h18 M5 21V10l7-5 7 5v11 M10 21v-5h4v5" /></svg>
            <span style={{ flex: 1 }}>Architecte de l'année : <b>{isPlacer ? "toi" : team.placerName}</b></span>
            <span className="ra-muted small">{isPlacer ? "tu placeras les bâtiments" : "place les bâtiments"}</span>
          </div>
        )}
      </main>
    </>
  );
}

/* ------------------------------ 2. Habitants : un à la fois ------------------------------ */

function StepProfiles({ room, team }: { room: RoomView; team: TeamView }) {
  const [i, setI] = useState(0);
  const n = room.profiles.length;
  if (!n) return <main className="ra-main"><p className="ra-muted">Personne ne cherche à s'installer cette année.</p></main>;
  const k = Math.min(i, n - 1);
  const p = room.profiles[k];
  const P = PROFILES[p];
  const check = team.checks[k];
  const miss = check?.conditions.filter((c) => !c.ok).length ?? 0;
  return (
    <main className="ra-main">
      <div className="ra-row between">
        <h1 className="ra-h1">Qui veut venir ?</h1>
        <div className="ra-tabs-round">
          {room.profiles.map((x, j) => (
            <button key={x} type="button" className={j === k ? "on" : ""} aria-label={PROFILES[x].name} aria-pressed={j === k} onClick={() => setI(j)}>
              <Portrait p={x} size={40} />
              {team.checks[j]?.ok && <span className="ra-tab-ok" aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      </div>
      <article className="ra-paper ra-person">
        <div className="ra-person-art">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {P.art ? <img src={profileImg(p)} alt="" /> : <span className="ra-poster-emoji" aria-hidden="true">{P.emoji}</span>}
          <span className="ra-pill dark">+{P.people} {plural(P.people, "habitant")}</span>
          <span className="ra-pill light">{k + 1} / {n}</span>
        </div>
        <div className="ra-person-body">
          <div className="ra-row between">
            <h2>{P.name}</h2>
            <span className={`ra-badge ${miss ? "miss" : "ok"}`}>{miss ? `il manque ${miss}` : "peut venir"}</span>
          </div>
          <span className="ra-kicker">Pour s'installer, il lui faut</span>
          <Needs check={check} />
          <div className="ra-row" style={{ marginTop: "auto", gap: 8 }}>
            <button type="button" className="ra-btn-outline square" aria-label="Habitant précédent" onClick={() => setI((k + n - 1) % n)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            <button type="button" className="ra-btn-dark" onClick={() => setI((k + 1) % n)}>Habitant suivant</button>
          </div>
        </div>
      </article>
    </main>
  );
}

/** Liste des conditions d'un habitant (réunies ou non, et la valeur actuelle de la commune). */
function Needs({ check }: { check?: TeamView["checks"][number] }) {
  return (
    <>
      {check?.conditions.map((c, j) => {
        const m = c.label.match(/^(.*?)\s*\(vous : (.+)\)$/);
        return (
          <div key={j} className={`ra-need ${c.ok ? "ok" : "ko"}`}>
            <span className="ra-need-mark" aria-label={c.ok ? "réuni" : "manquant"}>{c.ok ? "✓" : "✗"}</span>
            <span className="ra-need-text">{noEmoji(m ? m[1] : c.label)}</span>
            {m && <span className="ra-need-you">vous : {m[2]}</span>}
          </div>
        );
      })}
    </>
  );
}

/** Rappel pendant les achats : chaque habitant de l'année, ce qu'il lui faut, et ce qui manque encore à la commune. */
function PeopleReminder({ room, team }: { room: RoomView; team: TeamView }) {
  return (
    <div className="ra-people">
      {room.profiles.map((p, k) => {
        const P = PROFILES[p];
        const check = team.checks[k];
        const miss = check?.conditions.filter((c) => !c.ok).length ?? 0;
        return (
          <article key={p} className="ra-paper ra-people-card">
            <div className="ra-row" style={{ gap: 10 }}>
              <Portrait p={p} size={48} />
              <div className="ra-col" style={{ flex: 1, gap: 2 }}>
                <b>{P.name}</b>
                <span className="small">+{P.people} {plural(P.people, "habitant")}</span>
              </div>
              <span className={`ra-badge ${miss ? "miss" : "ok"}`}>{miss ? `il manque ${miss}` : "peut venir"}</span>
            </div>
            <Needs check={check} />
          </article>
        );
      })}
      <p className="ra-muted small" style={{ margin: 0 }}>Dans la liste des bâtiments, « Fait venir » et « Utile pour » indiquent ce qui aide ces habitants.</p>
    </div>
  );
}

/* ------------------------------ 3. Mon idée : onglets et panier ------------------------------ */

const CATS = [
  { id: "vivre", label: "Vivre" },
  { id: "sante", label: "Santé" },
  { id: "transport", label: "Transport" },
  { id: "travail", label: "Travail" },
  { id: "loisirs", label: "Loisirs" },
] as const;
type Cat = (typeof CATS)[number]["id"];
const IND_CAT: Record<Ind, Cat> = { vie: "vivre", san: "sante", mob: "transport", tec: "travail", tou: "loisirs" };
/** bâtiments surtout utiles pour l'emploi et les revenus (équilibre aussi les onglets : 7 bâtiments au plus par onglet) */
const CAT_FORCE: Partial<Record<BuildingId, Cat>> = { fromagerie: "travail", ferme: "travail", port: "travail", mfr: "travail", animalerie: "loisirs" };
function catOf(b: BuildingId): Cat {
  if (CAT_FORCE[b]) return CAT_FORCE[b]!;
  const B = BUILDINGS[b];
  if (B.capacity) return "vivre";
  const top = Object.entries(B.effects).sort((x, y) => y[1]! - x[1]!)[0];
  return top && top[1]! > 0 ? IND_CAT[top[0] as Ind] : "travail";
}

function StepIdea({ room, team, act, onBack }: { room: RoomView; team: TeamView; act: Act; onBack?: () => void }) {
  const mine = room.proposals.find((p) => p.playerId === room.me?.id);
  const [draft, setDraft] = useState<BuildingId[]>(mine?.buildings ?? []);
  const { err, run, setErr } = useRun(act);
  const max = room.settings.maxPurchases;
  // chaque choix est enregistré tout de suite (pas de bouton « Proposer ») ; modifiable jusqu'à la fin de l'étape.
  // Envois l'un après l'autre, seul le dernier choix compte ; en cas de refus, on revient à ce que le serveur a gardé.
  const mineRef = useRef(mine);
  mineRef.current = mine;
  const want = useRef<Record<string, unknown> | null>(null);
  const sending = useRef(false);
  const [pending, setPending] = useState(false);
  async function sync(body: Record<string, unknown>) {
    want.current = body;
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    while (want.current) {
      const b = want.current;
      want.current = null;
      const ok = await run(b);
      if (!ok && !want.current) setDraft(mineRef.current?.buildings ?? []);
    }
    sending.current = false;
    setPending(false);
  }
  const unlocked = available(team.territory, room.round);
  const byCat = useMemo(() => Object.fromEntries(CATS.map((c) => [c.id, unlocked.filter((b) => catOf(b) === c.id)])) as Record<Cat, BuildingId[]>, [unlocked]);
  const [cat, setCat] = useState<Cat>(() => CATS.find((c) => byCat[c.id].length)?.id ?? "vivre");
  /** bâtiment déplié (détail complet) : un seul à la fois, replié au changement d'onglet */
  const [open, setOpen] = useState<BuildingId | null>(null);
  const cost = planCost(room, draft);
  const left = team.budget - cost;
  const saving = !pending && !!mine && !mine.buildings.length;
  const owned = (b: BuildingId) => team.buildings.some((x) => x.b === b);
  const blocked = (b: BuildingId) => {
    if (BUILDINGS[b].unique && draft.includes(b)) return "déjà choisi";
    if (BUILDINGS[b].unique && owned(b)) return "déjà construit";
    if (draft.length >= max) return `${max} au maximum`;
    if (priceOf(room, b) > left) return "trop cher";
    return null;
  };
  const changeQuantity = (b: BuildingId, delta: 1 | -1) => {
    setErr(null);
    if (delta === 1 && blocked(b)) return;
    const next = [...draft];
    if (delta === 1) next.push(b);
    else next.splice(next.lastIndexOf(b), 1);
    setDraft(next);
    // tout retirer = plus d'idée (ce n'est pas « économiser », qui est un choix à part)
    sync(next.length ? { action: "plan", buildings: next } : { action: "withdraw" });
  };
  const until = "tu peux changer d'avis jusqu'à la fin du temps.";
  const status = pending
    ? "Enregistrement…"
    : saving
      ? `✅ Tu proposes d'économiser : ${until}`
      : mine
        ? `✅ Choix enregistré${room.phase === "proposals" ? " (personne ne le voit encore)" : ""} : ${until}`
        : null;
  return (
    <>
      <nav className="ra-cats" aria-label="Catégories">
        {CATS.map((c) => (
          <button key={c.id} type="button" className={cat === c.id ? "on" : ""} aria-pressed={cat === c.id} disabled={!byCat[c.id].length} onClick={() => { setCat(c.id); setOpen(null); }}>
            <span>{c.label}</span>
            <small>{byCat[c.id].length}</small>
          </button>
        ))}
      </nav>
      <main className="ra-main" style={{ gap: 6, paddingTop: 8 }}>
        {onBack && <button type="button" className="ra-link" onClick={onBack}>← Retour au comparateur</button>}
        <div className="ra-list">
          {byCat[cat].map((b) => {
            const count = draft.filter(x => x === b).length;
            const on = count > 0;
            const why = blocked(b);
            const help = profileHelp(team, b, room.profiles, draft.filter((x) => x !== b));
            const attract = help.unlocks.length
              ? `Fait venir : ${help.unlocks.map((p) => `${PROFILES[p].name} (+${PROFILES[p].people})`).join(", ")}`
              : help.helps.length ? `Utile pour : ${help.helps.map((p) => PROFILES[p].name).join(", ")}` : "";
            const fresh = BUILDINGS[b].from === room.round && room.round > 1;
            return (
              <div
                key={b}
                className={`ra-item ${on ? "on" : ""} ${open === b ? "open" : ""}`}
                role="button"
                tabIndex={0}
                aria-expanded={open === b}
                onClick={() => setOpen(open === b ? null : b)}
                onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setOpen(open === b ? null : b); } }}
                ref={open === b ? (el) => el?.scrollIntoView({ block: "nearest", behavior: "smooth" }) : undefined}
              >
                <BuildingIcon b={b} size={open === b ? 88 : 44} />
                <span className="ra-item-text">
                  <b>{BUILDINGS[b].name}{BUILDINGS[b].size === 2 ? " (2 parcelles)" : ""}{fresh && <span className="ra-new">nouveau</span>}</b>
                  <span className="ra-item-fx">{why && !on ? `${why} · ` : ""}{fxText(b)}</span>
                  {attract && <span className="ra-item-attract">{attract}</span>}
                </span>
                <b className="ra-item-cost">{kEuros(priceOf(room, b))}</b>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  {on && <>
                    <button type="button" className="ra-add on" aria-label={`Retirer un exemplaire de ${BUILDINGS[b].name}`} onClick={e => { e.stopPropagation(); changeQuantity(b, -1); }}>−</button>
                    <b aria-live="polite">×{count}</b>
                  </>}
                  {(!on || (!BUILDINGS[b].unique && max > 1)) &&
                    <button type="button" className={why ? "ra-add off" : "ra-add"} aria-label={`Ajouter ${BUILDINGS[b].name}`} title={why ?? undefined} aria-disabled={!!why} onClick={e => { e.stopPropagation(); changeQuantity(b, 1); }}>+</button>}
                </span>
                {open === b && <BuildingDetail b={b} />}
              </div>
            );
          })}
        </div>
        <div className="ra-basket">
          <div className="ra-row between" style={{ alignItems: "baseline" }}>
            <span className="ra-kicker gold">Mon idée · {draft.length}/{max}</span>
            <span className="ra-basket-sum">{kEuros(cost)} dépensés · reste {kEuros(left)}</span>
          </div>
          <div className="ra-bar"><div style={{ width: `${Math.min(100, team.budget ? (cost / team.budget) * 100 : 0)}%` }} /></div>
          <span className="ra-basket-text">
            {draft.length ? draft.map((b) => BUILDINGS[b].name).join(" + ") : saving ? "Économiser : ne rien acheter cette année" : "Touche + pour choisir un bâtiment : c'est enregistré tout de suite"}
          </span>
          {(err || status) && <span className={err ? "ra-err" : pending ? "ra-basket-text" : "ra-ok small"}>{err ?? status}</span>}
          <div className="ra-row" style={{ gap: 8 }}>
            {saving ? (
              <button type="button" className="ra-btn-outline" style={{ flex: 1 }} onClick={() => { setErr(null); setDraft([]); sync({ action: "withdraw" }); }}>Ne plus économiser</button>
            ) : (
              <button type="button" className="ra-btn-outline" style={{ flex: 1 }} onClick={() => { setErr(null); setDraft([]); sync({ action: "plan", buildings: [] }); }}>Économiser : ne rien acheter cette année</button>
            )}
          </div>
        </div>
      </main>
    </>
  );
}

/** Tout ce qu'apporte un bâtiment : affiché quand on le déplie dans l'étape 3. */
function BuildingDetail({ b }: { b: BuildingId }) {
  const B = BUILDINGS[b];
  const nearName = (n: string) => (n in BUILDINGS ? BUILDINGS[n as BuildingId].name : TERRAINS[n as keyof typeof TERRAINS]?.name ?? n).toLowerCase();
  const terrains = (list: (keyof typeof TERRAINS)[]) => list.map((t) => TERRAINS[t].name.toLowerCase()).join(", ");
  return (
    <div className="ra-item-detail">
      <p className="ra-item-hint">{B.hint}</p>
      <ul>
        {Object.entries(B.effects).map(([k, v]) => (
          <li key={k}>{IND_INFO[k as Ind].emoji} {IND_INFO[k as Ind].name} <b className={v! > 0 ? "up" : "down"}>{sgn(v!)}</b> <small>{IND_INFO[k as Ind].hint}</small></li>
        ))}
        {B.income !== 0 && <li>💰 Revenu <b className={B.income > 0 ? "up" : "down"}>{kSigned(B.income)}</b> chaque année</li>}
        {!!B.capacity && <li>🏠 <b className="up">+{B.capacity}</b> places de logement pour de nouveaux habitants</li>}
        <li>📐 {B.size === 2 ? "2 parcelles voisines" : "1 parcelle"}, sur terrain {terrains(B.on)}{B.touch ? `, à côté de : ${terrains(B.touch)}` : ""}</li>
        {B.unique && <li>☝️ Un seul par commune</li>}
      </ul>
      {!!B.neighbors?.length && (
        <>
          <span className="ra-kicker gold">Bonus de voisinage</span>
          <ul>
            {B.neighbors.map((n, i) => {
              const gains = [n.ind ? indText(n.ind) : "", n.money ? `${kSigned(n.money)}/an` : ""].filter(Boolean).join(" · ");
              return <li key={i}>🧩 {n.text} <small>(à côté de : {n.near.map(nearName).join(" ou ")})</small> → <b className={(n.money ?? 0) < 0 || Object.values(n.ind ?? {}).some((v) => v! < 0) ? "down" : "up"}>{gains}</b></li>;
            })}
          </ul>
        </>
      )}
    </div>
  );
}

/* ------------------------------ 4. Concertation et 5. vote : le comparateur ------------------------------ */

type Col = { key: string; who: string; initial: string; color: string; title: string; buildings: BuildingId[]; choice: string };

/** Lignes du comparateur : coût, reste, indicateurs touchés, revenu, habitants, logements ; en doré la meilleure valeur de chaque ligne. */
function compareRows(room: RoomView, team: TeamView, cols: Col[], withPlaces: boolean) {
  const f = cols.map((c) => ({ ...forecast(team, c.buildings, room.profiles), cost: planCost(room, c.buildings) }));
  type Row = { label: string; cells: { text: string; best: boolean }[] };
  const rows: Row[] = [];
  const add = (label: string, vals: number[], text: (v: number) => string, better: "min" | "max", needPositive = false) => {
    const pick = better === "min" ? Math.min(...vals) : Math.max(...vals);
    const ok = (v: number) => vals.length > 1 && v === pick && (!needPositive || v > 0) && new Set(vals).size > 1;
    rows.push({ label, cells: vals.map((v) => ({ text: text(v), best: ok(v) })) });
  };
  add("Coût", f.map((x) => x.cost), (v) => (v ? kEuros(v) : "0"), "min");
  add("Reste en caisse", f.map((x) => team.budget - x.cost), (v) => kEuros(v), "max");
  for (const k of INDICATORS) if (f.some((x) => x.delta[k])) add(IND_INFO[k].name, f.map((x) => x.delta[k]), (v) => (v ? sgn(v) : "—"), "max", true);
  if (f.some((x) => x.income)) add("Revenu par an", f.map((x) => x.income), (v) => (v ? `+${kEuros(v)}` : "—"), "max", true);
  add("Habitants en plus", f.map((x) => x.unlocked.reduce((s, p) => s + PROFILES[p].people, 0)), (v) => (v ? `+${v}` : "0"), "max", true);
  if (withPlaces && f.some((x) => x.capacity)) add("Places de logement", f.map((x) => x.capacity), (v) => (v ? `+${v}` : "—"), "max", true);
  return rows;
}

function teamColors(room: RoomView, team: TeamView) {
  const ids = room.players.filter((p) => p.teamId === team.id).map((p) => p.id);
  return (playerId: string) => AVATAR_COLORS[Math.max(0, ids.indexOf(playerId)) % AVATAR_COLORS.length];
}
const titleOf = (list: BuildingId[]) => (list.length ? list.map((b) => BUILDINGS[b].name).join(" + ") : "Économiser");

function CompareTable({ room, team, cols, rows, pick, onPick, compact }: {
  room: RoomView; team: TeamView; cols: Col[]; rows: ReturnType<typeof compareRows>; pick?: string | null; onPick?: (c: Col) => void; compact?: boolean;
}) {
  const grid = { gridTemplateColumns: `minmax(78px, 1.25fr) repeat(${cols.length}, minmax(56px, 1fr))` };
  const sel = (c: Col) => !!pick && c.choice === pick;
  return (
    <div className={`ra-compare ${compact ? "compact" : ""}`}>
      <div className="ra-compare-scroll">
        <div className="ra-compare-row head" style={grid}>
          <span />
          {cols.map((c) => {
            const inner = (
              <>
                <span className="ra-avatar" style={{ background: c.color }}>{c.initial}</span>
                <b>{c.who}</b>
                <span className="ra-compare-title">{c.title}</span>
              </>
            );
            return onPick ? (
              <button key={c.key} type="button" className={`ra-compare-col ${sel(c) ? "on" : ""}`} onClick={() => onPick(c)}>{inner}</button>
            ) : (
              <div key={c.key} className="ra-compare-col">{inner}</div>
            );
          })}
        </div>
        {rows.map((r) => (
          <div key={r.label} className="ra-compare-row" style={grid}>
            <span className="ra-compare-label">{r.label}</span>
            {r.cells.map((c, i) => <span key={i} className={`ra-cell ${c.best ? "best" : ""} ${sel(cols[i]) ? "picked" : ""}`}>{c.text}</span>)}
          </div>
        ))}
        {onPick && (
          <div className="ra-compare-row vote" style={grid}>
            <span className="ra-compare-label">Mon vote</span>
            {cols.map((c) => (
              <button key={c.key} type="button" className={`ra-radio ${sel(c) ? "on" : ""}`} aria-label={`Voter pour : ${c.title}`} aria-pressed={sel(c)} onClick={() => onPick(c)}>{sel(c) ? "✓" : ""}</button>
            ))}
          </div>
        )}
      </div>
      {!cols.length && <p className="ra-muted small" style={{ margin: 8 }}>Aucune idée pour l'instant.</p>}
    </div>
  );
}

function StepCompare({ room, team, act }: { room: RoomView; team: TeamView; act: Act }) {
  const [edit, setEdit] = useState(false);
  if (edit) return <StepIdea room={room} team={team} act={act} onBack={() => setEdit(false)} />;
  const color = teamColors(room, team);
  const plans = room.proposals.filter((p) => p.teamId === team.id);
  const cols: Col[] = plans.map((p: ProposalView) => ({
    key: p.id, who: `${p.author}${p.playerId === room.me?.id ? " (toi)" : ""}`, initial: p.author.slice(0, 1).toUpperCase(), color: color(p.playerId),
    title: titleOf(p.buildings), buildings: p.buildings, choice: p.buildings.length ? p.id : "none",
  }));
  const rows = compareRows(room, team, cols, true);
  const silent = room.players.filter((p) => p.teamId === team.id && !plans.some((x) => x.playerId === p.id));
  return (
    <main className="ra-main">
      <div className="ra-col">
        <h1 className="ra-h1">Comparez {cols.length > 1 ? `les ${cols.length} idées` : "les idées"}</h1>
        <span className="ra-muted small">En doré : la meilleure idée sur chaque ligne.</span>
      </div>
      <CompareTable room={room} team={team} cols={cols} rows={rows} />
      {silent.length > 0 && <span className="ra-muted small">Pas encore d'idée : {silent.map((p) => p.name).join(", ")}</span>}
      <div className="ra-note" style={{ marginTop: "auto" }}>
        Le tableau ne choisit pas pour vous : <b>discutez-en à voix haute</b>, puis chacun votera à l'étape suivante.
      </div>
      <button type="button" className="ra-btn-outline wide" onClick={() => setEdit(true)}>Modifier mon idée</button>
    </main>
  );
}

function StepVote({ room, team, act }: { room: RoomView; team: TeamView; act: Act }) {
  const { busy, err, run } = useRun(act);
  const color = teamColors(room, team);
  const ideas = room.proposals.filter((p) => p.teamId === team.id);
  const savers = ideas.filter((p) => !p.buildings.length);
  const cols: Col[] = [
    ...ideas.filter((p) => p.buildings.length).map((p) => ({
      key: p.id, who: `${p.author}${p.playerId === room.me?.id ? " (toi)" : ""}`, initial: p.author.slice(0, 1).toUpperCase(), color: color(p.playerId),
      title: titleOf(p.buildings), buildings: p.buildings, choice: p.id,
    })),
    {
      key: "none", who: savers.length ? savers.map((p) => p.author).join(", ") : "Ne rien acheter", initial: savers.length ? savers[0].author.slice(0, 1).toUpperCase() : "€",
      color: savers.length ? color(savers[0].playerId) : "#c9d3bf", title: "Économiser", buildings: [], choice: "none",
    },
  ];
  const rows = compareRows(room, team, cols, false);
  const myVote = room.me?.vote ?? null;
  const [pick, setPick] = useState<string | null>(myVote);
  useEffect(() => { if (myVote) setPick(myVote); }, [myVote]);
  const picked = cols.find((c) => c.choice === pick);
  /** toucher une idée suffit : le vote part tout de suite (refusé : on revient au vote enregistré) */
  const choose = async (choice: string) => {
    setPick(choice);
    if (!(await run({ action: "vote", choice }))) setPick(room.me?.vote ?? null);
  };
  const sent = !!pick && pick === myVote;
  const voters = room.players.filter((p) => p.teamId === team.id);
  return (
    <main className="ra-main">
      <div className="ra-row between" style={{ gap: 8 }}>
        <h1 className="ra-h1">Votez pour une idée</h1>
        <div className="ra-voters" aria-label={`${team.voted} sur ${voters.length} ont voté`}>
          {voters.slice(0, 6).map((p) => (
            <span key={p.id} className={`ra-voter ${team.votedIds.includes(p.id) ? "yes" : ""}`} title={p.name}>{p.name.slice(0, 1).toUpperCase()}</span>
          ))}
          <span className="ra-muted small">{team.voted}/{voters.length}</span>
        </div>
      </div>
      <CompareTable room={room} team={team} cols={cols} rows={rows} pick={pick} onPick={(c) => choose(c.choice)} compact />
      <div className="ra-col" style={{ marginTop: "auto", gap: 8 }}>
        {err && <span className="ra-err">{err}</span>}
        <div className={sent ? "ra-btn-sent ra-vote-status" : "ra-note center"} role="status">
          {!picked ? "Touche une idée dans le tableau pour voter" : sent ? `✅ Vote enregistré : ${picked.title}` : busy ? "Enregistrement…" : `Vote pour : ${picked.title}`}
        </div>
        <span className="ra-muted small center">Vote secret, enregistré dès que tu touches une idée. Égalité : l'idée la moins chère gagne. Tu peux changer ton vote jusqu'à la fin de l'étape.</span>
      </div>
    </main>
  );
}

/* ------------------------------ carte : déplaçable / zoomable, ou ajustée au cadre ------------------------------ */

function useBoxSize(ref: React.RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState({ w: 360, h: 300 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/** Position d'une parcelle dans le calque de la carte, à l'échelle k. */
const cellPx = (i: number, k: number) => {
  const c = cellCenter(i);
  return { x: (c.sx - MAP_VIEW.x) * k, y: (c.sy - MAP_VIEW.y) * k };
};

/** Carte de la commune dans un cadre, toujours zoomable au pincement (ou à la molette) et déplaçable au doigt.
 *  `pan` = départ zoomé et centré sur `focus` (placement) ; sinon départ sur la carte entière. */
function MapFrame({ pan: closeUp, focus, children, overlay, legend }: {
  pan?: boolean; focus?: number | null; children: (k: number) => React.ReactNode; overlay?: React.ReactNode; legend?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const size = useBoxSize(box);
  const fit = Math.max(0.05, Math.min(size.w / MAP_VIEW.w, size.h / MAP_VIEW.h));
  const kMax = Math.max(fit * 3, 0.6);
  const clampK = (v: number) => Math.min(kMax, Math.max(fit, v));
  /** échelle choisie au pincement (null : zoom de départ) */
  const [zoom, setZoom] = useState<number | null>(null);
  const pan = true;
  const k = clampK(zoom ?? (closeUp ? Math.max(fit * 1.5, 0.3) : fit));
  const W = MAP_VIEW.w * k, H = MAP_VIEW.h * k;
  const clampAt = (x: number, y: number, kk: number) => {
    const w = MAP_VIEW.w * kk, h = MAP_VIEW.h * kk;
    return {
      x: w <= size.w ? (size.w - w) / 2 : Math.min(0, Math.max(size.w - w, x)),
      y: h <= size.h ? (size.h - h) / 2 : Math.min(0, Math.max(size.h - h, y)),
    };
  };
  const clamp = (x: number, y: number) => clampAt(x, y, k);
  const [off, setOff] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const c = focus != null ? cellPx(focus, k) : { x: W / 2, y: H / 2 };
    setOff(clamp(size.w / 2 - c.x, size.h / 2 - c.y));
    // le zoom au pincement garde sa propre position : on ne recentre qu'au changement de parcelle ou de cadre
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, size.w, size.h]);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null);
  const moved = useRef(false);
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; k: number; mx: number; my: number } | null>(null);
  /** zoome à l'échelle kk en gardant le point (mx, my) de la carte sous (px, py) dans le cadre */
  const zoomAt = (kk: number, px: number, py: number, mx: number, my: number) => {
    const k1 = clampK(kk);
    setZoom(k1);
    setOff(clampAt(px - mx * k1, py - my * k1, k1));
  };
  const local = (x: number, y: number) => {
    const r = box.current!.getBoundingClientRect();
    return { x: x - r.left, y: y - r.top };
  };
  const two = () => {
    const [p, q] = [...pts.current.values()];
    return { d: Math.hypot(p.x - q.x, p.y - q.y) || 1, ...local((p.x + q.x) / 2, (p.y + q.y) / 2) };
  };
  const release = (id: number) => {
    pts.current.delete(id);
    if (pts.current.size < 2) pinch.current = null;
    drag.current = null;
  };
  const o = pan ? off : clamp(0, 0);
  return (
    <div
      ref={box}
      className={`ra-map ${pan ? "pan" : ""}`}
      onPointerDown={pan ? (e) => {
        pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pts.current.size === 2) {
          // deux doigts : pincement, le glisser s'arrête et le toucher ne compte pas comme un clic
          const t = two();
          pinch.current = { d: t.d, k, mx: (t.x - off.x) / k, my: (t.y - off.y) / k };
          drag.current = null;
          moved.current = true;
        } else if (pts.current.size === 1) {
          drag.current = { x: e.clientX, y: e.clientY, ox: off.x, oy: off.y, moved: false };
          moved.current = false;
        }
      } : undefined}
      onPointerMove={pan ? (e) => {
        if (!pts.current.has(e.pointerId)) return;
        pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const p = pinch.current;
        if (p && pts.current.size >= 2) {
          const t = two();
          zoomAt(p.k * (t.d / p.d), t.x, t.y, p.mx, p.my);
          return;
        }
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 6) return;
        d.moved = moved.current = true;
        setOff(clamp(d.ox + dx, d.oy + dy));
      } : undefined}
      onPointerUp={pan ? (e) => release(e.pointerId) : undefined}
      onPointerCancel={pan ? (e) => release(e.pointerId) : undefined}
      onPointerLeave={pan ? (e) => release(e.pointerId) : undefined}
      onWheel={pan ? (e) => {
        const c = local(e.clientX, e.clientY);
        zoomAt(k * Math.exp(-e.deltaY * 0.0015), c.x, c.y, (c.x - off.x) / k, (c.y - off.y) / k);
      } : undefined}
      onClickCapture={pan ? (e) => { if (moved.current) { e.stopPropagation(); e.preventDefault(); moved.current = false; } } : undefined}
    >
      <div className="ra-map-layer" style={{ width: W, height: H, transform: `translate(${o.x}px, ${o.y}px)` }}>{children(k)}</div>
      {legend && (
        <div className="ra-legend">
          <span><i style={{ background: "#3fbf4a" }} />bonus</span>
          <span><i style={{ background: "#f39a1e" }} />risque</span>
          <span><i style={{ background: "#c0392b" }} />impossible</span>
        </div>
      )}
      {overlay}
    </div>
  );
}

const isoStyle = (k: number): React.CSSProperties => ({ width: MAP_VIEW.w * k, maxWidth: "none", margin: 0 });

/* ------------------------------ 6. Placement : la carte zoomée ------------------------------ */

function StepPlacement({ room, team, act }: { room: RoomView; team: TeamView; act: Act }) {
  const { busy, err, run, setErr } = useRun(act);
  const [sel, setSel] = useState<string | null>(null);
  const [rot, setRot] = useState(0);
  const dir: Dir = rot % 2 ? "y" : "x";
  const flip = rot >= 2;
  const [cursor, setCursor] = useState<number | null>(null);
  const item = team.reserve.find((x) => x.id === sel) ?? null;
  useEffect(() => {
    if (!item && team.reserve.length) setSel((team.reserve.find((x) => !team.drafts[x.id]) ?? team.reserve[0]).id);
  }, [item, team.reserve, team.drafts]);
  useEffect(() => setCursor(null), [sel]);
  const drafts = Object.entries(team.drafts).map(([id, d]) => ({ id, b: team.reserve.find((x) => x.id === id)?.b ?? ("parc" as BuildingId), cells: d.cells, flip: d.flip, label: d.byName }));
  const others: Placed[] = useMemo(() => [...team.buildings, ...drafts.filter((d) => d.id !== sel)], [team.buildings, drafts, sel]);
  const cells = item && cursor !== null ? cellsFor(item.b, cursor, dir) : null;
  const allPlaced = team.reserve.length > 0 && team.reserve.every((x) => team.drafts[x.id]);
  const isPlacer = team.placer === room.me?.id;
  const mine = item ? team.drafts[item.id] : undefined;
  const focus = cursor ?? mine?.cells[0] ?? null;
  const teamLike = { territory: team.territory, variant: team.variant, population: team.population, buildings: others };
  const p = item && cells ? preview(teamLike, item.b, cells, others) : null;

  // ce que le placement change pour les habitants de l'année
  const lines: string[] = [];
  if (p?.ok && item) {
    for (const g of p.gained.slice(0, 2)) lines.push(`${g.good ? "" : "Attention : "}${g.text} (${indText(g.ind)}${g.money ? `${Object.keys(g.ind).length ? " · " : ""}${kSigned(g.money)}/an` : ""})`);
    if (p.risk) lines.push(`Parcelle à risque : ${p.risk}`);
    const t0 = { ...teamLike }, t1 = { ...teamLike, buildings: [...others, { id: "?p", b: item.b, cells: cells ?? [] }] };
    const s0 = computeStats(t0, team.mods), s1 = computeStats(t1, team.mods);
    const come = room.profiles.filter((x) => !checkProfile(x, t0, s0).ok && checkProfile(x, t1, s1).ok);
    const lost = room.profiles.filter((x) => checkProfile(x, t0, s0).ok && !checkProfile(x, t1, s1).ok);
    if (come.length) lines.push(`${come.map((x) => `${PROFILES[x].name} (+${PROFILES[x].people})`).join(", ")} pourrai${come.length > 1 ? "en" : ""}t venir`);
    if (lost.length) lines.push(`${lost.map((x) => PROFILES[x].name).join(", ")} ne viendrai${lost.length > 1 ? "en" : ""}t plus`);
    if (!lines.length) lines.push(`${indText(BUILDINGS[item.b].effects) || "Pas d'effet"}${BUILDINGS[item.b].income ? ` · +${kEuros(BUILDINGS[item.b].income)}/an` : ""} · pas de bonus de voisinage ici`);
  }
  const title = !p ? null : !p.ok ? "Impossible ici" : p.tone === "good" ? "Bonne place" : p.tone === "bad" ? "Attention à cette place" : "Place correcte";
  const toneClass = !p ? "" : !p.ok ? "no" : p.tone;

  const map = (
    <MapFrame pan focus={focus} legend={isPlacer && !!item}>
      {(k) => (
        <IsoMap
          territory={team.territory}
          variant={team.variant}
          buildings={team.buildings}
          drafts={drafts.filter((d) => !(isPlacer && item && d.id === item.id && cursor !== null))}
          placing={isPlacer && item ? { b: item.b, dir, flip, others, population: team.population } : null}
          cursor={isPlacer ? cells : null}
          onCell={isPlacer && item ? (i) => { setErr(null); setCursor(i); } : undefined}
          style={isoStyle(k)}
          people={team.population}
        />
      )}
    </MapFrame>
  );

  if (!team.reserve.length)
    return (
      <>
        {map}
        <main className="ra-main grow0">
          <div className="ra-note">{room.pending?.find((x) => x.teamId === team.id)?.bought.length ? "✅ Vos bâtiments sont construits : attendez la suite." : "Rien à placer cette année."}</div>
        </main>
      </>
    );

  const n = team.reserve.length;
  const idx = item ? team.reserve.findIndex((x) => x.id === item.id) : 0;
  const nextItem = () => setSel(team.reserve[(idx + 1) % n].id);

  if (!isPlacer)
    return (
      <>
        {map}
        <main className="ra-main grow0">
          <div className="ra-note"><b>{team.placerName ?? "L'architecte"}</b> place les bâtiments : regarde la carte en direct et conseille-le à voix haute.</div>
          <div className="ra-col" style={{ gap: 6 }}>
            {team.reserve.map((x) => (
              <div key={x.id} className="ra-item">
                <BuildingIcon b={x.b} size={44} />
                <span className="ra-item-text"><b>{BUILDINGS[x.b].name}</b><span className="ra-item-fx">{team.drafts[x.id] ? "placé, pas encore validé" : "à placer"}{BUILDINGS[x.b].size === 2 ? " · 2 parcelles" : ""}</span></span>
              </div>
            ))}
          </div>
        </main>
      </>
    );

  return (
    <>
      {map}
      <main className="ra-main grow0">
        {item && (
          <div className="ra-item">
            <BuildingIcon b={item.b} size={44} />
            <span className="ra-item-text">
              <b>{BUILDINGS[item.b].name}</b>
              <span className="ra-item-fx">{allPlaced ? "Tout est placé : appuie sur Valider quand c'est bon" : mine && cursor === null ? "Placé : touche une autre parcelle pour le déplacer" : "Touche une parcelle sur la carte"}</span>
            </span>
            {BUILDINGS[item.b].size === 2 && <button type="button" className="ra-mini" onClick={() => setRot((rot + 1) % 4)} aria-label="Tourner le bâtiment">↻ {["↘", "↙", "↖", "↗"][rot]}</button>}
            {n > 1 ? <button type="button" className="ra-mini" onClick={nextItem} aria-label="Bâtiment suivant">{idx + 1} / {n} ▸</button> : <span className="ra-muted small">1 / 1</span>}
          </div>
        )}
        {p && (
          <div className={`ra-preview ${toneClass}`}>
            <b>{title}</b>
            {!p.ok ? <span>{p.reason}</span> : lines.slice(0, 3).map((l, i) => <span key={i}>{l}</span>)}
          </div>
        )}
        {err && <span className="ra-err">{err}</span>}
        <div className="ra-row" style={{ gap: 8 }}>
          {item && cursor !== null ? (
            <button type="button" className="ra-btn-gold" disabled={busy || !cells || !p?.ok} onClick={async () => {
              if (!(await run({ action: "place", item: item.id, cell: cursor, dir, flip }))) return;
              setCursor(null);
              const next = team.reserve.find((x) => x.id !== item.id && !team.drafts[x.id]);
              if (next) setSel(next.id);
            }}>Placer ici</button>
          ) : (
            <button type="button" className="ra-btn-green" disabled={busy || !allPlaced} onClick={() => run({ action: "approve" })}>Valider le placement</button>
          )}
        </div>
        {item && mine && cursor === null && (
          <button type="button" className="ra-link" disabled={busy} onClick={() => run({ action: "unplace", item: item.id })}>↩ Remettre {BUILDINGS[item.b].name} dans la réserve</button>
        )}
      </main>
    </>
  );
}

/* ------------------------------ 7. Installation : l'arrivée sur la carte ------------------------------ */

function yearRecord(room: RoomView, teamId: string) {
  return room.pending?.find((x) => x.teamId === teamId) ?? (room.rounds.at(-1)?.round === room.round ? room.rounds.at(-1)!.teams.find((x) => x.teamId === teamId) : undefined);
}

function StepSettle({ room, team }: { room: RoomView; team: TeamView }) {
  const tr = yearRecord(room, team.id);
  const before = tr?.before.population ?? team.population;
  const cap = team.stats.capacity;
  const free = Math.max(0, cap - team.population);
  const fresh = team.buildings.filter((b) => tr?.bought.includes(b.b)).map((b) => b.id);
  // les nouveaux venus se posent sur les bâtiments de l'année (sinon sur les logements, sinon au centre)
  const spots = [...team.buildings.filter((b) => fresh.includes(b.id)), ...team.buildings.filter((b) => b.b === "logements"), ...team.buildings].map((b) => b.cells[0]);
  const came = (tr?.arrivals ?? []).filter((a) => a.profile) as { profile: ProfileId; people: number }[];
  const crowd = (tr?.arrivals ?? []).filter((a) => !a.profile).reduce((s, a) => s + a.people, 0);
  return (
    <>
      <MapFrame overlay={<span className="ra-map-tag">{came.length || crowd ? "Ils emménagent !" : "Personne n'arrive cette année"}</span>}>
        {(k) => (
          <>
            <IsoMap territory={team.territory} variant={team.variant} buildings={team.buildings} fresh={fresh} style={isoStyle(k)} people={team.population} />
            {came.map((a, i) => {
              const c = cellPx(spots[i] ?? 24, k);
              return (
                <div key={a.profile} className="ra-arrival" style={{ left: c.x + (i % 2 ? 6 : -40), top: c.y - 30 + i * 6 }}>
                  <Portrait p={a.profile} size={48} />
                  <span>+{a.people}</span>
                </div>
              );
            })}
          </>
        )}
      </MapFrame>
      <main className="ra-main grow0">
        <section className="ra-panel">
          <div className="ra-row between" style={{ alignItems: "baseline" }}>
            <span className="ra-kicker gold">Habitants</span>
            <span><span className="ra-muted">{before} →</span> <b className="ra-big">{team.population}</b> <b className="ra-up">{sgn(team.population - before)}</b></span>
          </div>
          <div className="ra-bar two">
            <div style={{ width: `${cap ? (Math.min(before, cap) / cap) * 100 : 0}%`, background: "#7fae6e" }} />
            <div style={{ width: `${cap ? (Math.max(0, team.population - before) / cap) * 100 : 0}%` }} />
          </div>
          <span className="ra-muted small">{free <= 5 ? `Plus que ${free} ${plural(free, "place libre", "places libres")} sur ${cap} : pensez aux logements.` : `${free} places de logement libres sur ${cap}.`}</span>
        </section>
        {crowd > 0 && <div className="ra-person-row ok"><span className="ra-portrait emoji" style={{ width: 44, height: 44, fontSize: 24 }} aria-hidden="true">🚚</span><span className="ra-item-text"><b>Des citadins</b><span className="ra-why ok">Grâce à l'événement de l'année</span></span><span className="ra-tag ok">+{crowd} · arrivent</span></div>}
        {room.profiles.map((p) => {
          const ok = came.some((a) => a.profile === p);
          const miss = tr?.missed.find((m) => m.profile === p);
          return (
            <div key={p} className={`ra-person-row ${ok ? "ok" : ""}`}>
              <Portrait p={p} size={44} gray={!ok} />
              <span className="ra-item-text">
                <b>{PROFILES[p].name}</b>
                <span className={`ra-why ${ok ? "ok" : ""}`}>{ok ? "Toutes ses conditions étaient réunies" : miss ? `Il manquait : ${miss.reasons.map((r) => noEmoji(r).replace(/\s*\(vous : .+\)$/, "")).join(", ")}` : "Pas cette année"}</span>
              </span>
              <span className={`ra-tag ${ok ? "ok" : ""}`}>{ok ? `+${PROFILES[p].people} · arrive` : "va ailleurs"}</span>
            </div>
          );
        })}
      </main>
    </>
  );
}

/* ------------------------------ 8. Bilan : la carte de fin d'année ------------------------------ */

function StepSummary({ room, team }: { room: RoomView; team: TeamView }) {
  const tr = yearRecord(room, team.id);
  const after = tr?.after ?? { ind: team.stats.ind, budget: team.budget, population: team.population, score: team.score };
  const before = tr?.before ?? after;
  const ranked = [...room.teams].sort((a, b) => b.score - a.score);
  const rank = ranked.findIndex((t) => t.id === team.id) + 1;
  const last = room.rounds.at(-1);
  const prev = last && room.round > 1 ? [...last.teams].sort((a, b) => b.before.score - a.before.score).findIndex((x) => x.teamId === team.id) + 1 : 0;
  const move = prev ? prev - rank : 0;
  const fresh = team.buildings.filter((b) => tr?.bought.includes(b.b)).map((b) => b.id);
  const bought = tr?.bought ?? [];
  const arrivals = tr?.arrivals ?? [];
  const people = arrivals.reduce((s, a) => s + a.people, 0);
  const spent = Math.max(0, before.budget + (tr?.income ?? 0) + (tr?.grant ?? 0) + (tr?.eventMoney ?? 0) - after.budget);
  const bestInd = INDICATORS.map((k) => ({ k, d: after.ind[k] - before.ind[k] })).sort((a, b) => b.d - a.d)[0];
  const E = room.event ? EVENTS[room.event] : null;
  const callouts = [
    bought.length ? { cls: "a", color: "#f2c35b", title: `Nouveau : ${bought.map((b) => BUILDINGS[b].name.toLowerCase()).join(", ")}`, text: bought.reduce((s, b) => s + BUILDINGS[b].income, 0) ? `+${kEuros(bought.reduce((s, b) => s + BUILDINGS[b].income, 0))} par an` : indText(BUILDINGS[bought[0]].effects) } : null,
    people ? { cls: "b", color: "#3fbf4a", title: `+${people} habitants`, text: arrivals.map((a) => (a.profile ? PROFILES[a.profile].name.toLowerCase() : "des citadins")).join(", ") } : null,
    E && tr?.eventMoney ? { cls: "c", color: tr.eventMoney < 0 ? "#e0703f" : "#3fbf4a", title: E.name, text: money(tr.eventMoney) } : null,
  ].filter(Boolean) as { cls: string; color: string; title: string; text: string }[];
  const tiles = [
    { l: "Points", v: String(after.score), d: after.score - before.score, t: sgn(after.score - before.score) },
    { l: "Habitants", v: String(after.population), d: after.population - before.population, t: sgn(after.population - before.population) },
    { l: "Budget", v: kEuros(after.budget), d: after.budget - before.budget, t: kSigned(after.budget - before.budget) },
  ];
  const facts = [
    bestInd && bestInd.d > 0 ? { l: IND_INFO[bestInd.k].name, v: `${before.ind[bestInd.k]} → ${after.ind[bestInd.k]}`, good: true } : { l: "Indicateurs", v: "stables", good: false },
    { l: "Revenus des bâtiments", v: `+${kEuros(tr?.income ?? 0)}`, good: true },
    ...(tr?.grant ? [{ l: "Dotation de l'État", v: `+${kEuros(tr.grant)}`, good: true }] : []),
    { l: "Achats", v: spent ? `−${kEuros(spent)}` : "aucun", good: !spent },
    { l: "Logements libres", v: `${Math.max(0, team.stats.capacity - after.population)} sur ${team.stats.capacity}`, good: team.stats.capacity - after.population > 5 },
  ];
  const podium = [ranked[1], ranked[0], ranked[2]].filter(Boolean);
  const height = (t: TeamView) => [72, 52, 38][ranked.indexOf(t)] ?? 30;
  const sup = (n: number) => (n === 1 ? "er" : "e");
  return (
    <>
      <MapFrame
        overlay={
          <>
            {callouts.map((c) => (
              <div key={c.cls} className={`ra-callout ${c.cls}`}>
                <span className="ra-callout-dot" style={{ background: c.color }} />
                <span className="ra-item-text"><b>{c.title}</b><span>{c.text}</span></span>
              </div>
            ))}
            <div className="ra-rank" role="img" aria-label={`Ma place : ${rank}${sup(rank)} sur ${ranked.length}${move ? `, ${Math.abs(move)} ${plural(Math.abs(move), "place")} ${move > 0 ? "gagnée" : "perdue"}${Math.abs(move) > 1 ? "s" : ""}` : ""}`}>
              <div className="ra-rank-circle"><b>{rank}<sup>{sup(rank)}</sup></b><span>sur {ranked.length}</span></div>
              {move !== 0 && <span className={`ra-rank-move ${move > 0 ? "up" : "down"}`}>{move > 0 ? "▲" : "▼"} {Math.abs(move)} {plural(Math.abs(move), "place")}</span>}
            </div>
          </>
        }
      >
        {(k) => <IsoMap territory={team.territory} variant={team.variant} buildings={team.buildings} fresh={fresh} style={isoStyle(k)} people={team.population} />}
      </MapFrame>
      <main className="ra-main grow0" style={{ gap: 8 }}>
        <div className="ra-tiles">
          {tiles.map((t) => (
            <div key={t.l}><span>{t.l}</span><b>{t.v}</b><small className={t.d > 0 ? "ra-up" : t.d < 0 ? "ra-down" : "ra-muted"}>{t.d ? t.t : "="}</small></div>
          ))}
        </div>
        <div className="ra-facts">
          {facts.map((f) => <div key={f.l}><span>{f.l}</span><b className={f.good ? "ra-up" : "ra-down"}>{f.v}</b></div>)}
        </div>
        <section className="ra-podium-box">
          <span className="ra-kicker gold">Podium de la classe</span>
          <div className="ra-podium">
            {podium.map((t) => {
              const r = ranked.indexOf(t) + 1;
              return (
                <div key={t.id} className={`ra-step ${t.id === team.id ? "me" : ""}`}>
                  <b className="ra-step-name">{t.name}{t.id === team.id ? " (vous)" : ""}</b>
                  <span className="ra-step-pts">{t.score} pts</span>
                  <div className={`ra-step-block r${r}`} style={{ height: height(t) }}>{r}</div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </>
  );
}
