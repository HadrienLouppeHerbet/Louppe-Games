"use client";
/** La rue des animaux : classement aux pièces gagnées (menu du jeu, page Classement, espace formateur). */
import { useEffect, useState } from "react";
import AvatarView from "@/components/AvatarView";
import type { AvatarConfig } from "@/lib/avatar/avatar";
import { short } from "@/lib/animalerie/game";
import { api } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import "@/app/dog-shepherd/dog.css";

type Row = { id: string; name: string; classe: string; avatar: AvatarConfig | null; rank: number; coins: number; progress: number; served: number; minutes: number; at: number };

/** `all` : liste entière, avec le détail pour le formateur (sinon les 10 premiers et soi-même) */
export default function StreetRanking({ all }: { all?: boolean }) {
  const { t, lang } = useLang(), en = lang === "en", [data, setData] = useState<{ rows: Row[]; me: string | null } | null>(null), [err, setErr] = useState("");
  useEffect(() => { api<{ rows: Row[]; me: string | null }>("/api/animalerie?classement=1").then(setData, (e: Error) => setErr(e.message)); }, []);
  const list = data?.rows.filter((r) => all || r.rank <= 10 || r.id === data.me) ?? [];
  return (
    <section className="card stack" style={{ textAlign: "left" }}>
      <h2 style={{ margin: 0, fontSize: "1.15rem" }}>🏆 {t("Les plus belles rues", "The best streets")}</h2>
      {err && <div className="error">{err}</div>}
      {!data && !err && <p className="muted pulse">{t("Chargement…", "Loading…")}</p>}
      {data && !data.rows.length && <p className="muted" style={{ margin: 0 }}>{t("Personne n'a encore de partie enregistrée : à toi d'ouvrir le tableau !", "No saved games yet: be the first!")}</p>}
      <ol className="ds-rank">{list.map((r) => (
        <li key={r.id} className={r.id === data?.me ? "me" : ""}>
          <span className="pos">{r.rank <= 3 ? ["🥇", "🥈", "🥉"][r.rank - 1] : r.rank}</span>{r.avatar ? <AvatarView avatar={r.avatar} size={30} crop="tete" /> : <span className="ds-noav">🐾</span>}
          <span className="who" style={{ lineHeight: 1.25 }}>{r.name}<span className="small muted" style={{ display: "block" }}>{r.classe} · {t(`rue à ${r.progress} %`, `street ${r.progress}%`)}{all && ` · ${r.served} client${r.served > 1 ? "s" : ""} · ${r.minutes} min de jeu · ${new Date(r.at).toLocaleDateString("fr-FR")}`}</span></span>
          <span className="time">{short(r.coins, en)} <i title={t("pièces", "coins")} style={{ display: "inline-block", width: 14, height: 14, marginLeft: 3, verticalAlign: "-1px", borderRadius: "50%", background: "#ffcf33", border: "2px solid #e09a00" }} /></span>
        </li>))}</ol>
      <p className="small muted" style={{ margin: 0 }}>{t("Toutes les pièces gagnées avec les clients dans ta meilleure partie, même celles déjà dépensées. L'argent gagné pendant ton absence ne compte pas.", "All the coins earned from customers in your best game, even those already spent. Money earned while you are away does not count.")}</p>
    </section>
  );
}
