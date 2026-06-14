"""端到端冒烟测试：社区平台 + 功能 + 核心系统回归。纯标准库，对运行中的 :8000。
跑：conda run -n base python -m tests.smoke_test  (需后端在 :8000)
"""
import json
import urllib.error
import urllib.parse
import urllib.request

BASE = "http://localhost:8000/api"
PASS, FAIL = [], []


def call(method, path, body=None, token=None, expect=None):
    url = BASE + urllib.parse.quote(path, safe="/?=&%")
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=70) as r:
            code, payload = r.status, json.loads(r.read() or "null")
    except urllib.error.HTTPError as e:
        code, payload = e.code, None
    if expect is not None:
        ok = code == expect
        (PASS if ok else FAIL).append(f"[{ok and 'PASS' or 'FAIL'}] {method} {path} → {code} (期望{expect})")
    return code, payload


def check(name, cond):
    (PASS if cond else FAIL).append(f"[{cond and 'PASS' or 'FAIL'}] {name}")


print("=== 1. 核心系统回归 ===")
for p in ["/stats", "/graph?importance=major", "/entity/1", "/search?q=夏新", "/codex?importance=major&limit=5",
          "/worldview", "/factions", "/arcs", "/timeline?limit=5", "/path?src=1&dst=7"]:
    call("GET", p, expect=200)

print("=== 2. 认证 ===")
# 清理可能残留的测试用户（按 FK 依赖顺序）
from jsws.store.db import connect
c = connect()
with c:
    c.execute("DELETE FROM comment_votes WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'qa_%') OR comment_id IN (SELECT id FROM comments WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'qa_%'))")
    c.execute("DELETE FROM moderation_log WHERE actor_id IN (SELECT id FROM users WHERE username LIKE 'qa_%')")
    c.execute("DELETE FROM notifications WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'qa_%')")
    c.execute("DELETE FROM comments WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'qa_%')")
    c.execute("DELETE FROM suggestions WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'qa_%')")
    c.execute("DELETE FROM users WHERE username LIKE 'qa_%'")
code, r = call("POST", "/auth/register", {"username": "qa_alice", "password": "pw12345", "display_name": "Alice"}, expect=200)
tok_a = r and r.get("token")
check("注册返回 token+user", bool(tok_a and r.get("user", {}).get("username") == "qa_alice"))
call("POST", "/auth/register", {"username": "qa_alice", "password": "pw12345"}, expect=409)  # 重名 409 冲突
call("POST", "/auth/login", {"username": "qa_alice", "password": "wrong"}, expect=401)  # 错密码 401
code, r = call("POST", "/auth/login", {"username": "qa_alice", "password": "pw12345"}, expect=200)
tok_a = (r or {}).get("token", tok_a)
code, me = call("GET", "/auth/me", token=tok_a, expect=200)
check("/me 返回正确用户", (me or {}).get("username") == "qa_alice")
call("GET", "/auth/me", expect=401)  # 无 token 401
# 第二个用户 + 提为 admin
code, r = call("POST", "/auth/register", {"username": "qa_admin", "password": "pw12345"}, expect=200)
tok_admin = r.get("token")
with c:
    c.execute("UPDATE users SET role='admin' WHERE username='qa_admin'")

print("=== 3. 评论 ===")
call("POST", "/comments", {"target_type": "entity", "target_id": 7, "body": "测试评论"}, expect=401)  # 未登录 401
code, cm = call("POST", "/comments", {"target_type": "entity", "target_id": 7, "body": "Alice 评论"}, token=tok_a, expect=201)
cid = (cm or {}).get("id")
# 楼中楼回复
call("POST", "/comments", {"target_type": "entity", "target_id": 7, "parent_id": cid, "body": "回复"}, token=tok_admin, expect=201)
code, lst = call("GET", "/comments?target_type=entity&target_id=7", expect=200)
items = lst.get("comments") if isinstance(lst, dict) else lst  # 返回 {comments,total}
check("评论列表非空", isinstance(items, list) and len(items) >= 1)
# C2 评论点赞
check("新评论 vote_count=0(C2)", (cm or {}).get("vote_count") == 0)
code, v1 = call("POST", f"/comments/{cid}/vote", token=tok_a, expect=200)
check("点赞→count=1+voted_by_me(C2)", (v1 or {}).get("vote_count") == 1 and (v1 or {}).get("voted_by_me") is True)
code, v2 = call("POST", f"/comments/{cid}/vote", token=tok_a, expect=200)
check("重复赞幂等(仍1)(C2)", (v2 or {}).get("vote_count") == 1)
code, lst2 = call("GET", "/comments?target_type=entity&target_id=7&sort=hot", token=tok_a, expect=200)
check("sort=hot 可用(C2)", isinstance(lst2, dict) and lst2.get("sort") == "hot")
items2 = lst2.get("comments") if isinstance(lst2, dict) else lst2
tgt = next((x for x in (items2 or []) if x.get("id") == cid), None)
check("列表带 vote_count/voted_by_me(C2)", bool(tgt) and tgt.get("vote_count") == 1 and tgt.get("voted_by_me") is True)
code, v3 = call("DELETE", f"/comments/{cid}/vote", token=tok_a, expect=200)
check("撤赞→count=0(C2)", (v3 or {}).get("vote_count") == 0)
call("DELETE", f"/comments/{cid}", token=tok_admin, expect=200)  # admin 可删别人

print("=== 4. 众包纠错 ===")
call("POST", "/suggestions", {"target_type": "entity", "target_id": 999, "proposed_value": "x"}, expect=401)  # 未登录
# 在 entity 1 上提建议改 summary → accept 验证写回 → 还原原值
orig = c.execute("SELECT summary FROM entities WHERE id=1").fetchone()["summary"]
MARK = "__QA_TEST_SUMMARY__"
code, sg = call("POST", "/suggestions", {"target_type": "entity", "target_id": 1, "field": "summary",
                "current_value": orig, "proposed_value": MARK, "reason": "QA写回测试"}, token=tok_a, expect=201)
sid = (sg or {}).get("id")
code, pend = call("GET", "/suggestions?status=pending", expect=200)
plist = pend.get("suggestions") if isinstance(pend, dict) else pend
check("pending 含新建议", isinstance(plist, list) and any(s.get("id") == sid for s in plist))
call("POST", f"/suggestions/{sid}/review", {"action": "accept"}, token=tok_a, expect=403)  # 普通用户无权
# C5: 审核带 note；C6: 采纳后通知提交者
code, rv = call("POST", f"/suggestions/{sid}/review",
                {"action": "accept", "note": "QA核对：原文支撑，采纳"}, token=tok_admin, expect=200)  # admin 可
check("审核回执含 review_note(C5)", (rv or {}).get("review_note") == "QA核对：原文支撑，采纳")
after = c.execute("SELECT summary FROM entities WHERE id=1").fetchone()["summary"]
check("纠错采纳→数据真写回", after == MARK)
with c:  # 还原
    c.execute("UPDATE entities SET summary=? WHERE id=1", (orig,))
# C16: 结构化证据（章节号 + 原文引用 + quote 校验）
import re as _re
_ch = c.execute("SELECT content FROM chapters WHERE id=1207").fetchone()
_qok = _re.sub(r"\s+", "", _ch["content"])[200:224] if _ch and _ch["content"] else "占位"
code, sg2 = call("POST", "/suggestions", {"target_type": "general", "proposed_value": "证据测试",
                 "chapter_ref": "第1207章", "quote": _qok}, token=tok_a, expect=201)
code, mine_a = call("GET", "/suggestions/mine", token=tok_a, expect=200)
ev = next((x for x in (mine_a or []) if x.get("id") == (sg2 or {}).get("id")), None)
evc = (ev or {}).get("context", {})
check("纠错带 chapter_ref/quote 回传(C16)", evc.get("chapter_ref") == "第1207章" and bool(evc.get("quote")))
check("命中原文→quote_verified=true(C16)", evc.get("quote_verified") is True)
code, sg3 = call("POST", "/suggestions", {"target_type": "general", "proposed_value": "反例",
                 "chapter_ref": "第1207章", "quote": "绝对不在原文里的句子xyz999"}, token=tok_a, expect=201)
code, mine_a2 = call("GET", "/suggestions/mine", token=tok_a, expect=200)
ev2 = next((x for x in (mine_a2 or []) if x.get("id") == (sg3 or {}).get("id")), None)
check("未命中→quote_verified=false(C16)", (ev2 or {}).get("context", {}).get("quote_verified") is False)
# C6: 提交者(qa_alice)应收到一条 suggestion_reviewed 通知
code, nt = call("GET", "/notifications", token=tok_a, expect=200)
nitems = (nt or {}).get("items", [])
check("提交者收到审核通知(C6)", (nt or {}).get("unread", 0) >= 1
      and any(n.get("type") == "suggestion_reviewed" for n in nitems))
check("纠错页可见 review_note(C5)", any((s.get("review_note") or "") for s in
      (call("GET", "/suggestions/mine", token=tok_a)[1] or [])))
# 标记已读
if nitems:
    call("POST", f"/notifications/{nitems[0]['id']}/read", token=tok_a, expect=200)
    code, nt2 = call("GET", "/notifications?only_unread=true", token=tok_a, expect=200)
    check("通知可标记已读(C6)", (nt2 or {}).get("unread", 99) == 0)

print("=== 5. 功能：世界问答 RAG ===")
code, ans = call("POST", "/ask", {"question": "弑神会是什么组织?", "k": 4}, expect=200)
check("ask 返回 answer", bool((ans or {}).get("answer")))
check("ask 返回 citations", isinstance((ans or {}).get("citations"), list))
# RAG 召回回归：童年渊源问题应召回第1207章(儿时勾玉之约)——保护混合检索修复
code, ans2 = call("POST", "/ask", {"question": "夏新和冷雪瞳怎么认识的?"}, expect=200)
cite_ch = [c.get("chapter") for c in (ans2 or {}).get("citations", [])]
check("RAG 召回童年渊源章(1207)", 1207 in cite_ch)

print("=== 6. 功能：关系演进 ===")
code, ev = call("GET", "/relation/evolution?a_id=1&b_id=7", expect=200)
check("演进有 timeline", len((ev or {}).get("timeline", [])) > 0)
check("演进 summary 有类型", len((ev or {}).get("summary", {}).get("types", [])) > 0)
check("演进暴露 primary_relation_id(C1/C4)", (ev or {}).get("summary", {}).get("primary_relation_id") is not None)

print("=== 7. 破冷启动：最近讨论 + 新手引导 ===")
code, rc = call("GET", "/comments/recent?limit=5", expect=200)
ritems = (rc or {}).get("items", [])
check("最近讨论返回 items 列表(C3)", isinstance(ritems, list))
check("最近讨论项含 target_label", (not ritems) or all("target_label" in x for x in ritems))
call("GET", "/me/onboarding", expect=401)  # 未登录 401
code, ob = call("GET", "/me/onboarding", token=tok_a, expect=200)
check("新手引导 3 步(C9)", len((ob or {}).get("steps", [])) == 3)
check("新手引导 all_done 布尔", isinstance((ob or {}).get("all_done"), bool))
# C7 我的足迹
call("GET", "/users/me/contributions", expect=401)  # 未登录
code, ct = call("GET", "/users/me/contributions", token=tok_a, expect=200)
check("贡献统计含 suggestions/comments(C7)", isinstance((ct or {}).get("suggestions"), dict) and isinstance((ct or {}).get("comments"), dict))
check("贡献统计有采纳率字段", "acceptance_rate" in (ct or {}).get("suggestions", {}))
code, mc = call("GET", "/comments/mine", token=tok_a, expect=200)
check("我的评论返回 items(C7)", isinstance((mc or {}).get("items"), list))

print("=== 8. 系统管理：提权 + 审计日志(C10/C11) ===")
call("GET", "/admin/users", token=tok_a, expect=403)             # 普通用户无权
code, au = call("GET", "/admin/users", token=tok_admin, expect=200)
ulist = (au or {}).get("items", [])
check("admin 可列用户(C10)", isinstance(ulist, list) and len(ulist) >= 2)
alice = next((u for u in ulist if u.get("username") == "qa_alice"), None)
if alice:
    aid = alice["id"]
    call("POST", f"/admin/users/{aid}/role", {"role": "mod"}, token=tok_a, expect=403)          # 越权
    call("POST", f"/admin/users/{aid}/role", {"role": "root"}, token=tok_admin, expect=422)      # 非法角色
    code, rr = call("POST", f"/admin/users/{aid}/role", {"role": "mod"}, token=tok_admin, expect=200)
    check("提权 user→mod 生效(C10)", (rr or {}).get("role") == "mod")
    call("POST", f"/admin/users/{aid}/role", {"role": "user"}, token=tok_admin, expect=200)      # 还原
# 审计日志：前面的采纳/提权应已留痕
code, ml = call("GET", "/admin/moderation-log?limit=20", token=tok_admin, expect=200)
mlitems = (ml or {}).get("items", [])
check("审计日志可读且非空(C11)", isinstance(mlitems, list) and len(mlitems) >= 1)
check("审计日志含 action/快照字段", (not mlitems) or all("action" in x and "snapshot_before" in x for x in mlitems))
check("采纳留痕含写回前快照(C11)", any(x.get("action") == "suggestion_accept" and x.get("snapshot_before") for x in mlitems))

print("=== 9. 信任安全：限流器(C14) ===")
from jsws.api.security import rate_limit, _reset_rate_limit  # noqa: E402
from fastapi import HTTPException as _HE  # noqa: E402
_reset_rate_limit()
class _StubReq:  # 最小 Request 桩：dep 只用 headers.get 与 client.host
    def __init__(self, ip="203.0.113.7"):
        self.headers = {}
        self.client = type("C", (), {"host": ip})()
_dep = rate_limit("smoke_rl", limit=2, window=60)
_pass2 = True
try:
    _dep(_StubReq(), authorization=None)
    _dep(_StubReq(), authorization=None)
except _HE:
    _pass2 = False
check("限流窗内前2次放行(C14)", _pass2)
_blocked = False
try:
    _dep(_StubReq(), authorization=None)
except _HE as _e:
    _blocked = (_e.status_code == 429)
check("限流第3次触发429(C14)", _blocked)
# 登录用户与匿名分桶：不同身份不互相挤占
_dep2 = rate_limit("smoke_rl2", limit=1, window=60)
_iso = True
try:
    _dep2(_StubReq("1.1.1.1"), authorization=None)
    _dep2(_StubReq("2.2.2.2"), authorization=None)  # 不同 IP → 独立桶，应放行
except _HE:
    _iso = False
check("不同身份独立分桶(C14)", _iso)
_reset_rate_limit()

print("=== 10. 修订史回滚(C17) ===")
call("GET", "/admin/revisions", token=tok_a, expect=403)   # 普通用户无权
_orig1 = c.execute("SELECT summary FROM entities WHERE id=1").fetchone()["summary"]
MARK17 = "__QA_C17_REVERT__"
code, s17 = call("POST", "/suggestions", {"target_type": "entity", "target_id": 1, "field": "summary",
                 "current_value": _orig1, "proposed_value": MARK17, "reason": "C17测试"}, token=tok_a, expect=201)
call("POST", f"/suggestions/{s17['id']}/review", {"action": "accept", "note": "C17"}, token=tok_admin, expect=200)
check("C17 采纳→写回 MARK", c.execute("SELECT summary FROM entities WHERE id=1").fetchone()["summary"] == MARK17)
code, revs = call("GET", "/admin/revisions", token=tok_admin, expect=200)
rev = next((x for x in (revs or {}).get("items", [])
            if x.get("target_type") == "entity" and x.get("field") == "summary"
            and x.get("new_value") == MARK17 and not x.get("reverted")), None)
check("修订史含该写回且 old/new 正确(C17)", bool(rev) and rev.get("old_value") == _orig1)
code, rvt = call("POST", f"/admin/revisions/{rev['log_id']}/revert", token=tok_admin, expect=200)
check("还原→summary 真的变回旧值(C17)", c.execute("SELECT summary FROM entities WHERE id=1").fetchone()["summary"] == _orig1)
code, revs2 = call("GET", "/admin/revisions", token=tok_admin, expect=200)
rev2 = next((x for x in (revs2 or {}).get("items", []) if x.get("log_id") == rev["log_id"]), None)
check("修订史标记已还原(C17)", bool(rev2) and rev2.get("reverted") is True)
call("POST", f"/admin/revisions/{rev['log_id']}/revert", token=tok_admin, expect=409)  # 重复还原拦截

# 清理测试数据（按 FK 依赖顺序：notifications/comments/suggestions → users）
with c:
    c.execute("DELETE FROM comment_votes WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'qa_%') OR comment_id IN (SELECT id FROM comments WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'qa_%'))")
    c.execute("DELETE FROM moderation_log WHERE actor_id IN (SELECT id FROM users WHERE username LIKE 'qa_%')")
    c.execute("DELETE FROM notifications WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'qa_%')")
    c.execute("DELETE FROM comments WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'qa_%')")
    c.execute("DELETE FROM suggestions WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'qa_%')")
    c.execute("DELETE FROM users WHERE username LIKE 'qa_%'")

print("\n" + "=" * 50)
for line in PASS + FAIL:
    print(line)
print("=" * 50)
print(f"通过 {len(PASS)} / 失败 {len(FAIL)}")
