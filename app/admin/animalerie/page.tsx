"use client";
/** Espace formateur de La rue des animaux : le classement, avec l'avancement de chaque élève. */
import Link from "next/link";
import AdminGate from "@/components/AdminGate";
import StreetRanking from "@/components/animalerie/Ranking";

export default function AdminAnimalerie() {
  return <AdminGate>
    <div className="stack admin-wide">
      <section className="row between">
        <div>
          <h1 style={{ margin: 0 }}>🐾 La rue des animaux</h1>
          <p className="muted" style={{ margin: 0 }}>Jeu solo : chaque élève inscrit a 3 parties, enregistrées toutes seules. Le classement garde sa meilleure. Pas de points au classement général.</p>
        </div>
        <Link href="/admin" className="btn ghost small">← Mes jeux</Link>
      </section>
      <StreetRanking all />
    </div>
  </AdminGate>;
}
