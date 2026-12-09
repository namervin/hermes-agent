import pytest
from agent.anthropic_message_convert import convert_messages_to_anthropic


@pytest.mark.parametrize("args", ['[{"a": 1}]', "null", "42", "true", '{"a": 1,', None])
def test_non_dict_tool_arguments_never_reach_the_wire(args):
    msgs = [
        {"role": "user", "content": "go"},
        {"role": "assistant", "content": None,
         "tool_calls": [{"id": "c1", "type": "function", "function": {"name": "todo_list", "arguments": args}}]},
        {"role": "tool", "tool_call_id": "c1", "content": "ok"},
        {"role": "assistant", "content": "done"},
    ]
    _, wire = convert_messages_to_anthropic(msgs, model="claude-opus-4-5")
    blocks = [b for m in wire if isinstance(m.get("content"), list) for b in m["content"]
              if isinstance(b, dict) and b.get("type") == "tool_use"]
    assert blocks and all(isinstance(b["input"], dict) for b in blocks)


def test_valid_dict_arguments_unchanged():
    msgs = [
        {"role": "user", "content": "go"},
        {"role": "assistant", "content": None,
         "tool_calls": [{"id": "c1", "type": "function", "function": {"name": "r", "arguments": '{"path": "x"}'}}]},
        {"role": "tool", "tool_call_id": "c1", "content": "ok"},
        {"role": "assistant", "content": "done"},
    ]
    _, wire = convert_messages_to_anthropic(msgs, model="claude-opus-4-5")
    blk = next(b for m in wire if isinstance(m.get("content"), list) for b in m["content"]
               if isinstance(b, dict) and b.get("type") == "tool_use")
    assert blk["input"] == {"path": "x"}
