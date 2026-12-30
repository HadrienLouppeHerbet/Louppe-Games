"use client";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useLang } from "@/lib/i18n";

/** Fenêtre modale simple (Échap / clic dehors pour fermer), posée sur la page entière et non dans le panneau qui l'ouvre. */
export default function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const { t } = useLang();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return createPortal(
    <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card stack modal-box">
        <div className="row between">
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="btn ghost small" onClick={onClose} aria-label={t("Fermer", "Close")}>✕</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
