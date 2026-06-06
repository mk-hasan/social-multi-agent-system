import { NextResponse } from "next/server";
import { listTypingPresence } from "@/lib/agent-db";

export const dynamic = "force-dynamic";

export async function GET() {
  const typing = await listTypingPresence();
  return NextResponse.json({ typing });
}
