import json,re,urllib.request
UA={'User-Agent':'Mozilla/5.0 (lottery-stats data check)'}
def get(u,body=None):
    h=dict(UA)
    if body is not None: h['Content-Type']='application/json'
    try:
        with urllib.request.urlopen(urllib.request.Request(u,data=json.dumps(body).encode() if body is not None else None,headers=h),timeout=25) as r: return r.status,r.geturl(),r.read().decode('utf-8','replace')
    except Exception as e: return 'ERR',str(e)[:150],''
D=['2026-12-17','2026-12-16','2026-12-24','2027-01-02']
def show(n,d,r):
    s,u,t=r; six=re.findall(r'(?<!\d)\d{6}(?!\d)',t)
    ti=re.search(r'<title[^>]*>(.*?)</title>',t,re.S)
    print(f'## {n} {d} {s} {u} len={len(t)} six={len(set(six))} has605203={"605203" in t} title={ti and ti.group(1).strip()[:120]}')
for d in D:
    y,m,dd=d.split('-')
    r=get('https://www.glo.or.th/api/checking/getLotteryResult',{'date':dd,'month':m,'year':y}); show('GLOres',d,r); print(r[2][:700] if d!=D[0] else r[2][:1800])
    show('PPTV',d,get(f'https://www.pptvhd36.com/lotto/check?date={d}'))
    show('Thaiger',d,get(f'https://thethaiger.com/thai-lottery/{dd}-{m}-{y}'))
    show('Sanook',d,get(f'https://news.sanook.com/lotto/check/{dd}{m}{int(y)+543}/'))
    show('Kapook',d,get(f'https://lottery.kapook.com/{int(y)+543}/{d}.html'))
    show('Thairath',d,get(f'https://www.thairath.co.th/lottery/result?date={d}'))
r=get('https://www.glo.or.th/api/lottery/getLatestLottery',{}); show('GLOlatest','-',r); print(r[2][:1500])
def strip(t):
    t=re.sub(r'<(script|style)[^>]*>.*?</\1>',' ',t,flags=re.S); return re.sub(r'\s+',' ',re.sub(r'<[^>]+>','|',t))
for n,u in (('PPTV','https://www.pptvhd36.com/lotto/check?date=2026-12-17'),('Thaiger','https://thethaiger.com/thai-lottery/17-12-2026'),('Sanook','https://news.sanook.com/lotto/check/17122569/')):
    t=re.sub(r'[| ]{2,}','|',strip(get(u)[2])); i=t.find('605203'); print('@@',n,i,t[max(0,i-500):i+2600])
