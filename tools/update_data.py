#!/usr/bin/env python3
"""อัปเดต data/draws.csv จากคลังข้อมูล thai-lotto-archive

ใช้: python3 tools/update_data.py <โฟลเดอร์ thai-lotto-archive> [data/draws.csv]

- เก็บงวดที่มีอยู่แล้วไว้ทั้งหมด (รวมที่แก้หรือเพิ่มเอง) และเพิ่มเฉพาะงวดที่ยังไม่มี
- แก้วันที่ที่คลังข้อมูลลงผิด ตาม CORRECTIONS
- ตรวจรูปแบบทุกงวดก่อนเขียน
"""
import csv, os, re, sys

# วันที่ในคลังข้อมูลที่ผิด -> (วันที่จริง, รางวัลที่ 1 ที่ต้องตรงกัน)
CORRECTIONS = {
    '2026-01-16': ('2026-01-17', '878972'),
}
HEADER = ['date', 'first', 'f3_1', 'f3_2', 'b3_1', 'b3_2', 'b2']


def read_archive(folder):
    rows = {}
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
    return rows


def valid(r):
    three = all(re.fullmatch(r'(\d{3}( \d{3})*)?', x) for x in r[2:6])
    return (re.fullmatch(r'\d{4}-\d{2}-\d{2}', r[0]) and re.fullmatch(r'\d{6}', r[1])
            and three and re.fullmatch(r'\d{2}', r[6]))


def main():
    archive = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else 'data/draws.csv'
    current = {}
    if os.path.exists(out):
        with open(out, encoding='utf-8') as f:
            for r in list(csv.reader(f))[1:]:
                if r:
                    current[r[0]] = r
    added = []
    for date, r in read_archive(archive).items():
        if date in current:
            continue
        if not valid(r):
            print(f'ข้าม {date}: รูปแบบไม่ถูกต้อง {r}', file=sys.stderr)
            continue
        current[date] = r
        added.append(date)
    with open(out, 'w', encoding='utf-8', newline='') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(HEADER)
        for d in sorted(current):
            w.writerow(current[d])
    print(f'เพิ่ม {len(added)} งวด: {", ".join(added) or "-"} (รวม {len(current)} งวด)')


if __name__ == '__main__':
    main()
