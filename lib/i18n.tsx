"use client";
/**
 * Langue de l'interface élève : anglais par défaut, français au choix.
 * Usage : const { t, lang } = useLang(); t("Texte français", "English text")
 */
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { setApiLang } from "./client.ts";

export type Lang = "en" | "fr";
export type Bi = { fr: string; en: string };

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (fr: string, en: string) => string; pick: (b: Bi | string | null | undefined) => string; forced: boolean };

const KEY = "lg:lang";
const LangContext = createContext<Ctx | null>(null);

function make(lang: Lang, setLang: (l: Lang) => void, forced: boolean): Ctx {
  return {
    lang,
    setLang,
    forced,
    t: (fr, en) => (lang === "fr" ? fr : en),
    pick: (b) => (b == null ? "" : typeof b === "string" ? b : lang === "fr" ? b.fr : b.en),
  };
}

/** `forced` fixe la langue (ex. espace formateur en français). */
export function LangProvider({ children, forced }: { children: React.ReactNode; forced?: Lang }) {
  const [lang, setLangState] = useState<Lang>(forced ?? "en");

  useEffect(() => {
    if (forced) return;
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === "fr" || saved === "en") setLangState(saved);
    } catch {}
  }, [forced]);

  const effective = forced ?? lang;
  useEffect(() => {
    setApiLang(effective);
    document.documentElement.lang = effective;
  }, [effective]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(KEY, l);
    } catch {}
  }, []);

  return <LangContext.Provider value={make(effective, setLang, !!forced)}>{children}</LangContext.Provider>;
}

export function useLang(): Ctx {
  return useContext(LangContext) ?? make("en", () => {}, false);
}

/** Bouton de changement de langue. */
export function LangSwitch() {
  const { lang, setLang, forced } = useLang();
  if (forced) return null;
  return (
    <button
      className="btn ghost small lang-switch"
      onClick={() => setLang(lang === "en" ? "fr" : "en")}
      title={lang === "en" ? "Passer en français" : "Switch to English"}
      aria-label={lang === "en" ? "Passer en français" : "Switch to English"}
    >
      {lang === "en" ? "🇫🇷 FR" : "🇬🇧 EN"}
    </button>
  );
}
