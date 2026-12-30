"use client";
/** Splash Toboggan : classement à la plus longue descente, carte par carte (menu du jeu, page Classement, espace formateur). */
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { MAPS, type MapId } from "@/lib/toboggan/game";
import "@/app/toboggan/toboggan.css";

type Row = { id: string; name: string; classe: string; rank: number; meters: number; skin: string; earned: number; runs: number; maps: number };

/** `all` : liste entière, avec le détail pour le formateur (sinon les 10 premiers et soi-même) */
export default function SplashRanking({ all, first = "piscine" }: { all?: boolean; first?: MapId }) {
  const { t, lang } = useLang(), en = lang === "en" ? 1 : 0, [map, setMap] = useState<MapId>(first), [data, setData] = useState<{ map: MapId; rows: Row[]; me: string | null } | null>(null), [err, setErr] = useState("");
  useEffect(() => {
    let on = true;
    setErr("");
    api<{ rows: Row[]; me: string | null }>(`/api/toboggan?classement=${map}`).then((d) => { if (on) setData({ ...d, map }); }, (e: Error) => { if (on) setErr(e.message); });
    return () => { on = false; };
  }, [map]);
  const now = data?.map === map ? data : null, list = now?.rows.filter((r) => all || r.rank <= 10 || r.id === now.me) ?? [];
  return (
    <section className="tb-rank">
      <div className="tb-maps" role="group" aria-label={t("Carte", "Map")}>{MAPS.map((m) => <button key={m.id} aria-pressed={m.id === map} onClick={() => setMap(m.id)}>{m.name[en]}</button>)}</div>
      {err && <p className="tb-err">{err}</p>}
      {!now && !err && <p>{t("Chargement…", "Loading…")}</p>}
      {now && !now.rows.length && <p>{t("Personne n'a encore glissé ici : à toi d'ouvrir le classement !", "Nobody has slid here yet: be the first!")}</p>}
      <ol>{list.map((r) => (
        <li key={r.id} className={`p${r.rank}${r.id === now?.me ? " me" : ""}`}>
          <b className="pos">{r.rank}</b>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/toboggan/face-${r.skin}.webp`} alt="" />
          <span>{r.name}<small>{r.classe}{all && ` · ${r.runs} descente${r.runs > 1 ? "s" : ""} · ${r.earned.toLocaleString("fr-FR")} pièces gagnées · ${r.maps} carte${r.maps > 1 ? "s" : ""}`}</small></span>
          <b className="m">{r.meters.toLocaleString(en ? "en-GB" : "fr-FR")} m</b>
        </li>))}</ol>
    </section>
  );
}
