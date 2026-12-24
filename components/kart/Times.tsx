"use client";
/** Grand Prix de la ferme : meilleurs temps d'un circuit (menu du jeu, page Classement, espace formateur qui peut en retirer). */
import { useEffect, useState } from "react";
import AvatarView from "@/components/AvatarView";
import type { AvatarConfig } from "@/lib/avatar/avatar";
import { api } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { formatCs, LEVEL_NAMES } from "@/lib/kart/race";
import type { RankRow } from "@/lib/kart/records";
import { VEHICLES } from "@/lib/kart/sim";
import { TRACKS } from "@/lib/kart/track";
import "@/app/dog-shepherd/dog.css";

type Row = RankRow & { name: string; classe: string; avatar: AvatarConfig | null };

/** `circuit` : un seul circuit, sans onglets ; `remove` : boutons du formateur ; `all` : liste entière (sinon les 10 premiers et soi-même) */
export default function KartTimes({ circuit, remove, all }: { circuit?: string; remove?: boolean; all?: boolean }) {
  const { t, lang } = useLang(), L = lang === "en" ? 1 : 0;
  const [tab, setTab] = useState(TRACKS[0].id), [data, setData] = useState<{ circuits: Record<string, Row[]>; me: string | null } | null>(null), [err, setErr] = useState<string | null>(null), [sure, setSure] = useState<string | null>(null);
  const load = () => api<NonNullable<typeof data>>("/api/kart/ranking").then(setData, (e: Error) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const shown = circuit ?? tab, rows = data?.circuits[shown] ?? [], list = all ? rows : rows.filter((r) => r.rank <= 10 || r.id === data?.me);
  const drop = (id: string) => api("/api/kart/ranking", { body: { circuit: shown, id } }).then(() => { setSure(null); load(); }, (e: Error) => setErr(e.message));
  return (
    <section className="card stack">
      <h2 style={{ margin: 0, fontSize: "1.15rem" }}>🏁 {t("Meilleurs temps", "Best times")}{circuit && ` · ${TRACKS.find((x) => x.id === circuit)!.name[L]}`}</h2>
      {!circuit && <div className="rank-tabs" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>{TRACKS.map((x) => <button key={x.id} className={tab === x.id ? "active" : ""} onClick={() => setTab(x.id)}>{x.name[L]}</button>)}</div>}
      {err && <div className="error">{err}</div>}
      {!data && !err && <p className="muted pulse">{t("Chargement…", "Loading…")}</p>}
      {data && !rows.length && <p className="muted" style={{ margin: 0 }}>{t("Pas encore de temps sur ce circuit : à toi d'ouvrir le tableau !", "No time on this track yet: be the first!")}</p>}
      <ol className="ds-rank">{list.map((r) => (
        <li key={r.id} className={r.id === data?.me ? "me" : ""}>
          <span className="pos">{r.rank}</span>{r.avatar ? <AvatarView avatar={r.avatar} size={30} crop="tete" /> : <span className="ds-noav">🚜</span>}
          <span className="who">{r.name}<span className="small muted"> · {r.classe} · {VEHICLES[r.car].name[L]}, {LEVEL_NAMES[r.level][L].toLowerCase()}</span></span>
          <span className="time">{formatCs(r.time)}</span>
          {remove && (sure === r.id ? <><button className="btn danger small" onClick={() => drop(r.id)}>Retirer</button><button className="btn ghost small" onClick={() => setSure(null)}>Annuler</button></>
            : <button className="btn ghost small" title="Retirer ce temps" onClick={() => setSure(r.id)}>🗑</button>)}
        </li>))}</ol>
    </section>
  );
}
