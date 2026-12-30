"use client";
/** Espace formateur de Splash Toboggan : le classement de chaque carte, avec les pièces gagnées par chaque élève. */
import Link from "next/link";
import AdminGate from "@/components/AdminGate";
import SplashRanking from "@/components/toboggan/Ranking";

export default function AdminToboggan() {
  return <AdminGate>
    <div className="stack admin-wide">
      <section className="row between">
        <div>
          <h1 style={{ margin: 0 }}>🛝 Splash Toboggan</h1>
          <p className="muted" style={{ margin: 0 }}>Jeu solo : la plus longue descente de chaque élève inscrit, carte par carte. Pas de points au classement général.</p>
        </div>
        <Link href="/admin" className="btn ghost small">← Mes jeux</Link>
      </section>
      <SplashRanking all />
    </div>
  </AdminGate>;
}
