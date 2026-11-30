"use client";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

/**
 * Bouton « QR code du site » : ouvre un grand QR code à projeter, pour que les élèves
 * arrivent directement sur le site avec l'appareil photo (sans taper l'adresse, que
 * les téléphones transforment parfois en recherche).
 */
export default function SiteQr() {
  const [open, setOpen] = useState(false);
  const [svg, setSvg] = useState<string | null>(null);
  const [url, setUrl] = useState("");

  useEffect(() => {
    if (!open) return;
    const u = window.location.origin + "/";
    setUrl(u);
    QRCode.toString(u, { type: "svg", margin: 2, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } })
      .then((s) => setSvg(s.replace("<svg", '<svg width="100%" height="100%"')))
      .catch(() => setSvg(null));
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
            <div
              style={{ width: "min(70vh, 86vw)", aspectRatio: "1", background: "#fff", borderRadius: 18, padding: 10, lineHeight: 0 }}
              dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
            />
            <div style={{ fontSize: "clamp(1.1rem, 3.5vw, 2rem)", fontWeight: 800, wordBreak: "break-all" }}>{url.replace(/\/$/, "")}</div>
            <p className="muted" style={{ margin: 0 }}>Ouvre l'appareil photo et vise le code. Clique n'importe où pour fermer.</p>
          </div>
        </div>
      )}
    </>
  );
}
