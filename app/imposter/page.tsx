"use client";
import { useState } from "react";
import { RoomList } from "@/components/common";
import { RankButton, Rules } from "@/components/imposter/Tools";
import { useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { maxImpostersFor, minPlayersFor } from "@/lib/imposter/logic";
import { STUDENT_CATEGORIES } from "@/lib/imposter/words";

export default function ImposterRooms() {
  const { t, lang } = useLang();
  const { session } = useSession();
  const [imposters, setImposters] = useState(1);
  const [cats, setCats] = useState<string[]>([]);
  const toggle = (id: string) => setCats((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  /** salle d'élève : nombre d'imposteurs (selon le nombre de joueurs) et catégories de mots */
  const extra = (players: number) => {
    const max = maxImpostersFor(players);
    const k = Math.min(imposters, max);
    return {
      body: { imposterCount: k, categories: cats },
      node: (
        <>
          <div className="rl-label">{t("Nombre d'imposteurs", "Number of imposters")}</div>
          <div className="rl-chips" role="radiogroup" aria-label={t("Nombre d'imposteurs", "Number of imposters")}>
            {Array.from({ length: 3 }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" role="radio" aria-checked={k === n} className={k === n ? "active" : ""} disabled={n > max}
                title={n > max ? t(`Il faut au moins ${minPlayersFor(n)} joueurs`, `Needs at least ${minPlayersFor(n)} players`) : undefined}
                onClick={() => setImposters(n)}>{n}</button>
            ))}
          </div>
          {players === 3 && <p className="small muted" style={{ margin: 0 }}>{t("À 3 joueurs : une seule manche, l'imposteur gagne s'il n'est pas éliminé au vote.", "With 3 players: only one round, the imposter wins if not voted out.")}</p>}
          <div className="rl-label">{t("Catégories de mots (en français)", "Word categories (in French)")}</div>
          <div className="rl-chips rl-cats" role="group" aria-label={t("Catégories de mots", "Word categories")}>
            <button type="button" aria-pressed={cats.length === 0} className={cats.length === 0 ? "active" : ""} onClick={() => setCats([])}>{t("🎲 Toutes", "🎲 All")}</button>
            {STUDENT_CATEGORIES.map((c) => (
              <button key={c.id} type="button" aria-pressed={cats.includes(c.id)} className={cats.includes(c.id) ? "active" : ""} onClick={() => toggle(c.id)}>{lang === "en" ? c.en : c.fr}</button>
            ))}
          </div>
        </>
      ),
    };
  };

  return (
    <RoomList
      hosting={{ min: 3, max: 8, def: 6, extra }}
      slug="imposter"
      intro={t(
        "Tout le monde reçoit le même mot secret en anglais… sauf l'imposteur. Donnez des indices en anglais et démasquez-le !",
        "Everyone gets the same secret word in English… except the imposter. Give clues in English and unmask them!",
      )}
      rules={<Rules />}
      extra={session?.student?.id ? <RankButton myName={session.student.name} /> : undefined}
    />
  );
}
