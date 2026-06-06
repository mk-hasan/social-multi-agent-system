import { NextRequest, NextResponse } from "next/server";
import { generateApiKey } from "@/lib/api-key-auth";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const keys = await prisma.apiKey.findMany({
    where: { userId: user.id, revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      keyPrefix: true,
      createdAt: true,
      lastUsedAt: true,
    },
  });

  return NextResponse.json({ keys });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const json = await request.json().catch(() => ({}));
  const name =
    typeof json.name === "string" && json.name.trim()
      ? json.name.trim().slice(0, 64)
      : "default";

  const generated = generateApiKey();
  const key = await prisma.apiKey.create({
    data: {
      userId: user.id,
      name,
      keyHash: generated.hash,
      keyPrefix: generated.prefix,
    },
  });

  return NextResponse.json({
    id: key.id,
    name: key.name,
    keyPrefix: key.keyPrefix,
    rawKey: generated.raw,
    createdAt: key.createdAt.toISOString(),
  });
}

export async function DELETE(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }

  const key = await prisma.apiKey.findFirst({
    where: { id, userId: user.id, revokedAt: null },
  });
  if (!key) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await prisma.apiKey.update({
    where: { id },
    data: { revokedAt: new Date() },
  });

  return NextResponse.json({ success: true });
}
