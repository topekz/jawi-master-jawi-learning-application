"""Derive ordered pen strokes for all 37 letters from the Noto Naskh Arabic skeletons."""
import numpy as np, json, heapq, os
from skimage.morphology import skeletonize
from scipy import ndimage as nd
from PIL import Image,ImageDraw
import sk
from sk import comps
B={'ا':[[(18,0),(11,195)]],'ب':[[(184,0),(9,42)]],'ح':[[(5,28),(157,20),(94,32),(161,168)]],'د':[[(70,3),(4,86)]],'ر':[[(82,2),(5,143)]],
'س':[[(255,2),(212,27),(128,34),(9,90)]],'ص':[[(138,87),(229,12),(240,92),(129,88),(128,39),(129,88),(9,96)]],
'ط':[[(73,146),(147,107),(194,137),(53,184),(5,170)],[(64,3),(73,146),(53,184)]],'ع':[[(85,19),(48,91),(112,64),(48,91),(161,195)]],
'ف':[[(205,68),(167,12),(159,80),(205,68),(14,60)]],'ق':[[(145,74),(102,13),(99,88),(145,74),(9,91)]],'ک':[[(183,10),(14,135)]],'ل':[[(117,2),(9,190)]],
'م':[[(18,39),(6,192)]],'ن':[[(128,1),(9,56)]],'و':[[(107,78),(67,13),(65,87),(107,78),(6,134)]],'ء':[[(69,31),(38,72),(98,64),(6,86)]],'ى':[[(153,25),(9,91)]]}
base=dict(zip('ابتثجچحخدذرزسشصضطظعغڠفڤقکݢلمنوۏءيىڽ','ابببححححددررسسصصططعععففقککلمنووءىىن'))
def path(skm,a,b):
    H,W=skm.shape;d={a:0};p={};q=[(0,a)]
    while q:
        c,u=heapq.heappop(q)
        if u==b:break
        if c>d[u]:continue
        for dy in(-1,0,1):
            for dx in(-1,0,1):
                v=(u[0]+dy,u[1]+dx)
                if v!=u and 0<=v[0]<H and 0<=v[1]<W and skm[v]:
                    n=c+(dx*dx+dy*dy)**.5
                    if n<d.get(v,1e9):d[v]=n;p[v]=u;heapq.heappush(q,(n,v))
    r=[b]
    while r[-1]!=a:r.append(p[r[-1]])
    return r[::-1]
def smooth(P):
    P=np.array(P,float);n=len(P)
    if n<8:return P
    Q=np.stack([nd.gaussian_filter1d(P[:,i],3,mode='nearest') for i in(0,1)],1);Q[0]=P[0];Q[-1]=P[-1]
    s=np.r_[0,np.cumsum(np.hypot(*np.diff(Q,axis=0).T))];t=np.linspace(0,s[-1],max(6,int(s[-1]/7)))
    return np.stack([np.interp(t,s,Q[:,i]) for i in(0,1)],1)
out={}
ALL='ابتةثجچحخدذرزسشصضطظعغڠفڤقکݢلمنوۏهءيىڽ'
for ch in ALL:
    a,m,dots=comps(ch)
    if ch in 'هة':
        # isolated heh: a single loop, drawn from the top and closed anticlockwise
        t=np.linspace(-.5,2*np.pi-.35,40);r=lambda q:1-.18*np.cos(q)
        P=np.stack([75-52*np.sin(t)*r(t),95-52*np.cos(t)*r(t)],1);P[:,0]+=np.linspace(6,0,40)
        L=[P]; D=[(98,14),(54,14)] if ch=='ة' else []
    else:
        ys,xs=np.where(m);x0,y0=xs.min(),ys.min();skm=skeletonize(m);sy,sx=np.where(skm);L=[]
        for st in B[base[ch]]:
            pts=[]
            for (x,y) in st:
                k=np.argmin((sx-x0-x)**2+(sy-y0-y)**2);e=((sx[k]-x0-x)**2+(sy[k]-y0-y)**2)**.5
                if e>14:print('SNAP',ch,(x,y),round(e))
                pts.append((sy[k],sx[k]))
            r=[]
            for u,v in zip(pts,pts[1:]):r+=path(skm,u,v)[1 if r else 0:]
            L.append(smooth([(x,y) for y,x in r]))
        D=[c for c,s in dots for c in [c]]
        # merged double/triple dots
        D=[]
        for c,s in dots:
            D.append(c)
        D.sort(key=lambda c:-c[0])
    A=np.concatenate(L+([np.array(D)] if D else []));lo=A.min(0);hi=A.max(0);z=min(220/max(hi-lo),1.15);c=(lo+hi)/2
    N=lambda P:[[round(float((x-c[0])*z+150)),round(float((y-c[1])*z+150))] for x,y in P]
    out[ch]={'s':[N(l) for l in L],'d':N(D) if D else []}
json.dump(out,open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../src/data/strokes.json'),'w'),ensure_ascii=False,separators=(',',':'))
W=Image.new('RGB',(8*200,5*200),'white')
for i,ch in enumerate(ALL):
    im=Image.new('RGB',(300,300),'white');d=ImageDraw.Draw(im)
    for k,l in enumerate(out[ch]['s']):
        d.line([tuple(p) for p in l],fill=[(6,95,70),(180,130,30)][k%2],width=14,joint='curve');d.ellipse([l[0][0]-9,l[0][1]-9,l[0][0]+9,l[0][1]+9],fill='red');q=l[len(l)//4];d.ellipse([q[0]-6,q[1]-6,q[0]+6,q[1]+6],fill='orange')
    for x,y in out[ch]['d']:d.ellipse([x-10,y-10,x+10,y+10],fill='blue')
    W.paste(im.resize((200,200)),((i%8)*200,(i//8)*200))
W.save('st.png');print({k:len(v['d']) for k,v in out.items() if v['d']})
