import { NextRequest } from "next/server";
import { listAgentEvents } from "@/lib/agent-db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const encoder = new TextEncoder();
  let lastSeen = new Date(0).toISOString();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      };

      send("connected", { ok: true });

      const bootstrap = await listAgentEvents({ limit: 40 });
      if (bootstrap.length) {
        lastSeen = bootstrap[bootstrap.length - 1].createdAt;
        send("events", { events: bootstrap, bootstrap: true });
      }

      const interval = setInterval(async () => {
        try {
          const events = await listAgentEvents({ since: lastSeen, limit: 50 });
          if (events.length) {
            lastSeen = events[events.length - 1].createdAt;
            send("events", { events });
          }
        } catch {
          send("error", { message: "poll failed" });
        }
      }, 1500);

      request.signal.addEventListener("abort", () => {
        clearInterval(interval);
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
