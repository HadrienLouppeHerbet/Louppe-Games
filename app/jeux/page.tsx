"use client";
import GameMenu from "@/components/GameMenu";
import { Suspense } from "react";
import StudentBar from "@/components/StudentBar";
import { useAdminAway, useSession } from "@/lib/client";

export default function Games() {
  const { session } = useSession();
  useAdminAway(session);
  return (
    <>
      <StudentBar session={session} />
      <Suspense>{session ? <GameMenu session={session} /> : <main className="lib" />}</Suspense>
    </>
  );
}
