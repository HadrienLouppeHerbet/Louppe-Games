"use client";
/**
 * Classements des temps de Dog Shepherd (page Classement, quand on regarde ce jeu) : un par mode,
 * moyenne des meilleurs temps sur les 7 cartes (seulement les élèves qui les ont toutes réussies),
 * et la progression de l'élève connecté (ses temps carte par carte).
 */
import { useEffect, useState } from "react";
import AvatarView from "@/components/AvatarView";
import type { AvatarConfig } from "@/lib/avatar/avatar";
import { api } from "@/lib/client";
import { MAPS } from "@/lib/dogshepherd/maps";
import { pointsFor, RANK_POINTS } from "@/lib/dogshepherd/pointsTable";
import { formatTime, MODE_INFO, MODES, type Mode } from "@/lib/dogshepherd/sim";
import { useLang } from "@/lib/i18n";
import "@/app/dog-shepherd/dog.css";

type Row = { id: string; rank: number; avg: number; points: number; maps: Record<string, number>; name: string; classe: string; avatar: AvatarConfig | null };
type Data = { modes: Record<Mode, Row[]>; me: string | null; mine: Record<Mode, Record<string, number>> | null };

export default function DogTimes() {
  const { t, lang } = useLang();
  const [mode, setMode] = useState<Mode>("facile");
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    api<Data>("/api/dog-shepherd/ranking").then(setData, (e: Error) => setErr(e.message));
  }, []);
  const rows = data?.modes[mode] ?? [];
  const me = data?.me ?? null;
  const mine = data?.mine?.[mode] ?? null;
  const myRow = rows.find((r) => r.id === me);
  const done = mine ? MAPS.filter((m) => mine[m.id] !== undefined).length : 0;

  return (
    <section className="card stack ds-times">
      <div className="lbx-sub">
        <b>🐕 {t("Dog Shepherd : classement des temps", "Dog Shepherd: best times")}</b>
      </div>
      <div className="rank-tabs ds-tabs3">
        {MODES.map((m) => (
          <button key={m} className={mode === m ? "active" : ""} onClick={() => setMode(m)}>{MODE_INFO[m][lang]}</button>
        ))}
      </div>
      {err && <div className="error">{err}</div>}
      {!data && !err && <p className="muted pulse">{t("Chargement…", "Loading…")}</p>}

      {mine && (
        <div className="ds-mine">
          <div className="small">
            {myRow
              ? t(`Ta moyenne : ${formatTime(myRow.avg)} · ${myRow.rank}${myRow.rank === 1 ? "er" : "e"}`, `Your average: ${formatTime(myRow.avg)} · #${myRow.rank}`)
              : t(`Ta progression : ${done}/${MAPS.length} cartes réussies (toutes pour être classé)`, `Your progress: ${done}/${MAPS.length} maps done (all of them to be ranked)`)}
          </div>
          <div className="ds-mine-maps">
            {MAPS.map((m) => (
              <span key={m.id} className={mine[m.id] !== undefined ? "ok" : ""} title={m.name[lang]}>
                <b>{m.name[lang]}</b> {mine[m.id] !== undefined ? formatTime(mine[m.id]) : "—"}
              </span>
            ))}
          </div>
        </div>
      )}

      {data && rows.length === 0 && (
        <p className="muted" style={{ margin: 0 }}>{t(`Personne n'a encore réussi les ${MAPS.length} cartes dans ce mode.`, `Nobody has completed all ${MAPS.length} maps in this mode yet.`)}</p>
      )}
      <ol className="ds-rank">
        {rows.slice(0, 10).map((r) => <Line key={r.id} r={r} me={me} />)}
        {myRow && myRow.rank > 10 && (
          <>
            <li className="ds-gap">…</li>
            <Line r={myRow} me={me} />
          </>
        )}
      </ol>
      <p className="small muted" style={{ margin: 0 }}>
        {t(
          `Score : la moyenne de tes meilleurs temps sur les ${MAPS.length} cartes, sans brebis perdue. Points des 10 premiers : ${RANK_POINTS.map((_, i) => pointsFor(mode, i + 1)).join(", ")}.`,
          `Score: the average of your best times on the ${MAPS.length} maps, no sheep lost. Points for the top 10: ${RANK_POINTS.map((_, i) => pointsFor(mode, i + 1)).join(", ")}.`,
        )}
      </p>
    </section>
  );
}

function Line({ r, me }: { r: Row; me: string | null }) {
  return (
    <li className={r.id === me ? "me" : ""}>
      <span className="pos">{r.rank <= 3 ? ["🥇", "🥈", "🥉"][r.rank - 1] : r.rank}</span>
      {r.avatar ? <AvatarView avatar={r.avatar} size={30} crop="tete" /> : <span className="ds-noav">🐑</span>}
      <span className="who">
        {r.name}
        <span className="small muted"> · {r.classe}</span>
      </span>
      <span className="time">{formatTime(r.avg)}</span>
      <span className="pts">{r.points > 0 ? `${r.points} pts` : ""}</span>
    </li>
  );
}
