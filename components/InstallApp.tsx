"use client";
/**
 * Raccourci du site sur l'écran d'accueil du téléphone.
 * - Android (Chrome, Edge, Samsung Internet) : le navigateur envoie « beforeinstallprompt » ; on le garde
 *   (InstallCapture, monté dans le layout) et le bouton du profil ouvre la vraie fenêtre d'installation.
 * - iPhone / iPad : Apple ne permet pas d'ouvrir cette fenêtre depuis le site, le bouton montre les étapes
 *   (Partager → « Sur l'écran d'accueil »). Même chose sur Android si le navigateur n'a pas envoyé l'événement.
 */
import { useEffect, useState } from "react";
import { Modal } from "@/components/common";
import { Icon } from "@/components/Library";
import { useLang } from "@/lib/i18n";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
declare global {
  interface Window { __lgInstall?: PromptEvent | null }
}

const READY = "lg:install-ready";

/** À monter une fois dans le layout : garde l'événement d'installation d'Android dès qu'il arrive. */
export function InstallCapture() {
  useEffect(() => {
    const keep = (e: Event) => {
      e.preventDefault();
      window.__lgInstall = e as PromptEvent;
      window.dispatchEvent(new Event(READY));
    };
    const done = () => { window.__lgInstall = null; };
    window.addEventListener("beforeinstallprompt", keep);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("beforeinstallprompt", keep);
      window.removeEventListener("appinstalled", done);
    };
  }, []);
  return null;
}

type Device = { ios: boolean; android: boolean; standalone: boolean; mobile: boolean };

function detect(): Device {
  const ua = navigator.userAgent;
  // les iPad récents se présentent comme un Mac : on les reconnaît à l'écran tactile
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  return { ios, android, standalone, mobile: ios || android || window.matchMedia("(pointer: coarse)").matches };
}

/** Bouton « Ajouter à l'écran d'accueil » (caché sur ordinateur et quand le site est déjà ouvert depuis le raccourci). */
export function InstallButton() {
  const { t } = useLang();
  const [dev, setDev] = useState<Device | null>(null);
  const [prompt, setPrompt] = useState<PromptEvent | null>(null);
  const [help, setHelp] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setDev(detect());
    const sync = () => setPrompt(window.__lgInstall ?? null);
    sync();
    const ok = () => setDone(true);
    window.addEventListener(READY, sync);
    window.addEventListener("appinstalled", ok);
    return () => {
      window.removeEventListener(READY, sync);
      window.removeEventListener("appinstalled", ok);
    };
  }, []);

  if (!dev || dev.standalone || (!dev.mobile && !prompt)) return null;

  const install = async () => {
    if (!prompt) return setHelp(true);
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    window.__lgInstall = null;
    setPrompt(null);
    if (outcome === "accepted") setDone(true);
  };

  return (
    <>
      <button type="button" className="drawer" onClick={install}>
        <Icon n="bas" /><span>{t("Installer", "Install")}</span>
      </button>
      {done && <div className="notice small">{t("C'est fait : Louppe Games est sur ton écran d'accueil.", "Done: Louppe Games is on your home screen.")}</div>}
      {help && (
        <Modal title={t("Ajouter à l'écran d'accueil", "Add to home screen")} onClose={() => setHelp(false)}>
          {dev.ios ? (
            <ol className="install-steps">
              <li>{t("Ouvre le site dans Safari (ou Chrome).", "Open the site in Safari (or Chrome).")}</li>
              <li>
                {t("Touche le bouton Partager", "Tap the Share button")}{" "}
                <svg className="install-share" viewBox="0 0 24 24" aria-label={t("Partager", "Share")}><path d="M12 3v12" /><path d="M8 7l4-4 4 4" /><path d="M6 11H5v10h14V11h-1" /></svg>{" "}
                {t("(en bas de l'écran sur iPhone, en haut sur iPad).", "(bottom of the screen on iPhone, top on iPad).")}
              </li>
              <li>{t("Fais défiler et choisis « Sur l'écran d'accueil ».", "Scroll and choose “Add to Home Screen”.")}</li>
              <li>{t("Touche « Ajouter » en haut à droite.", "Tap “Add” in the top right.")}</li>
            </ol>
          ) : (
            <ol className="install-steps">
              <li>{t("Ouvre le site dans Chrome.", "Open the site in Chrome.")}</li>
              <li>{t("Touche le menu ⋮ en haut à droite.", "Tap the ⋮ menu in the top right.")}</li>
              <li>{t("Choisis « Ajouter à l'écran d'accueil » (ou « Installer l'application »).", "Choose “Add to Home screen” (or “Install app”).")}</li>
              <li>{t("Confirme avec « Ajouter » ou « Installer ».", "Confirm with “Add” or “Install”.")}</li>
            </ol>
          )}
          <p className="small muted" style={{ margin: 0 }}>
            {t("L'icône Louppe Games apparaît ensuite avec tes applis.", "The Louppe Games icon then appears with your apps.")}
            {dev.ios && ` ${t("La première fois, il faudra peut-être te reconnecter depuis l'icône.", "The first time, you may need to sign in again from the icon.")}`}
          </p>
          <button className="btn" onClick={() => setHelp(false)}>{t("J'ai compris", "Got it")}</button>
        </Modal>
      )}
    </>
  );
}
