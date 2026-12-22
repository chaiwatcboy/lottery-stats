#!/usr/bin/env python3
"""เทียบงวดใหม่กับแหล่งข่าวอีกแหล่ง ก่อนเผยแพร่

ใช้: python3 tools/verify_source.py [วันที่ ...]     (ไม่ใส่วันที่ = งวดล่าสุด)

- มีแหล่งใดแหล่งหนึ่งยืนยันครบทุกเลข              -> ผ่าน
- เข้าถึงผลได้ แต่เลขไม่ตรงกับทุกแหล่งที่เปิดได้     -> exit 1 (ไม่เผยแพร่ รอบหน้าลองใหม่)
- เปิดไม่ได้เลยสักแหล่ง หรือหน้านั้นยังไม่มีผล       -> เตือน แต่ให้ผ่าน เพื่อไม่ให้แอปหยุดอัปเดต
"""
import csv, os, re, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCES = {
    'PPTV': lambda y, m, d: f'https://www.pptvhd36.com/lotto/check?date={y}-{m}-{d}',
    'The Thaiger': lambda y, m, d: f'https://thethaiger.com/thai-lottery/{d}-{m}-{y}',
}


def load(name):
    with open(os.path.join(ROOT, 'data', name), encoding='utf-8') as f:
        return {r[0]: r for r in list(csv.reader(f))[1:] if r}


def fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (lottery-stats data check)'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode('utf-8', 'replace')


def compare(html, draw, prizes):
    """คืน (สถานะ, รายละเอียด): ok, mismatch หรือ nodata"""
    tokens = set(re.findall(r'(?<!\d)\d+(?!\d)', html))
    # หน้าผลเต็มมีเลข 6 หลักราว 168 เลข ถ้าน้อยกว่านี้มากแปลว่ายังไม่มีผล หรือหน้าเว็บเปลี่ยนรูปแบบ
    if sum(len(t) == 6 for t in tokens) < 120:
        return 'nodata', 'ไม่พบตารางผลรางวัล'
    want = [draw[1]] + ' '.join(draw[2:7]).split()
    if prizes:
        want += ' '.join(prizes[2:]).split()
    missing = [x for x in want if x not in tokens]
    return ('mismatch', f'ไม่พบ {len(missing)} เลข เช่น {", ".join(missing[:5])}') if missing else ('ok', f'ตรงกัน {len(want)} เลข')


def verify(date, draw, prizes, get=fetch):
    states = []
    for name, url in SOURCES.items():
        try:
            state, why = compare(get(url(*date.split('-'))), draw, prizes)
        except Exception as e:
            state, why = 'nodata', f'เปิดไม่ได้ ({e})'
        print(f'{date} {name}: {state} {why}')
        states.append(state)
        if state == 'ok':
            return True
    if 'mismatch' in states:
        print(f'::error::งวด {date} ไม่ตรงกับแหล่งข่าว จึงยังไม่เผยแพร่')
        return False
    print(f'::warning::งวด {date} ยังไม่ได้ยืนยันกับแหล่งที่สอง ใช้ข้อมูลจากคลังแหล่งเดียว')
    return True


def main():
    draws, prizes = load('draws.csv'), load('prizes.csv')
    dates = sys.argv[1:] or [max(draws)]
    results = [verify(d, draws[d], prizes.get(d)) for d in dates]
    sys.exit(0 if all(results) else 1)


if __name__ == '__main__':
    main()
