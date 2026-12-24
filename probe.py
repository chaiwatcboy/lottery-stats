import sys,time,re,json; sys.path.insert(0,'tools')
import update_data as u, verify_source as v
D,P=u.read_csv('data/draws.csv'),u.read_csv('data/prizes.csv')
for x in [d for d in sorted(D) if d<'2010-03-01' or d=='2020-05-16']:
    app=set([D[x][1]]+' '.join(P[x][2:]).split()); near={f'{(int(D[x][1])+k)%10**6:06d}' for k in(-1,1)}; o={}
    for n in ('PPTV','Sanook'):
        try:
            h=v.fetch(v.SOURCES[n](*x.split('-'))); h=re.sub(r'<(script|style)[^>]*>.*?</\1>','',h,flags=re.S); h=re.sub(r'<[^>]+>','|',h)
            t=set(re.findall(r'(?<![\d#])\d{6}(?!\d)',h)); o[n]=[len(t),sorted(app-t),sorted(t-app-near)[:12]] if D[x][1] in t else 'no'
        except Exception as e: o[n]=str(e)[:30]
        time.sleep(.3)
    if not any(isinstance(z,list) and not z[1] for z in o.values()): print('ROW',json.dumps([x,o]),flush=True)
print('ROW done')
