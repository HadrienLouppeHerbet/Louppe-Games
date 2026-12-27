"use client";
/** La rue des animaux (jeu solo) : reprendre une de ses 3 parties, ou en commencer une en choisissant son premier lieu. */
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { eraseSave, loadSaves, type Saves } from "@/components/animalerie/store";
import StreetRanking from "@/components/animalerie/Ranking";
import AnimalerieRules from "@/components/animalerie/Rules";
import { GameBar } from "@/components/common";
import StudentBar from "@/components/StudentBar";
import { PLACES, progress, short, SITES, type Place } from "@/lib/animalerie/game";
import { useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";

const Shop = dynamic(() => import("@/components/animalerie/Shop"), { ssr: false, loading: () => <div className="an-game"><div className="an-load">🐾</div></div> });

const Start = dynamic(() => import("@/components/animalerie/Start"), { ssr: false });

export default function AnimaleriePage() {
  const { t, lang } = useLang(), en = lang === "en", { session } = useSession();
  const [saves, setSaves] = useState<Saves | null>(null), [offline, setOffline] = useState(false), [play, setPlay] = useState<number | null>(null), [pick, setPick] = useState<number | null>(null), [start, setStart] = useState<Place>("animalerie"), [sure, setSure] = useState<number | null>(null), [err, setErr] = useState("");
  useEffect(() => {
    if (!session || play !== null) return;
    let on = true;
    loadSaves(session).then((r) => { if (on) { setSaves(r.saves); setOffline(r.offline); } });
    return () => { on = false; };
  }, [session, play]);
  if (play !== null && saves) return <Shop save={saves[play]} start={start} slot={play} session={session} onQuit={() => { setSaves(null); setPlay(null); }} />;
  const erase = (i: number) => eraseSave(session, i).then(() => { setErr(""); setSure(null); setSaves((s) => s && s.map((x, k) => (k === i ? null : x))); }, (e: Error) => setErr(e.message));
  const newest = saves?.reduce((best, s, i) => (s && (best < 0 || s.at > saves[best]!.at) ? i : best), -1) ?? -1;
  return (
    <><StudentBar session={session} />
    <main className="container an-menu">
      <GameBar slug="animalerie" session={session} rules={<AnimalerieRules />} />
      <p>{t("Animalerie, salon de toilettage, élevage : choisis ton premier lieu, puis développe toute la rue. Ta partie s'enregistre toute seule.", "Pet shop, grooming salon, breeding farm: choose your first place, then grow the whole street. Your game saves by itself.")}</p>
      {!saves && <p className="muted pulse">{t("Chargement…", "Loading…")}</p>}
      {pick !== null && <Start onBack={() => setPick(null)} onPick={(p) => { setStart(p); setPlay(pick); setPick(null); }} />}
      {saves && pick === null && <div className="an-slots">{saves.map((s, i) => (
        <section key={i} className={i === newest ? "last" : ""}>
          <h2>{t("Partie", "Game")} {i + 1}</h2>
          {s ? <>
            <div className="an-pets">{PLACES.map((x) => <span key={x} className={s.built.includes(x) ? "" : "off"} title={SITES[x].name[en ? 1 : 0]}>{SITES[x].icon}</span>)}</div>
            <div className="an-bar"><em style={{ width: `${progress(s.built)}%` }} /></div>
            <p><b>{progress(s.built)} %</b> · {short(s.money, en)} {t("pièces", "coins")} · {t(`${s.served} client${s.served > 1 ? "s" : ""}`, `${s.served} customer${s.served === 1 ? "" : "s"}`)}</p>
            <small>{new Date(s.at).toLocaleString(en ? "en-GB" : "fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</small>
            {sure === i ? <div className="an-sure"><span>{t("Effacer pour toujours ?", "Delete forever?")}</span><button className="btn danger small" onClick={() => erase(i)}>{t("Effacer", "Delete")}</button><button className="btn ghost small" onClick={() => setSure(null)}>{t("Annuler", "Cancel")}</button></div>
              : <><button className="btn an-go" onClick={() => setPlay(i)}>▶ {t("Reprendre", "Resume")}</button><button className="an-del" onClick={() => setSure(i)}>{t("Effacer", "Delete")}</button></>}
          </> : <><div className="an-empty">🐾</div><button className="btn an-go" onClick={() => setPick(i)}>{t("Nouvelle partie", "New game")}</button></>}
        </section>))}</div>}
      {session?.student?.id && pick === null && <StreetRanking />}
      {err && <div className="error">{err}</div>}
      {offline && <p className="small">⚠ {t("Serveur injoignable : voici les parties gardées sur cet appareil.", "Server unreachable: these are the games kept on this device.")}</p>}
      {session && !session.student?.id && <p className="small muted">{t("Sans compte élève, tes parties restent sur cet appareil. Avec un compte, tu les retrouves partout et tu entres au classement.", "Without a student account, your games stay on this device. With an account, you find them everywhere and join the leaderboard.")}</p>}
    </main></>
  );
}
