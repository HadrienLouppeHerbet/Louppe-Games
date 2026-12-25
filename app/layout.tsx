import type { Metadata, Viewport } from "next";
import Presence from "@/components/Presence";
import { Alegreya_Sans, Berkshire_Swash, Courier_Prime, Exo_2, Fredoka, Lilita_One, Nunito, Outfit, Paytone_One, Russo_One, Sancreek, Special_Elite } from "next/font/google";
import Decor, { ThemeScript } from "@/components/Decor";
import { DEFAULT_THEME } from "@/lib/themes";
import { InstallCapture } from "@/components/InstallApp";
import MustChangePassword from "@/components/MustChangePassword";
import { LangProvider } from "@/lib/i18n";
import "./globals.css";
import "./games.css";
import "./themes.css";
import "./library.css";

/*
 * Polices hébergées par le site lui-même (téléchargées au moment de la compilation) :
 * aucune requête vers les serveurs de Google depuis le navigateur des élèves (RGPD).
 */
const nunito = Nunito({ subsets: ["latin"], weight: ["400", "600", "700", "800"], variable: "--font-nunito", display: "swap" });
const courier = Courier_Prime({ subsets: ["latin"], weight: ["400", "700"], style: ["normal", "italic"], variable: "--font-courier", display: "swap" });
const elite = Special_Elite({ subsets: ["latin"], weight: "400", variable: "--font-elite", display: "swap" });
const sancreek = Sancreek({ subsets: ["latin"], weight: "400", variable: "--font-sancreek", display: "swap" });
// thèmes de la ludothèque : titres et textes (seules les polices du thème affiché sont téléchargées)
const paytone = Paytone_One({ subsets: ["latin"], weight: "400", variable: "--font-paytone", display: "swap" });
const outfit = Outfit({ subsets: ["latin"], weight: ["500", "600", "700", "800"], variable: "--font-outfit", display: "swap" });
const lilita = Lilita_One({ subsets: ["latin"], weight: "400", variable: "--font-lilita", display: "swap", preload: false });
const russo = Russo_One({ subsets: ["latin"], weight: "400", variable: "--font-russo", display: "swap", preload: false });
const exo = Exo_2({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-exo", display: "swap", preload: false });
const fredoka = Fredoka({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-fredoka", display: "swap", preload: false });
const berkshire = Berkshire_Swash({ subsets: ["latin"], weight: "400", variable: "--font-berkshire", display: "swap", preload: false });
const alegreya = Alegreya_Sans({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-alegreya", display: "swap", preload: false });
const fonts = [nunito, courier, elite, sancreek, paytone, outfit, lilita, russo, exo, fredoka, berkshire, alegreya].map((f) => f.variable).join(" ");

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
