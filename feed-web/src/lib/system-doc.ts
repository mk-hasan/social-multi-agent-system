import path from "path";

export type SystemDocSection = { id: string; title: string; content: string };

function slugify(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

export function parseSystemDocSections(markdown: string): SystemDocSection[] {
  const lines = markdown.split("\n");
  const sections: SystemDocSection[] = [];
  let current: SystemDocSection | null = null;
  const buf: string[] = [];

  function flush() {
    if (current) {
      current.content = buf.join("\n").trim();
      sections.push(current);
    }
    buf.length = 0;
  }

  for (const line of lines) {
    if (line.startsWith("## ")) {
      flush();
      const title = line.slice(3).trim();
      current = { id: slugify(title), title, content: "" };
    } else if (current) {
      buf.push(line);
    }
  }
  flush();
  return sections;
}

export function systemDocFilePath(): string {
  return path.join(process.cwd(), "..", "docs", "SYSTEM.md");
}
