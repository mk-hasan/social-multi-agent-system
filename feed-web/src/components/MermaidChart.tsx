"use client";

import { useEffect, useId, useRef, useState } from "react";

let mermaidInitialized = false;

type MermaidChartProps = {
  chart: string;
  className?: string;
};

export function MermaidChart({ chart, className = "" }: MermaidChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const reactId = useId().replace(/:/g, "");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function render() {
      try {
        const mermaid = (await import("mermaid")).default;
        if (!mermaidInitialized) {
          mermaid.initialize({
            startOnLoad: false,
            theme: "dark",
            themeVariables: {
              primaryColor: "#1d9bf0",
              primaryTextColor: "#ffffff",
              primaryBorderColor: "#1d9bf0",
              lineColor: "#8899a6",
              secondaryColor: "#15202b",
              tertiaryColor: "#0f1419",
              fontFamily: "ui-sans-serif, system-ui, sans-serif",
            },
            flowchart: {
              htmlLabels: true,
              curve: "basis",
              padding: 12,
            },
            securityLevel: "strict",
          });
          mermaidInitialized = true;
        }

        const id = `mermaid-${reactId}-${Date.now()}`;
        const { svg } = await mermaid.render(id, chart.trim());
        if (!cancelled && containerRef.current) {
          containerRef.current.innerHTML = svg;
          setError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to render diagram");
        }
      }
    }

    void render();
    return () => {
      cancelled = true;
    };
  }, [chart, reactId]);

  if (error) {
    return (
      <pre className={`text-[10px] text-rose-400/90 overflow-x-auto whitespace-pre ${className}`}>
        {chart}
      </pre>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`overflow-x-auto [&_svg]:max-w-full [&_svg]:h-auto ${className}`}
      aria-label="LangGraph flowchart"
    />
  );
}
