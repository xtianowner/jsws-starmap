#!/bin/bash
# jsws 全书抽取进度（读数据库快照，最可靠）
cd /Users/tian/Documents/00-Tian/00-Tian-Project/jsws-kl/backend
conda run -n base python -c "
from jsws.store.db import connect
c = connect()
total = c.execute('SELECT COUNT(*) FROM chapters').fetchone()[0]
done = c.execute('SELECT COUNT(*) FROM chapters WHERE extracted=1').fetchone()[0]
ent = c.execute('SELECT COUNT(*) FROM entities').fetchone()[0]
rel = c.execute('SELECT COUNT(*) FROM relations').fetchone()[0]
evt = c.execute('SELECT COUNT(*) FROM events').fetchone()[0]
dlg = c.execute('SELECT COUNT(*) FROM dialogues').fetchone()[0]
pct = done * 100 // total if total else 0
bar = '#' * (pct * 30 // 100) + '-' * (30 - pct * 30 // 100)
print(f'全书抽取  [{bar}] {done}/{total} 章 ({pct}%)')
print(f'实体 {ent} | 关系 {rel} | 事件 {evt} | 台词 {dlg}')
print('最近抽取：')
for r in c.execute('SELECT id,title FROM chapters WHERE extracted=1 ORDER BY id DESC LIMIT 4'):
    print(f'  第{r[\"id\"]}章 {r[\"title\"]}')
"
