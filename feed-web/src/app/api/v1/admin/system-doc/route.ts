import { NextResponse } from "next/server";
import fs from "fs";
import { parseSystemDocSections, systemDocFilePath } from "@/lib/system-doc";

export const dynamic = "force-dynamic";

export async function GET() {
  const docPath = systemDocFilePath();

  if (!fs.existsSync(docPath)) {
    return NextResponse.json(
      { error: "SYSTEM.md not found", path: docPath },
      { status: 404 },
    );
  }

  const markdown = fs.readFileSync(docPath, "utf8");
  const sections = parseSystemDocSections(markdown);

  return NextResponse.json({
    sections,
    repoPath: "docs/SYSTEM.md",
  });
}
