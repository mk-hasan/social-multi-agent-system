"""LangGraph Studio / `langgraph dev` entry: exports the compiled workflow."""

from __future__ import annotations

from social_multi_agent.graph.builder import compile_workflow


def graph():
    """Called by LangGraph CLI to build the compiled graph."""
    return compile_workflow()
