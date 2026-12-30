import type { Metadata, Viewport } from "next";
import Presence from "@/components/Presence";
import { Courier_Prime, Nunito, Sancreek, Special_Elite } from "next/font/google";
import localFont from "next/font/local";
import Decor, { ThemeScript } from "@/components/Decor";
import { DEFAULT_THEME } from "@/lib/themes";
import { InstallCapture } from "@/components/InstallApp";
import MustChangePassword from "@/components/MustChangePassword";
import { LangProvider } from "@/lib/i18n";
import "./globals.css";
import "./games.css";
import "./themes.css";
import "./library.css";
import "./avis.css";

/*
 * Polices hébergées par le site lui-même (téléchargées au moment de la compilation) :
 * aucune requête vers les serveurs de Google depuis le navigateur des élèves (RGPD).
 */
const nunito = Nunito({ subsets: ["latin"], weight: ["400", "600", "700", "800"], variable: "--font-nunito", display: "swap" });
const courier = Courier_Prime({ subsets: ["latin"], weight: ["400", "700"], style: ["normal", "italic"], variable: "--font-courier", display: "swap" });
const elite = Special_Elite({ subsets: ["latin"], weight: "400", variable: "--font-elite", display: "swap" });
const sancreek = Sancreek({ subsets: ["latin"], weight: "400", variable: "--font-sancreek", display: "swap" });
// thèmes de la ludothèque : titres et textes (seules les polices du thème affiché sont téléchargées).
// Fichiers dans app/fonts (Google Fonts, licence libre OFL) : sur le VPS, Google renvoie parfois des adresses que next/font/google ne sait pas lire.
const paytone = localFont({ src: "./fonts/paytone-one.woff2", weight: "400", variable: "--font-paytone", display: "swap" });
const outfit = localFont({ src: "./fonts/outfit.woff2", weight: "500 800", variable: "--font-outfit", display: "swap" });
const lilita = localFont({ src: "./fonts/lilita-one.woff2", weight: "400", variable: "--font-lilita", display: "swap", preload: false });
const russo = localFont({ src: "./fonts/russo-one.woff2", weight: "400", variable: "--font-russo", display: "swap", preload: false });
const exo = localFont({ src: "./fonts/exo-2.woff2", weight: "600 800", variable: "--font-exo", display: "swap", preload: false });
const fredoka = localFont({ src: "./fonts/fredoka.woff2", weight: "500 700", variable: "--font-fredoka", display: "swap", preload: false });
const berkshire = localFont({ src: "./fonts/berkshire-swash.woff2", weight: "400", variable: "--font-berkshire", display: "swap", preload: false });
const grandstander = localFont({ src: "./fonts/grandstander-800.woff2", weight: "800", variable: "--font-grandstander", display: "swap", preload: false });
const titan = localFont({ src: "./fonts/titan-one.woff2", weight: "400", variable: "--font-titan", display: "swap", preload: false });
const sedgwick = localFont({ src: "./fonts/sedgwick-ave-display.woff2", weight: "400", variable: "--font-sedgwick", display: "swap", preload: false });
const barlow = localFont({ src: "./fonts/barlow-condensed-700.woff2", weight: "700", variable: "--font-barlow", display: "swap", preload: false });
const alegreya = localFont({
  src: [{ path: "./fonts/alegreya-sans-700.woff2", weight: "700" }, { path: "./fonts/alegreya-sans-800.woff2", weight: "800" }],
  variable: "--font-alegreya", display: "swap", preload: false,
});
const ranchers = localFont({ src: "./fonts/ranchers.woff2", weight: "400", variable: "--font-ranchers", display: "swap", preload: false });
const asap = localFont({
  src: [{ path: "./fonts/asap-condensed-600.woff2", weight: "600" }, { path: "./fonts/asap-condensed-700.woff2", weight: "700" }],
  variable: "--font-asap", display: "swap", preload: false,
});
const fonts = [nunito, courier, elite, sancreek, paytone, outfit, lilita, russo, exo, fredoka, berkshire, grandstander, titan, sedgwick, barlow, alegreya, ranchers, asap].map((f) => f.variable).join(" ");

export const metadata: Metadata = {
  title: "Louppe Games",
  description: "Jeux de classe en ligne / Class games online",
  icons: { icon: "/icone.png", apple: "/apple-touch-icon.png" },
  // raccourci sur l'écran d'accueil (iPhone / iPad) : nom sous l'icône, ouvert sans la barre de Safari
  appleWebApp: { capable: true, title: "Louppe Games", statusBarStyle: "black" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#3a1d0e",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={fonts} data-theme={DEFAULT_THEME} suppressHydrationWarning>
      <body>
        <ThemeScript />
        <Decor />
        <InstallCapture />
        <Presence />
        <LangProvider>
          {children}
          <MustChangePassword />
        </LangProvider>
      </body>
    </html>
  );
}
