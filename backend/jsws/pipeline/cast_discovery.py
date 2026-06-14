"""人物表发现（识谱）：本地、免费、高精度。

核心信号 = 对话归属（speech attribution）。中文小说里"谁在说话"几乎只可能是人物，
因此用引号 + 说话动词的上下文反推说话人，既得到人物候选，又顺带得到每个人的真实台词
（角色 Agent 语音建模的语料）。完全本地、0 API。

    python -m jsws.pipeline.cast_discovery          # 全量扫描，打印 top 候选

产出：candidates 列表（name, speak_count, dialogue 样例）→ artifacts/cast_candidates.json
下一步由 LLM 对 top-N 候选做归并/分类/重要度（canonicalize_cast.py）。
"""
from __future__ import annotations

import json
import re
from collections import defaultdict
from pathlib import Path

from jsws.store.db import connect

ART = Path(__file__).resolve().parents[2].parent / "00TEM" / "AgentBus" / "artifacts"

# 多字说话动词：跟在人名后，几乎不会是其它词的一部分（区别于裸"道"/"知道"）
VERB = (r"(?:说道|问道|笑道|喊道|叫道|答道|回道|冷笑道|沉声道|轻声道|低声道|怒道|"
        r"喝道|嘟囔道|嘀咕道|解释道|开口道|继续道|心道|说|道)")
# 人名与动词间可选的神态/动作修饰
MANNER = (r"(?:微微|缓缓|淡淡|冷冷|幽幽|悠悠|嘿嘿|哈哈|呵呵|嘻嘻|苦|干|冷|沉|轻|低|急|忙|怒|"
          r"笑着|笑了笑|笑|想了想|想了想后|点头|点了点头|摇头|皱眉|叹了口气|叹|沉吟|无奈|"
          r"认真|郑重|好奇|疑惑|不解|惊讶|淡然|不屑|玩味)?")

# 名字：2-4 个汉字（非贪婪），后接可选修饰再接说话动词
NAME = r"([一-龥]{2,4}?)"
# 模式 A：名字[修饰]动词，“台词”
PAT_PRE = re.compile(NAME + MANNER + VERB + r"[，。：、]?\s*[“\"]?([^”\"]{0,60})")
# 模式 B：”名字[修饰]动词  （引号收尾后归属，超高精度）
PAT_POST = re.compile(r"[”\"]\s*" + NAME + MANNER + VERB)

# 明显非人名的高频噪声（"知道/难道"等被切出的碎片 + 代词 + 泛称）
STOP = {"知道", "难道", "味道", "不知", "我知", "他知", "她知", "要知", "你知", "也知",
        "却不", "并不", "众人", "大家", "对方", "两人", "三人", "几人", "所有",
        "这才", "这时", "顿时", "随即", "于是", "突然", "忽然", "似乎", "仿佛",
        "什么", "怎么", "这么", "那么", "一边", "继续", "听到", "看到", "感觉"}


def discover():
    conn = connect()
    rows = conn.execute("SELECT id, content FROM chapters ORDER BY id").fetchall()
    speak = defaultdict(int)
    samples: dict[str, list] = defaultdict(list)
    for ch in rows:
        text = ch["content"]
        for m in PAT_POST.finditer(text):
            name = m.group(1)
            if len(name) >= 2 and name not in STOP:
                speak[name] += 1
        for m in PAT_PRE.finditer(text):
            name, line = m.group(1), m.group(2).strip()
            if len(name) >= 2 and name not in STOP:
                speak[name] += 1
                if line and len(samples[name]) < 3:
                    samples[name].append(f"第{ch['id']}章：{line}")
    conn.close()

    cand = [{"name": n, "speak_count": c, "samples": samples.get(n, [])}
            for n, c in speak.items() if c >= 5]
    cand.sort(key=lambda x: -x["speak_count"])
    ART.mkdir(parents=True, exist_ok=True)
    (ART / "cast_candidates.json").write_text(
        json.dumps(cand, ensure_ascii=False, indent=2), encoding="utf-8")
    return cand


if __name__ == "__main__":
    cand = discover()
    print(f"候选人物（speak>=5）: {len(cand)} 个，前 40：\n")
    for c in cand[:40]:
        s = c["samples"][0] if c["samples"] else ""
        print(f"  {c['speak_count']:>5}  {c['name']:<6} {s[:40]}")
