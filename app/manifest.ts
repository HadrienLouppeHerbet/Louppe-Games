import type { MetadataRoute } from "next";

/** Manifeste de l'application : permet d'ajouter le site à l'écran d'accueil du téléphone (bouton dans le profil). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Louppe Games",
    short_name: "Louppe Games",
    description: "Jeux de classe en ligne",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#071431",
    theme_color: "#071431",
    lang: "fr",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
