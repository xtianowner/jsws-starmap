<!-- 把以下内容贴到项目 README 的"AI 模型接入"小节即可 -->

## AI 模型接入

本项目通过 [`ai_model_client`](../../00-Tian/AI/modules/ai_model_client) 统一接入 AI 模型。
代码里只引"角色名"（如 `reasoning` / `fast`），具体模型在 `models.yaml` 配置，可随时切换。

### 一次性配置

```bash
cp .env.example .env          # 填入 API key（不要提交）
cp models.yaml.example models.yaml   # 按项目需要裁剪 providers / roles
```

### 在代码里使用

```python
from ai_model_client import ChatClient, Message

client = ChatClient(role="reasoning")
resp = client.chat([
    Message(role="system", content="..."),
    Message(role="user", content="..."),
])
print(resp.content)
```

### 换模型 / 换 provider

- **换模型**：改 `models.yaml` 里对应角色的 `model` 字段
- **换 provider**：改 `roles.<role>.provider` 指向另一段 providers 配置
- **换协议**（OpenAI 兼容 ↔ Anthropic Messages 兼容）：换 provider 即可，因为 protocol 写在 providers 里

代码端 0 改动。

### 支持的协议

| 协议 | endpoint | 适配的 provider 举例 |
|---|---|---|
| `openai` | `/v1/chat/completions` | OpenAI / Azure / DeepSeek / Qwen / Moonshot / OpenRouter / vLLM / Ollama / 自建网关 |
| `anthropic` | `/v1/messages` | Anthropic / AWS Bedrock / GCP Vertex / OpenRouter / 智谱/Moonshot 的 Anthropic 兼容端点 |
