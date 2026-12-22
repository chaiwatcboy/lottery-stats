"""ตรวจข้อมูลผลรางวัลและสคริปต์ (ใช้แค่ Python มาตรฐาน): python3 -m unittest tests.test_data"""
import csv, datetime, os, re, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import update_data as u
import verify_source as v


def rows(name):
    with open(os.path.join(ROOT, 'data', name), encoding='utf-8') as f:
        return list(csv.reader(f))


class Draws(unittest.TestCase):
    def setUp(self):
        self.head, *self.rows = rows('draws.csv')

    def test_format(self):
        self.assertEqual(self.head, u.HEADER)
        self.assertGreaterEqual(len(self.rows), 477)
        for r in self.rows:
            self.assertTrue(u.valid(r), r)
            datetime.date.fromisoformat(r[0])

    def test_dates(self):
        d = [r[0] for r in self.rows]
        self.assertEqual(d, sorted(set(d)), 'วันที่ต้องเรียงและไม่ซ้ำ')
        tomorrow = datetime.date.today() + datetime.timedelta(days=1)
        self.assertLessEqual(d[-1], tomorrow.isoformat(), 'มีงวดในอนาคต')
        days = [datetime.date.fromisoformat(x) for x in d]
        for a, b in zip(days, days[1:]):
            if a != datetime.date(2020, 3, 16):  # งดออกรางวัลช่วงโควิด
                self.assertTrue(11 <= (b - a).days <= 20, f'{a} → {b} ห่างผิดปกติ')

    def test_prize_count(self):
        for r in self.rows:
            n3 = len(' '.join(r[2:4]).split()), len(' '.join(r[4:6]).split())
            self.assertEqual(n3, (0, 4) if r[0] < '2015-09-01' else (2, 2), r)


class Prizes(unittest.TestCase):
    def test_complete(self):
        head, *ps = rows('prizes.csv')
        self.assertEqual(head, u.PRIZE_HEADER)
        firsts = {r[0]: r[1] for r in rows('draws.csv')[1:]}
        for r in ps:
            self.assertEqual(firsts.get(r[0]), r[1], f'{r[0]} รางวัลที่ 1 ไม่ตรงกับ draws.csv')
            self.assertTrue(u.valid_prizes(r), r[0])
        missing = set(firsts) - {r[0] for r in ps}
        self.assertLessEqual(len(missing), 2, f'ขาดรางวัลที่ 2–5: {sorted(missing)}')


class Tools(unittest.TestCase):
    def archive(self, folder, date, fifth=100):
        nums = os.path.join(folder, 'lottonumbers')
        os.makedirs(nums, exist_ok=True)
        many = lambda n, k: ' '.join(f'{k}{i:05d}' for i in range(n))
        with open(os.path.join(nums, date + '.txt'), 'w') as f:
            f.write(f'http://x\nFIRST 123456\nTHREE_FIRST 111 222\nTHREE_LAST 333 444\nTWO 55\n'
                    f'SECOND {many(5,2)}\nTHIRD {many(10,3)}\nFOURTH {many(50,4)}\nFIFTH {many(fifth,5)}\n')

    def test_incomplete_prizes_are_retried(self):
        with tempfile.TemporaryDirectory() as t:
            out = os.path.join(t, 'draws.csv')
            argv, sys.argv = sys.argv, ['x', t, out]
            try:
                self.archive(t, '2030-01-16', fifth=7)
                u.main()
                self.assertIn('2030-01-16', u.read_csv(out))
                self.assertEqual(u.read_csv(os.path.join(t, 'prizes.csv')), {})
                self.archive(t, '2030-01-16')
                u.main()
                self.assertIn('2030-01-16', u.read_csv(os.path.join(t, 'prizes.csv')))
            finally:
                sys.argv = argv

    def test_verify(self):
        d = rows('draws.csv')[-1]
        p = {r[0]: r for r in rows('prizes.csv')}[d[0]]
        page = '<td>' + '</td><td>'.join([d[1]] + ' '.join(d[2:] + p[2:]).split()) + '</td>'
        wrong = page.replace(d[1], '000000')
        def down(url): raise OSError('ปิดปรับปรุง')
        self.assertTrue(v.verify(d[0], d, p, lambda url: page))
        self.assertFalse(v.verify(d[0], d, p, lambda url: wrong))
        self.assertTrue(v.verify(d[0], d, p, lambda url: page if 'thaiger' in url else wrong))
        self.assertTrue(v.verify(d[0], d, p, down))
        self.assertTrue(v.verify(d[0], d, p, lambda url: '<p>รอผล</p>'))

    def test_build_is_current(self):
        path = os.path.join(ROOT, 'index.html')
        def page():
            with open(path, encoding='utf-8') as f:
                return f.read()
        before = page()
        import build  # noqa: F401  สร้าง index.html ใหม่
        self.assertEqual(before, page(), 'index.html ไม่ตรงกับ src/ ให้รัน python3 tools/build.py')


if __name__ == '__main__':
    unittest.main()
