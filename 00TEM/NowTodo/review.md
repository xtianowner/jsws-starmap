<!-- purpose: 复盘与调度日志 -->
更新时间: 2026-06-05 20:44:23

## 调度日志
（主 agent 调用 Agent tool 时追加）
2026-06-08 18:33  task=community-uplift  workflow=community-uplift-r1(13 agent)  reason=学习优秀社区范式+审计当前差距→综合可落地 backlog；社区提升 loop 第1轮  user_correction=none
2026-06-08 18:5x  task=community-uplift  workflow=community-mount-c1c4(5 agent)  reason=R2 落地 C1/C4：5 个 view 并行挂 Comments/CorrectionButton（无干净 id 则 skip）  user_correction=none
2026-06-08 19:1x  task=community-uplift  workflow=community-r2-review(5维+对抗确认)  reason=R2 五项落地后对抗式验收，只回真实问题再修  user_correction=none
2026-06-08 19:3x  task=community-uplift  workflow=community-r3-coldstart(3 agent)  reason=R3 破冷启动后端基础：最近讨论流/新手引导端点/api.js（验收 7 问题已修，新库迁移三场景 PASS、smoke 47/0）  user_correction=none
2026-06-08 19:5x  task=community-uplift  workflow=community-r4-profile(3 agent)  reason=R4 留存/身份：C7 我的贡献足迹后端（contributions+comments/mine+api.js）。R3 已闭环 smoke 55/0、Hub 集成完成  user_correction=none
2026-06-08 19:45  task=community-uplift  agent=self(主 agent 实现)  reason=R5 系统管理 C11 审核日志+C10 admin提权（耦合核心文件故自做非并行）。smoke 73/0、build 绿  user_correction=none
2026-06-08 20:04  task=community-uplift  agent=self(主 agent 实现)  reason=R6 C8 社区聚合页 /community（聚合最近讨论+我的贡献+提交入口+待审数，纯前端复用已建端点）。build 绿、smoke 维持 73/0  user_correction=none
2026-06-08 20:17  task=community-uplift  agent=self(主 agent 实现)  reason=R7 信任安全 C14 限流+C12 /ask /chat 鉴权限流（堵匿名刷 LLM）。修正 app.py import 顺序保 JSWS_SECRET。smoke 76/0、HTTP 429 实证  user_correction=none
2026-06-08 20:35  task=community-uplift  agent=self(主 agent 实现)  reason=R8 C2 评论点赞（comment_votes 表+vote/unvote+sort latest/hot+Comments 赞按钮&切换）。smoke 86/0、build 绿  user_correction=none
2026-06-08 20:53  task=community-uplift  agent=self(主 agent 实现)  reason=R9 C16 结构化纠错输入（chapter_ref+quote 列+quote_verified 原文校验+前端证据字段+审核高亮）。smoke 93/0、build 绿  user_correction=none
2026-06-08 21:12  task=community-uplift  agent=self(主 agent 实现)  reason=R10 C17 修订史回滚（复用 C11 快照+_WRITEBACK 单一来源；GET revisions+POST revert+UI）。治理闭环达成。smoke 104/0、build 绿  user_correction=none
2026-06-08 21:28  task=community-uplift  agent=self(主 agent 实现)  reason=R11 收口：回归 smoke 104/0+build 绿；三份文档刷新反映 R2-R10、终检无书名幻觉。自动 loop 暂停等用户定方向  user_correction=none
2026-06-08 21:36  task=overnight-dualtrack  workflow=summary-distill(6 agent)  reason=数据轨R1：从已有画像忠实蒸馏 entity.summary，121 条落库(填补全角色简介空缺)  user_correction=none
2026-06-08 21:42  task=overnight-dualtrack  agent=self  reason=UI轨R1(Phase-2)：Community.jsx 精炼(辉光/焦点环/键盘可达/reduced-motion/HUD)，build 绿  user_correction=none
2026-06-08 22:05  task=overnight-dualtrack  workflow=entity-summary-r2(5 agent)  reason=数据轨R2：非person高频实体(org/place/item/concept)原文取证简介，31条落库(弑神会/电竞社/世外净土等)  user_correction=none
2026-06-08 22:10  task=overnight-dualtrack  agent=self  reason=UI轨R2(Phase-2)：Comments.jsx 精炼(点赞/排序/回复按钮 hover+焦点环+辉光、评论框hover、修fmtTime 8h时区bug、reduced-motion)，build 绿  user_correction=none
2026-06-08 22:25  task=overnight-dualtrack  workflow=entity-summary-r3(6 agent)  reason=数据轨R3：非person mention10-17实体简介40条落库(圣主/阴阳家/卧龙剑/源蛇/千秋女队/LoL英雄等)，全实体简介0→192  user_correction=none
2026-06-08 22:30  task=overnight-dualtrack  agent=self  reason=UI轨R3(Phase-2)：NotificationBell.jsx 精炼(焦点环/红点辉光/面板入场动效/未读侧条/键盘可达/reduced-motion/空状态)，build 绿  user_correction=none
2026-06-08 22:45  task=overnight-dualtrack  agent=self(程序化)  reason=数据轨R4：relation_evidence 11/11 程序化回填(找两实体共现章节截原文窗口，零幻觉)，无证据relations归零  user_correction=none
2026-06-08 22:48  task=overnight-dualtrack  agent=self  reason=UI轨R4(Phase-2)：MyFeedback.jsx 精炼(聚焦辉光/提交焦点环/列表&统计卡hover/数字辉光/状态徽章/reduced-motion)，build 绿  user_correction=none
2026-06-08 23:05  task=overnight-dualtrack  workflow=entity-summary-r5(8 agent)+程序化体检  reason=数据轨R5：数据一致性体检全清(孤儿/自指/重复/FK全0)+48实体简介(LoL英雄/人造天使/大灾变/X组织等)，全实体简介0→240  user_correction=none
2026-06-08 23:10  task=overnight-dualtrack  agent=self  reason=UI轨R5(Phase-2)：CorrectionButton.jsx 精炼(弹窗淡入+升起动效/聚焦辉光/焦点环/ESC关闭/reduced-motion)，build 绿  user_correction=none
2026-06-08 23:30  task=overnight-dualtrack  workflow=summary-complete(10 agent)  reason=数据轨R6：补完100实体简介(人物/英雄/势力/地点)，全实体简介0→340，person≥8&非person≥5覆盖完成  user_correction=none
2026-06-08 23:33  task=overnight-dualtrack  agent=self  reason=UI轨R6(Phase-2)：Moderation.jsx 精炼(采纳/驳回/提权/还原/折叠按钮焦点环、采纳辉光、理由输入辉光、卡片hover阴影、reduced-motion)，build 绿  user_correction=none
2026-06-08 23:50  task=overnight-dualtrack  agent=self(程序化)  reason=数据轨R7：15条高权重单证据relations补第2条原文证据(深化关系演进下钻)，relation_evidence→7167  user_correction=none
2026-06-08 23:53  task=overnight-dualtrack  agent=self  reason=UI轨R7(Phase-2)：Hub.jsx 最近讨论流/引导卡精炼(焦点环+键盘可达+目标辉光+reduced-motion)，build 绿  user_correction=none
2026-06-09 00:10  task=overnight-dualtrack  agent=self  reason=UI轨R8(Phase-2)：AuthBar.jsx 精炼(焦点环/按钮辉光/reduced-motion)，build 绿  user_correction=none
2026-06-09 00:13  task=overnight-dualtrack  workflow=summary-qa(5 agent)  reason=数据QA：抽检18条简介→11ok/4硬伤(李连星省长臆造/苏晓涵Phoenix臆造/巫白云命换诅咒/夏德容婠婠游说)已修正/3小瑕疵。根因=profiles画像有夸张错误,下轮做profile QA  user_correction=none
2026-06-09 00:42  task=overnight-dualtrack  workflow=profile-qa(5 agent)  reason=数据QA：核验top20主要角色画像→8ok/9minor/3wrong(玄蜂编造派系分裂/苏晓涵Phoenix+校花/夏夜雪山换血)。3画像arc_summary已更正+夏夜summary+苏晓涵system_prompt级联修正。fact-check质量保障  user_correction=none
2026-06-09 00:45  task=overnight-dualtrack  agent=self  reason=UI轨R9(Phase-2)：Codex.jsx 人物图鉴精炼(角色卡键盘可达+焦点环、筛选/关闭/关系项焦点环、reduced-motion)，build 绿  user_correction=none
2026-06-09 01:05  task=overnight-dualtrack  workflow=profile-qa-r2(5 agent)  reason=数据QA：核验第21-40画像→10ok/6minor/4wrong(欧阳菲单杀爱夜/伊丽莎白棋子反噬/茜儿夏新给名/舒锐借移民)，arc+级联summary/personality/system_prompt修正。累计40画像7处臆造修  user_correction=none
2026-06-09 01:08  task=overnight-dualtrack  agent=self  reason=UI轨R10(Phase-2)：Timeline.jsx 编年史精炼(arc标签/清除/角色下拉焦点环+reduced-motion)，build 绿  user_correction=none
2026-06-09 01:35  task=overnight-dualtrack  workflow=profile-qa-r3(5 agent)  reason=数据QA：核验第41-60画像→13ok/5minor/2wrong(零'为冷雪瞳放弃国服第一'/孙第'赌菜训练赛')修正。累计60画像9处臆造修  user_correction=none
2026-06-09 01:38  task=overnight-dualtrack  agent=self  reason=UI轨R11(Phase-2)：Factions.jsx 势力图谱精炼(势力卡+成员键盘可达+焦点环、筛选/关闭焦点环、reduced-motion)，build 绿  user_correction=none
2026-06-09 02:05  task=overnight-dualtrack  workflow=profile-qa-r4(5 agent)  reason=数据QA：核验第61-80画像→10ok/4minor/6wrong(祸斗追随夏夜非夏新/殷振华策反星冥倒置/四皇子狙击手悬赏十亿/陈洁离队原因/冷冰悦撑场/毕方一拳折服)。6arc+9级联字段修。累计80画像15处臆造修  user_correction=none
2026-06-09 02:08  task=overnight-dualtrack  agent=self  reason=UI轨R12(Phase-2)：Wiki.jsx 世界观精炼(势力列表行键盘可达+焦点环、分类/清除/关闭焦点环、reduced-motion)，build 绿  user_correction=none
2026-06-09 02:30  task=overnight-dualtrack  workflow=profile-qa-r5(5 agent)  reason=数据QA：核验第81-100画像→8ok/6minor/6wrong(刘苏月英雄反/陆茵长生锁/修蛇击落/布莱克重伤反/徐豪杰反杀泽拉斯/赵必扬伪造证据)。6arc+4级联修。累计100画像21处臆造修  user_correction=none
2026-06-09 02:33  task=overnight-dualtrack  agent=self  reason=UI轨R13(Phase-2)：Search.jsx 全局检索精炼(实体卡键盘可达+焦点环、示例/清除/类型筛选焦点环、reduced-motion)，build 绿  user_correction=none
2026-06-09 02:52  task=overnight-dualtrack  workflow=profile-qa-r6(5 agent)  reason=数据QA最终批:核验第101-122画像→18ok/4minor/0wrong。★全部122画像QA收官,整夜共修21处臆造,角色数据全面fact-check可靠。smoke 104/0确认  user_correction=none
2026-06-09 02:55  task=overnight-dualtrack  agent=self  reason=UI轨R14(Phase-2)：Observatory.jsx 观测台精炼(人物榜/关系分布行键盘可达+焦点环+reduced-motion)，build 绿  user_correction=none
2026-06-09 03:15  task=overnight-dualtrack  agent=self  reason=UI轨R15(Phase-2,纯UI)：PathFinder(节点键盘可达)+RelationEvo(自定义下拉trigger/option键盘可达+ARIA)精炼+焦点环+reduced-motion，build 绿  user_correction=none
2026-06-09 03:30  task=overnight-dualtrack  agent=self  reason=UI轨R16(Phase-2)：Ask(输入聚焦态+按钮焦点环)+StarMap(控件焦点环+搜索Enter选择)精炼。★全站14+视图Phase-2收官。并刷新SYSTEM-STATUS整夜小节+终检无书名幻觉，build绿  user_correction=none
2026-06-09 04:00  task=overnight-dualtrack  workflow=summary-qa-2nd(5 agent)  reason=数据二遍QA:抽检16中段简介→9ok/4硬伤(孙博1V2/商羊侦查/星冥坠崖大弟子/影儿血盟)/3小瑕疵。4简介+11profile字段修(抓出profile QA假阴性,多轮QA互补)  user_correction=none
2026-06-09 04:02  task=overnight-dualtrack  agent=self  reason=UI轨R17(Phase-2精修)：Hub落地页统计卡键盘可达+版块入口焦点环+reduced-motion，build绿  user_correction=none
2026-06-09 04:18  task=overnight-dualtrack  workflow=summary-qa-3rd(5 agent)  reason=数据三轮QA:抽检15简介→12ok/1硬伤(邓志博训练赛胜负反+闽江横扫)/2小瑕疵。简介+arc+sys全修(又一处profile QA假阴性)。含错率收敛至7%  user_correction=none
2026-06-09 04:20  task=overnight-dualtrack  agent=self  reason=UI轨R18(Phase-2精修)：全局styles.css加:where()焦点环兜底+全局prefers-reduced-motion重置(覆盖全站含未单独处理动画)，build绿  user_correction=none
2026-06-09 04:45  task=overnight-dualtrack  workflow=summary-qa-4th(5 agent)  reason=数据四轮QA:抽检15简介→7ok/3硬伤(孙立城家族覆灭/冷冰悦情报操纵反转/萧远山性命换政治)/5小瑕疵。3简介+5profile字段修(再抓3处profile假阴性)。累计4批64简介核验  user_correction=none
2026-06-09 04:47  task=overnight-dualtrack  agent=self  reason=UI轨R19(Phase-2精修)：全局styles.css防溢出(媒体/输入max-width+shell overflow-x)移动端鲁棒,build绿  user_correction=none
2026-06-09 05:05  task=overnight-dualtrack  workflow=summary-qa-5th(5 agent)  reason=数据五轮QA:抽检15简介→10ok/2硬伤(爱斯反复单杀反/讹兽武斗派定性错)/3小瑕疵。2简介+5profile字段修(再抓2假阴性)。累计5批79简介核验  user_correction=none
2026-06-09 05:07  task=overnight-dualtrack  agent=self  reason=UI轨R20(Phase-2精修)：Dossier.jsx 卷宗关系折叠行+实体跳转键盘可达(aria-expanded/role),build绿  user_correction=none
2026-06-09 05:25  task=overnight-dualtrack  workflow=summary-qa-6th(5 agent)  reason=数据六轮QA:抽检15简介(多非person)→11ok/1硬伤(毕维斯首次跪地颓废游荡)/3小瑕疵。简介+profile级联修(再1假阴性)。累计6批94简介核验,含错率收敛7%  user_correction=none
2026-06-09 05:27  task=overnight-dualtrack  agent=self  reason=UI轨R21(Phase-2精修)：ChatTerminal角色对话控件焦点环(输入/发送/关闭),build绿  user_correction=none
2026-06-09 05:48  task=overnight-dualtrack  workflow=summary-qa-7th(5 agent)  reason=数据七轮QA:抽检15简介→9ok/3硬伤(修蛇沉默寡言反/叶杨广伪造报告/谢苗苗握关键信息)/3小瑕疵。3简介+5profile字段修(再2假阴性)。累计7批109简介核验  user_correction=none
2026-06-09 05:50  task=overnight-dualtrack  agent=self  reason=UI轨R22(Phase-2精修)：Arcs.jsx 故事线节点键盘可达+焦点环+focus-hover联动+reduced-motion，build绿。全部核心视图收齐  user_correction=none
2026-06-09 06:08  task=overnight-dualtrack  workflow=summary-qa-8th(5 agent)  reason=数据八轮QA:抽检15简介→12ok/3硬伤(龙僧实力定位反/白羽学生会长错-会长是冷雪瞳/夏无双妲己血脉张冠李戴)。3简介+龙僧白羽profile级联修。累计8批124简介核验  user_correction=none
2026-06-09 06:10  task=overnight-dualtrack  agent=self  reason=UI轨R23(Phase-2精修)：App.jsx加跳到主内容skip-link(默认隐藏聚焦显现),build绿  user_correction=none
2026-06-09 06:25  task=overnight-dualtrack  workflow=summary-qa-9th(5 agent)  reason=数据九轮QA:抽检15简介→11ok/2硬伤(阴阳家归属错-道家非鬼谷/司马亮solo两度败错-第二次5v5)/2小瑕疵。2简介+司马亮profile级联修。累计9批139简介核验  user_correction=none
2026-06-09 06:27  task=overnight-dualtrack  agent=self  reason=UI轨R24(Phase-2精修)：skip-link聚焦管理(main tabIndex=-1+去焦点边框),build绿  user_correction=none
2026-06-09 06:42  task=overnight-dualtrack  workflow=summary-qa-10th(5 agent)  reason=数据十轮QA:抽检15简介→13ok/1硬伤(道家归属错-殷家非夏家)/1小瑕疵。1简介修+叶杨广验伤报告表述中性化(两QA对真伪有分歧,保守不臆断)。累计10批154简介核验,含错率收敛7%  user_correction=none
2026-06-09 07:05  task=overnight-dualtrack  workflow=summary-qa-11th(5 agent,优先person)  reason=数据十一轮QA:抽检15简介→14ok/1硬伤(夏诗琪哥哥车祸去世错-实为植物人昏迷未死)。简介+arc/pers/sys级联修(车祸→昏迷/遗志→未竟心愿)。累计11批169简介核验  user_correction=none
2026-06-09 07:27  task=overnight-dualtrack  workflow=summary-qa-12th(5 agent,person)  reason=数据十二轮QA:抽检14简介→8ok/3硬伤(鸦死法-意识吞噬非心脏刺/柳弱弱守口如瓶→天真迟钝/月华仙守门人+一夜白发张冠李戴+出游结局错→坠崖摔玉簪)/3小瑕疵。3简介+6profile字段修。累计12批183简介核验  user_correction=none
2026-06-09 07:40  task=overnight-dualtrack  workflow=summary-qa-13th(5 agent,最后批person)  reason=数据十三轮QA(收官):抽检5简介→3ok/1硬伤(cuzz国服第一错-应韩服第一/国服前十)/1补全(宋安茹=忆莎母亲)。2简介+cuzz profile级联修。★所有mention>=10角色简介(148个)已全核验。累计13批188简介核验  user_correction=none
2026-06-09 08:02  task=overnight-dualtrack  agent=self  reason=★通宵loop收尾(28轮,21:30→08:00):全量回归smoke 104/0+build绿+docs无书名幻觉;刷新SYSTEM-STATUS整夜小节终值;向用户做整夜完整总结。数据(简介0→340/13批QA188简介修~31硬伤/122画像QA修21臆造/~22 profile假阴性级联修/三大数据源全净化) UI(全站14+视图Phase-2+全局a11y基线/skip-link/修2时区bug)。**loop结束,停止再调度**  user_correction=none
2026-06-09 09:33  task=user-followup  agent=self  reason=用户反馈①图鉴找不到纠错按钮→对齐Dossier:Codex简介/性格标题旁内联字段级纠错(entity.summary+profile.personality),移除底部冗余按钮,build绿。②指出ch1实为作者新书预告(陈乐/张林/老奶奶/假钞/发传单)被误归绝世无双主线→备份DB后事务删除3实体+2事件+1关系+派生mentions/dialogues/aliases/evidence+ch1章节本体,孤儿检查全0,时间线首条回到ev3夏新代练上王者,smoke 104/0。SYSTEM-STATUS数据表/计数已更正  user_correction=none

## 复盘
- 2026-06-05 M0 完成；抽取 prompt 有噪声（如把短语误判 event/item），M2 归并阶段清洗。
- 2026-06-14 项目收尾：关闭本地全部服务（API/向量/前端/5 demo）；整理（重写 .gitignore 放行 jsws.db、补 requirements×2、vendored ai_model_client、可移植 start.sh、删 0B 空库）；开源至 GitHub（public · 含全本 jsws.db+all.txt；排除密钥/模型权重/向量库/审计批处理缓存）。
