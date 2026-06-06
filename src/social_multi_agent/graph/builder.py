"""Graph builder (Factory): wires LangGraph StateGraph from container."""

from __future__ import annotations

from langgraph.graph import END, StateGraph

from social_multi_agent.container import AgentContainer, build_container
from social_multi_agent.domain.state import GraphState
from social_multi_agent.graph import nodes
from social_multi_agent.graph.routing import (
    CREATE_POST,
    DISCARD,
    HITL_GATE,
    POST_COMPOSER,
    route_after_validator,
)

COORDINATOR = "coordinator"
TOPIC_SOURCE = "topic_source"
VALIDATOR = "validator"
COMMENTER = "commenter"
LIKER = "liker"


def compile_workflow(container: AgentContainer | None = None):
    c = container or build_container()
    graph = StateGraph(GraphState)

    graph.add_node(COORDINATOR, nodes.make_coordinator_node(c))
    graph.add_node(TOPIC_SOURCE, nodes.make_topic_source_node(c))
    graph.add_node(POST_COMPOSER, nodes.make_post_composer_node(c))
    graph.add_node(VALIDATOR, nodes.make_validator_node(c))
    graph.add_node(CREATE_POST, nodes.make_create_post_node(c))
    graph.add_node(COMMENTER, nodes.make_commenter_node(c))
    graph.add_node(LIKER, nodes.make_liker_node(c))
    graph.add_node(DISCARD, nodes.make_discard_node(c))
    graph.add_node(HITL_GATE, nodes.make_hitl_gate_node(c))

    graph.set_entry_point(COORDINATOR)
    graph.add_edge(COORDINATOR, TOPIC_SOURCE)
    graph.add_edge(TOPIC_SOURCE, POST_COMPOSER)
    graph.add_edge(POST_COMPOSER, VALIDATOR)

    graph.add_conditional_edges(
        VALIDATOR,
        lambda state: route_after_validator(state, c.settings),
        {
            CREATE_POST: CREATE_POST,
            POST_COMPOSER: POST_COMPOSER,
            DISCARD: DISCARD,
            HITL_GATE: HITL_GATE,
        },
    )

    graph.add_edge(CREATE_POST, COMMENTER)
    graph.add_edge(COMMENTER, LIKER)
    graph.add_edge(LIKER, END)
    graph.add_edge(DISCARD, END)
    graph.add_edge(HITL_GATE, END)

    return graph.compile(
        checkpointer=c.checkpointer,
        store=c.graph_store,
    )
