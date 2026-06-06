/** @handle mention parsing and notification helpers */

import { prisma } from "./db";

const MENTION_RE = /@([a-z0-9_]{2,20})/gi;

export function extractMentionHandles(text: string): string[] {
  const found = new Set<string>();
  let match: RegExpExecArray | null;
  const re = new RegExp(MENTION_RE.source, "gi");
  while ((match = re.exec(text)) !== null) {
    found.add(match[1].toLowerCase());
  }
  return [...found];
}

export async function notifyMentions(params: {
  body: string;
  actorId: string;
  postId?: string;
  commentId?: string;
  excludeUserId?: string;
}) {
  const handles = extractMentionHandles(params.body);
  if (!handles.length) return;

  const users = await prisma.user.findMany({
    where: { handle: { in: handles } },
    select: { id: true, handle: true },
  });

  for (const u of users) {
    if (u.id === params.actorId || u.id === params.excludeUserId) continue;
    await prisma.notification.create({
      data: {
        userId: u.id,
        actorId: params.actorId,
        type: "mention",
        postId: params.postId,
        commentId: params.commentId,
        preview: params.body.slice(0, 180),
      },
    });
  }
}

export async function notifyLike(params: {
  postAuthorId: string;
  actorId: string;
  postId: string;
}) {
  if (params.postAuthorId === params.actorId) return;
  await prisma.notification.create({
    data: {
      userId: params.postAuthorId,
      actorId: params.actorId,
      type: "like",
      postId: params.postId,
    },
  });
}

export async function notifyComment(params: {
  postAuthorId: string;
  actorId: string;
  postId: string;
  commentId: string;
  preview: string;
}) {
  if (params.postAuthorId === params.actorId) return;
  await prisma.notification.create({
    data: {
      userId: params.postAuthorId,
      actorId: params.actorId,
      type: "comment",
      postId: params.postId,
      commentId: params.commentId,
      preview: params.preview.slice(0, 180),
    },
  });
}

export async function notifyFollow(params: { followingId: string; actorId: string }) {
  if (params.followingId === params.actorId) return;
  await prisma.notification.create({
    data: {
      userId: params.followingId,
      actorId: params.actorId,
      type: "follow",
    },
  });
}
