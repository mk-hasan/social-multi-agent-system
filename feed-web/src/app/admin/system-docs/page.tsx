"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { MermaidChart } from "@/components/MermaidChart";

type Section = { id: string; title: string; content: string };

function MarkdownBlock({ content }: { content: string }) {
  const lines = content.split("\n");
  const nodes: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith("```")) {
        buf.push(lines[i]);
        i += 1;
      }
      i += 1;
      const code = buf.join("\n");
      if (lang === "mermaid") {
        nodes.push(
          <div key={key++} className="my-4 rounded-lg border border-white/10 bg-black/30 p-4">
            <MermaidChart chart={code} className="min-h-[120px] flex justify-center" />
          </div>,
        );
      } else {
        nodes.push(
          <pre
            key={key++}
            className="my-3 overflow-x-auto rounded-lg bg-black/50 border border-white/10 p-3 text-xs text-emerald-100/90 font-mono"
          >
            {lang ? <span className="block text-[10px] text-white/30 mb-1">{lang}</span> : null}
            {code}
          </pre>,
        );
      }
      continue;
    }

    if (line.trim() === "---") {
      i += 1;
      continue;
    }

    if (line.startsWith("### ")) {
      nodes.push(
        <h3 key={key++} className="text-base font-semibold text-white mt-4 mb-2">
          {line.slice(4)}
        </h3>,
      );
      i += 1;
      continue;
    }

    if (line.startsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].startsWith("|")) {
        tableLines.push(lines[i]);
        i += 1;
      }
      nodes.push(
        <pre
          key={key++}
          className="my-3 overflow-x-auto rounded-lg bg-black/40 border border-white/10 p-3 text-xs text-white/80 font-mono"
        >
          {tableLines.join("\n")}
        </pre>,
      );
      continue;
    }

    if (line.startsWith("- ")) {
      const items: string[] = [];
      while (i < lines.length && lines[i].startsWith("- ")) {
        items.push(lines[i].slice(2));
        i += 1;
      }
      nodes.push(
        <ul key={key++} className="my-2 list-disc pl-5 text-sm text-white/80 space-y-1">
          {items.map((item, idx) => (
            <li key={idx}>{formatInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+\.\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s/, ""));
        i += 1;
      }
      nodes.push(
        <ol key={key++} className="my-2 list-decimal pl-5 text-sm text-white/80 space-y-1">
          {items.map((item, idx) => (
            <li key={idx}>{formatInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    if (line.trim() === "") {
      i += 1;
      continue;
    }

    nodes.push(
      <p key={key++} className="my-2 text-sm text-white/80 leading-relaxed">
        {formatInline(line)}
      </p>,
    );
    i += 1;
  }

  return <div>{nodes}</div>;
}

function formatInline(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="text-white font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={idx} className="bg-white/10 px-1 py-0.5 rounded text-xs text-emerald-200">
          {part.slice(1, -1)}
        </code>
      );
    }
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const href = link[2];
      const external = href.startsWith("http");
      return (
        <a
          key={idx}
          href={href}
          className="text-[#1d9bf0] hover:underline"
          {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
        >
          {link[1]}
        </a>
      );
    }
    return part;
  });
}

function SystemDocsInner() {
  const searchParams = useSearchParams();
  const [sections, setSections] = useState<Section[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const scrollToSection = useCallback((id: string) => {
    setActiveId(id);
    window.history.replaceState(null, "", `${window.location.pathname}?section=${encodeURIComponent(id)}`);
    requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  useEffect(() => {
    fetch("/api/v1/admin/system-doc")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) {
          setError(d.error);
          return;
        }
        const list = (d.sections ?? []) as Section[];
        setSections(list);
        const fromQuery = searchParams.get("section") || "";
        const fromHash = window.location.hash.replace("#", "");
        const initial = fromQuery || fromHash || list[0]?.id || "";
        if (initial && list.some((s) => s.id === initial)) {
          setActiveId(initial);
          requestAnimationFrame(() => {
            document.getElementById(initial)?.scrollIntoView({ block: "start" });
          });
        }
      })
      .finally(() => setLoading(false));
  }, [searchParams]);

  useEffect(() => {
    const onHash = () => {
      const id = window.location.hash.replace("#", "");
      if (id) scrollToSection(id);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [scrollToSection]);

  return (
    <div className="min-h-screen bg-[#0f1419] text-white">
      <header className="border-b border-white/10 px-6 py-4 flex items-center justify-between sticky top-0 z-10 bg-[#0f1419]/95 backdrop-blur">
        <div>
          <h1 className="text-xl font-bold">SYSTEM.md</h1>
          <p className="text-sm text-white/50">Full architecture reference</p>
        </div>
        <Link href="/admin/live" className="text-sm text-[#1d9bf0] hover:underline">
          ← Agent explorer
        </Link>
      </header>

      <main className="max-w-6xl mx-auto p-6 grid md:grid-cols-[240px_1fr] gap-8">
        <nav className="md:sticky md:top-20 md:self-start space-y-0.5 text-sm max-h-[calc(100vh-6rem)] overflow-y-auto">
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => scrollToSection(s.id)}
              className={`block w-full text-left px-2 py-1.5 rounded hover:bg-white/10 ${
                activeId === s.id ? "text-[#1d9bf0] font-semibold bg-[#1d9bf0]/10" : "text-white/70"
              }`}
            >
              {s.title}
            </button>
          ))}
        </nav>

        <article className="min-w-0 pb-16">
          {loading && <p className="text-white/50 text-sm">Loading documentation…</p>}
          {error && <p className="text-rose-400">{error}</p>}

          {!loading &&
            !error &&
            sections.map((s) => (
              <section key={s.id} id={s.id} className="scroll-mt-24 mb-12 pb-8 border-b border-white/10 last:border-0">
                <h2 className="text-2xl font-bold text-white mb-4">{s.title}</h2>
                {s.content ? (
                  <MarkdownBlock content={s.content} />
                ) : (
                  <p className="text-sm text-white/40 italic">No content in this section.</p>
                )}
              </section>
            ))}
        </article>
      </main>
    </div>
  );
}

export default function SystemDocsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0f1419] text-white/50 flex items-center justify-center">
          Loading…
        </div>
      }
    >
      <SystemDocsInner />
    </Suspense>
  );
}
