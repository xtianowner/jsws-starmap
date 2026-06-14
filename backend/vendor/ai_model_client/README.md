<!-- purpose: ai_model_client 模块说明 / 复用入口 / 设计契约 -->

创建时间：2026-05-11 10:53:22
更新时间：2026-05-11 10:53:22

# ai_model_client

协议无关的 AI 模型客户端。**代码层只引"角色名"**（如 `reasoning` / `fast`），模型选择全交给 `models.yaml`。

## 模块契约（供 docs/modules.md 登记）

| 字段 | 值 |
|---|---|
| 模块名 | `ai_model_client` |
| 输入 | `role: str`，`messages: list[Message\|dict]`，可选 `tools: list[Tool]` / `response_format` |
| 输出 | `ChatResponse(content, tool_calls, finish_reason, usage, raw)` 或 `Iterator[StreamChunk]` |
| 依赖 | `openai>=1.40`、`anthropic>=0.40`、`pyyaml>=6.0`（Python ≥ 3.10） |
| 复用入口 | `from ai_model_client import ChatClient, Message, Tool, ToolCall` |
| 配置入口 | 项目根 `.env` + `models.yaml` |

## 架构

```
your_app
  │
  v
ChatClient（统一接口，按 role 选 adapter）
  ├─ OpenAICompatAdapter      ──→  任意"讲 OpenAI 协议"的 endpoint
  └─ AnthropicCompatAdapter   ──→  任意"讲 Anthropic Messages 协议"的 endpoint
```

**adapter 按协议分，不按 vendor 分**。一个项目可以同时挂多个 provider，跨协议混用：

- `roles.reasoning` → 走 Anthropic 协议 + Bedrock + `anthropic.claude-opus-4-7`
- `roles.fast` → 走 OpenAI 协议 + DeepSeek + `deepseek-chat`
- `roles.vision` → 走 Anthropic 协议 + Anthropic 官方 + `claude-sonnet-4-6`

换模型 = 改 `models.yaml` 一行。

## 安装（在某个项目里用）

```bash
# 方式 1：本地可编辑安装（推荐开发阶段）
pip install -e /Users/tian/Documents/00-Tian/AI/modules/ai_model_client

# 方式 2：从源码直接装
pip install /Users/tian/Documents/00-Tian/AI/modules/ai_model_client
```

随后 `cp templates/.env.example .env && cp templates/models.yaml models.yaml`，填好 key 即可。

## 最小用法

```python
from ai_model_client import ChatClient, Message

client = ChatClient(role="fast")
resp = client.chat([
    Message(role="system", content="你是简洁助手。"),
    Message(role="user",   content="用一句话解释适配器模式。"),
])
print(resp.content)
```

流式：

```python
for chunk in client.stream([{"role": "user", "content": "数 1 到 5"}]):
    print(chunk.delta_text, end="", flush=True)
```

工具调用：

```python
from ai_model_client import Tool

weather = Tool(
    name="get_weather",
    description="查询某城市当前天气",
    parameters={
        "type": "object",
        "properties": {"city": {"type": "string"}},
        "required": ["city"],
    },
)
resp = client.chat(messages, tools=[weather])
if resp.tool_calls:
    for tc in resp.tool_calls:
        result = run_tool(tc.name, tc.arguments)
        messages.append(Message(role="assistant", tool_calls=[tc]))
        messages.append(Message(role="tool", tool_call_id=tc.id, content=str(result)))
    resp = client.chat(messages, tools=[weather])
```

## 设计边界

- 只覆盖 chat / stream / tool use / structured output（OpenAI 协议下用 `response_format`）。
- Anthropic 独有能力（extended thinking / prompt caching / batch / citations）当前**不在统一抽象内**。需要时直接用 `client.adapter.client`（底层 SDK 实例）逃生口调用。
- 不做 retry / fallback / 多 provider 自动切换。项目层按需自己包。
- 不做异步接口（asyncio）。后续如需可加 `AsyncChatClient`。

## 升级 / 复用记录

- 2026-05-11：v0.1.0 首版，由 ~/.claude/skills/ai-model-client 触发创建。
