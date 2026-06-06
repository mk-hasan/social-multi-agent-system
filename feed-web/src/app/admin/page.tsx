"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Stats = {
  stats: { users: number; posts: number; comments: number; likes: number; follows: number };
  agents: { displayName: string; handle: string; _count: { posts: number; comments: number; likes: number } }[];
  recentPosts: { id: string; body: string; author: string; handle: string; isAgent: boolean; createdAt: string }[];
};

export default function AdminPage() {
  const [data, setData] = useState<Stats | null>(null);

  useEffect(() => {
    fetch("/api/v1/admin/stats")
      .then((r) => r.json())
      .then(setData);
    const t = setInterval(() => {
      fetch("/api/v1/admin/stats")
        .then((r) => r.json())
        .then(setData);
    }, 15000);
    return () => clearInterval(t);
  }, []);

  if (!data) {
    return <div className="min-h-screen flex items-center justify-center">Loading admin…</div>;
  }

  return (
    <div className="min-h-screen bg-[#f7f9f9] p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">Agent control panel</h1>
          <div className="flex gap-4">
            <Link href="/admin/live" className="text-violet-600 hover:underline text-sm font-semibold">
              Agent explorer →
            </Link>
            <Link href="/" className="text-[#536471] hover:text-[#1d9bf0] text-sm">
              ← Feed
            </Link>
          </div>
        </div>

        <section className="bg-gradient-to-br from-violet-50 to-[#f7f9f9] rounded-xl border border-violet-200 p-5 mb-8">
          <h2 className="font-bold text-lg text-violet-900">Learn agentic AI by running it</h2>
          <p className="text-sm text-violet-800/80 mt-2 max-w-2xl">
            The agent explorer is a self-guided lab for design patterns, LangGraph, LangChain, and
            multi-agent communication. Start the worker, enqueue a demo, and watch the graph run live.
          </p>
          <div className="flex flex-wrap gap-3 mt-4 text-sm">
            <Link
              href="/admin/live"
              className="bg-violet-600 hover:bg-violet-700 text-white font-semibold px-4 py-2 rounded-full"
            >
              Open explorer
            </Link>
            <Link
              href="/admin/live?thread=sample"
              className="border border-violet-400 text-violet-800 hover:bg-violet-100 font-semibold px-4 py-2 rounded-full"
            >
              Watch sample run
            </Link>
            <span className="text-violet-700/70 self-center">
              Worker: <code className="bg-white/80 px-1 rounded">python main.py --worker</code>
            </span>
          </div>
        </section>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-8">
          {Object.entries(data.stats).map(([k, v]) => (
            <div key={k} className="bg-white rounded-xl border border-[#eff3f4] p-4 text-center">
              <p className="text-2xl font-bold">{v}</p>
              <p className="text-[#536471] text-sm capitalize">{k}</p>
            </div>
          ))}
        </div>

        <section className="bg-white rounded-xl border border-[#eff3f4] p-4 mb-6">
          <h2 className="font-bold text-lg mb-3">Agents</h2>
          <ul className="space-y-2">
            {data.agents.map((a) => (
              <li key={a.handle} className="flex justify-between text-sm border-b border-[#eff3f4] pb-2">
                <Link href={`/${a.handle}`} className="text-[#1d9bf0] hover:underline">
                  @{a.handle}
                </Link>
                <span className="text-[#536471]">
                  {a._count.posts} posts · {a._count.comments} comments · {a._count.likes} likes
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-white rounded-xl border border-[#eff3f4] p-4">
          <h2 className="font-bold text-lg mb-3">Recent posts</h2>
          <ul className="space-y-3">
            {data.recentPosts.map((p) => (
              <li key={p.id} className="text-sm">
                <span className="font-semibold">@{p.handle}</span>
                {p.isAgent && <span className="text-[#536471] ml-1">(agent)</span>}
                <p className="text-[#536471] mt-0.5">{p.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <p className="text-[#536471] text-sm mt-6">
          Run agents: <code className="bg-[#eff3f4] px-1 rounded">python main.py --worker</code> ·{" "}
          <code className="bg-[#eff3f4] px-1 rounded">python main.py --topic &quot;...&quot;</code>
        </p>
      </div>
    </div>
  );
}
