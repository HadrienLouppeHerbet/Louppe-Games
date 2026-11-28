"use client";
import Link from "next/link";
import AdminGate from "@/components/AdminGate";
import { GAMES } from "@/lib/games";

export default function AdminHome() {
  return (
    <AdminGate>
      <h1>Mes jeux</h1>
      <div className="grid">
        {GAMES.map((g) => (
          <Link key={g.slug} href={`/admin/${g.slug}`} className="card game-card">
            <div className="emoji">{g.emoji}</div>
            <div className="row between">
              <h2 style={{ margin: 0 }}>{g.name}</h2>
              <span className="badge gold">{g.subject}</span>
            </div>
            <span className="btn" style={{ alignSelf: "flex-start" }}>Gérer les salles →</span>
          </Link>
        ))}
      </div>
    </AdminGate>
  );
}
