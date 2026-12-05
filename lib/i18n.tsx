"use client";
/**
 * Langue de l'interface élève : français par défaut, anglais au choix.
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
  const [lang, setLangState] = useState<Lang>(forced ?? "fr");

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
  return useContext(LangContext) ?? make("fr", () => {}, false);
}

/** Drapeaux en SVG (les emojis drapeaux ne s'affichent pas sous Windows). */
export function FlagFr() {
  return (
    <svg viewBox="0 0 3 2" aria-hidden="true">
      <rect width="1" height="2" fill="#002654" />
      <rect x="1" width="1" height="2" fill="#fff" />
      <rect x="2" width="1" height="2" fill="#ce1126" />
    </svg>
  );
}

export function FlagEn() {
  return (
    <svg viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <clipPath id="lg-uk-clip">
        <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
      </clipPath>
      <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
      <path d="M0,0 L60,30 M60,0 L0,30" clipPath="url(#lg-uk-clip)" stroke="#C8102E" strokeWidth="4" />
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
    </svg>
  );
}

/** Choix de la langue : deux drapeaux, le drapeau actif indique la langue actuelle. */
export function LangSwitch() {
  const { lang, setLang, forced } = useLang();
  if (forced) return null;
  const opts = [
    { code: "fr" as const, label: "Français", Flag: FlagFr },
    { code: "en" as const, label: "English", Flag: FlagEn },
  ];
  return (
    <div className="lang-switch" role="group" aria-label={lang === "fr" ? "Langue" : "Language"}>
      {opts.map(({ code, label, Flag }) => (
        <button
          key={code}
          type="button"
          className={lang === code ? "active" : ""}
          aria-pressed={lang === code}
          title={label}
          aria-label={label}
          onClick={() => setLang(code)}
        >
          <Flag />
        </button>
      ))}
    </div>
  );
}
