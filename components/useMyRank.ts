"use client";
import { useEffect, useMemo, useState } from "react";
import { api, type Session } from "@/lib/client";
import { ALL, placeOf, studentRanking } from "@/lib/leaderView";
import type { LeaderRow } from "@/lib/points";

type Student = NonNullable<Session["student"]>;
export type MyRank = { pts: number; rank: number | null; toNext: { pts: number; rank: number } | null; progress: number };

/** Points et place dans sa classe, calculés comme sur la page Classement ; null : invité, ou pas encore chargé. */
export function useMyRank(student: Student | null | undefined): MyRank | null {
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const id = student?.id, classe = student?.classe;
  useEffect(() => {
    if (id) api<{ rows: LeaderRow[] }>("/api/classement").then((d) => setRows(d.rows), () => setRows([]));
  }, [id]);
  return useMemo(() => {
    if (!rows || !id) return null;
    const place = placeOf(studentRanking(rows.filter((r) => r.classe === classe), ALL), id);
    return { pts: place?.me.pts ?? 0, rank: place?.me.rank ?? null, toNext: place?.toNext ?? null, progress: place?.progress ?? 0 };
  }, [rows, id, classe]);
}

/** « 1re », « 3e », ou « #3 » en anglais */
export const ordinal = (n: number, lang: "fr" | "en") => (lang === "fr" ? (n === 1 ? "1re" : `${n}e`) : `#${n}`);
