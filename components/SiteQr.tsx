"use client";
import { Qr } from "@/components/Qr";
import { useEffect, useState } from "react";

/**
 * Bouton « QR code du site » : ouvre un grand QR code à projeter, pour que les élèves
 * arrivent directement sur le site avec l'appareil photo (sans taper l'adresse, que
 * les téléphones transforment parfois en recherche).
 */
export default function SiteQr() {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");

  useEffect(() => {
    if (!open) return;
    setUrl(window.location.origin);
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);

  return (
    <>
      <button className="btn secondary small" onClick={() => setOpen(true)}>📱 QR code du site</button>
      {open && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="QR code du site" onClick={() => setOpen(false)}>
          <div className="stack center" style={{ gap: 18 }}>
            <h1 style={{ margin: 0 }}>Scanne pour jouer 📱</h1>
            <Qr path="/" size="min(70vh, 86vw)" />
            <div style={{ fontSize: "clamp(1.1rem, 3.5vw, 2rem)", fontWeight: 800, wordBreak: "break-all" }}>{url}</div>
            <p className="muted" style={{ margin: 0 }}>Ouvre l'appareil photo et vise le code. Clique n'importe où pour fermer.</p>
          </div>
        </div>
      )}
    </>
  );
}
