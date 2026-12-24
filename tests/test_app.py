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
        self.g.click('#ckHistBox > summary')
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

    # ---------- ความลื่นของ UI ----------
    def test_checks_itself_at_six_digits(self):
        self.assertFalse(self.g.is_visible('#homeMineCard'))
        self.g.locator('#qtk').press_sequentially('60520')
        self.assertEqual(self.g.inner_text('#qres'), '')
        self.g.locator('#qtk').press_sequentially('3')
        self.g.wait_for_selector('#qres .win')
        self.g.fill('#qtk', '123 499')   # วางเลขที่มีเว้นวรรค
        self.g.wait_for_selector('#qres .lose')
        self.g.fill('#qtk', '')
        self.g.click('#qRecent .chip:has-text("605203")')   # เลขที่เคยตรวจ แตะเดียว
        self.g.wait_for_selector('#qres .win')
        self.g.click('#qres button:has-text("เก็บลงสลากของฉัน")')
        self.assertIn('ถูกรางวัล', self.g.inner_text('#homeMine'))
        self.g.click('#toast button')
        self.assertEqual(self.ev('mine.length'), 0); self.assertFalse(self.g.is_visible('#homeMineCard'))

    def test_defaults_and_undo_delete(self):
        self.ev("showTab('check')")
        self.assertIn('2 ม.ค. 2570', self.g.inner_text('#mSum'))
        self.g.fill('#mNum', '777755'); self.g.click('#mineCard >> text=เก็บเลขนี้')
        self.ev("() => { mine[0].price = 100; saveMine(); }"); self.g.reload(); self.g.wait_for_load_state('networkidle')
        self.assertIn('ใบละ 100', self.g.inner_text('#mSum'))   # จำราคาที่จ่ายล่าสุด
        self.g.click('.tk .del'); self.assertEqual(self.ev('mine.length'), 0)
        self.g.click('#toast button'); self.assertEqual(self.ev('mine[0].num'), '777755')
        self.ev("""() => { const el = document.querySelector('.tk'), f = (t, x) => { const p = new Touch({ identifier:1, target:el, clientX:x, clientY:300 });
          el.dispatchEvent(new TouchEvent(t, { bubbles:true, touches: t === 'touchend' ? [] : [p], changedTouches:[p] })); }; f('touchstart', 300); f('touchend', 150); }""")
        self.assertEqual(self.ev('mine.length'), 0)

    def test_quick_questions(self):
        n = self.g.locator('#ask .chip').count(); self.assertGreaterEqual(n, 6)
        for i in range(n):
            self.g.locator('#ask .chip').nth(i).click()
            self.assertGreater(len(self.g.inner_text('#ask .answer')), 20)
            for bad in ('undefined', 'NaN', 'null'): self.assertNotIn(bad, self.g.inner_text('#ask'))
            self.g.click('#ask >> text=ถามอย่างอื่น')
        self.g.click('#ask >> text=เลขท้ายของฉันเคยออกไหม'); self.g.fill('#askN', '79')
        self.assertIn('79 เคยออก 11 ครั้ง', self.g.inner_text('#askOut'))
        self.g.click('#ask >> text=ถามอย่างอื่น'); self.g.click('#ask .chip >> nth=0'); self.g.click('#ask >> text=ดูทุกเลข')
        self.assertTrue(self.g.is_visible('#heat'))

    def test_keyboard(self):
        k = self.g.keyboard
        k.press('3'); self.assertEqual(self.ev('currentTab'), 'explore')
        a = self.ev('sel'); k.press('ArrowLeft'); self.assertEqual(self.ev('sel'), a - 1); k.press('ArrowRight'); self.assertEqual(self.ev('sel'), a)
        k.press('/'); self.assertEqual(self.ev('document.activeElement.id'), 'tk')
        k.type('123499'); self.assertEqual(self.ev('currentTab'), 'check')
        self.ev('document.activeElement.blur()')
        k.press('6'); k.press('ArrowLeft'); self.assertEqual(self.ev('total'), 1)
        k.press('Enter'); self.assertFalse(self.ev('answered'))

    def test_ticket_back(self):
        self.ev("showTab('formula')"); self.ev('genTicket()'); first = self.ev('tickets[0].t'); self.ev('genTicket()')
        self.g.click('#ticketOut >> text=เลขก่อนหน้า'); self.assertEqual(self.ev('tickets.at(-1).t'), first)

    def test_draw_day_and_waiting(self):
        self.g.clock.set_fixed_time('2027-01-02T03:00:00Z'); self.open()
        self.assertIn('หวยออกวันนี้', self.g.inner_text('#nextSum')); self.assertTrue(self.g.is_visible('#nextDraw .count'))
        self.g.clock.set_fixed_time('2027-01-02T09:00:00Z'); self.open()
        self.assertIn('รอผลงวด', self.g.inner_text('#nextSum'))
        self.ev("showTab('data')"); self.assertEqual(self.g.input_value('#nDate'), '2027-01-02')
        # ผลประกาศแล้วแต่ยังไม่เข้าแอป: บอกชัดว่าผลที่เห็นเป็นงวดก่อน
        self.ev("showTab('home')"); self.assertIn('ยังไม่เข้าแอป', self.g.inner_text('#hero'))
        self.g.fill('#qtk', '605203'); self.g.wait_for_selector('#qres .win')
        self.assertIn('ผลงวด 2 ม.ค. 2570 ยังไม่เข้าแอป', self.g.inner_text('#qres'))
        self.ev('refreshData(true)'); self.g.wait_for_selector('#toast.show')
        self.assertIn('ยังไม่มีผลใหม่', self.g.inner_text('#toast'))
        # ผลเข้ามาระหว่างรอ: แจ้งและพาไปดูได้แตะเดียว
        self.serve(DRAWS_TODAY.strip() + '\n2027-01-02,111111,111,222,333,444,55\n', PRIZES_TODAY)
        self.ev('refreshData(true)'); self.g.wait_for_function("draws.at(-1).date === '2027-01-02'")
        self.assertIn('ผลงวด 2 ม.ค. 2570 เข้ามาแล้ว', self.g.inner_text('#toast'))
        self.assertNotIn('ยังไม่เข้าแอป', self.g.inner_text('#hero'))

    def test_undo_data_changes(self):
        self.ev("showTab('data')")
        for act in ('clearData()', 'genSample()', "loadCSV('date\\n2020-01-01,123456,111,222,333,444,55')"):
            self.ev(act); self.assertNotEqual(self.ev('draws.length'), 477, act)
            self.g.click('#toast button'); self.assertEqual(self.ev('draws.length'), 477, act)
            self.assertEqual(self.ev('draws.at(-1).date'), '2026-12-17')

    # ---------- สถานะ: โหลด / ว่าง / ผิดพลาด / ออฟไลน์ ----------
    def test_main_button_says_what_happens(self):
        b = lambda: self.g.inner_text('#qGo')
        self.assertEqual(b(), 'ตรวจงวด 17 ธ.ค. 2569')
        self.g.click('#qGo'); self.assertIn('6 หลัก', self.g.inner_text('#qres'))
        self.g.locator('#qtk').press_sequentially('605'); self.assertEqual(b(), 'ใส่อีก 3 หลัก')
        self.g.locator('#qtk').press_sequentially('203'); self.g.wait_for_selector('#qres .win'); self.assertEqual(b(), 'ตรวจใบต่อไป')
        self.g.click('#qGo'); self.assertEqual(self.g.input_value('#qtk'), ''); self.assertEqual(self.ev('document.activeElement.id'), 'qtk')
        self.g.fill('#qtk', '605203'); self.g.wait_for_selector('#qres .win')

    def test_load_error_can_retry(self):
        self.serve(DRAWS_TODAY, None); self.open()
        out = self.check(PRIZE_OF['2010-06-16'][5].split()[0], '2010-06-16')
        self.assertIn('โหลดรางวัลที่ 2–5 ไม่สำเร็จ', out); self.assertIn('อย่าเพิ่งทิ้งสลาก', out)
        self.serve(DRAWS_TODAY, PRIZES)
        self.g.click('#ckRes .err button'); self.g.wait_for_selector('#ckRes .win')
        self.assertEqual(self.g.locator('#ckRes .err').count(), 0)

    def test_loading_then_ignores_old_answer(self):
        hold = []
        self.g.route('**/data/prizes.csv', lambda r: hold.append(r))
        self.ev("showTab('check')")
        self.ev("() => { $('tk').value = '123499'; $('ckDraw').value = 50; checkTicket(); }")
        self.assertTrue(self.g.is_visible('#ckRes .load')); self.assertTrue(self.g.is_disabled('#ckGo'))
        self.g.fill('#tk', '12'); self.g.wait_for_timeout(50); hold[0].fulfill(body=PRIZES); self.g.wait_for_timeout(200)
        self.assertEqual(self.g.inner_text('#ckRes'), ''); self.assertEqual(self.g.inner_text('#ckGo'), 'ใส่อีก 4 หลัก')

    def test_empty_everywhere_has_way_out(self):
        for t in ('home', 'check', 'explore', 'formula', 'game', 'data'):
            self.ev(f"clearData(); showTab('{t}')")
            self.assertEqual(self.g.locator(f'#{t} button:visible:has-text("โหลดผลรางวัลจริง")').count(), 1, t)
            self.g.click(f'#{t} button:visible:has-text("โหลดผลรางวัลจริง")')
            self.assertEqual(self.ev('draws.length'), 477, t)
            self.assertFalse(self.g.is_visible(f'#{t} .emptybox') if t != 'data' else False, t)

    def test_search_not_found(self):
        self.ev("showTab('explore')"); self.g.fill('#q', '13')
        self.assertIn('ไม่พบเลข 13', self.g.inner_text('#pager')); self.g.click('#pager >> text=ล้างคำค้น')
        self.assertTrue(self.g.is_visible('#drawTable tr.row'))
        self.g.select_option('#yearSel', '2026'); self.g.fill('#q', '605204'); self.assertIn('ในปี 2569', self.g.inner_text('#pager'))

    def test_offline_notice(self):
        self.ctx.set_offline(True); self.g.wait_for_selector('#netbar:visible')
        self.assertIn('ยังตรวจได้ถึงงวด 17 ธ.ค. 2569', self.g.inner_text('#netbar'))
        self.ctx.set_offline(False); self.g.wait_for_selector('#netbar', state='hidden')

    # ---------- สแกนสลาก (โค้ดใน tests/codes สมมติขึ้น) ----------
    def photo(self, name): self.g.set_input_files('#scanFile', os.path.join(ROOT, 'tests/codes', name))

    def fake_camera(self, name):
        self.g.route('**/fake.png', lambda r: r.fulfill(path=os.path.join(ROOT, 'tests/codes', name)))
        self.ev('''async () => { const im = new Image(); im.src = 'fake.png'; await im.decode();
          const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d');
          window.camStops = 0; setInterval(() => { x.fillStyle = '#ddd'; x.fillRect(0,0,1280,720); x.drawImage(im, 640-im.width/2, 360-im.height/2); }, 40);
          navigator.mediaDevices.getUserMedia = async () => { const s = c.captureStream(20), t = s.getTracks()[0], stop = t.stop.bind(t); t.stop = () => { camStops++; stop(); }; return s; }; }''')

    def test_scan_camera_confirms_once(self):
        self.fake_camera('dm.png')
        self.g.click('#home >> text=สแกน'); self.g.wait_for_selector('.scannum')
        self.assertEqual(self.g.inner_text('.scannum'), '605203'); self.assertEqual(self.ev('camStops'), 1)
        self.g.click('#scan >> text=ตรงกัน'); self.g.wait_for_selector('#qres .win')
        self.g.click('#home >> text=สแกน'); self.g.wait_for_selector('#scan', state='hidden')   # ครั้งที่สองไม่ถามซ้ำ
        self.assertIn('ถูกรางวัล', self.g.inner_text('#qres')); self.assertEqual(self.ev('camStops'), 2)

    def test_scan_photo_formats(self):
        self.ev("showTab('check')")
        for name, num in (('itf.png', '605203'), ('c128.png', '605203'), ('qr.png', '123499')):
            self.ev("mem.set('scanTrust', [])"); self.ev("openScan('mNum')"); self.photo(name)
            self.g.wait_for_selector('.scannum'); self.assertEqual(self.g.inner_text('.scannum'), num, name)
            self.g.click('#scan >> text=ตรงกัน'); self.assertEqual(self.g.input_value('#mNum'), num); self.assertEqual(self.ev('mine.length'), 0)

    def test_scan_unknown_code_and_no_camera(self):
        self.ev("() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('', 'NotAllowedError'); }; openScan('qtk'); }")
        self.g.wait_for_selector('#scan .err'); self.assertIn('ยังไม่ได้อนุญาต', self.g.inner_text('#scanMsg'))
        self.photo('other.png'); self.g.wait_for_selector('#scanRaw')
        self.assertIn('ไม่พบเลขสลาก', self.g.inner_text('#scanMsg')); self.assertNotIn('123456', self.g.inner_text('#scanMsg'))
        self.g.click('#scan >> text=พิมพ์เอง'); self.assertFalse(self.ev("$('scan').open")); self.assertEqual(self.ev('document.activeElement.id'), 'qtk')

    def test_scan_text_rules(self):
        for text, want in (('69-24-07-605203-0000', '605203'), ('6924076052030000', '605203'), ('605203', '605203'),
                           ('605203 123456', None), ('12345678901234567', None), ('https://x.co/605203', None), ('', None)):
            self.assertEqual(self.ev('t => ticketFrom(t)', text), want, text)
        self.assertFalse(self.ev("gotCodes(['69-24-07-605203-0000','69-24-07-123499-0000'], true)"))
        self.assertIn('หลายใบ', self.ev("$('scanMsg').textContent"))

    # ---------- แจ้งเตือน ----------
    def test_push_checks_my_tickets(self):
        ctx = self.browser.new_context(permissions=['notifications']); g = ctx.new_page()
        try:
            g.goto(self.url); g.evaluate('navigator.serviceWorker.ready.then(() => 1)')
            cdp = ctx.new_cdp_session(g); regs = []
            cdp.on('ServiceWorker.workerRegistrationUpdated', lambda e: regs.extend(e['registrations'])); cdp.send('ServiceWorker.enable'); g.wait_for_timeout(300)
            # Chromium แบบไม่มีหน้าจอแสดงแจ้งเตือนไม่ได้ จึงดักข้อความแทน
            sw = ctx.service_workers[0]; sw.evaluate("() => { self.shown = []; Object.defineProperty(self.registration, 'showNotification', { value:async (t, o) => { shown.push(t + '|' + o.body); } }); }")
            last = DRAWS.strip().split('\n')[-1].split(','); fifth = PRIZE_OF[last[0]][5].split()[0]
            def push(tickets):
                g.evaluate('t => { mine = t; saveMine(); return new Promise(r => setTimeout(r, 200)); }', tickets)
                cdp.send('ServiceWorker.deliverPushMessage', {'origin': self.url.rstrip('/'), 'registrationId': regs[0]['registrationId'], 'data': ''})
                g.wait_for_timeout(700)
                return sw.evaluate('self.shown.splice(0).join()')
            tk = lambda num, qty, date=last[0]: {'date': date, 'num': num, 'qty': qty, 'price': 80}
            lose = next(f'{i:06d}' for i in range(10**6) if g.evaluate("n => !prizesFor(n, draws.at(-1)).length", f'{i:06d}'))
            self.assertIn(last[1], push([tk(lose, 1, '2020-01-02')]))
            self.assertIn('3 ใบของคุณไม่ถูกรางวัล', push([tk(lose, 3)]))
            out = push([tk(lose, 3), tk(fifth, 2)]); self.assertIn('฿40,000', out); self.assertIn(fifth, out)
        finally: ctx.close()

    def test_push_setup_states(self):
        self.ev("showTab('data')"); self.ev("$('pushBox').open = true"); self.g.wait_for_selector('#pushBody > *')
        self.assertGreater(len(self.g.inner_text('#pushBody')), 20)
        # จำลองเครื่องที่เปิดแล้ว
        self.ev("() => { window.canPush0 = 1; pushSub = async () => ({}); Object.defineProperty(Notification, 'permission', { value:'granted' }); mem.set('pushCode', 'abc'); return renderPush(); }")
        t = self.g.inner_text('#pushBody'); self.assertIn('PUSH_DEVICE', t); self.assertIn('คัดลอกรหัส', t)
        self.assertLessEqual(self.ev('document.documentElement.scrollWidth - innerWidth'), 0)

    def test_folded_charts_get_size(self):
        if not os.environ.get('CHART_JS'): self.skipTest('ไม่มี Chart.js')
        for tab in ('explore', 'formula', 'sim'):
            self.ev(f"showTab('{tab}')")
            self.ev(f"document.querySelectorAll('#{tab} details').forEach(d => d.open = true)"); self.g.wait_for_timeout(400)
            for h in self.ev(f"[...document.querySelectorAll('#{tab} canvas')].map(c => c.getBoundingClientRect().height)"): self.assertGreater(h, 80)
            self.assertLessEqual(self.ev('document.documentElement.scrollWidth - innerWidth'), 0, f'{tab} ล้นจอเมื่อเปิดทุกหัวข้อ')


# ตรึงข้อมูลไว้ที่งวด 17 ธ.ค. 2569 ให้ทดสอบได้ผลเดิมแม้ข้อมูลจริงเดินหน้าไปแล้ว
upto = lambda txt: '\n'.join([l for i, l in enumerate(txt.strip().split('\n')) if i == 0 or l[:10] <= '2026-12-17']) + '\n'
DRAWS_TODAY, PRIZES_TODAY = upto(DRAWS), upto(PRIZES)
recent = lambda txt: '\n'.join([txt.split('\n')[0], *txt.strip().split('\n')[1:][-6:]])
PAGE = read('index.html').replace(DRAWS.strip(), DRAWS_TODAY.strip()).replace(recent(PRIZES), recent(PRIZES_TODAY))
PRIZE_OF = {l[:10]: l.split(',') for l in PRIZES.strip().split('\n')[1:]}

if __name__ == '__main__':
    unittest.main()
