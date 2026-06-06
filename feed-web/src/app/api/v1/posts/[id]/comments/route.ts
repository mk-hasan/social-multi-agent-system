import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resolveAuthUser, validatePostBody, ENGLISH_ONLY_ERROR } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  const user = await resolveAuthUser(request.headers.get("authorization"));
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: postId } = await params;
  const post = await prisma.post.findUnique({ where: { id: postId } });
  if (!post) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  const json = await request.json().catch(() => ({}));
  const body = validatePostBody(json);
  if (!body) {
    return NextResponse.json(
      { error: `body required (1–2000 chars). ${ENGLISH_ONLY_ERROR}` },
      { status: 400 },
    );
  }

  const parentId =
    typeof (json as { parentId?: unknown }).parentId === "string"
      ? (json as { parentId: string }).parentId
      : null;

  const comment = await prisma.comment.create({
    data: {
      postId,
      userId: user.id,
      body,
      parentId,
    },
  });

  const { notifyComment, notifyMentions } = await import("@/lib/social");
  await notifyComment({
    postAuthorId: post.userId,
    actorId: user.id,
    postId,
    commentId: comment.id,
    preview: body,
  });
  await notifyMentions({
    body,
    actorId: user.id,
    postId,
    commentId: comment.id,
  });

  return NextResponse.json({
    success: true,
    commentId: comment.id,
    createdAt: comment.createdAt.toISOString(),
  });
}
