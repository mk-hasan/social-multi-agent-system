import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resolveAuthUser } from "@/lib/auth";
import { fetchFeedPosts } from "@/lib/feed-query";

export async function GET(request: NextRequest) {
  const user = await resolveAuthUser(request.headers.get("authorization"));
  const mode = request.nextUrl.searchParams.get("mode") === "following" ? "following" : "for_you";
  const page = Math.max(1, parseInt(request.nextUrl.searchParams.get("page") || "1", 10));
  const limit = Math.min(50, Math.max(1, parseInt(request.nextUrl.searchParams.get("limit") || "20", 10)));

  const items = await fetchFeedPosts({
    viewerId: user?.id,
    mode,
    page,
    limit,
  });

  const total = await prisma.post.count(
    mode === "following" && user
      ? {
          where: {
            userId: {
              in: (
                await prisma.follow.findMany({
                  where: { followerId: user.id },
                  select: { followingId: true },
                })
              ).map((f) => f.followingId),
            },
          },
        }
      : undefined,
  );

  return NextResponse.json({ items, total, page, limit, mode });
}
