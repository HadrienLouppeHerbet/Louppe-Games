"use client";
/**
 * Tchat de la salle (tous les jeux) : une bulle 💬 en bas à droite ouvre la conversation par-dessus le jeu ;
 * une pastille compte les messages pas encore lus (mémorisés par salle dans le navigateur).
 * La vue de la salle porte `chat` (null : pas membre de la salle) et `me` (le joueur).
 */
import { useEffect, useRef, useState } from "react";
import StandbyNote from "@/components/Standby";
import { CHAT_MAX, type ChatMessage } from "@/lib/chat";
import { useLang } from "@/lib/i18n";

type ChatRoom = { id: string; chat?: ChatMessage[] | null; me?: { id: string } | null; isGm?: boolean; gmId?: string | null; solo?: boolean };

export default function RoomChat({ game, room, act }: { game: string; room: object; act: (b: Record<string, unknown>) => Promise<void> }) {
  const r = room as ChatRoom;
  // Loup-Garou : le maître du jeu n'est pas un joueur, mais il écrit aussi
  const meId = r.me?.id ?? (r.isGm ? r.gmId ?? null : null);
  // pas de tchat en partie solo contre les robots
  if (!r.chat || !meId || r.solo) return null;
  return (
    <>
      <StandbyNote room={room} />
      <ChatBubble game={game} roomId={r.id} msgs={r.chat} meId={meId} act={act} />
    </>
  );
}

function ChatBubble({ game, roomId, msgs, meId, act }: { game: string; roomId: string; msgs: ChatMessage[]; meId: string; act: (b: Record<string, unknown>) => Promise<void> }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // dernier message lu, gardé par salle dans le navigateur
  const readKey = `chat-read:${game}:${roomId}`;
  const [readAt, setReadAt] = useState(0);
  useEffect(() => {
    try {
      setReadAt(Number(localStorage.getItem(readKey)) || 0);
    } catch {}
  }, [readKey]);
  const lastAt = msgs.length ? msgs[msgs.length - 1].at : 0;
  const unread = msgs.filter((m) => m.pid !== meId && m.at > readAt).length;

  // conversation ouverte : tout est lu, on descend au dernier message
  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    if (lastAt > readAt) {
      setReadAt(lastAt);
      try {
        localStorage.setItem(readKey, String(lastAt));
      } catch {}
    }
  }, [open, lastAt, readAt, readKey]);
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      await act({ action: "chat", text });
      setText("");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {open && (
        <div className="card stack chat-panel" role="dialog" aria-label={t("Tchat de la salle", "Room chat")}>
          <div className="row between">
            <h3 style={{ margin: 0 }}>💬 {t("Tchat de la salle", "Room chat")}</h3>
            <button className="btn ghost small" onClick={() => setOpen(false)} aria-label={t("Fermer le tchat", "Close the chat")}>✕</button>
          </div>
          <div className="chat-list" ref={listRef}>
            {msgs.length === 0 && <div className="small muted">{t("Aucun message pour l'instant.", "No messages yet.")}</div>}
            {msgs.map((m, i) => (
              <div key={i} className={`chat-msg ${m.pid === meId ? "mine" : ""}`}>
                <b>{m.name}</b> <span className="small muted">{new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                <div>{m.text}</div>
              </div>
            ))}
          </div>
          <form className="row" onSubmit={send}>
            <input ref={inputRef} style={{ flex: 1, minWidth: 0 }} value={text} maxLength={CHAT_MAX} onChange={(e) => setText(e.target.value)} placeholder={t("Écrire un message…", "Write a message…")} />
            <button className="btn small" disabled={busy || !text.trim()}>{t("Envoyer", "Send")}</button>
          </form>
          <div className="small muted">{t("Le formateur peut lire le tchat.", "Your teacher can read the chat.")}</div>
          {err && <div className="error">{err}</div>}
        </div>
      )}
      <button
        className={`chat-fab ${unread && !open ? "has-unread" : ""}`}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={open ? t("Fermer le tchat", "Close the chat") : unread ? t(`Tchat : ${unread} message(s) non lu(s)`, `Chat: ${unread} unread message(s)`) : t("Ouvrir le tchat", "Open the chat")}
      >
        {open ? "✕" : "💬"}
        {!open && unread > 0 && <span className="chat-badge">{unread > 9 ? "9+" : unread}</span>}
      </button>
    </>
  );
}

/** Espace formateur : lire le tchat d'une salle et l'effacer. */
export function ChatLog({ chat, act, busy }: { chat: ChatMessage[] | null | undefined; act: (b: Record<string, unknown>) => Promise<void>; busy?: boolean }) {
  if (!chat) return null;
  return (
    <details className="card">
      <summary><b>💬 Tchat de la salle ({chat.length})</b></summary>
      <div className="chat-list" style={{ marginTop: 10 }}>
        {chat.length === 0 && <div className="small muted">Aucun message.</div>}
        {chat.map((m, i) => (
          <div key={i} className="chat-msg">
            <b>{m.name}</b> <span className="small muted">{new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
            <div>{m.text}</div>
          </div>
        ))}
      </div>
      {chat.length > 0 && <button className="btn ghost small" style={{ marginTop: 10 }} disabled={busy} onClick={() => act({ action: "chatClear" })}>🧹 Effacer le tchat</button>}
    </details>
  );
}
