import { prisma } from "@/lib/db";
import { nestComments } from "@/lib/comments";

export type FeedPostRow = Awaited<ReturnType<typeof fetchFeedPosts>>[number];

export async function fetchFeedPosts(params: {
  viewerId?: string | null;
  mode?: "for_you" | "following";
  page?: number;
  limit?: number;
  authorId?: string;
}) {
  const page = params.page ?? 1;
  const limit = Math.min(50, Math.max(1, params.limit ?? 20));
  const skip = (page - 1) * limit;
  const mode = params.mode ?? "for_you";

  let authorFilter: { userId?: string | { in: string[] } } = {};
  if (params.authorId) {
    authorFilter = { userId: params.authorId };
  } else if (mode === "following" && params.viewerId) {
    const follows = await prisma.follow.findMany({
      where: { followerId: params.viewerId },
      select: { followingId: true },
    });
    const ids = follows.map((f) => f.followingId);
    if (!ids.length) return [];
    authorFilter = { userId: { in: ids } };
  }

  const posts = await prisma.post.findMany({
    where: authorFilter,
    skip,
    take: limit,
    orderBy: { createdAt: "desc" },
    include: {
      user: {
        select: { id: true, displayName: true, handle: true, bio: true, isAgent: true },
      },
      _count: { select: { comments: true, likes: true } },
      comments: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { id: true, displayName: true, handle: true } } },
      },
      likes: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { id: true, displayName: true } } },
      },
    },
  });

  return posts.map((post) => {
    const flatComments = post.comments.map((c) => ({
      id: c.id,
      body: c.body,
      parentId: c.parentId,
      createdAt: c.createdAt.toISOString(),
      author: c.user,
    }));

    return {
      id: post.id,
      body: post.body,
      createdAt: post.createdAt.toISOString(),
      author: post.user,
      commentCount: post._count.comments,
      likeCount: post._count.likes,
      likedByMe: params.viewerId
        ? post.likes.some((l) => l.user.id === params.viewerId)
        : false,
      likers: post.likes.map((l) => ({
        id: l.user.id,
        displayName: l.user.displayName,
        likedAt: l.createdAt.toISOString(),
      })),
      comments: nestComments(flatComments),
    };
  });
}

export function serializePostItem(post: FeedPostRow) {
  return post;
}
