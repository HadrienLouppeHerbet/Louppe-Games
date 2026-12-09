import type { Metadata } from "next";
import { NEW_SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Louppe Games a déménagé" };

/** Affichée à la place de toutes les pages de l'ancien site (Vercel). */
export default function Demenagement() {
  const host = NEW_SITE.replace(/^https:\/\//, "");
  return (
    <div className="narrow stack center" style={{ margin: "8vh auto 0", padding: "0 16px" }}>
      <h1>Louppe Games a déménagé ! 🚚</h1>
      <div className="card stack">
        <p style={{ margin: 0, fontSize: "1.15rem" }}>Le site a une nouvelle adresse :</p>
        <p style={{ margin: 0, fontSize: "1.5rem", fontWeight: 800, wordBreak: "break-all" }}>{host}</p>
        <a className="btn" href={NEW_SITE} style={{ fontSize: "1.2rem" }}>
          Aller sur le nouveau site
        </a>
        <p className="muted" style={{ margin: 0 }}>
          Ta classe, ton avatar et tes points t'y attendent : reconnecte-toi simplement avec ton prénom et ton nom (et ton mot de passe si tu en as un).
        </p>
        <p className="small muted" style={{ margin: 0 }}>
          Tu avais ajouté Louppe Games à ton écran d'accueil ? Supprime l'ancienne icône, puis ajoute-la à nouveau depuis le
          nouveau site (Profil → « Ajouter à l'écran d'accueil »).
        </p>
      </div>
    </div>
  );
}
