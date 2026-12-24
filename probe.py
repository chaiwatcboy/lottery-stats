import sys,time,re,json; sys.path.insert(0,'tools')
import fetch_glo as g, update_data as u, verify_source as v
D,P=u.read_csv('data/draws.csv'),u.read_csv('data/prizes.csv')
U='https://www.glo.or.th/api/checking/getLotteryResult'
def vals(data,k,n): return [str(x.get('value')).strip() for x in ((data.get(k) or {}).get('number') or []) if re.fullmatch(r'\d{%d}'%n,str(x.get('value')).strip())]
def tokens(x):
    out={}
    for n in ('PPTV','Sanook','The Thaiger'):
        try:
            t=set(re.findall(r'(?<!\d)\d{6}(?!\d)',v.fetch(v.SOURCES[n](*x.split('-')))))
            if len(t)>=120 and D[x][1] in t: out[n]=t
        except Exception: pass
    return out
null=[];same=0;part=[]
for x in sorted(D):
    y,m,dd=x.split('-'); r=None
    for k in range(3):
        try: r=g.fetch(U,{'date':dd,'month':m,'year':y}); break
        except Exception as e: err=str(e)[:60]; time.sleep(4)
    if r is None: null.append((x,err)); continue
    res=(r.get('response') or {}).get('result')
    if not res: null.append((x,'null')); continue
    data=res['data']; c=D[x]
    G={k:vals(data,k,n) for k,n in (('first',6),('second',6),('third',6),('fourth',6),('fifth',6),('last3f',3),('last3b',3),('last2',2))}
    A={'first':[c[1]],'last3f':' '.join(c[2:4]).split(),'last3b':' '.join(c[4:6]).split(),'last2':[c[6]]}
    if x in P: A.update(zip(('second','third','fourth','fifth'),(z.split() for z in P[x][2:])))
    diff={}
    for k in A:
        a,b=sorted(A[k]),sorted(G[k])
        if a!=b: diff[k]={'app':sorted(set(a)-set(b)),'glo':sorted(set(b)-set(a)),'n':[len(a),len(b),len(set(a)),len(set(b))]}
    if res['date']!=x: diff['date']=res['date']
    if not diff: same+=1
    else:
        t=tokens(x); votes={n:{'app':[z for k in diff if k!='date' for z in diff[k]['app'] if z in s],'glo':[z for k in diff if k!='date' for z in diff[k]['glo'] if z in s]} for n,s in t.items()}
        print('DIFF',json.dumps([x,diff,votes]))
    time.sleep(.5)
print('SAME',same); print('NULL',len(null),null)
