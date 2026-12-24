#!/usr/bin/env python3
"""อัปเดต data/draws.csv และ data/prizes.csv (รางวัลที่ 2–5) จากคลังข้อมูล thai-lotto-archive

ใช้: python3 tools/update_data.py <โฟลเดอร์ thai-lotto-archive> [data/draws.csv]

- เก็บงวดที่มีอยู่แล้วไว้ทั้งหมด (รวมที่แก้หรือเพิ่มเอง) และเพิ่มเฉพาะงวดที่ยังไม่มี
- แก้วันที่ที่คลังข้อมูลลงผิด ตาม CORRECTIONS
- ตรวจรูปแบบทุกงวดก่อนเขียน รางวัลที่ 2–5 ต้องครบ 5/10/50/100 เลข ไม่ครบจะไม่บันทึก
  (แอปจะบอกผู้ใช้ว่ายังไม่มีข้อมูล แทนที่จะบอกว่าไม่ถูกรางวัล) และลองใหม่ในรอบถัดไป
"""
import csv, datetime, os, re, sys

# วันที่ในคลังข้อมูลที่ผิด -> (วันที่จริง, รางวัลที่ 1 ที่ต้องตรงกัน)
CORRECTIONS = {
    '2026-01-16': ('2026-01-17', '878972'),
}
HEADER = ['date', 'first', 'f3_1', 'f3_2', 'b3_1', 'b3_2', 'b2']
PRIZE_HEADER = ['date', 'first', 'p2', 'p3', 'p4', 'p5']
PRIZE_KEYS = [('SECOND', 5), ('THIRD', 10), ('FOURTH', 50), ('FIFTH', 100)]


def read_archive(folder):
    rows, prizes = {}, {}
    nums = os.path.join(folder, 'lottonumbers')
    for name in sorted(os.listdir(nums)):
        m = re.fullmatch(r'(\d{4}-\d{2}-\d{2})\.txt', name)
        if not m:
            continue
        date = m.group(1)
        kv = {}
        with open(os.path.join(nums, name), encoding='utf-8') as f:
            for line in f.read().split('\n')[1:]:
                p = line.split()
                if p:
                    kv[p[0]] = p[1:]
        if 'FIRST' not in kv or 'TWO' not in kv:
            print(f'ข้าม {name}: ข้อมูลไม่ครบ', file=sys.stderr)
            continue
        f3 = kv.get('THREE_FIRST', [])
        b3 = kv.get('THREE_LAST', [])
        if 'THREE' in kv:  # ก่อน ก.ย. 2558: เลขท้าย 3 ตัว 4 ชุด
            old = kv['THREE']
            b3 = [' '.join(old[:2]), ' '.join(old[2:])]
        f3 = (f3 + ['', ''])[:2]
        b3 = (b3 + ['', ''])[:2]
        first = kv['FIRST'][0]
        if date in CORRECTIONS and CORRECTIONS[date][1] == first:
            date = CORRECTIONS[date][0]
        rows[date] = [date, first, *f3, *b3, kv['TWO'][0]]
        prizes[date] = [date, first, *(' '.join(kv.get(k, [])) for k, _ in PRIZE_KEYS)]
    return rows, prizes


def valid(r):
    three = all(re.fullmatch(r'(\d{3}( \d{3})*)?', x) for x in r[2:6])
    return (re.fullmatch(r'\d{4}-\d{2}-\d{2}', r[0]) and re.fullmatch(r'\d{6}', r[1])
            and three and re.fullmatch(r'\d{2}', r[6]))


def valid_prizes(r):
    return all(len(c.split()) == n and all(re.fullmatch(r'\d{6}', x) for x in c.split())
               for c, (_, n) in zip(r[2:], PRIZE_KEYS))


def close_dates(date, draws):
    """งวดอื่นที่ห่างไม่เกิน 5 วัน คืองวดเดียวกันที่ลงวันที่ต่างกัน (งวดจริงห่างกันอย่างน้อย 11 วัน)"""
    day = datetime.date.fromisoformat
    return [d for d in draws if d != date and abs((day(d) - day(date)).days) <= 5]


def read_csv(path):
    if not os.path.exists(path):
        return {}
    with open(path, encoding='utf-8') as f:
        return {r[0]: r for r in list(csv.reader(f))[1:] if r}


def write_csv(path, header, rows):
    with open(path, 'w', encoding='utf-8', newline='') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(header)
        for d in sorted(rows):
            w.writerow(rows[d])


def main():
    archive = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else 'data/draws.csv'
    out_prizes = os.path.join(os.path.dirname(out), 'prizes.csv')
    current, prizes = read_csv(out), read_csv(out_prizes)
    rows, new_prizes = read_archive(archive)
    added, added_p = [], []
    for date, r in rows.items():
        if date in current:
            continue
        if not valid(r):
            print(f'ข้าม {date}: รูปแบบไม่ถูกต้อง {r}', file=sys.stderr)
            continue
        if close_dates(date, current):
            print(f'ข้าม {date}: มีงวด {close_dates(date, current)[0]} อยู่แล้ว คลังข้อมูลน่าจะลงวันที่ผิด', file=sys.stderr)
            continue
        current[date] = r
        added.append(date)
    for date, r in new_prizes.items():
        if date in prizes or date not in current or current[date][1] != r[1]:
            continue
        # เลขซ้ำในรางวัลเดียวกัน มักเป็นการพิมพ์ผิดของคลังข้อมูล
        if not valid_prizes(r) or any(len(set(c.split())) != len(c.split()) for c in r[2:]):
            print(f'รางวัลที่ 2–5 งวด {date} ไม่ครบ จะลองใหม่รอบหน้า', file=sys.stderr)
            continue
        prizes[date] = r
        added_p.append(date)
    write_csv(out, HEADER, current)
    write_csv(out_prizes, PRIZE_HEADER, prizes)
    print(f'เพิ่ม {len(added)} งวด: {", ".join(added) or "-"} (รวม {len(current)} งวด)')
    print(f'รางวัลที่ 2–5: เพิ่ม {len(added_p)} งวด (รวม {len(prizes)} งวด)')


if __name__ == '__main__':
    main()
