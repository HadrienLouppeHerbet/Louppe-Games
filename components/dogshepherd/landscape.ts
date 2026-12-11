/**
 * Téléphone : plein écran bloqué en paysage pendant la partie (Android ; iPhone ne le permet pas,
 * la partie affiche alors « Tourne ton téléphone » tant qu'il est en portrait).
 * À appeler dans un clic (le navigateur ne l'accepte que pendant un geste du joueur).
 */
export function landscape(on: boolean) {
  if (typeof window === "undefined" || !window.matchMedia("(pointer: coarse)").matches) return;
  const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void>; unlock?: () => void };
  try {
    if (on) {
      const el = document.documentElement;
      const fs = el.requestFullscreen ? el.requestFullscreen({ navigationUI: "hide" }) : Promise.reject();
      fs.then(() => orientation?.lock?.("landscape")).catch(() => {});
    } else {
      orientation?.unlock?.();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    }
  } catch {}
}
