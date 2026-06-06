import { NextResponse } from "next/server";
import { getWorkerHeartbeat, pingAgentDatabase } from "@/lib/agent-db";

export const dynamic = "force-dynamic";

function hasAgentApiKeys(): boolean {
  return Boolean(
    process.env.FEED_API_KEY_USER_1 ||
      process.env.FEED_API_KEY_USER_2 ||
      process.env.FEED_API_KEY_USER_3,
  );
}

export async function GET() {
  const [agentDb, heartbeat] = await Promise.all([pingAgentDatabase(), getWorkerHeartbeat()]);

  let feedAppOk = false;
  let feedAppError: string | undefined;
  try {
    const base = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001";
    const res = await fetch(`${base}/api/v1/health`, { cache: "no-store" });
    feedAppOk = res.ok;
    if (!res.ok) feedAppError = `HTTP ${res.status}`;
  } catch (e) {
    feedAppError = e instanceof Error ? e.message : "Unreachable";
  }

  const now = Date.now();
  const lastMs = heartbeat.lastActivityAt ? new Date(heartbeat.lastActivityAt).getTime() : 0;
  const activityRecent = lastMs > 0 && now - lastMs < 15 * 60 * 1000;
  const workerActive = heartbeat.runningJobs > 0 || activityRecent;

  let workerStatus: "active" | "idle" | "stale" | "never" = "never";
  if (heartbeat.runningJobs > 0 || activityRecent) workerStatus = "active";
  else if (heartbeat.lastActivityAt) workerStatus = "stale";
  else workerStatus = "idle";

  return NextResponse.json({
    feedApp: { ok: feedAppOk, error: feedAppError },
    agentDb,
    agentApiKeys: {
      ok: hasAgentApiKeys(),
      hint: hasAgentApiKeys()
        ? "FEED_API_KEY_USER_* detected in feed-web env"
        : "Set FEED_API_KEY_USER_1…_3 in repo root .env (optional: mirror in feed-web/.env for this check)",
    },
    worker: {
      status: workerStatus,
      lastActivityAt: heartbeat.lastActivityAt,
      runningJobs: heartbeat.runningJobs,
      pendingJobs: heartbeat.pendingJobs,
      command: ".venv/bin/python main.py --worker",
    },
    readyForLiveDemos: agentDb.ok && hasAgentApiKeys() && workerActive,
  });
}
