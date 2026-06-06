"use client";

import { useEffect, useMemo, useState } from "react";
import type { AgentEvent, ThreadMessage } from "@/lib/agent-db";
import type { PipelineNodeId } from "@/lib/agent-knowledge";
import { MermaidChart } from "@/components/MermaidChart";
import {
  ARCHITECTURE_LAYERS,
  BREAK_SCENARIOS,
  FAILURE_INJECTIONS,
  GRAPH_MERMAID,
  EXPLORATION_CHECKLIST,
  estimateCostUsd,
  loadChecklist,
  saveChecklist,
} from "@/lib/teaching-extras";

type TeachingMeta = {
  langsmith: { enabled: boolean; url: string | null; hint: string; project: string };
  checkpoints: { checkpointId: string; state: Record<string, unknown> }[];
  identityUsage: { userId: string; actionKind: string; count: number }[];
};

export function TeachingEconomicsBar({ tokens, latencyMs, calls }: { tokens: number; latencyMs: number; calls: number }) {
  const usd = estimateCostUsd(tokens);
  return (
    <div className="flex flex-wrap gap-3 text-[10px] font-mono text-white/50">
      <span>~{tokens} tok</span>
      <span>{latencyMs}ms</span>
      <span>{calls} LLM calls</span>
      <span className="text-emerald-400/80">≈ ${usd.toFixed(4)} est.</span>
    </div>
  );
}

const NODE_TO_MERMAID: Record<PipelineNodeId | "hitl_gate" | "discard", string> = {
  coordinator: "coord",
  topic_source: "topic",
  post_composer: "compose",
  validator: "val",
  create_post: "pub",
  commenter: "comment",
  liker: "like",
  hitl_gate: "hitl",
  discard: "discard",
};

function chartWithHighlight(base: string, activeNode: PipelineNodeId | null): string {
  if (!activeNode) return base;
  const mid = NODE_TO_MERMAID[activeNode];
  if (!mid) return base;
  return `${base.trim()}\nclassDef active fill:#1d9bf0,stroke:#fff,stroke-width:2px,color:#fff\nclass ${mid} active`;
}

export function GraphDiagram({ activeNode = null }: { activeNode?: PipelineNodeId | null }) {
  const chart = chartWithHighlight(GRAPH_MERMAID, activeNode);
  return (
    <section className="rounded-xl border border-white/10 bg-black/30 p-4">
      <h3 className="text-xs font-bold uppercase text-white/50 mb-3">LangGraph structure</h3>
      <MermaidChart chart={chart} className="min-h-[140px] flex justify-center py-2" />
      <p className="text-[10px] text-white/40 mt-3">
        Also run <code className="bg-white/10 px-1 rounded">langgraph dev</code> for Studio.
        {activeNode && (
          <span className="text-[#1d9bf0] ml-2">Highlighted: {activeNode}</span>
        )}
      </p>
    </section>
  );
}

export function PromptInspector({ events }: { events: AgentEvent[] }) {
  const snapshots = useMemo(() => {
    return events
      .filter((e) => e.payload?.llmSnapshot || (e.payload?.llmSnapshot as unknown))
      .map((e) => ({
        id: e.id,
        agent: e.agent,
        at: e.createdAt,
        snap: (e.payload?.llmSnapshot || e.payload) as Record<string, unknown>,
      }))
      .slice(-6)
      .reverse();
  }, [events]);

  if (!snapshots.length) {
    return (
      <section className="rounded-xl border border-white/10 bg-black/30 p-4 text-xs text-white/40">
        Prompt inspector — run a compose job to capture LLM prompts.
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-white/10 bg-black/30 p-4">
      <h3 className="text-xs font-bold uppercase text-violet-400 mb-2">Prompt inspector (LangChain layer)</h3>
      <div className="space-y-3 max-h-[280px] overflow-y-auto">
        {snapshots.map((s) => (
          <div key={s.id} className="text-[10px] font-mono border border-white/5 rounded p-2">
            <p className="text-[#1d9bf0]">{s.agent} · {s.at.slice(11, 19)}</p>
            {"system" in s.snap && (
              <p className="text-white/50 mt-1"><span className="text-white/30">system:</span> {String(s.snap.system).slice(0, 200)}…</p>
            )}
            {"user" in s.snap && (
              <p className="text-white/60 mt-1"><span className="text-white/30">user:</span> {String(s.snap.user).slice(0, 240)}…</p>
            )}
            {"output" in s.snap && (
              <p className="text-emerald-400/80 mt-1"><span className="text-white/30">out:</span> {String(s.snap.output).slice(0, 160)}…</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export function CheckpointViewer({ threadId }: { threadId: string }) {
  const [rows, setRows] = useState<TeachingMeta["checkpoints"]>([]);
  useEffect(() => {
    if (!threadId) return;
    fetch(`/api/v1/admin/teaching?threadId=${encodeURIComponent(threadId)}`)
      .then((r) => r.json())
      .then((d) => setRows(d.checkpoints ?? []));
  }, [threadId]);

  return (
    <section className="rounded-xl border border-white/10 bg-black/30 p-4">
      <h3 className="text-xs font-bold uppercase text-emerald-400 mb-2">LangGraph checkpoints (real state)</h3>
      {!rows.length && <p className="text-xs text-white/40">No checkpoints for this thread yet.</p>}
      <div className="space-y-2 max-h-[240px] overflow-y-auto">
        {rows.map((cp) => (
          <details key={cp.checkpointId} className="text-[10px] font-mono border border-white/5 rounded p-2">
            <summary className="cursor-pointer text-white/70">{cp.checkpointId.slice(0, 12)}…</summary>
            <pre className="mt-2 text-white/50 overflow-x-auto">{JSON.stringify(cp.state, null, 2).slice(0, 1200)}</pre>
          </details>
        ))}
      </div>
    </section>
  );
}

export function AssignmentReasonPanel({ events }: { events: AgentEvent[] }) {
  const ev = [...events].reverse().find((e) => e.eventType === "assignment_reason");
  if (!ev?.payload) return null;
  const roles = ["author", "commenter", "liker"] as const;
  return (
    <section className="rounded-xl border border-white/10 bg-black/30 p-4">
      <h3 className="text-xs font-bold uppercase text-amber-400 mb-2">Why this agent?</h3>
      <p className="text-xs text-white/60 mb-2">{ev.message}</p>
      {roles.map((role) => {
        const scores = ev.payload?.[role] as { handle?: string; weight?: number; usageCount?: number }[] | undefined;
        if (!scores?.length) return null;
        return (
          <div key={role} className="mb-2">
            <p className="text-[10px] uppercase text-white/40">{role}</p>
            <ul className="text-[10px] font-mono text-white/70">
              {scores.map((s) => (
                <li key={String(s.handle)}>
                  @{String(s.handle)} weight={s.weight} uses={s.usageCount}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

export function ArchitectureMap({ activeNode }: { activeNode: PipelineNodeId | null }) {
  return (
    <section className="rounded-xl border border-white/10 bg-black/30 p-4">
      <h3 className="text-xs font-bold uppercase text-white/50 mb-2">Architecture map</h3>
      <div className="grid sm:grid-cols-2 gap-2">
        {ARCHITECTURE_LAYERS.map((layer) => {
          const lit = activeNode && layer.nodes.includes(activeNode);
          return (
            <div
              key={layer.id}
              className={`rounded-lg p-2 text-[10px] border ${lit ? "border-[#1d9bf0] bg-[#1d9bf0]/10" : "border-white/5 bg-black/20"}`}
            >
              <p className="font-bold text-white/80">{layer.label}</p>
              {layer.paths.map((p) => (
                <p key={p} className="font-mono text-white/40 truncate">{p}</p>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function BreakItPanel({ onRun }: { onRun: (action: string) => void }) {
  return (
    <section className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4">
      <h3 className="text-xs font-bold uppercase text-rose-400 mb-2">Break it on purpose</h3>
      <div className="flex flex-wrap gap-2">
        {BREAK_SCENARIOS.map((s) => (
          <button
            key={s.id}
            type="button"
            title={s.description}
            onClick={() => onRun(s.action)}
            className="text-[10px] px-2 py-1 rounded-full border border-rose-400/30 text-rose-200 hover:bg-rose-500/10"
          >
            {s.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 mt-2 pt-2 border-t border-white/10">
        {FAILURE_INJECTIONS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onRun(`inject:${f.id}`)}
            className="text-[10px] px-2 py-1 rounded-full border border-white/15 text-white/60 hover:bg-white/5"
          >
            {f.label}
          </button>
        ))}
      </div>
    </section>
  );
}

export function HitlPanel({
  pending,
  onApprove,
}: {
  pending: AgentEvent | null;
  onApprove: () => void;
}) {
  if (!pending) return null;
  const p = pending.payload || {};
  return (
    <section className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 animate-pulse">
      <h3 className="text-xs font-bold uppercase text-amber-300">Human-in-the-loop — approval required</h3>
      <p className="text-sm text-white/80 mt-2">{String(p.postBody || "").slice(0, 300)}</p>
      <button type="button" onClick={onApprove} className="mt-3 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold px-4 py-2 rounded-full">
        Approve & publish
      </button>
    </section>
  );
}

export function LangSmithLink() {
  const [meta, setMeta] = useState<TeachingMeta["langsmith"] | null>(null);
  useEffect(() => {
    fetch("/api/v1/admin/teaching").then((r) => r.json()).then((d) => setMeta(d.langsmith));
  }, []);
  if (!meta) return null;
  return (
    <div className="text-[10px] text-white/50">
      LangSmith:{" "}
      {meta.enabled && meta.url ? (
        <a href={meta.url} target="_blank" rel="noreferrer" className="text-[#1d9bf0] hover:underline">
          {meta.project} ↗
        </a>
      ) : (
        <span>{meta.hint}</span>
      )}
    </div>
  );
}

export function ExplorationChecklistPanel({ events }: { events: AgentEvent[] }) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  useEffect(() => setChecked(loadChecklist()), []);

  const eventTypes = new Set(events.map((e) => e.eventType));

  function toggle(id: string) {
    setChecked((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      saveChecklist(next);
      return next;
    });
  }

  return (
    <section className="rounded-xl border border-white/10 bg-black/30 p-4">
      <h3 className="text-xs font-bold uppercase text-white/50 mb-2">Exploration checklist</h3>
      <ul className="space-y-2 text-xs">
        {EXPLORATION_CHECKLIST.map((item) => {
          const auto = eventTypes.has(item.eventMatch);
          return (
            <li key={item.id} className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={Boolean(checked[item.id]) || auto}
                onChange={() => toggle(item.id)}
              />
              <span className={auto ? "text-emerald-400/90" : "text-white/70"}>{item.label}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** @deprecated Use ExplorationChecklistPanel */
export const StudentChecklistPanel = ExplorationChecklistPanel;

export function InnerMonologuePane({
  messages,
  feedSnippet,
}: {
  messages: ThreadMessage[];
  feedSnippet: string;
}) {
  return (
    <section className="rounded-xl border border-white/10 bg-black/30 p-4 grid md:grid-cols-2 gap-3">
      <div>
        <h3 className="text-xs font-bold uppercase text-violet-400 mb-2">Inner monologue (thread memory)</h3>
        <div className="max-h-[160px] overflow-y-auto space-y-1 text-[11px]">
          {messages.slice(-8).map((m) => (
            <p key={m.seq}><span className="text-[#1d9bf0]">{m.agentName || m.role}:</span> {m.content.slice(0, 100)}</p>
          ))}
          {!messages.length && <p className="text-white/40">Select a replay thread.</p>}
        </div>
      </div>
      <div>
        <h3 className="text-xs font-bold uppercase text-emerald-400 mb-2">Public output (feed)</h3>
        <p className="text-[11px] text-white/70">{feedSnippet || "Posts appear on the feed pane →"}</p>
      </div>
    </section>
  );
}

export function CompareRunsPanel({
  threadA,
  threadB,
  threads,
  onSelectB,
}: {
  threadA: string;
  threadB: string;
  threads: { threadId: string; eventCount: number }[];
  onSelectB: (id: string) => void;
}) {
  const [eventsB, setEventsB] = useState<AgentEvent[]>([]);
  useEffect(() => {
    if (!threadB) return;
    fetch(`/api/v1/admin/live?threadId=${encodeURIComponent(threadB)}`)
      .then((r) => r.json())
      .then((d) => setEventsB(d.events ?? []));
  }, [threadB]);

  return (
    <section className="rounded-xl border border-white/10 bg-black/30 p-4">
      <h3 className="text-xs font-bold uppercase text-white/50 mb-2">Compare runs</h3>
      <p className="text-[10px] text-white/40 mb-2">A: {threadA ? threadA.slice(0, 12) : "live"}…</p>
      <select
        value={threadB}
        onChange={(e) => onSelectB(e.target.value)}
        className="bg-black/40 border border-white/10 rounded px-2 py-1 text-xs w-full mb-2"
      >
        <option value="">Compare with…</option>
        {threads.filter((t) => t.threadId !== threadA).map((t) => (
          <option key={t.threadId} value={t.threadId}>{t.threadId.slice(0, 8)}… ({t.eventCount})</option>
        ))}
      </select>
      {threadB && (
        <div className="grid grid-cols-2 gap-2 text-[10px] font-mono max-h-[120px] overflow-y-auto">
          <div>
            {eventsB.filter((e) => e.eventType === "post_created").slice(-1).map((e) => (
              <p key={e.id} className="text-white/70">{e.message}</p>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
