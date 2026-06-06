import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resolveAuthUser } from "@/lib/auth";
import { fetchFeedPosts } from "@/lib/feed-query";

type Params = { params: Promise<{ handle: string }> };

export async function GET(request: NextRequest, { params }: Params) {
  const { handle } = await params;
  const viewer = await resolveAuthUser(request.headers.get("authorization"));
  const user = await prisma.user.findUnique({
    where: { handle: handle.toLowerCase() },
    select: {
      id: true,
      email: true,
      displayName: true,
      handle: true,
      bio: true,
      isAgent: true,
      createdAt: true,
      _count: { select: { followers: true, following: true, posts: true } },
    },
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const posts = await fetchFeedPosts({ authorId: user.id, limit: 30 });

  let viewerFollowing: boolean | null = null;
  if (viewer && viewer.id !== user.id) {
    const follow = await prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: viewer.id, followingId: user.id } },
    });
    viewerFollowing = !!follow;
  }

  return NextResponse.json({
    profile: {
      ...user,
      createdAt: user.createdAt.toISOString(),
      followerCount: user._count.followers,
      followingCount: user._count.following,
      postCount: user._count.posts,
    },
    posts,
    viewerFollowing,
    viewerId: viewer?.id ?? null,
  });
}

export async function POST(request: NextRequest, { params }: Params) {
  const viewer = await resolveAuthUser(request.headers.get("authorization"));
  if (!viewer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { handle } = await params;
  const target = await prisma.user.findUnique({ where: { handle: handle.toLowerCase() } });
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  if (target.id === viewer.id) {
    return NextResponse.json({ error: "Cannot follow yourself" }, { status: 400 });
  }

  const existing = await prisma.follow.findUnique({
    where: { followerId_followingId: { followerId: viewer.id, followingId: target.id } },
  });

  if (existing) {
    await prisma.follow.delete({ where: { id: existing.id } });
    return NextResponse.json({ following: false });
  }

  await prisma.follow.create({
    data: { followerId: viewer.id, followingId: target.id },
  });

  const { notifyFollow } = await import("@/lib/social");
  await notifyFollow({ followingId: target.id, actorId: viewer.id });

  return NextResponse.json({ following: true });
}
