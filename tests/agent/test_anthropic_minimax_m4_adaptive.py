"""MiniMax-M4 speaks the adaptive-thinking contract on the Anthropic-Messages wire.

M4 (released 2026-12-03) joins the M3.1 line on the thinking contract:

    thinking: {"type": "disabled"}          -> HTTP 400 "model \"MiniMax-M4\" requires
                                               adaptive thinking; thinking.type=\"disabled\"
                                               (including reasoning.effort=none) is not allowed"
    thinking: {"type": "adaptive"} + output_config.effort
                                            -> 200, thinking block returned

``output_config.effort`` accepts low / medium / high / xhigh / max and defaults to
``max`` when omitted, so an unconfigured request is the MOST expensive one. That is
the same trap the M3.1 fix closed: the adapter must always send an explicit effort.

``MiniMax-M3`` (older generation) still accepts a disable and keeps the legacy
manual path — it must stay untouched.
"""

from __future__ import annotations

import pytest

from agent.anthropic_adapter import build_anthropic_kwargs
from agent.anthropic_endpoints import _model_name_is_minimax_adaptive
from agent.model_metadata import DEFAULT_CONTEXT_LENGTHS

MESSAGES = [{"role": "user", "content": "hello"}]

MINIMAX_M4 = [
    "MiniMax-M4",
    "minimax-m4",
]


def _kwargs(model: str, reasoning_config: dict | None, **extra):
    return build_anthropic_kwargs(
        model=model,
        messages=MESSAGES,
        tools=None,
        max_tokens=4096,
        reasoning_config=reasoning_config,
        **extra,
    )


class TestMinimaxM4IsAdaptive:
    @pytest.mark.parametrize("model", MINIMAX_M4)
    def test_release_line_matches(self, model: str) -> None:
        assert _model_name_is_minimax_adaptive(model) is True

    def test_m3_is_not_adaptive(self) -> None:
        """M3 accepts a disable and defaults to thinking OFF — different contract."""
        assert _model_name_is_minimax_adaptive("MiniMax-M3") is False


class TestMinimaxM4SendsAdaptiveThinking:
    @pytest.mark.parametrize("model", MINIMAX_M4)
    def test_enable_sends_adaptive_plus_effort(self, model: str) -> None:
        kwargs = _kwargs(model, {"enabled": True, "effort": "medium"})
        assert kwargs["thinking"] == {"type": "adaptive", "display": "summarized"}
        assert kwargs["output_config"] == {"effort": "medium"}

    @pytest.mark.parametrize("model", MINIMAX_M4)
    def test_enable_never_sends_manual_budget_tokens(self, model: str) -> None:
        kwargs = _kwargs(model, {"enabled": True, "effort": "medium"})
        assert "budget_tokens" not in kwargs.get("thinking", {})
        assert "temperature" not in kwargs

    @pytest.mark.parametrize("effort", ["low", "medium", "high", "xhigh", "max"])
    def test_documented_effort_levels_pass_through(self, effort: str) -> None:
        kwargs = _kwargs("MiniMax-M4", {"enabled": True, "effort": effort})
        assert kwargs["output_config"] == {"effort": effort}

    def test_disable_does_not_send_disabled(self) -> None:
        """``thinking.type=disabled`` is a 400 on M4. The cheapest honoured level is
        ``low``; omitting the block entirely defaults to ``max``, the most expensive."""
        kwargs = _kwargs("MiniMax-M4", {"enabled": False})
        assert kwargs.get("thinking", {}).get("type") != "disabled"
        assert kwargs.get("output_config", {}).get("effort") == "low"


class TestMinimaxM4ContextWindow:
    def test_one_million_tokens(self) -> None:
        assert DEFAULT_CONTEXT_LENGTHS["minimax-m4"] == 1_000_000
