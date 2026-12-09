"""A cron job's own ``max_turns`` caps that job's agent loop; config.yaml is the fallback."""

import sys
from types import SimpleNamespace

import pytest

from cron import scheduler


@pytest.fixture
def resolve(monkeypatch):
    monkeypatch.setattr(scheduler, "_load_prefill_messages", lambda *_a, **_k: None)
    monkeypatch.setattr(scheduler, "_guard_job_credential_exfil", lambda *_a, **_k: None)
    # A non-None preflight verdict makes the setup return right after the turn limit is
    # resolved, so the test needs no provider, pool or MCP machinery.
    monkeypatch.setattr(scheduler, "_preflight_or_block", lambda *_a, **_k: (False, "blocked", "", "blocked"))

    def _resolve(job, cfg):
        jc = SimpleNamespace(cfg=cfg, model="test-model")
        return scheduler._resolve_cron_agent_setup(job, "job1", "job one", jc).max_iterations

    return _resolve


def test_job_value_wins_over_config(resolve):
    assert resolve({"max_turns": 47}, {"agent": {"max_turns": 150}}) == 47


def test_missing_job_value_falls_back_to_agent_config(resolve):
    assert resolve({}, {"agent": {"max_turns": 150}}) == 150


def test_null_job_value_falls_back_to_agent_config(resolve):
    assert resolve({"max_turns": None}, {"agent": {"max_turns": 90}}) == 90


def test_root_level_config_is_the_last_fallback(resolve):
    assert resolve({}, {"max_turns": 33}) == 33


def test_unlimited_spelling_on_a_job_resolves_to_maxsize(resolve):
    assert resolve({"max_turns": "unlimited"}, {"agent": {"max_turns": 150}}) == sys.maxsize
