"use client";
import { useState } from "react";
import { CodesRules } from "@/components/codes/Play";
import { RoomList } from "@/components/common";
import { WordPick, type Words } from "@/components/party/Words";
import { MAX_PLAYERS, MIN_PLAYERS, SIZE } from "@/lib/codes/logic";
import { CODE_PACKS } from "@/lib/party/words";

export default function CodesRooms() {
  const [words, setWords] = useState<Words>({ packs: ["general"], custom: "" });
  return <RoomList slug="codes" rules={<CodesRules />} hosting={{ min: MIN_PLAYERS, max: MAX_PLAYERS, def: 8, extra: () => ({ node: <WordPick all={CODE_PACKS} value={words} set={setWords} min={SIZE} />, body: words }) }} />;
}
