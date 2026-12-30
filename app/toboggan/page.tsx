"use client";
/** Splash Toboggan (jeu solo) : accueil, « Mon nageur », cartes, classement, descente et arrivée. Une seule cagnotte pour les nageurs et les cartes. */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Result } from "@/components/toboggan/Play";
import SplashRanking from "@/components/toboggan/Ranking";
import { choose, finish, load, start, type Ticket } from "@/components/toboggan/store";
import { useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { listen, play } from "@/lib/sound/engine";
import { MAPS, mapOf, nextMap, SKINS, skinOf, type MapDef, type Save, type SkinGroup } from "@/lib/toboggan/game";

const Play = dynamic(() => import("@/components/toboggan/Play"), { ssr: false, loading: () => <div className="tb-center"><i className="tb-coin big" /></div> });
type Screen = "home" | "skins" | "maps" | "rank" | "play" | "over";
const img = (n: string) => `/toboggan/${n}.webp`;

export default function TobogganPage() {
  const { t, lang } = useLang(), en = lang === "en" ? 1 : 0, { session } = useSession();
  const num = (n: number) => n.toLocaleString(en ? "en-GB" : "fr-FR");
  const [save, setSave] = useState<Save | null>(null), [screen, setScreen] = useState<Screen>("home"), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState<Ticket | null>(null), [turn, setTurn] = useState(0), [over, setOver] = useState<(Result & { record: boolean; counted: boolean; sending: boolean }) | null>(null);
  const [group, setGroup] = useState<SkinGroup>("hommes"), [look, setLook] = useState("h1"), [ask, setAsk] = useState<MapDef | null>(null), [won, setWon] = useState<MapDef | null>(null), [rules, setRules] = useState(false);
  const working = useRef(false);

  const reload = useCallback(() => { if (session) { setErr(""); load(session).then(setSave, (e: Error) => setErr(e.message)); } }, [session]);
  useEffect(reload, [reload]);
  useEffect(listen, []);

  /** Une demande à la fois : un double appui n'achète pas et ne lance pas deux fois. */
  async function once(f: () => Promise<void>) {
    if (working.current) return;
    working.current = true; setBusy(true); setErr("");
    try { await f(); } catch (e) { setErr(e instanceof Error ? e.message : t("Serveur injoignable.", "Server unreachable.")); } finally { working.current = false; setBusy(false); }
  }
  const go = () => once(async () => { if (!session || !save) return; const k = await start(session, save.map); setOver(null); setTicket(k); setTurn((n) => n + 1); setScreen("play"); });
  const pick = (kind: "skin" | "map", id: string, buy: boolean, then?: () => void) => once(async () => { if (!session) return; setSave(await choose(session, kind, id, buy)); play([buy ? "levelup" : "pop"]); then?.(); });
  async function land(r: Result) {
    if (!session || !ticket) return;
    setOver({ ...r, record: false, counted: true, sending: true }); setScreen("over");
    // réseau coupé un instant : on réessaie avant d'abandonner (le serveur ne compte une descente qu'une fois)
    for (let n = 0; ; n++) {
      try { const k = await finish(session, ticket, r.dist, r.coins); setSave(k.save); setOver({ ...r, record: k.record, counted: true, sending: false }); if (k.record) play(["win"]); return; }
      catch (e) {
        if (n < 3 && !(e as { status?: number }).status) { await new Promise((w) => setTimeout(w, 1200 * (n + 1))); continue; }
        setErr(e instanceof Error ? e.message : ""); setOver({ ...r, record: false, counted: false, sending: false }); return;
      }
    }
  }

  if (!save) return <main className="tb" style={{ backgroundImage: `url(${img("fond-piscine")})` }}><div className="tb-center">{err ? <><p className="tb-panel">{err}</p><button className="tb-btn yellow" onClick={reload}>{t("Réessayer", "Try again")}</button></> : <i className="tb-coin big" />}</div></main>;
  if (screen === "play" && ticket) return <main className="tb"><Play key={turn} map={ticket.map} seed={ticket.seed} skin={save.skin} hint={save.runs < 2} onEnd={land} onRestart={go} onQuit={() => setScreen("home")} /></main>;

  const next = nextMap(save), purse = <div className="tb-chip"><i className="tb-coin" /><span>{num(save.coins)}</span></div>;
  const back = <button className="tb-round" aria-label={t("Retour", "Back")} onClick={() => { setErr(""); setScreen("home"); }}>‹</button>;
  const oops = err && <p className="tb-err" role="alert">{err}</p>;
  const shown = skinOf(look)!, has = save.skins.includes(look);
  const price = (n: number) => <><i className="tb-coin" />{num(n)}</>;

  return (
    <main className="tb" style={{ backgroundImage: `url(${img(`fond-${screen === "maps" && won ? won.id : save.map}`)})` }}>
      {screen === "home" && <div className="tb-screen home">
        <header><Link className="tb-round" href="/jeux?cat=action" aria-label={t("Retour aux jeux", "Back to games")}>‹</Link>{purse}</header>
        <h1 className="tb-logo"><span>Splash</span><span>Toboggan</span></h1>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="tb-hero" src={img(`face-${save.skin}`)} alt={skinOf(save.skin)!.name[en]} />
        <div className="tb-actions">
          <button className="tb-btn yellow huge" disabled={busy} onClick={go}>{t("Jouer", "Play")}</button>
          <p className="tb-where">{mapOf(save.map)!.name[en]}{save.best[save.map] ? ` · ${t("Record", "Best")} : ${num(save.best[save.map]!)} m` : ""}</p>
          <button className="tb-btn blue" onClick={() => { setLook(save.skin); setGroup(skinOf(save.skin)!.group); setScreen("skins"); }}>{t("Mon nageur", "My swimmer")}</button>
          <button className="tb-btn blue" onClick={() => { setWon(null); setScreen("maps"); }}>{t("Cartes", "Maps")}</button>
          <div className="tb-two"><button className="tb-btn blue" onClick={() => setScreen("rank")}>{t("Classement", "Ranking")}</button><button className="tb-btn blue" onClick={() => setRules(true)}>{t("Règles", "Rules")}</button></div>
          {oops}
          {session && !session.student?.id && <p className="tb-note">{t("Sans compte élève, tes pièces restent sur cet appareil et tu n'es pas au classement.", "Without a student account, your coins stay on this device and you are not in the ranking.")}</p>}
        </div>
      </div>}

      {screen === "skins" && <div className="tb-screen skins">
        <header>{back}<h1 className="tb-title">{t("Mon nageur", "My swimmer")}</h1>{purse}</header>
        <div className="tb-tabs" role="tablist">{([["hommes", "Hommes", "Men"], ["femmes", "Femmes", "Women"], ["animaux", "Animaux", "Animals"]] as const).map(([k, fr, uk]) => <button key={k} role="tab" aria-selected={group === k} onClick={() => { setGroup(k); setLook(SKINS.find((s) => s.group === k && s.id === save.skin)?.id ?? SKINS.find((s) => s.group === k)!.id); }}>{t(fr, uk)}</button>)}</div>
        <div className="tb-stage">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={look} src={img(`face-${look}`)} alt="" /><b>{shown.name[en]}</b>
        </div>
        <div className="tb-shelf">
          <div className="tb-grid">{SKINS.filter((s) => s.group === group).map((s) => (
            <button key={s.id} className={`${s.id === look ? "on " : ""}${save.skins.includes(s.id) ? "mine" : s.price > save.coins ? "far" : ""}`} aria-pressed={s.id === look} aria-label={s.name[en]} onClick={() => setLook(s.id)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img(`face-${s.id}`)} alt="" loading="lazy" /><small>{save.skins.includes(s.id) ? "✓" : price(s.price)}</small>
            </button>))}</div>
          {oops}
          {save.skin === look ? <button className="tb-btn green" disabled>{t("Choisi", "Selected")}</button>
            : has ? <button className="tb-btn green" disabled={busy} onClick={() => pick("skin", look, false)}>{t("Choisir", "Select")}</button>
              : <button className="tb-btn yellow" disabled={busy || save.coins < shown.price} onClick={() => pick("skin", look, true)}>{save.coins < shown.price ? <>{t("Il te manque", "You need")} {price(shown.price - save.coins)}</> : <>{t("Acheter", "Buy")} {price(shown.price)}</>}</button>}
        </div>
      </div>}

      {screen === "maps" && !won && <div className="tb-screen maps">
        <header>{back}<h1 className="tb-title">{t("Choisis ta carte", "Choose your map")}</h1>{purse}</header>
        {oops}
        <ul className="tb-list">{MAPS.map((m, i) => { const mine = save.maps.includes(m.id); return (
          <li key={m.id}><button className={`${save.map === m.id ? "on" : ""}${mine ? "" : " lock"}`} disabled={busy} onClick={() => (mine ? pick("map", m.id, false) : setAsk(m))}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img(`carte-${m.id}`)} alt="" />
            <span><b>{m.name[en]}</b><span className="tb-drops" aria-label={t(`Difficulté ${i + 1} sur 7`, `Difficulty ${i + 1} out of 7`)}>{MAPS.map((_, k) => <i key={k} className={k <= i ? "on" : ""} />)}</span>{mine && !!save.best[m.id] && <small>{t("Record", "Best")} : {num(save.best[m.id]!)} m</small>}</span>
            <em>{mine ? (save.map === m.id ? "✓" : t("Choisir", "Select")) : price(m.price)}</em>
          </button></li>); })}</ul>
        <button className="tb-btn yellow" disabled={busy} onClick={go}>{t("Jouer", "Play")}</button>
      </div>}
      {screen === "maps" && won && <div className="tb-screen won">
        <header>{back}{purse}</header>
        <h1 className="tb-title big">{t("Nouvelle carte !", "New map!")}</h1>
        <div className="tb-conf" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 8) * 0.22}s`, background: ["#ffd23b", "#ff5fa8", "#3fcf5e", "#39c6ff"][i % 4] }} />)}</div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="tb-card" src={img(`carte-${won.id}`)} alt="" /><b className="tb-where">{won.name[en]}</b>
        {oops}
        <button className="tb-btn yellow huge" disabled={busy} onClick={go}>{t("Jouer", "Play")}</button>
      </div>}

      {screen === "rank" && <div className="tb-screen"><header>{back}<h1 className="tb-title">{t("Classement", "Ranking")}</h1><span className="tb-gap" /></header><SplashRanking first={save.map} /></div>}

      {screen === "over" && over && <div className="tb-screen over">
        <header><span className="tb-gap" />{purse}</header>
        <h1 className="tb-title big">{over.record ? t("Record !", "New best!") : t("Plouf !", "Splash!")}</h1>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className="tb-plouf"><img src={img(`face-${save.skin}`)} alt="" /><i /></div>
        <div className="tb-far">{num(Math.floor(over.dist))} m</div>
        {ticket && !over.record && !!save.best[ticket.map] && <p className="tb-where">{t("Record", "Best")} : {num(save.best[ticket.map]!)} m</p>}
        <div className="tb-gain"><i className="tb-coin" />+{over.counted ? over.coins : 0}</div>
        {!over.counted && <p className="tb-err" role="alert">{t("Cette descente n'a pas pu être enregistrée.", "This ride could not be saved.")} {err}</p>}
        {next && <button className="tb-next" onClick={() => { setErr(""); setWon(null); setScreen("maps"); }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img(`carte-${next.id}`)} alt="" /><span><b>{next.name[en]}</b><span className="tb-bar"><i style={{ width: `${Math.min(100, (save.coins / next.price) * 100)}%` }} /><em>{num(Math.min(save.coins, next.price))} / {num(next.price)}</em></span></span></button>}
        <button className="tb-btn yellow huge" disabled={busy || over.sending} autoFocus onClick={go}>{t("Rejouer", "Play again")}</button>
        <button className="tb-btn blue" disabled={over.sending} onClick={() => { setErr(""); setScreen("home"); }}>{t("Accueil", "Home")}</button>
      </div>}

      {ask && <div className="tb-veil" onClick={(e) => e.target === e.currentTarget && setAsk(null)}><div className="tb-panel" role="dialog" aria-modal="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="tb-card" src={img(`carte-${ask.id}`)} alt="" />
        <h2>{t("Débloquer", "Unlock")} {ask.name[en]} ?</h2>
        {save.coins < ask.price && <p>{t("Il te manque", "You still need")} <b>{num(ask.price - save.coins)}</b> {t("pièces.", "coins.")}</p>}
        <button className="tb-btn green" disabled={busy || save.coins < ask.price} onClick={() => { const m = ask; pick("map", m.id, true, () => { setAsk(null); setWon(m); }); }}>{t("Acheter", "Buy")} {price(ask.price)}</button>
        {oops}
        <button className="tb-btn white" onClick={() => setAsk(null)}>{t("Plus tard", "Later")}</button>
      </div></div>}
      {rules && <div className="tb-veil" onClick={(e) => e.target === e.currentTarget && setRules(false)}><div className="tb-panel" role="dialog" aria-modal="true">
        <h2 className="tb-title">{t("Règles", "Rules")}</h2>
        <ul className="tb-rules">
          <li>{t("Glisse ton doigt à gauche ou à droite pour pencher ton nageur. Sur ordinateur : la souris ou les flèches.", "Slide your finger left or right to lean your swimmer. On a computer: the mouse or the arrow keys.")}</li>
          <li>{t("Un virage te pousse vers l'extérieur : penche-toi du côté du virage, mais pas trop.", "A bend pushes you outwards: lean into it, but not too much.")}</li>
          <li>{t("Reste dans l'eau : elle monte à l'extérieur des virages. Hors de l'eau, tu ralentis.", "Stay in the water: it climbs the outside of the bends. Out of the water, you slow down.")}</li>
          <li>{t("Tant que tu ne touches aucun obstacle, tu vas de plus en plus vite. Après 500 m, il y en a de plus en plus !", "As long as you hit nothing, you go faster and faster. After 500 m, there are more and more obstacles!")}</li>
          <li>{t("Sur la jauge du bas, la bande bleue est l'eau et le rond blanc, c'est toi. Au bout du rouge, tu passes par-dessus bord !", "On the gauge at the bottom, the blue band is the water and the white dot is you. Past the red, you go overboard!")}</li>
          <li>{t("Évite les obstacles : ils te ralentissent et te font glisser sur le côté.", "Avoid the obstacles: they slow you down and push you sideways.")}</li>
          <li>{t("Ramasse les pièces. Une rangée entière rapporte une pièce de plus. Certaines sont hors de l'eau : à toi de voir si ça vaut le coup de ralentir. Elles servent à acheter des nageurs et des cartes.", "Collect the coins. A full row gives one extra coin. Some are out of the water: slowing down is the price. Use them to buy swimmers and maps.")}</li>
        </ul>
        <button className="tb-btn yellow" onClick={() => setRules(false)}>{t("Compris !", "Got it!")}</button>
      </div></div>}
    </main>
  );
}
