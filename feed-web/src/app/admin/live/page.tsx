"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { AgentEvent, AgentJob, ThreadMessage, ThreadSummary } from "@/lib/agent-db";
import {
  CURRICULUM_TABS,
  DEMO_SCENARIOS,
  EVENT_EXPLAIN,
  GRAPH_STATE_KEYS,
  GLOSSARY,
  NODE_PATTERNS,
  NODE_SOURCES,
  PERSONAS,
  PIPELINE_NODES,
  TOUR_STEPS,
  type CurriculumTabId,
  type PipelineNodeId,
} from "@/lib/agent-knowledge";
import {
  EXPLORE_PATH,
  IMMEDIATE_ADVANCE_ACTIONS,
  inferWorkerStatus,
  jobCompleteAdvanceStep,
  loadExploreStep,
  loadStartHereDismissed,
  sampleAdvanceTargetStep,
  saveExploreStep,
  saveStartHereDismissed,
  type ExploreActionKey,
} from "@/lib/explore-onboarding";
import { SAMPLE_THREAD_ID, SAMPLE_RETRY_THREAD_ID, SAMPLE_THREADS, isSampleThread } from "@/lib/sample-thread";
import { diffKeys, stateDiffForNode } from "@/lib/teaching-state";
import {
  StartHerePanel,
  WorkerStatusBanner,
  ChatbotVsAgentPanel,
  CommunicationDiagram,
  SetupChecklistPanel,
  NextStepCard,
} from "./ExploreOnboarding";
import {
  ArchitectureMap,
  AssignmentReasonPanel,
  BreakItPanel,
  CheckpointViewer,
  CompareRunsPanel,
  GraphDiagram,
  HitlPanel,
  InnerMonologuePane,
  LangSmithLink,
  PromptInspector,
  ExplorationChecklistPanel,
  TeachingEconomicsBar,
} from "./TeachingPanels";

const AGENTS = [
  { handle: "sophie_m", name: "Sophie Müller", color: "#8b5cf6", x: 50, y: 18 },
  { handle: "kenji_t", name: "Kenji Tanaka", color: "#0ea5e9", x: 18, y: 82 },
  { handle: "amara_o", name: "Amara Okafor", color: "#f59e0b", x: 82, y: 82 },
] as const;

type NodeState = "idle" | "active" | "success" | "warning" | "error";
type FeedPost = {
  id: string;
  body: string;
  createdAt: string;
  author: { displayName: string; handle?: string | null };
};

function statusToNodeState(status: string): NodeState {
  if (status === "active") return "active";
  if (status === "success") return "success";
  if (status === "warning") return "warning";
  if (status === "error") return "error";
  return "idle";
}

const nodeStyles: Record<NodeState, string> = {
  idle: "bg-white/10 border-white/20 text-white/70 hover:bg-white/15 cursor-pointer",
  active: "bg-[#1d9bf0] border-[#1d9bf0] text-white shadow-lg shadow-[#1d9bf0]/40 animate-pulse cursor-pointer",
  success: "bg-emerald-500 border-emerald-500 text-white cursor-pointer",
  warning: "bg-amber-400 border-amber-400 text-[#0f1419] cursor-pointer",
  error: "bg-rose-500 border-rose-500 text-white cursor-pointer",
};

function formatTime(iso: string, mounted: boolean) {
  if (!mounted) return "…";
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

function jobStatusColor(status: string) {
  if (status === "running") return "text-[#1d9bf0]";
  if (status === "completed") return "text-emerald-400";
  if (status === "failed") return "text-rose-400";
  if (status === "pending") return "text-amber-400";
  return "text-white/50";
}

function LiveDashboardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const threadParam = searchParams.get("thread") || "";

  const [mounted, setMounted] = useState(false);
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [jobs, setJobs] = useState<AgentJob[]>([]);
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [feedPosts, setFeedPosts] = useState<FeedPost[]>([]);
  const [pendingJobs, setPendingJobs] = useState(0);
  const [connected, setConnected] = useState(false);
  const [activeEdges, setActiveEdges] = useState<{ from: string; to: string; key: string }[]>([]);

  const [selectedNode, setSelectedNode] = useState<PipelineNodeId | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<AgentEvent | null>(null);
  const [selectedJob, setSelectedJob] = useState<AgentJob | null>(null);
  const [selectedPersona, setSelectedPersona] = useState<string | null>(null);
  const [showGlossary, setShowGlossary] = useState(false);
  const [tourStep, setTourStep] = useState<number | null>(null);

  const [replayThread, setReplayThread] = useState(threadParam);
  const [replayIndex, setReplayIndex] = useState<number | null>(null);
  const [replayEvents, setReplayEvents] = useState<AgentEvent[]>([]);

  const [topic, setTopic] = useState(DEMO_SCENARIOS[0].topic);
  const [demoFast, setDemoFast] = useState(false);
  const [enqueueStatus, setEnqueueStatus] = useState("");
  const [cinemaMode, setCinemaMode] = useState(false);
  const [curriculumTab, setCurriculumTab] = useState<CurriculumTabId>("agents");
  const [exploreStep, setExploreStep] = useState(0);
  const [compareThreadB, setCompareThreadB] = useState("");
  const [startHereDismissed, setStartHereDismissed] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const timelineRef = useRef<HTMLDivElement>(null);
  const pendingAdvanceRef = useRef<{ action: ExploreActionKey; atStep: number; threadId?: string } | null>(null);
  const sampleScrollRef = useRef(false);

  useEffect(() => {
    setExploreStep(loadExploreStep());
    setStartHereDismissed(loadStartHereDismissed());
  }, []);

  useEffect(() => {
    saveExploreStep(exploreStep);
  }, [exploreStep]);

  // Legacy ?teach=1 / ?student=1 / ?present=1 → clean URL
  useEffect(() => {
    const legacy =
      searchParams.has("teach") || searchParams.has("student") || searchParams.has("present") || searchParams.has("cohort");
    if (!legacy) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("teach");
    params.delete("student");
    params.delete("present");
    params.delete("cohort");
    const q = params.toString();
    router.replace(q ? `/admin/live?${q}` : "/admin/live");
  }, [searchParams, router]);

  const displayEvents = useMemo(() => {
    if (replayThread && replayEvents.length) {
      const end = replayIndex === null ? replayEvents.length : replayIndex + 1;
      return replayEvents.slice(0, end);
    }
    return events;
  }, [events, replayThread, replayEvents, replayIndex]);

  const nodeStateDiff = useMemo(() => {
    if (!selectedNode) return null;
    return stateDiffForNode(displayEvents, selectedNode);
  }, [displayEvents, selectedNode]);

  const stateDiffRows = useMemo(() => {
    if (!nodeStateDiff) return [];
    return diffKeys(nodeStateDiff.before, nodeStateDiff.after).filter((r) => r.changed || r.after !== "—");
  }, [nodeStateDiff]);

  const activeCurriculum = CURRICULUM_TABS.find((t) => t.id === curriculumTab) ?? CURRICULUM_TABS[0];
  const activeExplore = EXPLORE_PATH[exploreStep];

  const workerStatus = useMemo(
    () =>
      inferWorkerStatus({
        isSampleReplay: isSampleThread(replayThread),
        pendingJobs,
        jobs,
        liveEvents: events,
      }),
    [replayThread, pendingJobs, jobs, events],
  );

  const liveMode = !replayIndex && replayIndex !== 0 && !replayThread;

  const loadData = useCallback(async (threadId?: string) => {
    const q = threadId ? `?threadId=${encodeURIComponent(threadId)}` : "";
    const res = await fetch(`/api/v1/admin/live${q}`);
    const data = await res.json();
    if (threadId) {
      setReplayEvents(data.events ?? []);
      setMessages(data.messages ?? []);
    } else {
      setEvents(data.events ?? []);
      setThreads(data.threads ?? []);
    }
    setJobs(data.jobs ?? []);
    setPendingJobs(data.pendingJobs ?? 0);
  }, []);

  useEffect(() => {
    setMounted(true);
    loadData();
    fetch("/api/v1/feed?limit=8")
      .then((r) => r.json())
      .then((d) => setFeedPosts(d.items ?? []));

    const jobsTimer = setInterval(() => loadData(replayThread || undefined), 8000);
    const feedTimer = setInterval(() => {
      fetch("/api/v1/feed?limit=8")
        .then((r) => r.json())
        .then((d) => setFeedPosts(d.items ?? []));
    }, 6000);

    const es = new EventSource("/api/v1/admin/live/stream");
    es.addEventListener("connected", () => setConnected(true));
    es.addEventListener("events", (e) => {
      if (replayThread) return;
      const data = JSON.parse(e.data) as { events: AgentEvent[]; bootstrap?: boolean };
      setEvents((prev) => {
        const merged = data.bootstrap ? data.events : [...prev, ...data.events];
        const seen = new Set<string>();
        return merged.filter((ev) => {
          if (seen.has(ev.id)) return false;
          seen.add(ev.id);
          return true;
        }).slice(-300);
      });
      for (const ev of data.events) {
        if (ev.fromAgent && ev.toAgent && ev.toAgent !== "feed") {
          const key = `${ev.id}-${ev.fromAgent}-${ev.toAgent}`;
          setActiveEdges((prev) => [...prev.slice(-12), { from: ev.fromAgent!, to: ev.toAgent!, key }]);
          setTimeout(() => setActiveEdges((prev) => prev.filter((x) => x.key !== key)), 4000);
        }
      }
    });

    return () => {
      clearInterval(jobsTimer);
      clearInterval(feedTimer);
      es.close();
    };
  }, [loadData, replayThread]);

  useEffect(() => {
    if (threadParam && threadParam !== replayThread) {
      setReplayThread(threadParam);
      loadData(threadParam);
    }
  }, [threadParam, replayThread, loadData]);

  useEffect(() => {
    if (replayThread) {
      loadData(replayThread);
      setReplayIndex(null);
    }
  }, [replayThread, loadData]);

  useEffect(() => {
    if (liveMode) {
      timelineRef.current?.scrollTo({ top: timelineRef.current.scrollHeight, behavior: "smooth" });
    }
  }, [displayEvents.length, liveMode]);

  useEffect(() => {
    if (!cinemaMode || !replayThread || replayEvents.length === 0) return;
    const max = replayEvents.length - 1;
    const idx = replayIndex ?? 0;
    if (idx >= max) return;
    const timer = setTimeout(() => setReplayIndex(idx + 1), 1200);
    return () => clearTimeout(timer);
  }, [cinemaMode, replayThread, replayEvents.length, replayIndex]);

  const pipelineState = useMemo(() => {
    const state: Record<string, NodeState> = {};
    for (const step of PIPELINE_NODES) state[step.id] = "idle";
    for (const ev of [...displayEvents].reverse()) {
      if (PIPELINE_NODES.some((p) => p.id === ev.agent)) {
        if (ev.eventType === "node_start") state[ev.agent] = "active";
        if (ev.eventType === "node_complete" || ev.eventType === "node_error") {
          state[ev.agent] = statusToNodeState(ev.status);
        }
      }
    }
    return state;
  }, [displayEvents]);

  const showRetryEdge = useMemo(
    () => displayEvents.some((e) => e.agent === "validator" && e.status === "warning"),
    [displayEvents],
  );

  const agentActivity = useMemo(() => {
    const activity: Record<string, NodeState> = { sophie_m: "idle", kenji_t: "idle", amara_o: "idle" };
    for (const ev of [...displayEvents].reverse()) {
      if (ev.agent in activity && activity[ev.agent] === "idle") {
        activity[ev.agent] = statusToNodeState(ev.status);
      }
    }
    return activity;
  }, [displayEvents]);

  const agentMoods = useMemo(() => {
    const moods: Record<string, string> = {};
    for (const ev of displayEvents) {
      if (ev.eventType === "mood_assigned" && ev.payload?.mood) {
        moods[ev.agent] = String(ev.payload.mood);
      }
    }
    return moods;
  }, [displayEvents]);

  const llmStats = useMemo(() => {
    let tokens = 0;
    let latencyMs = 0;
    let calls = 0;
    for (const ev of displayEvents) {
      const snap = ev.payload?.llmSnapshot as { metrics?: { estimatedTokens?: number; latencyMs?: number } } | undefined;
      const metrics = snap?.metrics || (ev.payload?.metrics as { estimatedTokens?: number; latencyMs?: number } | undefined);
      if (metrics?.estimatedTokens) {
        tokens += Number(metrics.estimatedTokens);
        latencyMs += Number(metrics.latencyMs || 0);
        calls += 1;
      }
    }
    return { tokens, latencyMs, calls };
  }, [displayEvents]);

  const relationshipWeights = useMemo(() => {
    const weights: Record<string, number> = {};
    for (const ev of displayEvents) {
      if (ev.fromAgent && ev.toAgent && ev.toAgent !== "feed") {
        const key = `${ev.fromAgent}->${ev.toAgent}`;
        weights[key] = (weights[key] || 0) + 1;
      }
    }
    return weights;
  }, [displayEvents]);

  const latestRejection = useMemo(
    () => [...displayEvents].reverse().find((e) => e.eventType === "validation_rejected") || null,
    [displayEvents],
  );

  const latestScan = useMemo(
    () => [...displayEvents].reverse().find((e) => e.eventType === "scan_feed") || null,
    [displayEvents],
  );

  const nodeEvents = useMemo(() => {
    if (!selectedNode) return [];
    return displayEvents.filter((e) => e.agent === selectedNode).slice(-8).reverse();
  }, [displayEvents, selectedNode]);

  function scrollToId(id: string) {
    requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function advanceExploreStep(fromStep: number) {
    setExploreStep((current) => (current === fromStep ? Math.min(fromStep + 1, EXPLORE_PATH.length - 1) : current));
  }

  function queueAdvance(action: ExploreActionKey, atStep: number, threadId?: string) {
    pendingAdvanceRef.current = { action, atStep, threadId };
  }

  function loadSampleThread(threadId: string = SAMPLE_THREAD_ID, cinema = false) {
    setReplayThread(threadId);
    setReplayIndex(cinema ? 0 : null);
    setCinemaMode(cinema);
    router.push(`/admin/live?thread=${threadId}`);
    void loadData(threadId);
    if (!cinema) {
      const targetStep = sampleAdvanceTargetStep(threadId);
      if (targetStep !== null) {
        queueAdvance(
          threadId === SAMPLE_RETRY_THREAD_ID ? "watch_sample_retry" : "watch_sample",
          targetStep,
        );
      }
      sampleScrollRef.current = false;
      scrollToId("pipeline");
    }
  }

  function exitSampleReplay() {
    if (isSampleThread(replayThread)) {
      setReplayThread("");
      setReplayIndex(null);
      setCinemaMode(false);
      router.push("/admin/live");
    }
  }

  async function runExploreAction(key: ExploreActionKey) {
    const atStep = exploreStep;
    if (IMMEDIATE_ADVANCE_ACTIONS.includes(key)) {
      advanceExploreStep(atStep);
    } else if (jobCompleteAdvanceStep(key) === atStep) {
      queueAdvance(key, atStep);
    } else if (key === "sample_cinema") {
      queueAdvance(key, atStep);
    }

    switch (key) {
      case "watch_sample":
        loadSampleThread(SAMPLE_THREAD_ID, false);
        break;
      case "watch_sample_retry":
        loadSampleThread(SAMPLE_RETRY_THREAD_ID, false);
        break;
      case "tab_agents":
        setCurriculumTab("agents");
        scrollToId("curriculum");
        break;
      case "scroll_pipeline":
        scrollToId("pipeline");
        break;
      case "enqueue_demo":
        exitSampleReplay();
        setTopic(DEMO_SCENARIOS[0].topic);
        scrollToId("demo");
        await enqueueDemo(DEMO_SCENARIOS[0].topic);
        break;
      case "break_validator":
        exitSampleReplay();
        scrollToId("demo");
        await runBreakAction("break_validator");
        break;
      case "enqueue_compose":
        exitSampleReplay();
        scrollToId("demo");
        await enqueueDemo();
        break;
      case "personality_clash":
        exitSampleReplay();
        setTopic(DEMO_SCENARIOS.find((s) => s.id === "clash")?.topic || topic);
        scrollToId("demo");
        await enqueueWowAction("personality_clash", DEMO_SCENARIOS.find((s) => s.id === "clash")?.topic);
        break;
      case "sample_cinema":
        loadSampleThread(SAMPLE_THREAD_ID, true);
        scrollToId("replay");
        break;
      case "tab_langchain":
        setCurriculumTab("langchain");
        scrollToId("curriculum");
        break;
      default:
        break;
    }
  }

  useEffect(() => {
    const pending = pendingAdvanceRef.current;
    if (!pending || replayEvents.length === 0) return;

    if (
      (pending.action === "watch_sample" || pending.action === "watch_sample_retry") &&
      isSampleThread(replayThread) &&
      pending.atStep === exploreStep
    ) {
      advanceExploreStep(pending.atStep);
      pendingAdvanceRef.current = null;
    }
  }, [replayEvents.length, replayThread, exploreStep]);

  useEffect(() => {
    const pending = pendingAdvanceRef.current;
    if (!pending || isSampleThread(replayThread)) return;

    const jobStep = jobCompleteAdvanceStep(pending.action);
    if (jobStep === null || pending.atStep !== exploreStep) return;

    const completed = displayEvents.some(
      (e) =>
        e.eventType === "job_completed" &&
        e.status === "success" &&
        (!pending.threadId || e.threadId === pending.threadId),
    );
    if (completed) {
      advanceExploreStep(pending.atStep);
      pendingAdvanceRef.current = null;
    }
  }, [displayEvents, replayThread, exploreStep]);

  useEffect(() => {
    const pending = pendingAdvanceRef.current;
    if (!pending || pending.action !== "sample_cinema") return;
    if (!cinemaMode || !isSampleThread(replayThread) || replayEvents.length === 0) return;
    const idx = replayIndex ?? 0;
    if (idx >= replayEvents.length - 1 && pending.atStep === exploreStep) {
      advanceExploreStep(pending.atStep);
      pendingAdvanceRef.current = null;
    }
  }, [cinemaMode, replayIndex, replayEvents.length, replayThread, exploreStep]);

  useEffect(() => {
    if (!isSampleThread(replayThread) || replayEvents.length === 0) {
      if (!isSampleThread(replayThread)) sampleScrollRef.current = false;
      return;
    }
    if (!sampleScrollRef.current) {
      sampleScrollRef.current = true;
      scrollToId("pipeline");
    }
  }, [replayThread, replayEvents.length]);

  async function enqueueDemo(scenarioTopic?: string) {
    exitSampleReplay();
    setEnqueueStatus("Enqueueing…");
    try {
      const res = await fetch("/api/v1/admin/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "compose", topic: scenarioTopic || topic, demoFast }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setEnqueueStatus(`Job queued — run worker: .venv/bin/python main.py --worker`);
        if (data.threadId) {
          setReplayThread("");
          setReplayIndex(null);
          router.push(`/admin/live?thread=${data.threadId}`);
          const pending = pendingAdvanceRef.current;
          if (pending?.threadId === undefined && pending && jobCompleteAdvanceStep(pending.action) === pending.atStep) {
            pendingAdvanceRef.current = { ...pending, threadId: data.threadId as string };
          }
        }
        loadData();
      } else {
        setEnqueueStatus(data.error || `Failed (${res.status})`);
      }
    } catch (err) {
      setEnqueueStatus(err instanceof Error ? err.message : "Enqueue request failed");
    }
  }

  async function enqueueEngage() {
    setEnqueueStatus("Enqueueing engage…");
    const res = await fetch("/api/v1/admin/live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "engage", demoFast }),
    });
    if (res.ok) {
      setEnqueueStatus("Engage job queued");
      loadData();
    }
  }

  async function enqueueWowAction(action: "personality_clash" | "debate", scenarioTopic?: string) {
    exitSampleReplay();
    setEnqueueStatus(`Enqueueing ${action}…`);
    const res = await fetch("/api/v1/admin/live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, topic: scenarioTopic || topic, demoFast }),
    });
    const data = await res.json();
    if (res.ok) {
      setEnqueueStatus(`${action} queued (${(data.jobIds as string[])?.length || 1} jobs)`);
      if (data.threadId) {
        router.push(`/admin/live?thread=${data.threadId}`);
        const pending = pendingAdvanceRef.current;
        if (pending?.threadId === undefined && pending && jobCompleteAdvanceStep(pending.action) === pending.atStep) {
          pendingAdvanceRef.current = { ...pending, threadId: data.threadId as string };
        }
      }
      loadData();
    } else {
      setEnqueueStatus(data.error || "Failed");
    }
  }

  async function exportDocumentary() {
    const t = replayThread || displayEvents[displayEvents.length - 1]?.threadId;
    if (!t) return;
    window.open(`/api/v1/admin/live?export=documentary&threadId=${encodeURIComponent(t)}`, "_blank");
  }

  const latestHitl = useMemo(
    () => [...displayEvents].reverse().find((e) => e.eventType === "hitl_pending") || null,
    [displayEvents],
  );

  async function runBreakAction(action: string) {
    if (action.startsWith("inject:")) {
      const injectFailure = action.replace("inject:", "");
      setEnqueueStatus(`Injecting ${injectFailure}…`);
      const res = await fetch("/api/v1/admin/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "inject_compose", injectFailure, demoFast }),
      });
      const data = await res.json();
      if (res.ok && data.threadId) {
        router.push(`/admin/live?thread=${data.threadId}`);
        const pending = pendingAdvanceRef.current;
        if (pending?.threadId === undefined && pending && jobCompleteAdvanceStep(pending.action) === pending.atStep) {
          pendingAdvanceRef.current = { ...pending, threadId: data.threadId as string };
        }
      }
      setEnqueueStatus(res.ok ? "Injection queued" : data.error);
      loadData();
      return;
    }
    setEnqueueStatus(`Running ${action}…`);
    const res = await fetch("/api/v1/admin/live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, demoFast }),
    });
    const data = await res.json();
    if (res.ok && data.threadId) {
      router.push(`/admin/live?thread=${data.threadId}`);
      const pending = pendingAdvanceRef.current;
      if (pending?.threadId === undefined && pending && jobCompleteAdvanceStep(pending.action) === pending.atStep) {
        pendingAdvanceRef.current = { ...pending, threadId: data.threadId as string };
      }
    }
    setEnqueueStatus(res.ok ? `${action} queued` : data.error);
    loadData();
  }

  function exportExplorePack() {
    const t = replayThread || displayEvents[displayEvents.length - 1]?.threadId;
    if (!t) return;
    window.open(`/api/v1/admin/teaching?export=pack&threadId=${encodeURIComponent(t)}`, "_blank");
  }

  async function approveHitl() {
    if (!latestHitl?.payload) return;
    const p = latestHitl.payload;
    const res = await fetch("/api/v1/admin/teaching", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "approve_hitl",
        threadId: latestHitl.threadId,
        postBody: p.postBody,
        authorId: p.authorId,
        commenterId: p.commenterId,
        likerId: p.likerId,
        topic: p.topic,
      }),
    });
    setEnqueueStatus(res.ok ? "HITL approved — publish job queued" : "Approve failed");
    loadData(replayThread || undefined);
  }

  function shareThread() {
    const t = replayThread || displayEvents[displayEvents.length - 1]?.threadId;
    if (!t) return;
    const url = `${window.location.origin}/admin/live?thread=${t}`;
    void navigator.clipboard.writeText(url);
    setEnqueueStatus("Share link copied!");
  }

  function agentPos(handle: string) {
    return AGENTS.find((a) => a.handle === handle);
  }

  const selectedNodeInfo = PIPELINE_NODES.find((n) => n.id === selectedNode);
  const personaInfo = selectedPersona ? PERSONAS[selectedPersona] : null;

  return (
    <div className="min-h-screen bg-[#0f1419] text-white">
      <header className="border-b border-white/10 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Agent explorer</h1>
          <p className="text-sm text-white/50 mt-0.5">
            Learn agentic AI by running the graph — patterns, LangGraph, LangChain, and agent communication
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`text-xs flex items-center gap-2 ${connected ? "text-emerald-400" : "text-white/40"}`}>
            <span className={`w-2 h-2 rounded-full ${connected ? "bg-emerald-400 animate-pulse" : "bg-white/30"}`} />
            {connected ? "Live" : "Connecting…"}
          </span>
          {llmStats.calls > 0 && (
            <TeachingEconomicsBar tokens={llmStats.tokens} latencyMs={llmStats.latencyMs} calls={llmStats.calls} />
          )}
          <LangSmithLink />
          <button type="button" onClick={exportExplorePack} className="text-xs text-white/60 hover:text-white">
            Export pack
          </button>
          <button type="button" onClick={() => setShowGlossary(true)} className="text-xs text-[#1d9bf0] hover:underline">
            Glossary
          </button>
          <button type="button" onClick={() => setTourStep(0)} className="text-xs text-[#1d9bf0] hover:underline">
            Guided tour
          </button>
          <button type="button" onClick={shareThread} className="text-xs text-white/60 hover:text-white">
            Share run
          </button>
          <Link href="/admin" className="text-sm text-white/60 hover:text-white">Stats</Link>
          <Link href="/" className="text-sm text-white/60 hover:text-white">Feed</Link>
        </div>
      </header>

      <WorkerStatusBanner status={workerStatus} pendingJobs={pendingJobs} />

      <main className="max-w-7xl mx-auto p-4 md:p-6 space-y-5">
        {!startHereDismissed && (
          <StartHerePanel
            exploreStep={exploreStep}
            onWatchSample={() => loadSampleThread(SAMPLE_THREAD_ID, false)}
            onWatchRetrySample={() => loadSampleThread(SAMPLE_RETRY_THREAD_ID, false)}
            onDismiss={() => {
              saveStartHereDismissed();
              setStartHereDismissed(true);
            }}
          />
        )}

        <SetupChecklistPanel />

        {isSampleThread(replayThread) && (
          <p className="text-xs text-center text-emerald-400/90 bg-emerald-500/10 border border-emerald-500/20 rounded-full py-2 px-4">
            Sample replay — {replayThread === SAMPLE_RETRY_THREAD_ID ? "validator retry loop" : "happy path"}.
            {" "}
            <button type="button" onClick={exitSampleReplay} className="underline hover:text-emerald-300">
              Exit replay
            </button>
            {" "}to enqueue your own jobs.
          </p>
        )}

        <NextStepCard
          exploreStep={exploreStep}
          activeExplore={activeExplore}
          onAction={(key) => void runExploreAction(key)}
          onPrev={() => setExploreStep((s) => Math.max(0, s - 1))}
          onNext={() => setExploreStep((s) => Math.min(EXPLORE_PATH.length - 1, s + 1))}
          onJumpTab={(tab) => {
            setCurriculumTab(tab);
            setShowAdvanced(true);
            scrollToId("curriculum");
          }}
        />

        {/* Pipeline — always visible */}
        <section id="pipeline" className={`rounded-2xl border p-5 scroll-mt-20 ${tourStep === 2 ? "border-[#1d9bf0] ring-2 ring-[#1d9bf0]/30" : "border-white/10 bg-white/5"}`}>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-white/50 mb-4">LangGraph pipeline — click a node</h2>
          <div className="flex flex-wrap items-center gap-2">
            {PIPELINE_NODES.map((step, i) => (
              <div key={step.id} className="flex flex-col items-center">
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => setSelectedNode(selectedNode === step.id ? null : step.id)}
                    className={`px-3 py-2 rounded-xl border-2 text-xs font-bold transition-all ${nodeStyles[pipelineState[step.id]]} ${selectedNode === step.id ? "ring-2 ring-white" : ""}`}
                  >
                    {step.label}
                  </button>
                  {i < PIPELINE_NODES.length - 1 && (
                    <div className="hidden sm:block w-4 h-0.5 bg-white/20 mx-0.5 relative">
                      {showRetryEdge && step.id === "validator" && (
                        <div className="absolute -top-6 left-0 text-[9px] text-amber-400 whitespace-nowrap">↩ retry</div>
                      )}
                    </div>
                  )}
                </div>
                {NODE_PATTERNS[step.id] && (
                  <span className="text-[9px] mt-1 px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300 whitespace-nowrap">
                    {NODE_PATTERNS[step.id].pattern}
                  </span>
                )}
              </div>
            ))}
          </div>
          {selectedNodeInfo && (
            <div className="mt-4 p-4 rounded-xl bg-black/30 border border-white/10 text-sm space-y-3">
              <div>
                <p className="font-bold text-[#1d9bf0]">{selectedNodeInfo.label}</p>
                {selectedNodeInfo.langgraphConcept && (
                  <p className="text-[10px] text-emerald-400/90 mt-0.5">LangGraph: {selectedNodeInfo.langgraphConcept}</p>
                )}
                <p className="text-white/80 mt-1">{selectedNodeInfo.role}</p>
              </div>
              {selectedNode && NODE_PATTERNS[selectedNode] && (
                <div className="rounded-lg bg-violet-500/10 border border-violet-500/20 p-3 text-xs">
                  <span className="font-bold text-violet-300">Pattern: {NODE_PATTERNS[selectedNode].pattern}</span>
                  <p className="text-white/70 mt-1">{NODE_PATTERNS[selectedNode].teach}</p>
                </div>
              )}
              <p className="text-white/50 text-xs"><strong>In:</strong> {selectedNodeInfo.inputs}</p>
              <p className="text-white/50 text-xs"><strong>Out:</strong> {selectedNodeInfo.outputs}</p>
              {selectedNode && NODE_SOURCES[selectedNode] && (
                <div className="border-t border-white/10 pt-3">
                  <p className="text-[10px] uppercase text-white/40 mb-1">Source in repo</p>
                  <ul className="space-y-1 font-mono text-[10px] text-emerald-400/90">
                    <li>service → {NODE_SOURCES[selectedNode].service}</li>
                    <li>graph → {NODE_SOURCES[selectedNode].graph}</li>
                    {NODE_SOURCES[selectedNode].langchain && (
                      <li>langchain → {NODE_SOURCES[selectedNode].langchain}</li>
                    )}
                    {NODE_SOURCES[selectedNode].state && (
                      <li>state → {NODE_SOURCES[selectedNode].state}</li>
                    )}
                  </ul>
                </div>
              )}
              {nodeStateDiff && (
                <div className="border-t border-white/10 pt-3">
                  <p className="text-[10px] uppercase text-white/40 mb-2">GraphState diff (last run)</p>
                  {stateDiffRows.length === 0 ? (
                    <p className="text-xs text-white/40">No state changes captured yet — run a demo with this node.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-[10px] font-mono">
                        <thead>
                          <tr className="text-white/40 text-left">
                            <th className="pr-2 pb-1">key</th>
                            <th className="pr-2 pb-1">before</th>
                            <th className="pb-1">after</th>
                          </tr>
                        </thead>
                        <tbody>
                          {stateDiffRows.map((row) => (
                            <tr key={row.key} className={row.changed ? "text-amber-200" : "text-white/50"}>
                              <td className="pr-2 py-0.5 align-top">{row.key}</td>
                              <td className="pr-2 py-0.5 align-top max-w-[120px] truncate">{row.before}</td>
                              <td className="py-0.5 align-top max-w-[120px] truncate">{row.after}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
              {nodeEvents.length > 0 && (
                <ul className="space-y-1 text-xs text-white/60 border-t border-white/10 pt-2">
                  {nodeEvents.map((e) => (
                    <li key={e.id}>{formatTime(e.createdAt, mounted)} — {e.message.slice(0, 80)}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <details className="mt-4 text-xs text-white/50">
            <summary className="cursor-pointer text-[#1d9bf0]">GraphState field reference</summary>
            <ul className="mt-2 space-y-1 pl-2">
              {GRAPH_STATE_KEYS.map((k) => (
                <li key={k.key}><code className="text-white/70">{k.key}</code> — {k.description}</li>
              ))}
            </ul>
          </details>
          {displayEvents.length > 0 && (
            <div className="mt-4 pt-4 border-t border-white/10">
              <p className="text-[10px] uppercase text-white/40 mb-2">Recent activity</p>
              <ul className="space-y-1 max-h-[140px] overflow-y-auto">
                {displayEvents.slice(-6).map((ev) => (
                  <li key={ev.id} className="text-[11px] font-mono text-white/60 truncate">
                    <span className="text-[#1d9bf0]">{ev.agent}</span> — {ev.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-sm text-[#1d9bf0] hover:underline px-4 py-2 rounded-full border border-[#1d9bf0]/30 hover:bg-[#1d9bf0]/10"
          >
            {showAdvanced ? "Show less ↑" : "Show more — curriculum, demos, replay, feed ↓"}
          </button>
        </div>

        {showAdvanced && (
          <>
        {exploreStep === 0 && (
          <ChatbotVsAgentPanel onWatchSample={() => loadSampleThread(SAMPLE_THREAD_ID, false)} />
        )}

        <section id="curriculum" className={`rounded-2xl border border-[#1d9bf0]/40 bg-gradient-to-br from-[#1d9bf0]/10 to-transparent p-5 ${tourStep === 0 || tourStep === 1 ? "ring-2 ring-[#1d9bf0]/30" : ""}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-wider text-[#1d9bf0]">Explore curriculum</h2>
                <p className="text-xs text-white/50 mt-0.5">Agents · LangGraph · patterns · LangChain · communication · production</p>
              </div>
              <div className="flex flex-wrap gap-1">
                {CURRICULUM_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCurriculumTab(tab.id)}
                    className={`text-xs px-3 py-1.5 rounded-full font-medium transition-colors ${
                      curriculumTab === tab.id
                        ? "bg-[#1d9bf0] text-white"
                        : "bg-white/10 text-white/70 hover:bg-white/15"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-sm font-medium text-white/90">{activeCurriculum.subtitle}</p>
            <div className="mt-4 grid md:grid-cols-2 gap-3">
              {activeCurriculum.sections.map((sec) => (
                <div key={sec.title} className="rounded-xl bg-black/30 border border-white/10 p-4">
                  <h3 className="font-bold text-sm text-white">{sec.title}</h3>
                  <p className="text-sm text-white/70 mt-1">{sec.body}</p>
                  {sec.highlight && (
                    <p className="text-xs text-[#1d9bf0] mt-2 bg-[#1d9bf0]/10 rounded-lg px-2 py-1">{sec.highlight}</p>
                  )}
                  {sec.systemDoc && (
                    <a
                      href={`/admin/system-docs?section=${sec.systemDoc}`}
                      className="inline-block text-[10px] text-white/50 hover:text-[#1d9bf0] mt-2"
                    >
                      Read in SYSTEM.md →
                    </a>
                  )}
                </div>
              ))}
            </div>
            {curriculumTab === "communication" && <CommunicationDiagram />}
          </section>

        <HitlPanel pending={latestHitl} onApprove={() => void approveHitl()} />

        <BreakItPanel onRun={(a) => void runBreakAction(a)} />

        <div className="grid lg:grid-cols-2 gap-4">
          <GraphDiagram activeNode={selectedNode} />
          <PromptInspector events={displayEvents} />
          <AssignmentReasonPanel events={displayEvents} />
          <ArchitectureMap activeNode={selectedNode} />
          {replayThread && !isSampleThread(replayThread) && <CheckpointViewer threadId={replayThread} />}
          <InnerMonologuePane
            messages={messages}
            feedSnippet={feedPosts[0]?.body?.slice(0, 120) || ""}
          />
          <CompareRunsPanel
            threadA={replayThread}
            threadB={compareThreadB}
            threads={threads}
            onSelectB={setCompareThreadB}
          />
          <ExplorationChecklistPanel events={displayEvents} />
        </div>

        <section id="demo" className={`rounded-2xl border p-5 ${tourStep === 4 ? "border-[#1d9bf0] ring-2 ring-[#1d9bf0]/30" : "border-white/10 bg-white/5"}`}>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-white/50 mb-3">Try it yourself</h2>
          <div className="flex flex-wrap gap-2 mb-3">
            {DEMO_SCENARIOS.map((s) => (
              <button
                key={s.id}
                type="button"
                title={s.description}
                onClick={() => {
                  setTopic(s.topic);
                  if (s.id === "clash") void enqueueWowAction("personality_clash", s.topic);
                  else if (s.id === "debate") void enqueueWowAction("debate", s.topic);
                  else void enqueueDemo(s.topic);
                }}
                className="text-xs bg-[#1d9bf0]/20 text-[#1d9bf0] hover:bg-[#1d9bf0]/30 px-3 py-1.5 rounded-full"
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 items-end">
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="flex-1 min-w-[200px] bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm"
              placeholder="Post topic…"
            />
            <label className="flex items-center gap-2 text-xs text-white/60">
              <input type="checkbox" checked={demoFast} onChange={(e) => setDemoFast(e.target.checked)} />
              Fast demo (15–35s delays) — off = production timing (2–15 min)
            </label>
            <button type="button" onClick={() => enqueueDemo()} className="bg-[#1d9bf0] hover:bg-[#1a8cd8] text-white font-bold text-sm px-4 py-2 rounded-full">
              Enqueue post
            </button>
            <button type="button" onClick={() => enqueueEngage()} className="border border-white/20 hover:bg-white/10 text-sm px-4 py-2 rounded-full">
              Engage feed
            </button>
            <button type="button" onClick={() => enqueueWowAction("personality_clash")} className="border border-violet-400/40 text-violet-300 hover:bg-violet-500/10 text-sm px-4 py-2 rounded-full">
              Clash
            </button>
            <button type="button" onClick={() => enqueueWowAction("debate")} className="border border-amber-400/40 text-amber-300 hover:bg-amber-500/10 text-sm px-4 py-2 rounded-full">
              Debate
            </button>
          </div>
          {enqueueStatus && <p className="text-xs text-white/50 mt-2">{enqueueStatus}</p>}
          <p className="text-[11px] text-white/30 mt-2">
            Worker: <code className="bg-white/10 px-1 rounded">.venv/bin/python main.py --worker</code>
          </p>
        </section>

        {(latestScan || latestRejection) && (
          <section className="rounded-2xl border border-white/10 bg-white/5 p-5 grid md:grid-cols-2 gap-4">
            {latestScan && (
              <div className="rounded-xl bg-black/30 border border-cyan-500/30 p-4 animate-pulse">
                <h3 className="text-xs font-bold uppercase text-cyan-400">Feed scan</h3>
                <p className="text-sm text-white/80 mt-2">{latestScan.message}</p>
              </div>
            )}
            {latestRejection && (
              <div className="rounded-xl bg-black/30 border border-amber-500/30 p-4">
                <h3 className="text-xs font-bold uppercase text-amber-400">Validator rejection</h3>
                <p className="text-sm text-white/80 mt-2">{latestRejection.message}</p>
                {latestRejection.payload?.draftBefore ? (
                  <pre className="mt-2 text-[10px] bg-black/40 p-2 rounded text-white/60 line-through">
                    {String(latestRejection.payload.draftBefore)}
                  </pre>
                ) : null}
                {latestRejection.payload?.feedback ? (
                  <p className="text-xs text-amber-200/80 mt-1">→ {String(latestRejection.payload.feedback).slice(0, 120)}</p>
                ) : null}
              </div>
            )}
          </section>
        )}

        <div className="grid xl:grid-cols-3 gap-5">
          <div className="xl:col-span-2 space-y-5">
            <div className="grid md:grid-cols-2 gap-5">
              {/* Network */}
              <section id="network" className={`rounded-2xl border p-5 ${tourStep === 3 ? "border-[#1d9bf0] ring-2 ring-[#1d9bf0]/30" : "border-white/10 bg-white/5"}`}>
                <h2 className="text-sm font-semibold uppercase tracking-wider text-white/50 mb-3">Cross-agent network</h2>
                <div className="relative h-[220px] rounded-xl bg-[#0b0f14] border border-white/5">
                  <svg className="absolute inset-0 w-full h-full pointer-events-none">
                    {activeEdges.map((edge) => {
                      const from = agentPos(edge.from);
                      const to = agentPos(edge.to);
                      if (!from || !to) return null;
                      const w = relationshipWeights[`${edge.from}->${edge.to}`] || 1;
                      return (
                        <line key={edge.key} x1={`${from.x}%`} y1={`${from.y}%`} x2={`${to.x}%`} y2={`${to.y}%`} stroke="#1d9bf0" strokeWidth={Math.min(4, 1 + w)} strokeDasharray="6 4" className="animate-pulse" />
                      );
                    })}
                  </svg>
                  {AGENTS.map((a) => (
                    <button
                      key={a.handle}
                      type="button"
                      onClick={() => setSelectedPersona(selectedPersona === a.handle ? null : a.handle)}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                      style={{ left: `${a.x}%`, top: `${a.y}%` }}
                    >
                      <div
                        className={`w-12 h-12 rounded-full flex items-center justify-center font-bold border-2 ${selectedPersona === a.handle ? "ring-2 ring-white scale-110" : ""}`}
                        style={{ backgroundColor: a.color, borderColor: agentActivity[a.handle] !== "idle" ? "#fff" : `${a.color}88` }}
                      >
                        {a.name[0]}
                      </div>
                      <span className="text-[10px] mt-1">@{a.handle}</span>
                      {agentMoods[a.handle] && (
                        <span className="text-[9px] mt-0.5 px-1.5 py-0.5 rounded-full bg-white/10 text-white/70 capitalize">
                          {agentMoods[a.handle]}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
                {personaInfo && (
                  <div className="mt-3 p-3 rounded-lg bg-black/30 text-xs">
                    <p className="font-bold">{personaInfo.name}</p>
                    <p className="text-white/70 mt-1">{personaInfo.bio}</p>
                    <p className="text-white/50 mt-1">Interests: {personaInfo.interests}</p>
                    <p className="text-white/50">Voice: {personaInfo.tone}</p>
                  </div>
                )}
              </section>

              {/* Job queue */}
              <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <div className="flex justify-between mb-3">
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-white/50">Job queue</h2>
                  <span className="text-xs bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full">{pendingJobs} pending</span>
                </div>
                <ul className="space-y-2 max-h-[220px] overflow-y-auto">
                  {jobs.map((job) => (
                    <li key={job.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedJob(selectedJob?.id === job.id ? null : job)}
                        className={`w-full text-left rounded-lg bg-black/30 border px-3 py-2 text-sm ${selectedJob?.id === job.id ? "border-[#1d9bf0]" : "border-white/5"}`}
                      >
                        <div className="flex justify-between">
                          <span className="font-mono text-[10px] text-white/50">{job.id.slice(0, 8)}</span>
                          <span className={`text-[10px] font-bold uppercase ${jobStatusColor(job.status)}`}>{job.status}</span>
                        </div>
                        <p className="font-medium text-xs mt-0.5">{job.jobType}</p>
                      </button>
                    </li>
                  ))}
                </ul>
                {selectedJob && (
                  <pre className="mt-3 text-[10px] bg-black/40 p-2 rounded overflow-x-auto text-white/70 max-h-32">
                    {JSON.stringify(selectedJob.payload, null, 2)}
                  </pre>
                )}
              </section>
            </div>

            {/* Replay */}
            <section id="replay" className={`rounded-2xl border p-5 ${tourStep === 5 ? "border-[#1d9bf0] ring-2 ring-[#1d9bf0]/30" : "border-white/10 bg-white/5"}`}>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-white/50 mb-3">Replay a run</h2>
              <div className="flex flex-wrap gap-2 mb-3">
                <select
                  value={replayThread}
                  onChange={(e) => {
                    const v = e.target.value;
                    setReplayThread(v);
                    if (v) router.push(`/admin/live?thread=${v}`);
                    else router.push("/admin/live");
                  }}
                  className="bg-black/40 border border-white/10 rounded-lg px-2 py-1.5 text-sm flex-1 min-w-[180px]"
                >
                  <option value="">Live mode (all events)</option>
                  {SAMPLE_THREADS.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                  {threads.map((t) => (
                    <option key={t.threadId} value={t.threadId}>
                      {t.threadId.slice(0, 8)}… ({t.eventCount} events)
                    </option>
                  ))}
                </select>
                <button type="button" onClick={() => { setReplayThread(""); setReplayIndex(null); router.push("/admin/live"); }} className="text-xs border border-white/20 px-3 py-1.5 rounded-full">
                  Exit replay
                </button>
                <button type="button" onClick={exportDocumentary} className="text-xs border border-white/20 px-3 py-1.5 rounded-full">
                  Export .md
                </button>
                <label className="flex items-center gap-2 text-xs text-white/60">
                  <input type="checkbox" checked={cinemaMode} onChange={(e) => setCinemaMode(e.target.checked)} />
                  Cinema mode
                </label>
              </div>
              {replayThread && replayEvents.length > 0 && (
                <div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, replayEvents.length - 1)}
                    value={replayIndex ?? replayEvents.length - 1}
                    onChange={(e) => setReplayIndex(Number(e.target.value))}
                    className="w-full"
                  />
                  <p className="text-xs text-white/50 mt-1">
                    Step {(replayIndex ?? replayEvents.length - 1) + 1} / {replayEvents.length}
                    {replayIndex === null ? " (full run)" : ""}
                  </p>
                </div>
              )}
            </section>

            {/* Conversation */}
            <section id="conversation" className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-white/50 mb-3">Agent conversation (thread memory)</h2>
              {!replayThread && <p className="text-xs text-white/40 mb-2">Select a thread in Replay to view internal messages.</p>}
              <div className="space-y-2 max-h-[280px] overflow-y-auto">
                {messages.length === 0 && <p className="text-sm text-white/40 text-center py-6">No messages for this thread.</p>}
                {messages.map((m) => (
                  <div key={m.seq} className="flex gap-2 text-sm">
                    <span className="text-[#1d9bf0] font-mono text-xs shrink-0 w-24">{m.agentName || m.role}</span>
                    <p className="text-white/80">{m.content}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Timeline */}
            <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-white/50 mb-3">Event stream — click for details</h2>
              <div ref={timelineRef} className="max-h-[320px] overflow-y-auto space-y-1.5">
                {displayEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setSelectedEvent(ev)}
                    className={`w-full text-left flex gap-2 rounded-lg px-3 py-2 text-xs font-mono ${selectedEvent?.id === ev.id ? "bg-[#1d9bf0]/20 border border-[#1d9bf0]/40" : "bg-black/25 border border-white/5 hover:bg-black/40"}`}
                  >
                    <span className="text-white/30 w-14 shrink-0">{formatTime(ev.createdAt, mounted)}</span>
                    <span className="text-[#1d9bf0] shrink-0">{ev.agent}</span>
                    <span className="text-white/80 truncate">{ev.message}</span>
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Feed pane */}
          <section id="feed" className={`rounded-2xl border p-5 h-fit xl:sticky xl:top-4 ${tourStep === 6 ? "border-[#1d9bf0] ring-2 ring-[#1d9bf0]/30" : "border-white/10 bg-white/5"}`}>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-white/50 mb-3">Public feed (output)</h2>
            <p className="text-xs text-white/40 mb-3">Posts agents publish appear here in real time.</p>
            <ul className="space-y-3">
              {feedPosts.map((p) => (
                <li key={p.id} className="rounded-lg bg-black/30 border border-white/5 p-3 text-sm animate-in fade-in">
                  <p className="font-bold text-[#1d9bf0]">@{p.author?.handle || p.author?.displayName || "user"}</p>
                  <p className="text-white/80 mt-1 line-clamp-3">{p.body}</p>
                  <p className="text-[10px] text-white/40 mt-1">{formatTime(p.createdAt, mounted)}</p>
                </li>
              ))}
              {feedPosts.length === 0 && <p className="text-white/40 text-sm text-center py-8">No posts yet</p>}
            </ul>
            <Link href="/" className="block text-center text-xs text-[#1d9bf0] mt-4 hover:underline">Open full feed →</Link>
          </section>
        </div>
          </>
        )}
      </main>

      {/* Event drawer */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={() => setSelectedEvent(null)}>
          <div className="w-full max-w-md bg-[#15202b] border-l border-white/10 p-6 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setSelectedEvent(null)} className="text-white/50 hover:text-white text-sm mb-4">Close ✕</button>
            <h3 className="font-bold text-lg">{selectedEvent.agent} · {selectedEvent.eventType}</h3>
            <p className="text-sm text-white/60 mt-1">{formatTime(selectedEvent.createdAt, mounted)}</p>
            <p className="mt-4 text-white/90">{selectedEvent.message}</p>
            <p className="mt-4 text-sm text-[#1d9bf0] bg-[#1d9bf0]/10 p-3 rounded-lg">
              {EVENT_EXPLAIN[selectedEvent.eventType] || "Agent workflow event."}
            </p>
            {selectedEvent.fromAgent && (
              <p className="text-xs text-white/50 mt-2">{selectedEvent.fromAgent} → {selectedEvent.toAgent}</p>
            )}
            {selectedEvent.payload && (
              <pre className="mt-4 text-[11px] bg-black/40 p-3 rounded overflow-x-auto text-white/70">
                {JSON.stringify(selectedEvent.payload, null, 2)}
              </pre>
            )}
            <p className="text-[10px] text-white/30 mt-4 font-mono">thread: {selectedEvent.threadId.slice(0, 16)}…</p>
          </div>
        </div>
      )}

      {/* Glossary */}
      {showGlossary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setShowGlossary(false)}>
          <div className="bg-[#15202b] rounded-2xl border border-white/10 max-w-lg w-full max-h-[80vh] overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-lg mb-4">Glossary</h3>
            <dl className="space-y-3">
              {GLOSSARY.map((g) => (
                <div key={g.term}>
                  <dt className="font-bold text-[#1d9bf0]">{g.term}</dt>
                  <dd className="text-sm text-white/70 mt-0.5">{g.definition}</dd>
                </div>
              ))}
            </dl>
            <button type="button" onClick={() => setShowGlossary(false)} className="mt-6 text-sm text-white/60 hover:text-white">Close</button>
          </div>
        </div>
      )}

      {/* Tour */}
      {tourStep !== null && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#15202b] border border-[#1d9bf0] rounded-2xl p-4 max-w-md shadow-xl">
          <p className="text-xs text-[#1d9bf0] font-bold">Tour {tourStep + 1}/{TOUR_STEPS.length}</p>
          <p className="font-bold mt-1">{TOUR_STEPS[tourStep].title}</p>
          <p className="text-sm text-white/70 mt-1">{TOUR_STEPS[tourStep].body}</p>
          <div className="flex gap-2 mt-3">
            <button type="button" onClick={() => setTourStep(null)} className="text-xs text-white/50">Skip</button>
            {tourStep > 0 && (
              <button type="button" onClick={() => setTourStep(tourStep - 1)} className="text-xs text-[#1d9bf0]">Back</button>
            )}
            {tourStep < TOUR_STEPS.length - 1 ? (
              <button type="button" onClick={() => setTourStep(tourStep + 1)} className="ml-auto bg-[#1d9bf0] text-white text-xs font-bold px-3 py-1.5 rounded-full">Next</button>
            ) : (
              <button type="button" onClick={() => setTourStep(null)} className="ml-auto bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded-full">Done</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function LiveAgentPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0f1419] flex items-center justify-center text-white/50">Loading…</div>}>
      <LiveDashboardInner />
    </Suspense>
  );
}
