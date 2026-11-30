import type { Metadata, Viewport } from "next";
import { Courier_Prime, Mountains_of_Christmas, Nunito, Sancreek, Special_Elite } from "next/font/google";
import WinterScene from "@/components/WinterScene";
import { LangProvider } from "@/lib/i18n";
import "./globals.css";
import "./games.css";

/*
 * Polices hébergées par le site lui-même (téléchargées au moment de la compilation) :
 * aucune requête vers les serveurs de Google depuis le navigateur des élèves (RGPD).
 */
const nunito = Nunito({ subsets: ["latin"], weight: ["400", "600", "700", "800"], variable: "--font-nunito", display: "swap" });
const christmas = Mountains_of_Christmas({ subsets: ["latin"], weight: "700", variable: "--font-christmas", display: "swap" });
const courier = Courier_Prime({ subsets: ["latin"], weight: ["400", "700"], style: ["normal", "italic"], variable: "--font-courier", display: "swap" });
const elite = Special_Elite({ subsets: ["latin"], weight: "400", variable: "--font-elite", display: "swap" });
const sancreek = Sancreek({ subsets: ["latin"], weight: "400", variable: "--font-sancreek", display: "swap" });
const fonts = [nunito, christmas, courier, elite, sancreek].map((f) => f.variable).join(" ");

export const metadata: Metadata = {
  title: "Louppe Games",
  description: "Jeux de classe en ligne / Class games online",
  icons: { icon: "/icone.png", apple: "/icone.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#071431",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={fonts}>
      <body>
        <WinterScene />
        <LangProvider>{children}</LangProvider>
      </body>
    </html>
  );
}
