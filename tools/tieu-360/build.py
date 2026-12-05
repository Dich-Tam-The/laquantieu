import numpy as np, json, struct, io
from PIL import Image, ImageFilter
from geo import edges
TAU=2*np.pi
# ---------- per-photo axial landmarks (photo x): bottom end, 5 nodes, blow end ----------
LM={'i1':[160,528,893,1255,1648,2082,2265],
    'i2':[125,510,895,1275,1692,2145,2345],
    'i6':[237,605,982,1360,1770,2222,2418],
    'i7':[2305,1948,1590,1210,815,358,190]}   # i7 chụp ngược chiều
# canonical fractions (bottom -> blow)
fr=[]
for k,v in LM.items():
    v=np.array(v,float); fr.append((v-v[0])/(v[-1]-v[0]))
S_LM=np.mean(fr,0); print('node fractions',np.round(S_LM,4))
# angle centres (deg): notch at 0, thumb hole at 180
CEN={'i1':(17,False),'i2':(85,False),'i7':(166,True),'i6':(275,False)}
LIMIT=np.radians(72)
W,H=512,2048   # texture: u = angle, v = axial (v=0 top/blow end in image rows)
th=(np.arange(W)+.5)/W*TAU
s=1-(np.arange(H)+.5)/H          # row 0 = blow end (s=1)

def bilinear(a,x,y):
    x=np.clip(x,0,a.shape[1]-2);y=np.clip(y,0,a.shape[0]-2)
    x0=np.floor(x).astype(int);y0=np.floor(y).astype(int);fx=(x-x0)[...,None];fy=(y-y0)[...,None]
    return (a[y0,x0]*(1-fx)*(1-fy)+a[y0,x0+1]*fx*(1-fy)+a[y0+1,x0]*(1-fx)*fy+a[y0+1,x0+1]*fx*fy)

acc=np.zeros((H,W,3));wsum=np.zeros((H,W))
lin=lambda c:(c/255.)**2.2
for n,(c,rev) in CEN.items():
    a=lin(np.asarray(Image.open(n+'.jpg').convert('RGB')).astype(float))
    pt,pb=edges(n); lm=np.array(LM[n],float)
    # inset ends slightly so we never sample background
    d=np.sign(lm[-1]-lm[0]); lm[0]+=d*5; lm[-1]-=d*5
    x=np.interp(s,S_LM,lm)                       # (H,)
    phi=np.angle(np.exp(1j*(th-np.radians(c))))  # (W,)
    if rev: phi=-phi
    frac=(np.sin(np.clip(phi,-1.45,1.45))+1)/2
    X=np.repeat(x[:,None],W,1); top=np.polyval(pt,X); bot=np.polyval(pb,X)
    inset=0.02  # keep off the dark silhouette line
    Y=top+(bot-top)*(inset+(1-2*inset)*frac[None,:])
    smp=bilinear(a,X,Y)
    # flatten baked studio light: divide by per-angle median over the length
    lum=smp.mean(2); valid=(np.abs(phi)<LIMIT)
    prof=np.median(smp[int(H*.05):int(H*.95)],0)+1e-4
    smp=smp/prof[None,:,:]
    w=np.where(valid,np.cos(phi/LIMIT*np.pi/2)**2,0)[None,:].repeat(H,0)
    if n=='i7':   # nhãn giấy dán: bỏ
        stick=(X>395)&(X<575)&(frac[None,:]>0.6)
        w=np.where(stick,0,w)
    acc+=smp*w[...,None]; wsum+=w
tex=acc/np.maximum(wsum,1e-6)[...,None]
conf=np.clip(wsum/0.25,0,1)
conf=np.asarray(Image.fromarray((conf*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4))).astype(float)/255
yy,xx=np.mgrid[0:H,0:W]
def soft(v,a,b,f): return np.clip((v-a)/f,0,1)*np.clip((b-v)/f,0,1)
msk=soft(yy,198,392,8)*soft(xx,168,232,6)
alt=np.roll(tex,-200,0); tex=tex*(1-msk[...,None])+alt*msk[...,None]
for sh in ():
    alt=np.roll(tex,sh,0); altc=np.roll(conf,sh,0)
    need=(1-conf)*altc
    tex=tex*(1-need[...,None])+alt*need[...,None]; conf=conf+need
# restore a common tone: the flatten made every angle mean ~1 → scale to photo-average colour
ref=np.array([0.115,0.062,0.032])   # linear walnut-lacquer bamboo (sampled feel)
m=np.median(tex[int(H*.05):int(H*.95)].reshape(-1,3),0); tex=tex/m*ref*1.0
# gentle tonal compression so highlights from the photo grain stay
tex=np.clip(tex,0,1)**(1/2.2)
img=Image.fromarray((tex*255).astype(np.uint8))
img.save('side.png'); img.save('side.jpg',quality=88)
json.dump({'S_LM':list(S_LM)},open('lm.json','w'))
print('done side texture')
