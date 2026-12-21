#!/usr/bin/env python3
"""สร้าง index.html จาก src/shell.html + src/app.js + data/draws.csv

ใช้: python3 tools/build.py
แอปเป็นไฟล์เดียว เปิดจากเครื่องได้แม้ไม่มีเว็บ โดยฝังผลรางวัลจาก data/draws.csv ไว้ข้างใน
"""
import os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
read = lambda p: open(os.path.join(root, p), encoding='utf-8').read()
csv = read('data/draws.csv').strip()
assert '`' not in csv and '${' not in csv
app = read('src/app.js').replace('__REAL_CSV__', csv)
html = read('src/shell.html').replace('__APP_JS__', app)
with open(os.path.join(root, 'index.html'), 'w', encoding='utf-8') as f:
    f.write(html)
print(f'index.html: {len(html):,} ไบต์, ผลรางวัล {csv.count(chr(10))} งวด')
