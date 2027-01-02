"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { GAMES } from "@/lib/games";
import { useLang } from "@/lib/i18n";
const party = ["werewolf", "codes", "gribouille", "imposter"];
const tables = ["veilleurs", "alerte", "affreux", "alpage", "train", "sillons", "president", "tarot", "rummy", "chess"];
export const supportsLocal = (slug: string) => party.includes(slug) || tables.includes(slug);
export default function LocalSetup({ slug }: { slug: string }) {
  const { t } = useLang();
  const router = useRouter();
  const [min, max] = GAMES.find((g) => g.slug === slug)!.players;
  const gm = Number(slug === "werewolf");
  const [total, setTotal] = useState(Math.min(max, Math.max(min, 4)) + gm);
  const [bots, setBots] = useState(0);
  const [names, setNames] = useState<string[]>([]);
  const humans = total - bots;
  const seats = Array.from(
    { length: humans },
    (_, i) =>
      names[i]?.trim().replace(/\s+/g, " ") ||
      (gm && i === 0 ? t("Meneur", "Host") : t("Joueur ", "Player ") + (i + 1 - gm)),
  );
  const duplicate = new Set(seats.map((n) => n.toLowerCase())).size !== humans;
  const short = seats.some((n) => n.length < 2);
  function start() {
    sessionStorage.setItem("local-multi", JSON.stringify({ slug, bots, names: seats }));
    router.push(party.includes(slug) ? "/local" : "/" + slug + "/local");
  }
  return (
    <div className="local-actions">
      <strong>📱 {t("Vous partagez un seul téléphone, chacun votre tour.", "Take turns sharing one phone.")}</strong>
      <label>
        {t("Joueurs au total", "Total players")} {gm ? t("(meneur inclus)", "(including host)") : ""}
        <select
          value={total}
          onChange={(e) => {
            setTotal(+e.target.value);
            setBots(Math.min(bots, +e.target.value - 2));
          }}
        >
          {Array.from({ length: max - min + 1 }, (_, i) => (
            <option key={i}>{min + i + gm}</option>
          ))}
        </select>
      </label>
      {tables.includes(slug) && max > 2 && (
        <label>
          {t("Dont robots", "Robots included")}
          <select value={bots} onChange={(e) => setBots(+e.target.value)}>
            {Array.from({ length: total - 1 }, (_, i) => (
              <option key={i}>{i}</option>
            ))}
          </select>
        </label>
      )}
      <b>
        {humans} {t("humains", "humans")} · {bots} robots
      </b>
      <small>{t("Prénoms facultatifs", "Optional names")}</small>
      {seats.map((_, i) => {
        const label = gm && i === 0 ? t("Meneur", "Host") : t("Joueur ", "Player ") + (i + 1 - gm);
        return (
          <input
            key={i}
            aria-label={label}
            placeholder={label}
            maxLength={18}
            value={names[i] || ""}
            onChange={(e) => {
              const a = names.slice();
              a[i] = e.target.value;
              setNames(a);
            }}
          />
        );
      })}
      {short && (
        <span role="alert">{t("Deux caractères minimum par prénom.", "Use at least two characters per name.")}</span>
      )}
      {duplicate && <span role="alert">{t("Utilisez des prénoms différents.", "Use distinct names.")}</span>}
      <button className="btn" disabled={duplicate || short} onClick={start}>
        {t("Lancer la partie", "Start game")}
      </button>
    </div>
  );
}
