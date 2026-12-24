#!/usr/bin/env python3
"""ดึงผลงวดล่าสุดจากเว็บสำนักงานสลากกินแบ่งรัฐบาล (glo.or.th) โดยตรง

ใช้: python3 tools/fetch_glo.py [--wait]

- บันทึกเฉพาะเมื่อผลครบทุกรางวัล และอ่านได้เหมือนกัน 2 ครั้ง (ระหว่างถ่ายทอดสดเลขทยอยขึ้น)
- --wait: ถ้าวันนี้เป็นวันหวยออก จะรอและเช็กทุก 3 นาทีจนผลครบ ใช้เพราะ GitHub เริ่มงานตามเวลาช้าได้หลายชั่วโมง
  จึงต้องให้เริ่มล่วงหน้าแล้วรอในงานเอง
- เปิดเว็บกองสลากไม่ได้ จะจบเงียบ ๆ แล้วให้ update_data.py ใช้คลังข้อมูลสำรองแทน
"""
import datetime as dt, json, os, re, sys, time, urllib.request
import update_data as u

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://www.glo.or.th/api/lottery/getLatestLottery'
BKK = dt.timezone(dt.timedelta(hours=7))
KEYS = [('second', 5), ('third', 10), ('fourth', 50), ('fifth', 100)]
OPEN, LIVE, CLOSE = dt.time(13, 0), dt.time(14, 55), dt.time(21, 0)   # เริ่มรอได้ / เริ่มเช็ก / เลิกรอ
MAX_WAIT = dt.timedelta(hours=5)   # งานหนึ่งของ GitHub อยู่ได้ไม่เกิน 6 ชั่วโมง


def fetch(url=URL, body=None):
    req = urllib.request.Request(url, data=json.dumps(body or {}).encode(), headers={
        'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (lottery-stats data check)'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode('utf-8'))


def parse(js):
    """คืน (แถว draws.csv, แถว prizes.csv) หรือ None ถ้าผลยังไม่ครบหรือรูปแบบไม่ถูกต้อง"""
    res = (js or {}).get('response') or {}
    res = res.get('result') or res
    data, date = res.get('data') or {}, res.get('date') or ''

    def nums(key, size):
        items = sorted((data.get(key) or {}).get('number') or [], key=lambda x: x.get('round') or 0)
        return [str(x.get('value')) for x in items if re.fullmatch(rf'\d{{{size}}}', str(x.get('value')))]

    first, f3, b3, b2 = nums('first', 6), nums('last3f', 3), nums('last3b', 3), nums('last2', 2)
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', date) or [len(first), len(f3), len(b3), len(b2)] != [1, 2, 2, 1]:
        return None
    near = {f'{(int(first[0]) + k) % 10**6:06d}' for k in (-1, 1)}
    if set(nums('near1', 6)) != near:   # เลขข้างเคียงต้องสอดคล้องกับรางวัลที่ 1
        return None
    draw = [date, first[0], *f3, *b3, b2[0]]
    prizes = [date, first[0], *(' '.join(sorted(nums(k, 6))) for k, _ in KEYS)]
    return (draw, prizes) if u.valid(draw) and u.valid_prizes(prizes) else None


def expected(last, schedule=()):
    """วันหวยออกงวดถัดจาก last (กติกาเดียวกับ nextDrawInfo ใน src/app.js)"""
    y, m, d = map(int, last.split('-'))
    ny, nm = (y + 1, 1) if m == 12 else (y, m + 1)
    if d >= 28:
        nom = (ny, nm, 16)
    elif d < 14:
        nom = (y, m, 16)
    else:
        nom = (ny, nm, 1)
    shift = {(1, 1): 2, (1, 16): 17, (5, 1): 2}   # ปีใหม่ วันครู วันแรงงาน
    likely = dt.date(nom[0], nom[1], shift.get(nom[1:], nom[2])).isoformat()
    known = min((x for x in schedule if x > last), default=None)
    return known if known and known <= likely else likely


def app_schedule():
    with open(os.path.join(ROOT, 'src', 'app.js'), encoding='utf-8') as f:
        m = re.search(r'const SCHEDULE = \[(.*?)\]', f.read())
    return re.findall(r'\d{4}-\d{2}-\d{2}', m.group(1)) if m else []


def merge(draws, prizes, draw, more):
    """เพิ่มงวดลงข้อมูล คืนข้อความสรุป หรือ None ถ้าไม่มีอะไรเปลี่ยน"""
    date = draw[0]
    same = lambda a, b: a[1] == b[1] and a[6] == b[6] and set(a[2:4]) == set(b[2:4]) and set(a[4:6]) == set(b[4:6])
    if date in draws:
        if not same(draws[date], draw):
            print(f'::warning::งวด {date} ในแอปไม่ตรงกับเว็บกองสลาก ใช้เลขของกองสลากแทน')
        elif date in prizes:
            return None
        draws[date], prizes[date] = draw, more
        return f'แก้หรือเติมงวด {date}'
    for d in u.close_dates(date, draws):   # งวดเดียวกันแต่แหล่งอื่นลงวันที่ผิด
        if draws[d][1] != draw[1]:
            print(f'::error::กองสลากมีงวด {date} แต่แอปมีงวด {d} ที่ใกล้กันและเลขต่างกัน ต้องตรวจเอง')
            return None
        del draws[d]
        prizes.pop(d, None)
    if draws and date < max(draws):
        return None
    draws[date], prizes[date] = draw, more
    return f'เพิ่มงวด {date} จากเว็บกองสลาก'


def run(draws, prizes, wait=False, get=fetch, now=lambda: dt.datetime.now(BKK), sleep=time.sleep, schedule=()):
    began, prev = now(), None
    target = expected(max(draws), schedule)
    print(f'งวดล่าสุดในแอป {max(draws)} งวดถัดไป {target}')
    while True:
        t = now()
        try:
            got = parse(get())
        except Exception as e:
            print(f'{t:%H:%M} เปิดเว็บกองสลากไม่ได้ ({e})')
            got = None
        if got and got[0][0] > t.date().isoformat():
            got = None
        if got and (got[0][0] not in draws or got[0][0] not in prizes):
            # ผลของวันนี้อาจยังแก้ไขระหว่างถ่ายทอดสด จึงต้องอ่านได้เหมือนกัน 2 ครั้ง
            if got == prev or got[0][0] < t.date().isoformat():
                return merge(draws, prizes, *got)
            print(f'{t:%H:%M} ผลงวด {got[0][0]} ครบแล้ว อ่านซ้ำอีกครั้งเพื่อยืนยัน')
            prev = got
            sleep(90)
            continue
        if got and got[0][0] in draws and got[0][0] in prizes:
            changed = merge(draws, prizes, *got)
            if changed:
                return changed
        if prev and not got:   # อ่านซ้ำไม่สำเร็จ ลองอีกหน่อยแม้ไม่ได้สั่งให้รอ
            if t - began > MAX_WAIT:
                return None
            sleep(90)
            continue
        if not (wait and t.date().isoformat() == target and OPEN <= t.time() < CLOSE and t - began < MAX_WAIT):
            return None
        live = t.replace(hour=LIVE.hour, minute=LIVE.minute, second=0)
        pause = max(180, min((live - t).total_seconds(), 3600))
        print(f'{t:%H:%M} วันนี้หวยออก ผลยังไม่ครบ เช็กอีกครั้งใน {pause / 60:.0f} นาที')
        sleep(pause)


def main():
    p1, p2 = (os.path.join(ROOT, 'data', x) for x in ('draws.csv', 'prizes.csv'))
    draws, prizes = u.read_csv(p1), u.read_csv(p2)
    done = run(draws, prizes, wait='--wait' in sys.argv, schedule=app_schedule())
    if done:
        u.write_csv(p1, u.HEADER, draws)
        u.write_csv(p2, u.PRIZE_HEADER, prizes)
    print(done or 'ไม่มีผลใหม่จากเว็บกองสลาก')


if __name__ == '__main__':
    main()
