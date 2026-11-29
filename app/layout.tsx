import type { Metadata, Viewport } from "next";
import WinterScene from "@/components/WinterScene";
import "./globals.css";
import "./games.css";

export const metadata: Metadata = {
  title: "Louppe Games",
  description: "Jeux de classe en ligne",
  icons: { icon: "/icone.png", apple: "/icone.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#071431",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Courier+Prime:ital,wght@0,400;0,700;1,400&family=Special+Elite&family=Nunito:wght@400;600;700;800&family=Mountains+of+Christmas:wght@700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <WinterScene />
        {children}
      </body>
    </html>
  );
}
