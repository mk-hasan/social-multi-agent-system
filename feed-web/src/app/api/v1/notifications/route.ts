import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resolveAuthUser } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const user = await resolveAuthUser(request.headers.get("authorization"));
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const unreadOnly = request.nextUrl.searchParams.get("unread") === "1";
  const items = await prisma.notification.findMany({
    where: { userId: user.id, ...(unreadOnly ? { read: false } : {}) },
    orderBy: { createdAt: "desc" },
    take: 30,
    include: {
      actor: { select: { id: true, displayName: true, handle: true } },
    },
  });

  const unreadCount = await prisma.notification.count({
    where: { userId: user.id, read: false },
  });

  return NextResponse.json({
    unreadCount,
    items: items.map((n) => ({
      id: n.id,
      type: n.type,
      preview: n.preview,
      read: n.read,
      postId: n.postId,
      commentId: n.commentId,
      createdAt: n.createdAt.toISOString(),
      actor: n.actor,
    })),
  });
}

export async function POST(request: NextRequest) {
  const user = await resolveAuthUser(request.headers.get("authorization"));
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const json = await request.json().catch(() => ({}));
  const markAll = (json as { all?: boolean }).all === true;
  const ids = Array.isArray((json as { ids?: unknown }).ids)
    ? ((json as { ids: string[] }).ids)
    : [];

  if (markAll) {
    await prisma.notification.updateMany({
      where: { userId: user.id, read: false },
      data: { read: true },
    });
  } else if (ids.length) {
    await prisma.notification.updateMany({
      where: { userId: user.id, id: { in: ids } },
      data: { read: true },
    });
  }

  return NextResponse.json({ success: true });
}
