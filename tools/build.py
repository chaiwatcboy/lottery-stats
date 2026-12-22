#!/usr/bin/env python3
"""สร้าง index.html จาก src/shell.html + src/app.js + data/draws.csv + data/prizes.csv

ใช้: python3 tools/build.py
แอปเป็นไฟล์เดียว เปิดจากเครื่องได้แม้ไม่มีเว็บ โดยฝังผลรางวัลจาก data/draws.csv ไว้ข้างใน
"""
import os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(p):
    with open(os.path.join(root, p), encoding='utf-8') as f:
        return f.read()


csv = read('data/draws.csv').strip()
# รางวัลที่ 2–5: ฝังเฉพาะ 6 งวดล่าสุด (ตรวจออฟไลน์ได้) ที่เหลือแอปโหลดจาก data/prizes.csv ตอนตรวจ
head, *rows = read('data/prizes.csv').strip().split('\n')
prizes = '\n'.join([head, *rows[-6:]])
assert not any(x in csv + prizes for x in ('`', '${'))
app = read('src/app.js').replace('__REAL_CSV__', csv).replace('__RECENT_PRIZES__', prizes)
html = read('src/shell.html').replace('__APP_JS__', app)
with open(os.path.join(root, 'index.html'), 'w', encoding='utf-8') as f:
    f.write(html)
print(f'index.html: {len(html):,} ไบต์, ผลรางวัล {csv.count(chr(10))} งวด')
