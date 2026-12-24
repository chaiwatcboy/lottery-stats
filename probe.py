import sys,time,subprocess; sys.path.insert(0,'tools')
import fetch_glo as g, update_data as u, verify_source as v
D,P=u.read_csv('data/draws.csv'),u.read_csv('data/prizes.csv')
d,p=dict(D),dict(P); last=max(d); d.pop(last); p.pop(last)
print('RESTORE',g.run(d,p,wait=True,schedule=g.app_schedule()), d[last]==D[last], [set(a.split())==set(b.split()) for a,b in zip(p[last],P[last])])
for n,url in v.SOURCES.items():
    try: print('SRC',n,v.compare(v.fetch(url(*last.split('-'))),D[last],P[last]))
    except Exception as e: print('SRC',n,e)
U='https://www.glo.or.th/api/checking/getLotteryResult'
ds=sorted(D); pick=ds[-60:]+ds[:-60][::10]; ok=[];bad=[];none=[]
for x in sorted(pick):
    y,m,dd=x.split('-')
    try: r=g.fetch(U,{'date':dd,'month':m,'year':y})
    except Exception as e: none.append((x,str(e)[:40])); time.sleep(1); continue
    got=g.parse(r)
    if not got:
        res=((r.get('response') or {}).get('result') or {}); none.append((x,'incomplete' if res else 'null')); 
    else:
        a,b=got; c=D[x]
        same=a[0]==c[0] and a[1]==c[1] and a[6]==c[6] and set(a[2:4])==set(c[2:4]) and set(a[4:6])==set(c[4:6]) and x in P and all(set(i.split())==set(j.split()) for i,j in zip(b[2:],P[x][2:]))
        (ok if same else bad).append(x if same else (x,a,c,[sorted(set(i.split())^set(j.split()))[:6] for i,j in zip(b[2:],P.get(x,['']*6)[2:])]))
    time.sleep(.7)
print('OK',len(ok),ok[0] if ok else '',ok[-1] if ok else ''); print('BAD',bad); print('NONE',len(none),none)
