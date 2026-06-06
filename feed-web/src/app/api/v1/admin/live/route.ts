import { NextRequest, NextResponse } from "next/server";
import {
  enqueueAgentJob,
  enqueueDebateJobs,
  enqueuePersonalityClashJobs,
  exportThreadDocumentary,
  listAgentEvents,
  listAgentJobs,
  listThreadMessages,
  listThreadSummaries,
  countPendingJobs,
} from "@/lib/agent-db";
import { getSampleThreadData, isSampleThread, resolveSampleThreadId } from "@/lib/sample-thread";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const threadId = request.nextUrl.searchParams.get("threadId") || undefined;
  const since = request.nextUrl.searchParams.get("since") || undefined;
  const exportDoc = request.nextUrl.searchParams.get("export");

  if (exportDoc === "documentary" && threadId) {
    if (isSampleThread(threadId)) {
      const { events } = getSampleThreadData(threadId);
      const markdown = events.map((e) => `- **${e.createdAt}** \`${e.agent}\` · ${e.eventType}: ${e.message}`).join("\n");
      return new NextResponse(`# Sample agent run\n\n${markdown}`, {
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="agent-run-sample.md"`,
        },
      });
    }
    const markdown = await exportThreadDocumentary(threadId);
    return new NextResponse(markdown, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="agent-run-${threadId.slice(0, 8)}.md"`,
      },
    });
  }

  if (resolveSampleThreadId(threadId)) {
    const { events, messages } = getSampleThreadData(threadId!);
    const [jobs, pendingJobs] = await Promise.all([listAgentJobs(25), countPendingJobs()]);
    return NextResponse.json({
      events,
      jobs,
      pendingJobs,
      threads: [],
      messages,
      sample: true,
    });
  }

  const [events, jobs, pendingJobs, threads] = await Promise.all([
    listAgentEvents({ threadId, since, limit: threadId ? 500 : 100 }),
    listAgentJobs(25),
    countPendingJobs(),
    listThreadSummaries(20),
  ]);

  let messages: Awaited<ReturnType<typeof listThreadMessages>> = [];
  if (threadId) {
    messages = await listThreadMessages(threadId);
  }

  return NextResponse.json({ events, jobs, pendingJobs, threads, messages });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    }

    const action = String((body as { action?: string }).action || "compose");
    const topic = String((body as { topic?: string }).topic || "").trim();
    const demoFast = Boolean((body as { demoFast?: boolean }).demoFast);
    const cohort = String((body as { cohort?: string }).cohort || "").trim();
    const injectFailure = String((body as { injectFailure?: string }).injectFailure || "").trim();

    const basePayload: Record<string, unknown> = {
      demo_fast: demoFast,
    };
    if (cohort) basePayload.cohort = cohort;
    if (injectFailure) basePayload.inject_failure = injectFailure;

    if (action === "compose") {
      if (!topic || topic.length > 500) {
        return NextResponse.json({ error: "topic required (1–500 chars)" }, { status: 400 });
      }
      const jobId = await enqueueAgentJob({
        jobType: "compose_post",
        payload: { topic, ...basePayload },
      });
      return NextResponse.json({ success: true, jobId, threadId: jobId });
    }

  if (action === "hitl_compose") {
    const t = topic || "Teaching demo: HITL approval gate";
    const jobId = await enqueueAgentJob({
      jobType: "compose_post",
      payload: { topic: t, hitl: true, ...basePayload },
    });
    return NextResponse.json({ success: true, jobId, threadId: jobId });
  }

  if (action === "break_validator") {
    const jobId = await enqueueAgentJob({
      jobType: "compose_post",
      payload: {
        topic: topic || "Teaching demo: validator retry loop",
        inject_failure: "force_bad_draft",
        ...basePayload,
      },
    });
    return NextResponse.json({ success: true, jobId, threadId: jobId });
  }

  if (action === "break_llm_timeout") {
    const jobId = await enqueueAgentJob({
      jobType: "compose_post",
      payload: {
        topic: topic || "Teaching demo: LLM timeout",
        inject_failure: "llm_timeout",
        ...basePayload,
      },
    });
    return NextResponse.json({ success: true, jobId, threadId: jobId });
  }

  if (action === "break_api_401") {
    const jobId = await enqueueAgentJob({
      jobType: "compose_post",
      payload: {
        topic: topic || "Teaching demo: API failure",
        inject_failure: "api_401",
        demo_fast: true,
        ...basePayload,
      },
    });
    return NextResponse.json({ success: true, jobId, threadId: jobId });
  }

  if (action === "break_quiet_hours") {
    const jobId = await enqueueAgentJob({
      jobType: "compose_post",
      payload: {
        topic: topic || "Teaching demo: quiet hours",
        demo_fast: false,
        ...basePayload,
      },
    });
    return NextResponse.json({ success: true, jobId, threadId: jobId });
  }

  if (action === "break_empty_engage") {
    const jobId = await enqueueAgentJob({
      jobType: "engage_post",
      payload: {
        post_id: "nonexistent-post-id",
        comment: true,
        like: false,
        ...basePayload,
      },
    });
    return NextResponse.json({ success: true, jobId });
  }

  if (action === "inject_compose") {
    if (!injectFailure) {
      return NextResponse.json({ error: "injectFailure required" }, { status: 400 });
    }
    const jobId = await enqueueAgentJob({
      jobType: "compose_post",
      payload: {
        topic: topic || `Teaching demo: ${injectFailure}`,
        inject_failure: injectFailure,
        ...basePayload,
      },
    });
    return NextResponse.json({ success: true, jobId, threadId: jobId });
  }

  if (action === "engage") {
    const postId = String((body as { postId?: string }).postId || "").trim();
    const jobId = await enqueueAgentJob({
      jobType: "engage_post",
      payload: {
        post_id: postId || undefined,
        comment: true,
        like: true,
        demo_fast: demoFast,
      },
    });
    return NextResponse.json({ success: true, jobId });
  }

  if (action === "personality_clash") {
    if (!topic || topic.length > 500) {
      return NextResponse.json({ error: "topic required (1–500 chars)" }, { status: 400 });
    }
    const jobIds = await enqueuePersonalityClashJobs(topic, demoFast);
    return NextResponse.json({ success: true, jobIds, threadId: jobIds[0] });
  }

  if (action === "debate") {
    if (!topic || topic.length > 500) {
      return NextResponse.json({ error: "topic required (1–500 chars)" }, { status: 400 });
    }
    const jobIds = await enqueueDebateJobs(topic, demoFast);
    return NextResponse.json({ success: true, jobIds, threadId: jobIds[0] });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    console.error("[admin/live POST]", err);
    const message = err instanceof Error ? err.message : "Enqueue failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
