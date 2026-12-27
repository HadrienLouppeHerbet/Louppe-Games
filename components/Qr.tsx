"use client";
import QRCode from "qrcode";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLang } from "@/lib/i18n";
import { invitePath } from "@/lib/invite";

/** Un QR code (noir sur blanc) ; `path` : adresse sur ce site. */
export function Qr({ path, size }: { path: string; size: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    QRCode.toString(window.location.origin + path, { type: "svg", margin: 2, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } })
      .then((s) => setSvg(s.replace("<svg", '<svg width="100%" height="100%"')))
      .catch(() => setSvg(""));
  }, [path]);
  return <div role="img" aria-label="QR code" style={{ width: size, flexShrink: 0, aspectRatio: "1", boxSizing: "border-box", background: "#fff", borderRadius: 14, padding: 8, lineHeight: 0 }} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** Bouton « Inviter avec un QR code » d'une salle qui attend des joueurs ; `children` : sous le code (joueurs déjà là). */
export function InviteQr({ slug, id, className = "btn secondary small", children }: { slug: string; id: string; className?: string; children?: ReactNode }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);
  const title = t("Scanne pour rejoindre la salle", "Scan to join the room");
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>📱 {t("Inviter avec un QR code", "Invite with a QR code")}</button>
      {open && createPortal(
        <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="card modal-box" style={{ display: "grid", justifyItems: "center", gap: 14, textAlign: "center" }}>
            <h2 style={{ margin: 0 }}>{title}</h2>
            <Qr path={invitePath(slug, id)} size="min(48vh, 100%, 420px)" />
            <p style={{ margin: 0 }}>{t("Ouvre l'appareil photo, vise le code, puis écris ton prénom et ton nom.", "Open the camera, aim at the code, then type your first and last name.")}</p>
            {children}
            <button type="button" className="btn" onClick={() => setOpen(false)}>{t("Fermer", "Close")}</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

/** Écran de classe : le QR code de la salle, affiché tant qu'elle attend des joueurs. */
export const ScreenQr = ({ slug, id, size = "min(38vh, 340px)" }: { slug: string; id: string; size?: string }) => (
  <div style={{ display: "grid", justifyItems: "center", gap: 8, margin: "14px auto" }}>
    <Qr path={invitePath(slug, id)} size={size} />
    <div className="screen-sub">Scanne le code, écris ton prénom et ton nom : tu es dans la salle.</div>
  </div>
);

/** Jeux en direct : arrivé par un QR code (`?salle=`), le joueur rejoint la salle dès que la connexion est prête. */
export function useInvited(ready: boolean, join: (room: string) => void) {
  const go = useRef(join);
  go.current = join;
  useEffect(() => {
    if (!ready) return;
    const u = new URL(window.location.href), room = u.searchParams.get("salle");
    if (!room) return;
    u.searchParams.delete("salle");
    window.history.replaceState(window.history.state, "", u.pathname + u.search);
    go.current(room);
  }, [ready]);
}
