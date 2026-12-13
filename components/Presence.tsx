"use client";
import { useEffect } from "react";

/** Une minute de présence par minute passée sur une page visible (compté côté serveur pour les élèves inscrits). */
export default function Presence() {
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState !== "visible" || location.pathname.startsWith("/admin")) return;
      fetch("/api/activity", { method: "POST", keepalive: true }).catch(() => {});
    }, 60_000);
    return () => clearInterval(t);
  }, []);
  return null;
}
