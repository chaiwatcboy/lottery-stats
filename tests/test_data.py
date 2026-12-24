"""ตรวจข้อมูลผลรางวัลและสคริปต์ (ใช้แค่ Python มาตรฐาน): python3 -m unittest tests.test_data"""
import csv, datetime, json, os, re, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import fetch_glo as g
import notify as n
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

    def test_corrections_applied(self):
        ps = {r[0]: r for r in rows('prizes.csv')}
        for date, tier, old, new, action, _ in rows('corrections.csv')[1:]:
            want, avoid = (new, old) if action == 'แก้ตามกองสลาก' else (old, new)
            have = ps[date][int(tier)].split()
            self.assertTrue(set(want.split()) <= set(have), (date, tier)); self.assertFalse(set(avoid.split()) & set(have), (date, tier))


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
        naps = []   # สำนักข่าวลงผลช้า: รอแล้วค่อยผ่าน
        self.assertTrue(v.verify(d[0], d, p, lambda url: page if len(naps) > 2 else wrong, 9, naps.append))
        self.assertEqual(len(naps), 3)

    def test_build_is_current(self):
        path = os.path.join(ROOT, 'index.html')
        def page():
            with open(path, encoding='utf-8') as f:
                return f.read()
        before = page()
        import build  # noqa: F401  สร้าง index.html ใหม่
        self.assertEqual(before, page(), 'index.html ไม่ตรงกับ src/ ให้รัน python3 tools/build.py')


class Notify(unittest.TestCase):
    def test_signature_and_request(self):
        try: from cryptography.hazmat.primitives.asymmetric import ec, utils
        except ImportError: self.skipTest('ไม่มี cryptography')
        from cryptography.hazmat.primitives import hashes, serialization as ser
        key = ec.generate_private_key(ec.SECP256R1())
        pub = key.public_key().public_bytes(ser.Encoding.X962, ser.PublicFormat.UncompressedPoint)
        d = n.b64(key.private_numbers().private_value.to_bytes(32, 'big'))
        code = n.b64(json.dumps({'e': 'https://push.example/abc', 'k': n.b64(pub), 'd': d}).encode())
        seen = []
        class Ok:
            status = 201
            def __enter__(self): return self
            def __exit__(self, *a): pass
        self.assertEqual(n.send(code, 'https://github.com/a/b', lambda r, timeout: seen.append(r) or Ok()), 201)
        t, k = seen[0].get_header('Authorization')[len('vapid t='):].split(', k=')
        self.assertEqual(k, n.b64(pub)); head, body, sig = t.split('.')
        self.assertEqual(json.loads(n.unb64(body))['aud'], 'https://push.example')
        raw = n.unb64(sig); der = utils.encode_dss_signature(int.from_bytes(raw[:32], 'big'), int.from_bytes(raw[32:], 'big'))
        key.public_key().verify(der, f'{head}.{body}'.encode(), ec.ECDSA(hashes.SHA256()))

    def test_bad_device_does_not_stop_others(self):
        def sender(code, subject):
            if code == 'bad': raise ValueError('ลับ')
        self.assertEqual(n.push_all([('A', 'bad'), ('B', 'good')], 's', sender), 1)

    def test_issue_is_reused(self):
        calls = []
        def run(*a): calls.append(a); return json.dumps(found) if len(a) == 2 else ''
        found = []; n.comment('o/r', 'x', run); self.assertEqual(calls[-1][1], 'repos/o/r/issues')
        found = [{'number': 7, 'title': n.TITLE}]; n.comment('o/r', 'x', run); self.assertEqual(calls[-1][1], 'repos/o/r/issues/7/comments')


class Glo(unittest.TestCase):
    """เวลาจำลอง: วันหวยออก 2 ม.ค. 2570 ผลทยอยขึ้นตั้งแต่ 15:00 ครบ 15:40"""
    def answer(self, date, first='123456', fifth=100):
        many = lambda n, k: {'number': [{'round': i + 1, 'value': f'{k}{i:05d}'} for i in range(n)]}
        one = lambda *v: {'number': [{'round': i + 1, 'value': x} for i, x in enumerate(v)]}
        near = [f'{(int(first) + k) % 10**6:06d}' for k in (-1, 1)]
        return {'response': {'date': date, 'data': {
            'first': one(first), 'near1': one(*near), 'last2': one('55'), 'last3f': one('111', '222'), 'last3b': one('333', '444'),
            'second': many(5, 2), 'third': many(10, 3), 'fourth': many(50, 4), 'fifth': many(fifth, 5)}}}

    def play(self, start, wait=True, ready='15:40', broken=()):
        draws = {r[0]: r for r in rows('draws.csv')[1:] if r[0] <= '2026-12-17'}
        prizes = {r[0]: r for r in rows('prizes.csv')[1:] if r[0] <= '2026-12-17'}
        clock = [datetime.datetime.fromisoformat(f'2027-01-02T{start}:00+07:00')]
        calls = []
        def get():
            hm = f'{clock[0]:%H:%M}'; calls.append(hm)
            if hm in broken: raise OSError('ล่ม')
            if hm < '15:00': return self.answer('2026-12-17')
            return self.answer('2027-01-02', fifth=100 if hm >= ready else 40)
        def sleep(s): clock[0] += datetime.timedelta(seconds=s)
        out = g.run(draws, prizes, wait, get, lambda: clock[0], sleep, ['2027-01-02'])
        return out, draws, prizes, clock[0], calls

    def fix(self, answer_first='605203'):
        # ให้คำตอบของงวดเก่าตรงกับข้อมูลจริง จะได้ไม่ถูกมองว่าแอปผิด
        real, keep = {r[0]: r for r in rows('draws.csv')[1:]}['2026-12-17'], self.answer
        def answer(date, **k):
            a = keep(date, first=real[1] if date == '2026-12-17' else '123456', **k)
            if date == '2026-12-17':
                for key, v in (('last3f', real[2:4]), ('last3b', real[4:6]), ('last2', real[6:7])):
                    a['response']['data'][key] = {'number': [{'round': i + 1, 'value': x} for i, x in enumerate(v)]}
            return a
        self.answer = answer

    def setUp(self): self.fix()

    def test_waits_until_complete(self):
        out, draws, prizes, end, calls = self.play('13:30')
        self.assertIn('เพิ่มงวด 2027-01-02', out); self.assertEqual(draws['2027-01-02'][1], '123456')
        self.assertTrue(u.valid_prizes(prizes['2027-01-02']))
        self.assertLess(f'{end:%H:%M}', '15:50'); self.assertLess(len(calls), 25)

    def test_late_start_gets_it_at_once(self):
        out, *_, end, calls = self.play('19:40'); self.assertIn('เพิ่ม', out); self.assertEqual(len(calls), 2)

    def test_survives_errors_and_gives_up(self):
        self.assertIn('เพิ่ม', self.play('15:38', broken=('15:41', '15:42', '15:43'))[0])
        out, draws, _, end, _ = self.play('13:30', ready='23:59')
        self.assertIsNone(out); self.assertNotIn('2027-01-02', draws); self.assertLess(f'{end:%H:%M}', '18:40')

    def test_does_not_wait_when_not_needed(self):
        for start, wait in (('08:00', True), ('14:00', False), ('22:00', True)):
            out, *_, calls = self.play(start, wait, ready='23:59'); self.assertIsNone(out); self.assertEqual(len(calls), 1, start)

    def test_rejects_bad_answers(self):
        self.assertIsNone(g.parse({'response': None})); self.assertIsNone(g.parse({}))
        self.assertIsNone(g.parse(self.answer('2027-01-02', fifth=99)))
        a = self.answer('2027-01-02'); a['response']['data']['near1']['number'][0]['value'] = '000000'
        self.assertIsNone(g.parse(a))

    def test_wrong_date_from_backup(self):
        draw, more = g.parse(self.answer('2027-01-17'))
        draws = {'2027-01-16': ['2027-01-16', *draw[1:]]}
        self.assertIn('เพิ่ม', g.merge(draws, {}, draw, more)); self.assertEqual(list(draws), ['2027-01-17'])
        draws = {'2027-01-16': ['2027-01-16', '999999', *draw[2:]]}
        self.assertIsNone(g.merge(draws, {}, draw, more)); self.assertEqual(list(draws), ['2027-01-16'])
        self.assertEqual(u.close_dates('2026-01-16', {'2026-01-17': 1, '2026-01-02': 1}), ['2026-01-17'])

    def test_next_date(self):
        for last, want in (('2026-12-17', '2027-01-02'), ('2027-01-02', '2027-01-17'), ('2023-07-31', '2023-08-16'), ('2019-07-15', '2019-08-01'), ('2024-04-16', '2024-05-02')):
            self.assertEqual(g.expected(last), want)
        self.assertEqual(g.expected('2026-12-01', ['2026-12-15']), '2026-12-15')
        for x in g.app_schedule(): datetime.date.fromisoformat(x)


if __name__ == '__main__':
    unittest.main()
