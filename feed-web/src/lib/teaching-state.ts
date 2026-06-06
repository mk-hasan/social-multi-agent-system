/** Reconstruct approximate GraphState snapshots from events for teaching. */

import type { AgentEvent } from "@/lib/agent-db";
import type { PipelineNodeId } from "@/lib/agent-knowledge";

export type GraphStateSnapshot = Record<string, string | boolean | number | null>;

const EMPTY: GraphStateSnapshot = {
  thread_id: null,
  topic: null,
  post_body: null,
  post_id: null,
  assigned_author_id: null,
  assigned_commenter_id: null,
  assigned_liker_id: null,
  quality_passed: null,
  validator_feedback: null,
  workflow_status: null,
  retry_count: null,
};

function cloneState(s: GraphStateSnapshot): GraphStateSnapshot {
  return { ...s };
}

/** Apply one event to accumulated state (best-effort from dashboard telemetry). */
function applyEvent(state: GraphStateSnapshot, ev: AgentEvent): GraphStateSnapshot {
  const next = cloneState(state);
  if (ev.threadId) next.thread_id = ev.threadId;

  const p = ev.payload || {};
  const identities = p.identities as Record<string, string> | undefined;

  if (ev.eventType === "node_complete") {
    if (p.workflowStatus) next.workflow_status = String(p.workflowStatus);
    if (p.preview) next.post_body = String(p.preview);
    if (p.postId) next.post_id = String(p.postId);
    if (identities?.author) next.assigned_author_id = identities.author;
    if (identities?.commenter) next.assigned_commenter_id = identities.commenter;
    if (identities?.liker) next.assigned_liker_id = identities.liker;
  }

  if (ev.eventType === "topic_selected" && p.topic) {
    next.topic = String(p.topic);
  }

  if (ev.eventType === "validation_rejected") {
    next.quality_passed = false;
    if (p.feedback) next.validator_feedback = String(p.feedback).slice(0, 200);
    if (p.draftBefore) next.post_body = String(p.draftBefore);
  }

  if (ev.eventType === "node_complete" && ev.agent === "validator") {
    next.quality_passed = ev.status === "success";
  }

  if (ev.eventType === "assignment" && p.role && p.handle) {
    const role = String(p.role);
    const handle = String(p.handle);
    if (role === "author") next.assigned_author_id = handle;
    if (role === "commenter") next.assigned_commenter_id = handle;
    if (role === "liker") next.assigned_liker_id = handle;
  }

  if (ev.message.startsWith("Topic:")) {
    next.topic = ev.message.replace(/^Topic:\s*/, "").slice(0, 120);
  }

  return next;
}

/** State after processing events[0..index] inclusive. */
export function stateAtEventIndex(events: AgentEvent[], index: number): GraphStateSnapshot {
  let state = cloneState(EMPTY);
  const end = Math.min(index, events.length - 1);
  for (let i = 0; i <= end; i++) {
    state = applyEvent(state, events[i]);
  }
  return state;
}

/** Find the last node_complete index for a pipeline node in the event list. */
export function lastCompleteIndexForNode(events: AgentEvent[], nodeId: PipelineNodeId): number {
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].agent === nodeId && events[i].eventType === "node_complete") return i;
  }
  return -1;
}

/** Before/after GraphState around the latest run of a node. */
export function stateDiffForNode(
  events: AgentEvent[],
  nodeId: PipelineNodeId,
): { before: GraphStateSnapshot; after: GraphStateSnapshot; eventIndex: number } | null {
  const idx = lastCompleteIndexForNode(events, nodeId);
  if (idx < 0) return null;
  let startIdx = idx - 1;
  while (startIdx >= 0 && !(events[startIdx].agent === nodeId && events[startIdx].eventType === "node_start")) {
    startIdx--;
  }
  const beforeIdx = startIdx > 0 ? startIdx - 1 : -1;
  return {
    before: beforeIdx >= 0 ? stateAtEventIndex(events, beforeIdx) : cloneState(EMPTY),
    after: stateAtEventIndex(events, idx),
    eventIndex: idx,
  };
}

export function diffKeys(
  before: GraphStateSnapshot,
  after: GraphStateSnapshot,
): { key: string; before: string; after: string; changed: boolean }[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].map((key) => {
    const b = before[key];
    const a = after[key];
    const bs = b === null || b === undefined ? "—" : String(b);
    const as = a === null || a === undefined ? "—" : String(a);
    return { key, before: bs, after: as, changed: bs !== as };
  });
}
