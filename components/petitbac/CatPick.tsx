"use client";
import { Toggle } from "@/components/party/Words";
import { useLang } from "@/lib/i18n";
import { CAT_IDS, CATS, MAX_CATS, MIN_CATS } from "@/lib/petitbac/logic";

export function CatPick({ value, set }: { value: { cats: string[]; custom: string }; set: (v: { cats: string[]; custom: string }) => void }) {
  const { t } = useLang(), own = value.custom.split(/[\n,;]+/).filter((c) => c.trim().length > 1).length, n = value.cats.length + own;
  return (
    <div className="stack">
      <div className="rl-label">{t(`Catégories (${n}, de ${MIN_CATS} à ${MAX_CATS})`, `Categories (${n}, from ${MIN_CATS} to ${MAX_CATS})`)}</div>
      <div className="pt-picks">{CAT_IDS.map((c) => { const on = value.cats.includes(c); return <Toggle key={c} on={on} set={() => { if (on || n < MAX_CATS) set({ ...value, cats: on ? value.cats.filter((x) => x !== c) : [...value.cats, c] }); }}>{CATS[c][2]} {t(CATS[c][0], CATS[c][1])}</Toggle>; })}</div>
      <input value={value.custom} maxLength={200} placeholder={t("Tes catégories, séparées par des virgules", "Your own categories, separated by commas")} aria-label={t("Tes catégories", "Your own categories")} onChange={(e) => set({ ...value, custom: e.target.value })} />
      {(n < MIN_CATS || n > MAX_CATS) && <p className="small" style={{ margin: 0, color: "var(--glow)" }}>{n < MIN_CATS ? t(`Il en faut au moins ${MIN_CATS} : le jeu complétera.`, `At least ${MIN_CATS} are needed: the game will add some.`) : t(`Seules les ${MAX_CATS} premières seront gardées.`, `Only the first ${MAX_CATS} will be kept.`)}</p>}
    </div>
  );
}
