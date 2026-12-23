"use client";
/** Étoile « favori » d'un jeu. Élève inscrit : gardé dans son compte ; invité : sur cet appareil. */
import { useEffect, useState } from "react";
import { api, type Session } from "@/lib/client";
import { useLang } from "@/lib/i18n";

const KEY = "lg:favoris";
function local(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
export const favsOf = (session: Session) => (session.student?.id ? (session.student.favs ?? []) : local());

export default function FavButton({ slug, session }: { slug: string; session: Session | null }) {
  const { t } = useLang();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (session) setOn(favsOf(session).includes(slug));
  }, [session, slug]);
  if (!session?.student) return null;

  async function toggle() {
    const next = !on;
    setErr(null);
    setOn(next);
    if (!session?.student?.id) {
      try {
        localStorage.setItem(KEY, JSON.stringify([...local().filter((x) => x !== slug), ...(next ? [slug] : [])]));
      } catch {}
      return;
    }
    setBusy(true);
    try {
      const { favs } = await api<{ favs: string[] }>("/api/profil", { body: { action: "fav", slug, on: next } });
      session.student.favs = favs;
    } catch (e) {
      setOn(!next);
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" className="btn ghost small fav" aria-pressed={on} disabled={busy} onClick={toggle}>
        <span aria-hidden="true">{on ? "★" : "☆"}</span> {t("Favori", "Favourite")}
      </button>
      {err && <span className="small" role="alert">{err}</span>}
    </>
  );
}
