"""เปิดแอปจริงในเบราว์เซอร์: python3 -m unittest tests.test_app
ต้องมี: pip install playwright && playwright install chromium"""
import functools, http.server, os, threading, unittest
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
read = lambda p: open(os.path.join(ROOT, p), encoding='utf-8').read()
DRAWS, PRIZES = read('data/draws.csv'), read('data/prizes.csv')
TABS = ['home', 'check', 'explore', 'formula', 'sim', 'game', 'rng', 'data']
ADD = """([date, first, b2]) => { const s = { nDate:date, nFirst:first, nF3a:'111', nF3b:'222', nB3a:'333', nB3b:'444', nB2:b2 };
  for (const k in s) $(k).value = s[k]; addDraw(); }"""
MINE = """([num, date, qty]) => { $('mNum').value = num; $('mQty').value = qty; fillMineDraws(); $('mDraw').value = date; addMine(); }"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


class App(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.url = f'http://localhost:{cls.srv.server_port}/'
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close(); cls.pw.stop(); cls.srv.shutdown(); cls.srv.server_close()

    def setUp(self):
        self.ctx = self.browser.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', accept_downloads=True)
        self.g = self.ctx.new_page(); self.errs = []
        self.g.on('pageerror', lambda e: self.errs.append(str(e)))
        self.g.on('dialog', lambda d: d.accept())
        self.g.clock.set_fixed_time('2026-12-22T03:00:00Z')
        # ไม่พึ่งเว็บภายนอก (ฟอนต์/กราฟ) ผลทดสอบจะได้ไม่แกว่ง ใส่ CHART_JS=<ไฟล์> เพื่อทดสอบกราฟ
        chart = os.environ.get('CHART_JS')
        def outside(r):
            if chart and 'chart' in r.request.url: r.fulfill(path=chart, content_type='text/javascript')
            else: r.abort()
        self.g.route(lambda u: 'localhost' not in u, outside)
        self.serve(DRAWS_TODAY, PRIZES)
        self.open()

    def tearDown(self):
        self.ctx.close()
        self.assertEqual(self.errs, [])

    def serve(self, draws, prizes):
        self.g.route(self.url, lambda r: r.fulfill(body=PAGE, content_type='text/html; charset=utf-8'))
        self.g.route('**/data/draws.csv', lambda r: r.fulfill(body=draws))
        self.g.route('**/data/prizes.csv', lambda r: r.fulfill(body=prizes) if prizes else r.abort())

    def open(self):
        self.g.goto(self.url); self.g.wait_for_load_state('networkidle')

    def ev(self, js, arg=None): return self.g.evaluate(js, arg)

    def check(self, num, date):
        self.ev("showTab('check')")
        self.ev("([n, d]) => { $('tk').value = n; $('ckDraw').value = draws.findIndex(x => x.date === d); return checkTicket(); }", [num, date])
        return self.g.inner_text('#ckRes')

    def test_all_tabs(self):
        for t in TABS:
            self.ev(f"showTab('{t}')")
            self.assertLessEqual(self.ev('document.documentElement.scrollWidth - innerWidth'), 0, f'{t} ล้นจอ')
        self.ev('runSim()'); self.ev('genTicket()')

    def test_every_prize_tier(self):
        p = PRIZE_OF['2026-12-17']
        for col, name, amount in [(2, 'รางวัลที่ 2', '200,000'), (3, 'รางวัลที่ 3', '80,000'), (4, 'รางวัลที่ 4', '40,000'), (5, 'รางวัลที่ 5', '20,000')]:
            for num in p[col].split():
                out = self.ev("([n]) => prizesFor(n, draws.find(d => d.date === '2026-12-17')).map(x => x.join(' ')).join()", [num])
                self.assertIn(f"{name} {amount.replace(',', '')}", out)
            self.assertIn(f'{name} ฿{amount}', self.check(num, '2026-12-17'))
        self.assertIn('฿6,000,000', self.check('605203', '2026-12-17'))
        self.assertIn('ข้างเคียง', self.check('605204', '2026-12-17'))
        self.assertIn('ตรวจครบทุกรางวัลแล้ว', self.check('123499', '2026-12-17'))

    def test_old_draw_loads_prizes(self):
        self.assertIn('รางวัลที่ 5', self.check(PRIZE_OF['2010-06-16'][5].split()[0], '2010-06-16'))
        self.assertIn('รวมทุกรางวัลแล้ว', self.g.inner_text('#ckHist'))

    def test_never_says_lost_without_full_data(self):
        self.serve(DRAWS_TODAY, None); self.open()
        out = self.check('123499', '2010-06-16')
        self.assertIn('อย่าเพิ่งทิ้งสลาก', out); self.assertNotIn('ตรวจครบ', out)
        self.serve(DRAWS_TODAY, '<!doctype html><p>404</p>'); self.open()
        self.assertIn('อย่าเพิ่งทิ้งสลาก', self.check('123499', '2010-06-16'))

    def test_sample_data_not_mixed_with_real(self):
        self.ev('genSample()')
        self.assertIsNone(self.ev('moreOf(draws.at(-1))')); self.assertFalse(self.ev('isOfficial(draws.at(-1))'))

    def test_my_tickets(self):
        fifth = PRIZE_OF['2026-12-17'][5].split()[0]
        self.ev("showTab('check')")
        self.ev(MINE, [fifth, '2026-12-17', 2]); self.ev(MINE, ['123499', '2026-12-17', 1]); self.ev(MINE, ['777755', '2027-01-02', 3])
        t = self.g.inner_text('#mineCard')
        for want in ['฿240', '฿40,000', '฿39,760', '3 ใบ', 'รอผล', 'รางวัลที่ 5', 'ไม่ถูกรางวัล']: self.assertIn(want, t)
        # ผลออกจริงเลื่อน 1 วันจากที่บันทึก และแอปโหลดผลใหม่เอง
        new = PRIZE_OF['2026-12-17'][:]; new[0], new[1] = '2027-01-03', '888888'
        self.serve(DRAWS_TODAY.strip() + '\n2027-01-03,888888,111,222,333,444,55\n', PRIZES_TODAY + ','.join(new) + '\n')
        self.open()
        h = self.g.inner_text('#homeMine'); self.assertIn('฿6,000', h); self.assertNotIn('รอผล', h)
        self.ev("showTab('check')"); self.ev('delMine(0)'); self.assertEqual(self.ev('mine.length'), 2)

    def test_share_image(self):
        self.assertTrue(self.ev('isOfficial(draws.at(-1))'))
        self.ev('() => { navigator.canShare = undefined; }')
        with self.g.expect_download() as d: self.g.click('#shareBtn')
        self.assertEqual(d.value.suggested_filename, 'lottery-2026-12-17.png')
        self.assertGreater(os.path.getsize(d.value.path()), 20000)
        self.ev("showTab('data')"); self.ev(ADD, ['2027-01-02', '123456', '55'])
        self.assertFalse(self.ev('isOfficial(draws.at(-1))'))

    def test_auto_update_after_manual_edit(self):
        self.ev(ADD, ['2027-01-02', '123456', '55'])
        self.assertEqual(self.ev("draws[+$('ckDraw').value].date"), '2027-01-02')
        self.serve(DRAWS_TODAY.strip() + '\n2027-01-02,999999,111,222,333,444,55\n2027-01-17,654321,111,222,333,444,66\n', PRIZES_TODAY)
        self.open()
        self.assertEqual(self.ev('draws.slice(-2).map(d => d.first)'), ['999999', '654321'])

    def test_next_draw(self):
        self.assertEqual(self.ev('nextDrawInfo().date'), '2027-01-02')
        for last, nxt in [('2023-07-31', '2023-08-16'), ('2019-07-15', '2019-08-01'), ('2020-12-30', '2021-01-16'), ('2024-05-02', '2024-05-16')]:
            self.assertEqual(self.ev('d => nextNominal(d)', last), nxt)


# ตรึงข้อมูลไว้ที่งวด 17 ธ.ค. 2569 ให้ทดสอบได้ผลเดิมแม้ข้อมูลจริงเดินหน้าไปแล้ว
upto = lambda txt: '\n'.join([l for i, l in enumerate(txt.strip().split('\n')) if i == 0 or l[:10] <= '2026-12-17']) + '\n'
DRAWS_TODAY, PRIZES_TODAY = upto(DRAWS), upto(PRIZES)
recent = lambda txt: '\n'.join([txt.split('\n')[0], *txt.strip().split('\n')[1:][-6:]])
PAGE = read('index.html').replace(DRAWS.strip(), DRAWS_TODAY.strip()).replace(recent(PRIZES), recent(PRIZES_TODAY))
PRIZE_OF = {l[:10]: l.split(',') for l in PRIZES.strip().split('\n')[1:]}

if __name__ == '__main__':
    unittest.main()
