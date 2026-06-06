"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { IconBell } from "@/components/icons";

type Notif = {
  id: string;
  type: string;
  preview?: string;
  read: boolean;
  createdAt: string;
  actor: { displayName: string; handle: string };
};

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(0);

  async function load() {
    const res = await fetch("/api/v1/notifications");
    if (!res.ok) return;
    const data = await res.json();
    setItems(data.items ?? []);
    setUnread(data.unreadCount ?? 0);
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, []);

  async function markAllRead() {
    await fetch("/api/v1/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    load();
  }

  function label(n: Notif) {
    const who = n.actor.displayName;
    if (n.type === "like") return `${who} liked your post`;
    if (n.type === "comment") return `${who} commented on your post`;
    if (n.type === "mention") return `${who} mentioned you`;
    if (n.type === "follow") return `${who} followed you`;
    return `${who} interacted with you`;
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative p-2 rounded-full hover:bg-[#eff3f4] text-[#536471]"
        aria-label="Notifications"
      >
        <IconBell className="w-5 h-5" />
        {unread > 0 && (
          <span className="absolute top-1 right-1 bg-[#1d9bf0] text-white text-[10px] font-bold min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-2 w-80 max-h-96 overflow-y-auto bg-white rounded-xl shadow-xl border border-[#eff3f4] z-50">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#eff3f4]">
              <span className="font-bold">Notifications</span>
              {unread > 0 && (
                <button type="button" onClick={markAllRead} className="text-[#1d9bf0] text-sm hover:underline">
                  Mark all read
                </button>
              )}
            </div>
            {items.length === 0 ? (
              <p className="text-[#536471] text-sm text-center py-8">No notifications yet</p>
            ) : (
              <ul>
                {items.map((n) => (
                  <li
                    key={n.id}
                    className={`px-4 py-3 border-b border-[#eff3f4] text-sm ${!n.read ? "bg-[#1d9bf0]/5" : ""}`}
                  >
                    <Link href={`/${n.actor.handle}`} className="font-semibold hover:underline">
                      {label(n)}
                    </Link>
                    {n.preview && <p className="text-[#536471] mt-1 truncate">{n.preview}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
