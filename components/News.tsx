"use client";
/** « Quoi de neuf ? » : à son retour sur l'accueil, l'élève voit une fois les nouveautés sorties depuis son dernier passage (lib/news.ts). */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Cover } from "@/components/Library";
import Modal from "@/components/Modal";
import { api, type Session } from "@/lib/client";
import { isSoon, PLAYED_GAMES, SOON_GAMES } from "@/lib/games";
import { useLang } from "@/lib/i18n";
import { freshNews, LAST_NEWS, NEWS, type NewsItem } from "@/lib/news";

const KEY = "lg:nouveautes", EVERY = [...PLAYED_GAMES, ...SOON_GAMES];
const keep = () => { try { localStorage.setItem(KEY, String(LAST_NEWS)); } catch {} };

export default function News({ session }: { session: Session }) {
  const { t, lang } = useLang();
  const [items, setItems] = useState<NewsItem[]>([]);
  const student = session.student, id = student?.id, wait = !student || !!student.mustChange;
  useEffect(() => {
    if (wait) return;
    let on = true;
    if (id) api<{ news: number[] }>("/api/nouveautes").then((d) => { if (on) setItems(d.news.flatMap((n) => NEWS.find((x) => x.n === n) ?? [])); }, () => {});
    else {
      // invité : retenu sur l'appareil ; première visite, rien à montrer
      let seen: number | null = null;
      try { seen = Number(localStorage.getItem(KEY)) || null; } catch {}
      if (seen === null) keep(); else setItems(freshNews(seen, null).filter((x) => !x.account));
    }
    return () => { on = false; };
  }, [id, wait]);
  const close = useCallback(() => {
    setItems([]);
    if (id) api("/api/nouveautes", { method: "POST" }).catch(() => {}); else keep();
  }, [id]);
  if (!items.length) return null;

  return (
    <Modal title={t("Quoi de neuf ?", "What's new?")} onClose={close}>
      <div className="av">
        <ul className="nw">
          {items.map((x) => {
            const g = EVERY.find((y) => y.slug === x.slug), name = g ? (lang === "fr" ? g.name : g.en.name) : x.title?.[lang];
            const href = x.href ?? (g && !isSoon(g.slug) ? `/${g.slug}` : null);
            const inner = <>{g ? <Cover game={g} /> : <i className="cover nw-emoji" aria-hidden="true">{x.emoji}</i>}<span><b>{name}</b>{x[lang]}</span></>;
            return <li key={x.n}>{href ? <Link href={href} onClick={close}>{inner}</Link> : <div>{inner}</div>}</li>;
          })}
        </ul>
        <button type="button" className="btn" onClick={close}>{t("OK !", "OK!")}</button>
      </div>
    </Modal>
  );
}
