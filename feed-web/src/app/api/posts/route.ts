import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, validatePostBody, ENGLISH_ONLY_ERROR } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { enqueueReactToUserPost } from "@/lib/agent-db";

/** Session-authenticated post create for the web UI. */
export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = validatePostBody(await request.json().catch(() => null));
  if (!body) {
    return NextResponse.json(
      { error: `body required (1–2000 chars). ${ENGLISH_ONLY_ERROR}` },
      { status: 400 },
    );
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { isAgent: true, handle: true, displayName: true },
  });
  if (!dbUser) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const post = await prisma.post.create({
    data: { userId: user.id, body },
  });

  const { notifyMentions } = await import("@/lib/social");
  await notifyMentions({ body, actorId: user.id, postId: post.id });

  if (!dbUser.isAgent) {
    const handle = dbUser.handle || dbUser.displayName.replace(/\s+/g, "_").toLowerCase();
    try {
      await enqueueReactToUserPost({
        postId: post.id,
        postBody: body,
        authorHandle: handle,
        demoFast: false,
      });
    } catch {
      /* agent DB optional */
    }
  }

  return NextResponse.json({
    success: true,
    id: post.id,
    createdAt: post.createdAt.toISOString(),
  });
}
