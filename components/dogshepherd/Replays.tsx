"use client";
/**
 * Onglet Visionnage de Dog Shepherd : le record de chaque carte dans chaque mode, avec le nom de l'élève,
 * et ▶ pour revoir sa partie. Les records d'avant l'enregistrement des parties sont marqués « pas de vidéo ».
 */
import { useEffect, useState } from "react";
import AvatarView from "@/components/AvatarView";
import type { AvatarConfig } from "@/lib/avatar/avatar";
import { api } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { MAPS } from "@/lib/dogshepherd/maps";
import { formatTime, MODE_INFO, MODES, type ClassicMode, type DogKind } from "@/lib/dogshepherd/sim";
import type { ReplayData } from "./ReplayPlayer";

type Cell = { map: string; ticks: number; dog: DogKind; at: number; video: boolean; name: string; classe: string; avatar: AvatarConfig | null };

export default function Replays({ onWatch }: { onWatch: (r: ReplayData) => void }) {
  const { t, lang } = useLang();
  const [mode, setMode] = useState<ClassicMode>("facile");
  const [records, setRecords] = useState<Record<ClassicMode, Cell[]> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);

  useEffect(() => {
    api<{ records: Record<ClassicMode, Cell[]> }>("/api/dog-shepherd/replays").then((d) => setRecords(d.records), (e: Error) => setErr(e.message));
  }, []);

  async function watch(map: string) {
    setErr(null);
    setLoading(map);
    try {
      onWatch(await api<ReplayData>(`/api/dog-shepherd/replays?mode=${mode}&map=${encodeURIComponent(map)}`));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(null);
    }
  }

  const cells = new Map((records?.[mode] ?? []).map((c) => [c.map, c]));

  return (
    <section className="card stack">
      <h2 className="ds-step">🎬 {t("Visionnage des records", "Watch the records")}</h2>
      <p className="small muted" style={{ margin: 0 }}>
        {t(
          "Revois la partie du meilleur temps de chaque carte pour voir comment le champion s'y est pris. À chaque nouveau record, la partie est remplacée.",
          "Watch the best-time game on each map to see how the champion did it. Each new record replaces the game.",
        )}
      </p>
      <div className="rank-tabs">
        {MODES.map((m) => (
          <button key={m} className={mode === m ? "active" : ""} onClick={() => setMode(m)}>{MODE_INFO[m][lang]}</button>
        ))}
      </div>
      {err && <div className="error">{err}</div>}
      {!records && !err && <p className="muted pulse">{t("Chargement…", "Loading…")}</p>}
      {records && (
        <div className="ds-maps ds-replays">
          {MAPS.map((m) => {
            const c = cells.get(m.id);
            return (
              <div key={m.id} className="ds-map ds-replay">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/dog-shepherd/cartes/${m.id}/terrain.webp`} alt="" loading="lazy" />
                <span>{m.name[lang]}</span>
                {c ? (
                  <>
                    <div className="ds-holder">
                      {c.avatar && <AvatarView avatar={c.avatar} size={28} crop="tete" className="head-mini" />}
                      <span>
                        <b>{c.name}</b>
                        {c.classe && <span className="small muted"> · {c.classe}</span>}
                      </span>
                    </div>
                    <b className="ds-rec-time">⏱ {formatTime(c.ticks)}</b>
                    {c.video ? (
                      <button className="btn small" disabled={loading !== null} onClick={() => watch(m.id)}>
                        {loading === m.id ? "…" : `▶ ${t("Regarder", "Watch")}`}
                      </button>
                    ) : (
                      <span className="small muted" title={t("Record fait avant l'enregistrement des parties : la vidéo arrivera au prochain record.", "Record set before games were saved: the video will come with the next record.")}>
                        {t("Pas de vidéo", "No video")}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="small muted">{t("Pas encore de record", "No record yet")}</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
