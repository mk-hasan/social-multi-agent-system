"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";

type ApiKeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
};

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [name, setName] = useState("agent-key");
  const [rawKey, setRawKey] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function load() {
    const res = await fetch("/api/v1/api-keys");
    if (res.status === 401) {
      window.location.href = "/login";
      return;
    }
    const data = await res.json();
    setKeys(data.keys ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  async function createKey(e: FormEvent) {
    e.preventDefault();
    setError("");
    setRawKey(null);
    const res = await fetch("/api/v1/api-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) {
      setError("Failed to create key");
      return;
    }
    const data = await res.json();
    setRawKey(data.rawKey);
    await load();
  }

  async function revoke(id: string) {
    await fetch(`/api/v1/api-keys?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await load();
  }

  return (
    <div className="min-h-screen">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-[680px] mx-auto px-4 py-3 flex items-center justify-between">
          <h1 className="text-lg font-bold">API Keys</h1>
          <Link href="/" className="text-[#1877f2] text-sm hover:underline">
            Feed
          </Link>
        </div>
      </header>

      <main className="max-w-[680px] mx-auto px-4 py-6 space-y-6">
        <section className="bg-white rounded-lg shadow p-4">
          <h2 className="font-semibold mb-2">Create key</h2>
          <p className="text-sm text-gray-600 mb-3">
            Agents use Bearer tokens: <code className="bg-gray-100 px-1">Authorization: Bearer &lt;key&gt;</code>
          </p>
          <form onSubmit={createKey} className="flex gap-2">
            <input
              className="flex-1 border border-gray-300 rounded-md px-3 py-2 text-sm"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Key name"
            />
            <button type="submit" className="bg-[#1877f2] text-white px-4 py-2 rounded-md text-sm font-semibold">
              Create
            </button>
          </form>
          {error && <p className="text-red-600 text-sm mt-2">{error}</p>}
          {rawKey && (
            <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded text-sm">
              <p className="font-semibold text-amber-900">Copy now — shown once:</p>
              <code className="block mt-1 break-all text-xs">{rawKey}</code>
            </div>
          )}
        </section>

        <section className="bg-white rounded-lg shadow divide-y">
          {keys.length === 0 && (
            <p className="p-4 text-sm text-gray-500">No active keys.</p>
          )}
          {keys.map((k) => (
            <div key={k.id} className="p-4 flex items-center justify-between gap-4">
              <div>
                <p className="font-medium text-sm">{k.name}</p>
                <p className="text-xs text-gray-500">
                  {k.keyPrefix}… · created {new Date(k.createdAt).toLocaleDateString()}
                  {k.lastUsedAt ? ` · last used ${new Date(k.lastUsedAt).toLocaleString()}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => revoke(k.id)}
                className="text-red-600 text-sm hover:underline shrink-0"
              >
                Revoke
              </button>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
