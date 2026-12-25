"use client";
import { useSyncExternalStore } from "react";
import { DEFAULT_THEME, savedTheme, type ThemeId } from "@/lib/themes";

/*
 * Thème du site affiché : attribut data-theme de <html> (app/themes.css, app/library.css).
 * Gardé dans le navigateur pour l'appliquer avant le premier affichage (THEME_SCRIPT, dans le layout), puis repris de la session :
 * le compte (ou le cookie de l'invité) fait foi, et on revient au thème par défaut quand personne n'est connecté.
 */
export const THEME_KEY = "lg:theme";
const listeners = new Set<() => void>();
let current: ThemeId | null = null;

function read(): ThemeId {
  return (current ??= savedTheme(document.documentElement.dataset.theme));
}

export function rememberTheme(theme: unknown) {
  const next = savedTheme(theme);
  if (next === read()) return;
  current = next;
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {}
  listeners.forEach((f) => f());
}

export function useTheme(): ThemeId {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    read,
    () => DEFAULT_THEME,
  );
}
