#!/usr/bin/env python3
"""แจ้งเตือนเมื่อผลงวดใหม่ขึ้นเว็บแล้ว

ใช้: python3 tools/notify.py <วันที่งวด>     หรือ     python3 tools/notify.py --test

- มีรหัสเครื่องใน Secrets (PUSH_DEVICE, PUSH_DEVICE_2, PUSH_DEVICE_3): ส่งสัญญาณเปล่าไปที่เครื่องนั้น
  ตัวแอปในเครื่อง (sw.js) จะดึงผลและตรวจสลากเอง จึงไม่มีเลขสลากออกจากเครื่อง
- ไม่มีรหัส หรือส่งไม่สำเร็จเลย: เขียนความเห็นใน Issue ของ repo เอ่ยถึงเจ้าของ GitHub จะส่งอีเมลหรือแจ้งในแอป GitHub ให้
"""
import base64, csv, json, os, subprocess, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TITLE = 'แจ้งเตือนผลสลากงวดใหม่'
b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b'=').decode()
unb64 = lambda s: base64.urlsafe_b64decode(s + '=' * (-len(s) % 4))


def token(endpoint, private, subject, now=None):
    """ลายเซ็น VAPID (JWT ES256) ที่บริการแจ้งเตือนของเบราว์เซอร์ใช้ยืนยันผู้ส่ง"""
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec, utils
    u = urllib.parse.urlsplit(endpoint)
    claims = {'aud': f'{u.scheme}://{u.netloc}', 'exp': int(now or time.time()) + 6 * 3600, 'sub': subject}
    part = '.'.join(b64(json.dumps(x, separators=(',', ':')).encode()) for x in ({'typ': 'JWT', 'alg': 'ES256'}, claims))
    key = ec.derive_private_key(int.from_bytes(unb64(private), 'big'), ec.SECP256R1())
    r, s = utils.decode_dss_signature(key.sign(part.encode(), ec.ECDSA(hashes.SHA256())))
    return f'{part}.{b64(r.to_bytes(32, "big") + s.to_bytes(32, "big"))}'


def send(code, subject, opener=urllib.request.urlopen):
    d = json.loads(unb64(code.strip()))
    if not d['e'].startswith('https://'):
        raise ValueError('รหัสไม่ถูกต้อง')
    req = urllib.request.Request(d['e'], data=b'', method='POST', headers={
        'TTL': '43200', 'Urgency': 'high', 'Content-Length': '0',
        'Authorization': f'vapid t={token(d["e"], d["d"], subject)}, k={d["k"]}'})
    with opener(req, timeout=30) as r:
        return r.status


def push_all(codes, subject, sender=send):
    """คืนจำนวนเครื่องที่ส่งสำเร็จ (ไม่พิมพ์รหัสหรือที่อยู่ของเครื่องลง log เพราะ log เปิดสาธารณะ)"""
    good = 0
    for name, code in codes:
        try:
            sender(code, subject)
            good += 1
            print(f'{name}: ส่งแล้ว')
        except urllib.error.HTTPError as e:
            gone = e.code in (404, 410)
            print(f'::warning::{name}: ส่งไม่สำเร็จ ({e.code})' + (' เครื่องนี้ปิดแจ้งเตือนไปแล้ว ต้องตั้งใหม่ในแอป' if gone else ''))
        except Exception as e:
            print(f'::warning::{name}: ส่งไม่สำเร็จ ({type(e).__name__}) ลองคัดลอกรหัสจากแอปมาใส่ใหม่')
    return good


def site(repo):
    owner, name = repo.split('/')
    return f'https://{owner.lower()}.github.io/{name}/'


def wait_live(url, date, tries=30, sleep=time.sleep):
    """รอให้เว็บจริงมีผลงวดนี้ก่อน ไม่อย่างนั้นกดแจ้งเตือนแล้วจะเจอผลเก่า"""
    for i in range(tries):
        try:
            with urllib.request.urlopen(f'{url}data/draws.csv?t={int(time.time())}', timeout=20) as r:
                if f'\n{date},' in r.read().decode('utf-8'):
                    return True
        except Exception:
            pass
        sleep(15)
    print('::warning::เว็บยังไม่ขึ้นผลใหม่ แต่จะแจ้งเตือนไปก่อน')
    return False


def gh(*args):
    return subprocess.run(['gh', *args], check=True, capture_output=True, text=True).stdout.strip()


def comment(repo, text, run=gh):
    me = f'repos/{repo}/issues'
    found = json.loads(run('api', f'{me}?state=all&creator=github-actions%5Bbot%5D&per_page=100') or '[]')
    n = next((x['number'] for x in found if x['title'] == TITLE and 'pull_request' not in x), None)
    if n is None:
        run('api', me, '-f', f'title={TITLE}', '-f', f'body={text}')
    else:
        run('api', f'{me}/{n}/comments', '-f', f'body={text}')
    print('แจ้งผ่าน GitHub Issue แล้ว')


def main():
    test, repo = '--test' in sys.argv, os.environ['GITHUB_REPOSITORY']
    url = site(repo)
    with open(os.path.join(ROOT, 'data', 'draws.csv'), encoding='utf-8') as f:
        d = list(csv.reader(f))[-1]
    if not test:
        if sys.argv[1] != d[0]:
            print('ไม่ใช่งวดล่าสุด ไม่แจ้งเตือน')
            return
        wait_live(url, d[0])
    codes = [(k, os.environ[k]) for k in ('PUSH_DEVICE', 'PUSH_DEVICE_2', 'PUSH_DEVICE_3') if os.environ.get(k, '').strip()]
    if push_all(codes, f'https://github.com/{repo}'):
        return
    y, m, day = d[0].split('-')
    head = 'ทดสอบแจ้งเตือน ใช้งานได้แล้ว งวดล่าสุดคือ' if test else 'ผลออกแล้ว งวด'
    comment(repo, f'@{repo.split("/")[0]} {head} {int(day)}/{int(m)}/{int(y) + 543}\n\n'
                  f'รางวัลที่ 1 **{d[1]}** · 2 ตัวท้าย **{d[6]}**\n\n[ตรวจสลากของฉัน]({url}#check)')


if __name__ == '__main__':
    main()
