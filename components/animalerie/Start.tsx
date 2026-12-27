"use client";
/** Nouvelle partie : par quel lieu commencer ? Les images sont dessinées par le jeu. */
import { useEffect, useState } from "react";
import { PLACES, SITES, type Place } from "@/lib/animalerie/world";
import { useLang } from "@/lib/i18n";
import { vignettes } from "./models";

export default function Start({ onPick, onBack }: { onPick: (p: Place) => void; onBack: () => void }) {
  const { t, lang } = useLang(), L = lang === "en" ? 1 : 0, [pics, setPics] = useState<Record<Place, string> | null>(null);
  useEffect(() => { try { setPics(vignettes()); } catch { /* sans 3D : le choix reste possible, sans image */ } }, []);
  return (
    <section className="an-start">
      <h2>{t("Par quoi veux-tu commencer ?", "Where do you want to start?")}</h2>
      <p>{t("Tu pourras ouvrir les deux autres plus tard, dans la même rue.", "You can open the other two later, on the same street.")}</p>
      <div className="an-choices">{PLACES.map((p) => (
        <button key={p} className={`an-choice ${p}`} onClick={() => onPick(p)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}<span className="pic">{pics && <img src={pics[p]} alt="" width={480} height={320} />}</span>
          <b>{SITES[p].name[L]}</b><small>{SITES[p].pitch[L]}</small>
        </button>))}</div>
      <button className="btn ghost small" onClick={onBack}>{t("Annuler", "Cancel")}</button>
    </section>
  );
}
