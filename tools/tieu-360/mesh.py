import numpy as np, json, struct, io
from PIL import Image, ImageFilter
TAU=2*np.pi
S_LM=np.array(json.load(open('lm.json'))['S_LM'])
L=0.545                       # chiều dài ước lượng (m)
def R(s): return 0.0146-0.0006*s
def RIN(s): return R(s)*(0.70+0.07*s)
NODES=S_LM[1:-1]
def Rn(s):
    r=R(s)
    for sn in NODES: r=r+0.00055*np.exp(-((s-sn)/0.0028)**2)
    return r
SEG=112; HW=np.radians(17); DN=0.0085
def notch(th):
    a=np.angle(np.exp(1j*th)); x=np.clip(1-(a/HW)**2,0,1); return np.sqrt(x)
def lin2srgb(x): return np.where(x<=0.0031308,12.92*x,1.055*np.power(np.clip(x,0,None),1/2.4)-0.055)
# ---------- textures ----------
def polar(name,cx,cy,rx,sq,r0,r1,a0,sgn,W=512,Hh=64):
    a=np.asarray(Image.open(name).convert('RGB')).astype(float)
    th=(np.arange(W)+.5)/W*TAU; rr=r0+(r1-r0)*(np.arange(Hh)+.5)/Hh
    al=a0+sgn*th
    X=cx+rx*rr[:,None]*np.cos(al)[None,:]; Y=cy+rx*sq*rr[:,None]*np.sin(al)[None,:]
    xi=np.clip(X.astype(int),0,a.shape[1]-1); yi=np.clip(Y.astype(int),0,a.shape[0]-1)
    return Image.fromarray(a[yi,xi].astype(np.uint8))
an=np.arctan2(1270-795,1050-1185)
top=polar('i8.jpg',1185,795,505,0.94,0.79,0.985,an,1)
bot=polar('i9.jpg',1266,810,422,0.784,0.72,0.985,0.0,1)
# bore: warm tan, darker deeper inside (giả lập bóng tối trong lòng ống)
bw,bh=64,512; s=1-(np.arange(bh)+.5)/bh
depth=np.minimum(s,1-s)
k=0.035+0.965*np.exp(-depth/0.012)
base=np.array([0.42,0.27,0.14])
rng=np.random.default_rng(1); noise=1+0.06*rng.standard_normal((bh,bw))
noise=np.asarray(Image.fromarray(((noise-0.8)*400).clip(0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur((0.5,6)))).astype(float)/400+0.8
bore=lin2srgb(base[None,None,:]*k[:,None,None]*noise[...,None])
bore=Image.fromarray((bore*255).clip(0,255).astype(np.uint8))
side=Image.open('side.png').convert('RGB')
# normal map for grain from side luminance (high-pass)
g=np.asarray(side.convert('L')).astype(float)/255
lo=np.asarray(Image.fromarray((g*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(float)/255
h=g-lo
h=np.asarray(Image.fromarray(((h+0.5)*255).clip(0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))).astype(float)/255-0.5
st=2.2
dx=(np.roll(h,-1,1)-np.roll(h,1,1))*st; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*st
nrm=np.dstack([-dx,dy,np.ones_like(h)]); nrm/=np.linalg.norm(nrm,axis=2,keepdims=True)
nmap=Image.fromarray(((nrm*0.5+0.5)*255).astype(np.uint8))
def jpg(im,q=86):
    b=io.BytesIO(); im.save(b,'JPEG',quality=q,optimize=True,progressive=False); return b.getvalue()
# ---------- geometry ----------
def rings():
    t=list(np.linspace(0,1,170))
    for sn in NODES: t+=list(np.linspace(sn-0.012,sn+0.012,25))
    t+=list(np.linspace(0,0.01,6))+list(np.linspace(0.97,1,10))
    return np.unique(np.round(np.array(t),6))
T=rings()
th=np.linspace(0,TAU,SEG+1)
b=notch(th)
def grid(radf,stop,inward=False,TT=None):
    TT=T if TT is None else TT
    S=TT[:,None]*stop[None,:]                       # (nr,ns)
    r=radf(S); x=r*np.sin(th)[None,:]; z=r*np.cos(th)[None,:]; y=S*L
    P=np.stack([x,y,z],-1)
    UV=np.stack([np.broadcast_to(th/TAU,S.shape),1-S],-1)
    nr,ns=S.shape; idx=np.arange(nr*ns).reshape(nr,ns)
    a=idx[:-1,:-1];bb=idx[:-1,1:];c=idx[1:,:-1];d=idx[1:,1:]
    if not inward: F=np.concatenate([np.stack([a,bb,c],-1).reshape(-1,3),np.stack([bb,d,c],-1).reshape(-1,3)])
    else: F=np.concatenate([np.stack([a,c,bb],-1).reshape(-1,3),np.stack([bb,c,d],-1).reshape(-1,3)])
    return P.reshape(-1,3),UV.reshape(-1,2),F,(nr,ns)
def normals(P,F,shape=None):
    N=np.zeros_like(P); fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
    for k in range(3): np.add.at(N,F[:,k],fn)
    if shape:   # nối đường ráp u=0/u=1
        nr,ns=shape; N2=N.reshape(nr,ns,3); s_=N2[:,0]+N2[:,-1]; N2[:,0]=s_; N2[:,-1]=s_; N=N2.reshape(-1,3)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
top_out=1-DN*b; top_in=1-DN*0.22*b
Po,UVo,Fo,sho=grid(Rn,top_out); No=normals(Po,Fo,sho)
TI=np.unique(np.concatenate([np.linspace(0,1,30),np.linspace(0,0.05,8),np.linspace(0.95,1,8)]))
Pi,UVi,Fi,shi=grid(RIN,top_in,True,TI); Ni=normals(Pi,Fi,shi)
def cap(sout,sin_,top):
    # annulus: 4 radial rings from inner to outer
    k=np.linspace(0,1,4)
    ro=R(sout); ri=RIN(sin_)
    r=ri[None,:]+(ro-ri)[None,:]*k[:,None]; sv=sin_[None,:]+(sout-sin_)[None,:]*k[:,None]
    if top:  # bo tròn nhẹ mép
        sv=sv+0.0012*np.sin(np.pi*k)[:,None]*(1-b)[None,:]
    P=np.stack([r*np.sin(th),sv*L,r*np.cos(th)],-1).reshape(-1,3)
    UV=np.stack([np.broadcast_to(th/TAU,r.shape),np.broadcast_to(k[:,None],r.shape)],-1).reshape(-1,2)
    nr,ns=r.shape; idx=np.arange(nr*ns).reshape(nr,ns)
    a=idx[:-1,:-1];bb=idx[:-1,1:];c=idx[1:,:-1];d=idx[1:,1:]
    if top: F=np.concatenate([np.stack([a,bb,c],-1).reshape(-1,3),np.stack([bb,d,c],-1).reshape(-1,3)])
    else: F=np.concatenate([np.stack([a,c,bb],-1).reshape(-1,3),np.stack([bb,c,d],-1).reshape(-1,3)])
    return P,UV,F,normals(P,F,(nr,ns))
Pt,UVt,Ft,Nt=cap(top_out,top_in,True)
z0=np.zeros(SEG+1)
Pb,UVb,Fb,Nb=cap(z0,z0,False)
# check outward orientation of outer surface
mid=len(Po)//2; assert np.dot(No[mid],[Po[mid][0],0,Po[mid][2]])>0, 'outer normals inward'
mi=len(Pi)//2; assert np.dot(Ni[mi],[Pi[mi][0],0,Pi[mi][2]])<0, 'inner normals outward'
print('cap normals y', Nb[:,1].mean(), Nt[:,1].mean())
if Nb[:,1].mean()>0: Fb=Fb[:,[0,2,1]]; Nb=-Nb
if Nt[:,1].mean()<0: Ft=Ft[:,[0,2,1]]; Nt=-Nt
# ---------- GLB ----------
bin_=bytearray(); views=[]; accs=[]
def view(data,target=None):
    while len(bin_)%4: bin_.append(0)
    off=len(bin_); bin_.extend(data); v={'buffer':0,'byteOffset':off,'byteLength':len(data)}
    if target: v['target']=target
    views.append(v); return len(views)-1
def acc(arr,typ,comp,target,minmax=False):
    vi=view(arr.tobytes(),target); a={'bufferView':vi,'componentType':comp,'count':len(arr),'type':typ}
    if minmax: a['min']=arr.min(0).tolist(); a['max']=arr.max(0).tolist()
    accs.append(a); return len(accs)-1
def prim(P,N,UV,F,mat,tangent=False):
    att={'POSITION':acc(P.astype(np.float32),'VEC3',5126,34962,True),
         'NORMAL':acc(N.astype(np.float32),'VEC3',5126,34962),
         'TEXCOORD_0':acc(UV.astype(np.float32),'VEC2',5126,34962)}
    ind=F.astype(np.uint16 if len(P)<65536 else np.uint32).reshape(-1)
    return {'attributes':att,'indices':acc(ind,'SCALAR',5123 if ind.dtype==np.uint16 else 5125,34963),'material':mat}
imgs=[]
def image(data):
    imgs.append({'bufferView':view(data),'mimeType':'image/jpeg'}); return len(imgs)-1
iS=image(jpg(side,88)); iN=image(jpg(nmap,90)); iT=image(jpg(top,88)); iB=image(jpg(bot,88)); iR=image(jpg(bore,85))
textures=[{'sampler':0,'source':i} for i in (iS,iN,iT,iB,iR)]
cc={'KHR_materials_clearcoat':{'clearcoatFactor':0.55,'clearcoatRoughnessFactor':0.28}}
mats=[
 {'name':'tre-son-than','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':0.5},
  'normalTexture':{'index':1,'scale':0.6},'extensions':cc},
 {'name':'mat-dau-thoi','pbrMetallicRoughness':{'baseColorTexture':{'index':2},'metallicFactor':0,'roughnessFactor':0.7}},
 {'name':'mat-dau-duoi','pbrMetallicRoughness':{'baseColorTexture':{'index':3},'metallicFactor':0,'roughnessFactor':0.75}},
 {'name':'long-ong','pbrMetallicRoughness':{'baseColorTexture':{'index':4},'metallicFactor':0,'roughnessFactor':0.85}},
]
prims=[prim(Po,No,UVo,Fo,0),prim(Pt,Nt,UVt,Ft,1),prim(Pb,Nb,UVb,Fb,2),prim(Pi,Ni,UVi,Fi,3)]
gl={'asset':{'version':'2.0','generator':'laquantieu/tools/flute-from-photos','copyright':'Ảnh: bộ sưu tập Thầy Trịnh Thắng'},
 'extensionsUsed':['KHR_materials_clearcoat'],
 'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'name':'Long Hội Tiêu (pháp khí số 137)','mesh':0}],
 'meshes':[{'name':'long-hoi-tieu','primitives':prims}],'materials':mats,'textures':textures,
 'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':33071}],'images':imgs,
 'accessors':accs,'bufferViews':views,'buffers':[{'byteLength':0}]}
while len(bin_)%4: bin_.append(0)
gl['buffers'][0]['byteLength']=len(bin_)
js=json.dumps(gl,ensure_ascii=False,separators=(',',':')).encode('utf-8')
while len(js)%4: js+=b' '
out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(bin_))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(bin_),0x004E4942)+bytes(bin_)
import sys
open(sys.argv[1] if len(sys.argv)>1 else 'flute.glb','wb').write(out)
print('verts',len(Po)+len(Pi)+len(Pt)+len(Pb),'bytes',len(out))
top.save('cap_top.png'); bot.save('cap_bot.png'); bore.save('bore.png')
