"use client";

import { useEffect, useState } from "react";
import { MermaidChart } from "@/components/MermaidChart";
import { COMMUNICATION_MERMAID } from "@/lib/teaching-extras";
import type { WorkerStatus } from "@/lib/explore-onboarding";
import {
  EXPLORE_ACTION_LABELS,
  EXPLORE_PATH,
  SETUP_STEPS,
  WORKER_CMD,
  type ExploreActionKey,
  type ExplorePathStep,
  type SetupStep,
} from "@/lib/explore-onboarding";
import type { CurriculumTabId } from "@/lib/agent-knowledge";

type PrereqResponse = {
  feedApp: { ok: boolean; error?: string };
  agentDb: { ok: boolean; error?: string };
  agentApiKeys: { ok: boolean; hint: string };
  worker: {
    status: string;
    lastActivityAt: string | null;
    runningJobs: number;
    pendingJobs: number;
    command: string;
  };
  readyForLiveDemos: boolean;
};

function statusDot(ok: boolean | undefined, warn?: boolean) {
  if (ok) return "bg-emerald-400";
  if (warn) return "bg-amber-400";
  return "bg-rose-400";
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      className="shrink-0 text-[10px] px-2 py-1 rounded border border-white/15 hover:bg-white/10 text-white/60 hover:text-white"
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function stepOk(data: PrereqResponse, check?: SetupStep["check"]): boolean | undefined {
  if (!check) return undefined;
  if (check === "feedApp") return data.feedApp.ok;
  if (check === "agentDb") return data.agentDb.ok;
  if (check === "agentApiKeys") return data.agentApiKeys.ok;
  if (check === "worker") return data.worker.status === "active";
  return undefined;
}

export function SetupChecklistPanel() {
  const [data, setData] = useState<PrereqResponse | null>(null);
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    fetch("/api/v1/admin/explore/prerequisites")
      .then((r) => r.json())
      .then((d: PrereqResponse) => {
        setData(d);
        if (d.readyForLiveDemos) setExpanded(false);
      });
    const t = setInterval(() => {
      fetch("/api/v1/admin/explore/prerequisites")
        .then((r) => r.json())
        .then(setData);
    }, 15000);
    return () => clearInterval(t);
  }, []);

  if (!data) return null;

  const doneCount = SETUP_STEPS.filter((s) => stepOk(data, s.check) === true).length;
  const checkedSteps = SETUP_STEPS.filter((s) => s.check).length;

  return (
    <section className="rounded-xl border border-white/10 bg-black/30 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-xs font-bold uppercase text-white/50">Setup checklist</h3>
          <p className="text-xs text-white/50 mt-1">
            {data.readyForLiveDemos
              ? "Ready for live demos — expand if you need the commands again."
              : `${doneCount}/${checkedSteps} checks passing — follow the steps below for live runs.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="text-xs text-[#1d9bf0] hover:underline"
        >
          {expanded ? "Collapse" : "Show setup steps"}
        </button>
      </div>

      {!expanded && (
        <ul className="mt-3 flex flex-wrap gap-2 text-[10px]">
          {SETUP_STEPS.map((s) => {
            const ok = stepOk(data, s.check);
            return (
              <li
                key={s.id}
                className={`px-2 py-1 rounded-full border ${
                  ok === true
                    ? "border-emerald-500/40 text-emerald-300"
                    : ok === false
                      ? "border-rose-500/30 text-rose-300/80"
                      : "border-white/15 text-white/50"
                }`}
              >
                {s.title}
              </li>
            );
          })}
        </ul>
      )}

      {expanded && (
        <ol className="mt-4 space-y-3">
          {SETUP_STEPS.map((step, idx) => {
            const ok = stepOk(data, step.check);
            return (
              <li key={step.id} className="rounded-lg border border-white/10 bg-black/20 p-3">
                <div className="flex items-start gap-2">
                  <span
                    className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${statusDot(ok === true, ok === false && step.check === "worker")}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white">
                      {idx + 1}. {step.title}
                    </p>
                    <p className="text-xs text-white/50 mt-0.5">{step.description}</p>
                    <div className="mt-2 flex gap-2 items-start">
                      <pre className="flex-1 text-[10px] font-mono bg-black/40 border border-white/10 rounded px-2 py-1.5 overflow-x-auto text-emerald-100/90 whitespace-pre-wrap">
                        {step.command}
                      </pre>
                      <CopyButton text={step.command} />
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** @deprecated use SetupChecklistPanel */
export const PrerequisitesPanel = SetupChecklistPanel;

export function NextStepCard({
  exploreStep,
  activeExplore,
  onAction,
  onPrev,
  onNext,
  onJumpTab,
}: {
  exploreStep: number;
  activeExplore: ExplorePathStep;
  onAction: (key: ExploreActionKey) => void;
  onPrev: () => void;
  onNext: () => void;
  onJumpTab: (tab: CurriculumTabId) => void;
}) {
  return (
    <section
      id="next-step"
      className="rounded-2xl border border-[#1d9bf0]/40 bg-gradient-to-br from-[#1d9bf0]/10 to-transparent p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[#1d9bf0]">Your next step</h2>
        <span className="text-xs text-white/40">
          {exploreStep + 1} / {EXPLORE_PATH.length}
        </span>
      </div>
      <p className="font-bold text-base text-white">{activeExplore.title}</p>
      <p className="text-sm text-white/70 mt-1">{activeExplore.body}</p>
      {activeExplore.tryIt && (
        <p className="text-xs text-emerald-400/90 mt-2 bg-emerald-500/10 rounded-lg px-2 py-1">
          Try it: {activeExplore.tryIt}
        </p>
      )}
      {activeExplore.actionKey && (
        <button
          type="button"
          onClick={() => onAction(activeExplore.actionKey!)}
          className="mt-4 bg-[#1d9bf0] hover:bg-[#1a8cd8] text-white text-sm font-bold px-5 py-2.5 rounded-full"
        >
          {EXPLORE_ACTION_LABELS[activeExplore.actionKey]}
        </button>
      )}
      <div className="flex gap-2 mt-4 flex-wrap items-center">
        <button
          type="button"
          disabled={exploreStep === 0}
          onClick={onPrev}
          className="text-xs text-white/50 disabled:opacity-30"
        >
          ← Prev step
        </button>
        <button
          type="button"
          onClick={() => onJumpTab(activeExplore.focus)}
          className="text-xs text-[#1d9bf0]"
        >
          Read {activeExplore.focus} curriculum
        </button>
        <button
          type="button"
          disabled={exploreStep >= EXPLORE_PATH.length - 1}
          onClick={onNext}
          className="text-xs text-[#1d9bf0] ml-auto disabled:opacity-30"
        >
          Skip to next →
        </button>
      </div>
    </section>
  );
}

export function CommunicationDiagram() {
  return (
    <section className="rounded-xl border border-cyan-500/30 bg-black/30 p-4 mt-4">
      <h3 className="text-xs font-bold uppercase text-cyan-400 mb-2">Agent communication layers</h3>
      <p className="text-[11px] text-white/50 mb-3">
        No direct agent-to-agent RPC — coordination via shared state, REST tools, async jobs, and events.
      </p>
      <MermaidChart chart={COMMUNICATION_MERMAID} className="min-h-[200px]" />
    </section>
  );
}

export function ChatbotVsAgentPanel({ onWatchSample }: { onWatchSample: () => void }) {
  return (
    <section className="rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-500/10 to-transparent p-5">
      <h2 className="text-sm font-bold uppercase tracking-wider text-violet-400 mb-3">Chatbot vs agent</h2>
      <div className="grid md:grid-cols-2 gap-4 text-sm">
        <div className="rounded-xl bg-black/40 border border-white/10 p-4">
          <h3 className="font-bold text-white/90">Chatbot</h3>
          <p className="text-white/50 text-xs mt-1">One prompt → one response</p>
          <div className="mt-3 rounded-lg bg-[#15202b] border border-white/5 p-3 text-xs text-white/70">
            <p className="text-white/40 mb-1">User</p>
            <p>Write a post about morning routines.</p>
            <p className="text-white/40 mt-3 mb-1">Assistant</p>
            <p>Here are five morning routine tips you could try…</p>
          </div>
          <p className="text-[10px] text-white/40 mt-2">Text in a box. No side effects. No memory across steps.</p>
        </div>
        <div className="rounded-xl bg-black/40 border border-[#1d9bf0]/30 p-4">
          <h3 className="font-bold text-[#1d9bf0]">This agent</h3>
          <p className="text-white/50 text-xs mt-1">Goal → graph → feed</p>
          <ul className="mt-3 space-y-1 text-xs text-white/80">
            <li>1. Coordinator assigns roles</li>
            <li>2. Composer drafts (LLM + persona)</li>
            <li>3. Validator critiques — may retry</li>
            <li>4. Publisher posts to real feed API</li>
            <li>5. Commenter + liker (other agents)</li>
          </ul>
          <p className="text-[10px] text-emerald-400/90 mt-3">Output lands on the public feed. Stateful, multi-step, tool-using.</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onWatchSample}
        className="mt-4 bg-violet-500 hover:bg-violet-600 text-white text-xs font-bold px-4 py-2 rounded-full"
      >
        Watch the agent run (sample)
      </button>
    </section>
  );
}

export function WorkerStatusBanner({
  status,
  pendingJobs,
}: {
  status: WorkerStatus;
  pendingJobs: number;
}) {
  if (status === "active" || status === "sample") return null;

  const isMissing = status === "missing";
  const isQueued = status === "queued";
  const isIdle = status === "idle";

  if (!isMissing && !isQueued && !isIdle) return null;

  return (
    <div
      className={`mx-4 md:mx-6 mt-4 rounded-xl border px-4 py-3 text-sm ${
        isMissing
          ? "border-rose-500/40 bg-rose-500/10 text-rose-100"
          : isQueued
            ? "border-amber-500/40 bg-amber-500/10 text-amber-100"
            : "border-white/15 bg-white/5 text-white/80"
      }`}
    >
      {isMissing && (
        <>
          <strong className="font-semibold">Worker not running.</strong>{" "}
          {pendingJobs} job{pendingJobs === 1 ? "" : "s"} waiting in the queue with no processor.
          Start it in a terminal:{" "}
          <code className="bg-black/30 px-1.5 py-0.5 rounded text-xs">{WORKER_CMD}</code>
        </>
      )}
      {isQueued && (
        <>
          <strong className="font-semibold">Jobs queued.</strong> Waiting for the worker to pick them up.
          If nothing happens in ~20s, run:{" "}
          <code className="bg-black/30 px-1.5 py-0.5 rounded text-xs">{WORKER_CMD}</code>
        </>
      )}
      {isIdle && (
        <>
          <strong className="font-semibold">Ready to run live demos.</strong> Start the worker, then enqueue a
          topic below:{" "}
          <code className="bg-black/30 px-1.5 py-0.5 rounded text-xs">{WORKER_CMD}</code>
          {" · "}
          Or watch the sample run first — no worker needed.
        </>
      )}
    </div>
  );
}

export function StartHerePanel({
  exploreStep,
  onWatchSample,
  onWatchRetrySample,
  onDismiss,
}: {
  exploreStep: number;
  onWatchSample: () => void;
  onWatchRetrySample: () => void;
  onDismiss: () => void;
}) {
  return (
    <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-transparent p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-400">Start here</h2>
          <p className="text-sm text-white/70 mt-1 max-w-2xl">
            Self-guided tour of agentic AI — run the graph, read the patterns, watch agents coordinate on a
            real feed. No instructor needed.
          </p>
        </div>
        <button type="button" onClick={onDismiss} className="text-xs text-white/40 hover:text-white">
          Dismiss
        </button>
      </div>
      <ol className="grid md:grid-cols-3 gap-3 text-sm mb-4">
        <li className="rounded-xl bg-black/30 border border-white/10 p-3">
          <span className="text-emerald-400 font-bold">1.</span>{" "}
          <strong>Watch</strong> the bundled sample run — pipeline lights up instantly.
        </li>
        <li className="rounded-xl bg-black/30 border border-white/10 p-3">
          <span className="text-emerald-400 font-bold">2.</span>{" "}
          <strong>Start worker</strong>{" "}
          <code className="text-[10px] bg-white/10 px-1 rounded block mt-1">{WORKER_CMD}</code>
        </li>
        <li className="rounded-xl bg-black/30 border border-white/10 p-3">
          <span className="text-emerald-400 font-bold">3.</span>{" "}
          Follow <strong>Your next step</strong> below (step {exploreStep + 1} of {EXPLORE_PATH.length}).
        </li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onWatchSample}
          className="bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold px-4 py-2 rounded-full"
        >
          Watch sample run
        </button>
        <button
          type="button"
          onClick={onWatchRetrySample}
          className="border border-amber-400/40 text-amber-200 hover:bg-amber-500/10 text-sm px-4 py-2 rounded-full"
        >
          Validator retry sample
        </button>
        <a href="#next-step" className="border border-white/20 hover:bg-white/10 text-sm px-4 py-2 rounded-full">
          Jump to next step
        </a>
      </div>
    </section>
  );
}
