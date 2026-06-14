<!-- purpose: ai_model_client 设计教训记录 / 否定过的方案及原因 -->

创建时间：2026-05-11 10:53:22
更新时间：2026-05-11 11:20:00

# 设计教训记录

## 0. 写这里的目的

每否定 / 删除一个设计，简短记一段：尝试了什么、为什么不行、替代方案。避免后续重复犯错。

---

## 1. 不按 vendor 分 adapter，按"协议"分

**尝试过的方案**：每个 provider 一个 adapter（OpenAIAdapter / AnthropicAdapter / DeepSeekAdapter / BedrockAdapter / ZhipuAdapter ...）。

**为什么不行**：
- N 个 vendor 就要 N 份适配代码，重复 90%。
- 同一个 vendor 同时提供两种协议（Moonshot / 智谱 / OpenRouter / 自建网关都这样）时，按 vendor 分会撞名。
- 项目想"用 Bedrock 跑 Claude" / "用 vLLM 跑开源模型" 时需要新写一份 adapter。

**采用方案**：只按**协议形状**分 adapter——`OpenAICompatAdapter` / `AnthropicCompatAdapter`。任何 vendor 只要讲对应协议就能挂上来，区别只在 `base_url` 和 `api_key`。

---

## 2. 不把 LiteLLM 当底层

**尝试过的方案**：底层用 LiteLLM 做 provider 抽象，自己只写薄包装。

**为什么不行**：
- 多一个重依赖，LiteLLM 自己 100+ provider 适配的 bug 我们要跟踪。
- 它的统一 schema 倾向 OpenAI 风格，Anthropic 的 content blocks / tool_use 结构会被压扁，恰好是我们要保留的细节。
- 长期看绑死在 LiteLLM 节奏上。

**采用方案**：直接用 `openai` SDK + `anthropic` SDK 作为各自协议的底层 transport，~500 行手写适配。可控性高。

---

## 3. 不在代码里 hardcode 模型 ID

**尝试过的方案**：在客户端构造时直接传 `model="claude-opus-4-7"`。

**为什么不行**：
- 换模型 = 改业务代码 = 一堆 PR + diff。
- 不同环境想跑不同模型（开发用 deepseek 省钱、生产用 claude）只能加分支。
- 违反"用 ai 时随时调整模型"的硬约束。

**采用方案**：代码只写 `ChatClient(role="reasoning")`，模型 ID 写在 `models.yaml` 的 `roles.reasoning.model`。换模型 = 改 yaml 一行。

---

## 4. 不把 API key 写进 yaml

**尝试过的方案**：yaml 里直接写 `api_key: sk-xxx`。

**为什么不行**：
- yaml 会进 git，key 泄露。
- 多环境（dev/prod）要维护多份 yaml。

**采用方案**：yaml 里只能写 `api_key_env: SOME_VAR`，运行时从环境变量读。非密钥字段允许 `${VAR}` 占位。

---

## 5. dict 形式的 message 不能只取 role / content / tool_call_id

**尝试过的方案**：`_coerce_messages` 把 dict 转 `Message` 时只读 `role` / `content` / `tool_call_id`。

**为什么不行**：
- SKILL.md cheat sheet 鼓励 dict 风格调用，且工具调用循环中第二轮要回传 `{"role":"assistant","tool_calls":[...]}`。
- 这一步会把 `tool_calls` 字段静默丢弃，导致 OpenAI / Anthropic adapter 收到不带 tool_calls 的 assistant 消息，断掉 tool use 闭环。
- 难排查：不会报错，只是模型"莫名其妙忘了刚才要调工具"。

**采用方案**：dict → Message 时显式读 `tool_calls`，逐项再把 dict 转 `ToolCall`；非法元素直接 `TypeError`。
