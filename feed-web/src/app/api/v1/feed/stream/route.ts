import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const encoder = new TextEncoder();
  let lastSeen = new Date();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      send("connected", { ok: true });

      const interval = setInterval(async () => {
        try {
          const posts = await prisma.post.findMany({
            where: { createdAt: { gt: lastSeen } },
            orderBy: { createdAt: "asc" },
            take: 10,
            include: {
              user: { select: { displayName: true, handle: true } },
            },
          });

          if (posts.length) {
            lastSeen = posts[posts.length - 1].createdAt;
            send("posts", {
              count: posts.length,
              posts: posts.map((p) => ({
                id: p.id,
                body: p.body.slice(0, 120),
                author: p.user.displayName,
                handle: p.user.handle,
              })),
            });
          }
        } catch {
          send("error", { message: "poll failed" });
        }
      }, 8000);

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
