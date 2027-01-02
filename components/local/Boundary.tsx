"use client";
import { createContext, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
const Table = dynamic(() => import("./Table"), { ssr: false });
export const LocalContext = createContext<{
  room: unknown;
  act: (body: Record<string, unknown>) => Promise<void>;
} | null>(null);
export default function LocalBoundary({ slug, children }: { slug: string; children: ReactNode }) {
  return useParams().id === "local" ? <Table slug={slug}>{children}</Table> : children;
}
