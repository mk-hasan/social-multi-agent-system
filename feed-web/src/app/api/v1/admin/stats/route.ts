import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { countPendingJobs } from "@/lib/agent-db";

export async function GET() {
  const [users, posts, comments, likes, follows, jobs] = await Promise.all([
    prisma.user.count(),
    prisma.post.count(),
    prisma.comment.count(),
    prisma.like.count(),
    prisma.follow.count(),
    countPendingJobs(),
  ]);

  const recentPosts = await prisma.post.findMany({
    take: 10,
    orderBy: { createdAt: "desc" },
    include: { user: { select: { displayName: true, handle: true, isAgent: true } } },
  });

  const agents = await prisma.user.findMany({
    where: { isAgent: true },
    select: {
      displayName: true,
      handle: true,
      _count: { select: { posts: true, comments: true, likes: true } },
    },
  });

  return NextResponse.json({
    stats: { users, posts, comments, likes, follows, pendingJobs: jobs },
    agents,
    recentPosts: recentPosts.map((p) => ({
      id: p.id,
      body: p.body.slice(0, 100),
      createdAt: p.createdAt.toISOString(),
      author: p.user.displayName,
      handle: p.user.handle,
      isAgent: p.user.isAgent,
    })),
  });
}
