"use client";
import { useSyncExternalStore } from "react";
import { DEFAULT_SET, isChessSet, type ChessSet } from "@/lib/chess/sets";

/*
 * Thème de pièces choisi par l'élève, côté navigateur : gardé aussi dans le navigateur pour l'avoir tout de suite,
 * puis repris du compte à chaque chargement de la session (le compte fait foi : même thème sur tous les PC).
 */
const KEY = "lg:chess-set";
const listeners = new Set<() => void>();
let current: ChessSet | null = null;

function read(): ChessSet {
  if (current) return current;
  try {
    const v = localStorage.getItem(KEY);
    current = isChessSet(v) ? v : DEFAULT_SET;
  } catch {
    current = DEFAULT_SET;
  }
  return current;
}

/** Nouveau thème (choix sur le profil, ou thème du compte reçu avec la session). */
export function rememberChessSet(set: unknown) {
  const next = isChessSet(set) ? set : DEFAULT_SET;
  if (next === read()) return;
  current = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {}
  listeners.forEach((f) => f());
}

export function useChessSet(): ChessSet {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    read,
    () => DEFAULT_SET,
  );
}
