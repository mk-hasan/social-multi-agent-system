import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true, service: "feed-web" });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: String(error) },
      { status: 503 },
    );
  }
}
