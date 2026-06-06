import { NextRequest, NextResponse } from "next/server";
import {
  exportThreadDocumentary,
  listAgentEvents,
  listCheckpoints,
  listIdentityUsage,
  listThreadMessages,
  enqueueAgentJob,
} from "@/lib/agent-db";
import { CURRICULUM_TABS, GLOSSARY } from "@/lib/agent-knowledge";
import { EXPLORE_PATH } from "@/lib/explore-onboarding";
import { BREAK_SCENARIOS, EXPLORATION_CHECKLIST, GRAPH_MERMAID } from "@/lib/teaching-extras";
import { getSampleThreadData, isSampleThread } from "@/lib/sample-thread";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const threadId = request.nextUrl.searchParams.get("threadId") || undefined;
  const exportPack = request.nextUrl.searchParams.get("export") === "pack";

  if (exportPack && threadId) {
    if (isSampleThread(threadId)) {
      const { events, messages } = getSampleThreadData(threadId);
      const pack = {
        documentary: "# Sample agent run\n\nBundled replay for cold-start exploration.",
        events,
        messages,
        checkpoints: [],
        curriculum: CURRICULUM_TABS,
        explorePath: EXPLORE_PATH,
        glossary: GLOSSARY,
        graphMermaid: GRAPH_MERMAID,
        exportedAt: new Date().toISOString(),
        sample: true,
      };
      return new NextResponse(JSON.stringify(pack, null, 2), {
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="explore-pack-sample.json"`,
        },
      });
    }
    const [doc, events, messages, checkpoints] = await Promise.all([
      exportThreadDocumentary(threadId),
      listAgentEvents({ threadId, limit: 500 }),
      listThreadMessages(threadId),
      listCheckpoints(threadId),
    ]);
    const pack = {
      documentary: doc,
      events,
      messages,
      checkpoints,
      curriculum: CURRICULUM_TABS,
      explorePath: EXPLORE_PATH,
      glossary: GLOSSARY,
      graphMermaid: GRAPH_MERMAID,
      exportedAt: new Date().toISOString(),
    };
    return new NextResponse(JSON.stringify(pack, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="explore-pack-${threadId.slice(0, 8)}.json"`,
      },
    });
  }

  const langsmithEnabled =
    process.env.LANGCHAIN_TRACING_V2 === "true" ||
    process.env.LANGSMITH_TRACING === "true" ||
    process.env.FEED_LANGSMITH === "1";
  const project =
    process.env.LANGCHAIN_PROJECT ||
    process.env.LANGSMITH_PROJECT ||
    "feed-social-agent";

  const [identityUsage, checkpoints] = await Promise.all([
    listIdentityUsage(),
    threadId ? listCheckpoints(threadId) : Promise.resolve([]),
  ]);

  return NextResponse.json({
    langsmith: {
      enabled: langsmithEnabled,
      project,
      url: langsmithEnabled
        ? `https://smith.langchain.com/o/default/projects/p/${encodeURIComponent(project)}`
        : null,
      hint: langsmithEnabled
        ? "Filter by thread_id in metadata"
        : "Set LANGCHAIN_TRACING_V2=true and LANGCHAIN_API_KEY in agent .env",
    },
    identityUsage,
    checkpoints,
    breakScenarios: BREAK_SCENARIOS,
    checklist: EXPLORATION_CHECKLIST,
  });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const action = String((body as { action?: string }).action || "");

  if (action === "approve_hitl") {
    const threadId = String((body as { threadId?: string }).threadId || "").trim();
    const postBody = String((body as { postBody?: string }).postBody || "").trim();
    const authorId = String((body as { authorId?: string }).authorId || "").trim();
    const commenterId = String((body as { commenterId?: string }).commenterId || "").trim();
    const likerId = String((body as { likerId?: string }).likerId || "").trim();
    const topic = String((body as { topic?: string }).topic || "").trim();
    if (!threadId || !postBody || !authorId) {
      return NextResponse.json({ error: "threadId, postBody, authorId required" }, { status: 400 });
    }
    const jobId = await enqueueAgentJob({
      jobType: "publish_hitl",
      threadId,
      payload: {
        post_body: postBody,
        author_id: authorId,
        commenter_id: commenterId,
        liker_id: likerId,
        topic,
        demo_fast: true,
      },
    });
    return NextResponse.json({ success: true, jobId });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
