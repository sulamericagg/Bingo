"""Cacau em Po: esculpe por campo de distancia usando as 3 vistas da arte, projeta a cor e grava malha com ossos."""
import sys,json,numpy as np,cv2,xatlas
from skimage import measure
from scipy.ndimage import distance_transform_edt,gaussian_filter,map_coordinates
SRC,OUTM,OUTT=sys.argv[1:4]
from PIL import Image
im=np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32);H,Wd,_=im.shape;K=1000/Wd  # medidas tiradas na largura 1000
m=2.4/379
sat=im.max(2)-im.min(2);mask=gaussian_filter((sat>26).astype(np.float32),2)>.5
v0=53/K;alt=lambda z:(432-z/m)/K
fx=lambda x:(163+x/m)/K      # frente: x do monstro (esquerda da imagem = -x)
sx=lambda y:(500+y/m)/K      # lado: frente do bicho = direita
bx=lambda x:(840-x/m)/K
def silh(a,b):
    M=np.zeros_like(mask);M[:,int(a/K):int(b/K)]=mask[:,int(a/K):int(b/K)];M=cv2.morphologyEx(M.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((9,9)))>0
    return gaussian_filter((distance_transform_edt(~M)-distance_transform_edt(M)).astype(np.float32),3)*K*m
sf,ss=silh(0,325),silh(328,682)
h=.026;gx=np.arange(-1.15,1.15,h);gy=np.arange(-1.3,1.3,h);gz=np.arange(-.05,2.6,h)
X,Y,Z=np.meshgrid(gx,gy,gz,indexing='ij')
def cap(a,b,r0,r1,ex=1.):
    a,b=np.array(a),np.array(b);d=b-a;px,py,pz=X-a[0],Y-a[1],Z-a[2];t=np.clip((px*d[0]+py*d[1]+pz*d[2])/(d@d),0,1)
    return np.sqrt(((px-t*d[0])*ex)**2+(py-t*d[1])**2+(pz-t*d[2])**2)-(r0+(r1-r0)*t)
def smin(a,b,k): q=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-q)+a*q-k*q*(1-q)
pec={}
pec['tronco']=smin(smin(cap((0,.42,1.72),(0,-.1,1.4),.68,.6,.9),cap((0,-.1,1.35),(0,-.68,1.02),.56,.42),.2),cap((0,.55,1.95),(0,.35,1.98),.42,.42,.8),.2)
pec['peito']=cap((0,.5,1.35),(0,.35,.95),.42,.24)
for s,n in ((-1,'D'),(1,'E')):
    pec['braco'+n]=smin(cap((s*.62,.5,1.78),(s*.74,.7,1.0),.42,.33),smin(cap((s*.74,.7,1.0),(s*.76,.76,.25),.33,.33),cap((s*.76,.8,.18),(s*.76,.72,.18),.35,.35),.1),.1)
    pec['perna'+n]=smin(cap((s*.26,-.62,.95),(s*.29,-.74,.55),.32,.22),smin(cap((s*.29,-.74,.55),(s*.29,-.78,.18),.21,.2),cap((s*.29,-.7,.12),(s*.29,-.82,.12),.21,.21),.06),.1)
D=None
for v in pec.values(): D=v if D is None else smin(D,v,.13)
rng=np.random.default_rng(3)
def ruido(e,seed):
    r=np.random.default_rng(seed).standard_normal((24,24,24)).astype(np.float32);c=[((g/e)%23.) for g in (X,Y,Z)];return map_coordinates(r,c,order=1,mode='wrap')
D=D-.05*gaussian_filter(ruido(.17,1),1.2)-.03*gaussian_filter(ruido(.08,2),.8)
smp=lambda S,u,z:map_coordinates(S,[alt(z),u],order=1,mode='nearest')
F=smp(sf,fx(X),Z);L=smp(ss,sx(Y),Z)
smax=lambda a,b,k:-smin(-a,-b,k)
D=smax(smax(D,F-.01,.05),L-.01,.05);D=smax(D,.0-Z,.02)
# cavidade do nucleo
core=np.array([.036,.80,1.42]);
def raio(x,y,z): return map_coordinates(D,[[(x+1.15)/h],[(y+1.3)/h],[(z+.05)/h]],order=1)[0]
yc=1.2
while raio(core[0],yc,core[2])>0 and yc>0: yc-=.01
core[1]=yc-.03;D=np.maximum(D,-(np.sqrt(((X-core[0])*1.7)**2+(Y-core[1]-.02)**2+((Z-core[2])*.8)**2)-.105));print('nucleo',core)
v,f,n,_=measure.marching_cubes(D,0,spacing=(h,h,h));v=v+np.array([-1.15,-1.3,-.05])
# maior componente
from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
_,lb=connected_components(coo_matrix((np.ones(len(f)*2),(np.r_[f[:,0],f[:,1]],np.r_[f[:,1],f[:,2]])),shape=(len(v),)*2),directed=False);b=np.bincount(lb).argmax();f=f[lb[f[:,0]]==b]
import bpy;bpy.ops.wm.read_factory_settings(use_empty=True);me=bpy.data.meshes.new('m');me.from_pydata(v.tolist(),[],f[:,::-1].tolist());o=bpy.data.objects.new('m',me);bpy.context.scene.collection.objects.link(o)
md=o.modifiers.new('d','DECIMATE');md.ratio=min(1,13000/len(f));me=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();me.calc_loop_triangles();v=np.array([p.co[:] for p in me.vertices]);f=np.array([t.vertices[:] for t in me.loop_triangles]);nn=np.array([p.normal[:] for p in me.vertices])
c=v[f];fn=np.cross(c[:,1]-c[:,0],c[:,2]-c[:,0])
if (fn*(c.mean(1)-[0,0,1.2])).sum()<0: f=f[:,::-1];print('virou')
fn=np.zeros_like(v);c=v[f];g=np.cross(c[:,1]-c[:,0],c[:,2]-c[:,0])
for i in range(3): np.add.at(fn,f[:,i],g)
nn=fn/np.linalg.norm(fn,axis=1,keepdims=True)
vm,idx,uv=xatlas.parametrize(v.astype(np.float32),f.astype(np.uint32),nn.astype(np.float32));V=v[vm];N=nn[vm];print('verts',len(V),'tris',len(idx))
# cor: projeta as vistas por texel
T=1024;tex=np.zeros((T,T,3),np.float32);cob=np.zeros((T,T),bool);P=np.zeros((T,T,3),np.float32);Q=P.copy();U=uv*T
for t in idx:
    a,b,c=U[t];x0,y0=np.floor(np.minimum(np.minimum(a,b),c)).astype(int);x1,y1=np.ceil(np.maximum(np.maximum(a,b),c)).astype(int);xs,ys=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    if abs(d)<1e-9: continue
    w0=((b[1]-c[1])*(xs+.5-c[0])+(c[0]-b[0])*(ys+.5-c[1]))/d;w1=((c[1]-a[1])*(xs+.5-c[0])+(a[0]-c[0])*(ys+.5-c[1]))/d;w2=1-w0-w1;k=(w0>-.02)&(w1>-.02)&(w2>-.02)&(xs>=0)&(ys>=0)&(xs<T)&(ys<T)
    if k.any(): W3=np.stack([w0[k],w1[k],w2[k]],1);P[ys[k],xs[k]]=W3@V[t];Q[ys[k],xs[k]]=W3@N[t];cob[ys[k],xs[k]]=True
p=P[cob];q=Q[cob];q/=np.linalg.norm(q,axis=1,keepdims=True)+1e-9
fill=im.copy();ix=distance_transform_edt(~cv2.erode(mask.astype(np.uint8),np.ones((9,9))).astype(bool),return_distances=False,return_indices=True);fill=fill[ix[0],ix[1]]
# tira o brilho do nucleo pintado
yy,xx=int(207/K),int(169/K);r=int(26/K);fill[yy-r:yy+r,xx-int(9/K):xx+int(9/K)]=cv2.inpaint(fill.astype(np.uint8),cv2.rectangle(np.zeros(fill.shape[:2],np.uint8),(xx-int(9/K),yy-int(18/K)),(xx+int(9/K),yy+int(18/K)),255,-1),5,cv2.INPAINT_TELEA)[yy-r:yy+r,xx-int(9/K):xx+int(9/K)]
def pega(u,z): return np.stack([map_coordinates(fill[...,c],[alt(z),u],order=1,mode='nearest') for c in range(3)],1)
wf=np.clip(q[:,1],0,1)**3;wb=np.clip(-q[:,1],0,1)**3;wl=np.abs(q[:,0])**3+.02
cor=(pega(fx(p[:,0]),p[:,2])*wf[:,None]+pega(bx(p[:,0]),p[:,2])*wb[:,None]+pega(sx(p[:,1]),p[:,2])*wl[:,None])/(wf+wb+wl)[:,None]
tex[cob]=cor;ix=distance_transform_edt(~cob,return_distances=False,return_indices=True);tex=tex[ix[0],ix[1]];g=tex.mean(2);hp=g-gaussian_filter(g,7);lo=gaussian_filter(g,45);tex=tex*(np.median(g[cob])/(lo+8))[...,None]**.45*1.12
dx=cv2.Sobel(hp.astype(np.float32),cv2.CV_32F,1,0)*.022;dy=cv2.Sobel(hp.astype(np.float32),cv2.CV_32F,0,1)*.022;l=np.sqrt(1+dx*dx+dy*dy);nm=np.stack([(-dx/l*.5+.5)*255,(dy/l*.5+.5)*255,np.full_like(g,238)],2)
Image.fromarray(np.clip(tex,0,255).astype(np.uint8)[::1]).save(OUTT+'/monstro_c.jpg',quality=90);Image.fromarray(np.clip(nm,0,255).astype(np.uint8)).save(OUTT+'/monstro_n.jpg',quality=90,subsampling=0)
# ossos (em metros, Z cima, Y frente) e pesos
B=[('raiz',-1,(0,0,0)),('quadril',0,(0,-.55,1.05)),('coluna',1,(0,-.1,1.35)),('peito',2,(0,.35,1.6)),('cabeca',3,(0,.6,1.85))]
for s,n in ((-1,'D'),(1,'E')): k=len(B);B+=[('ombro'+n,3,(s*.6,.5,1.75)),('ante'+n,k,(s*.74,.68,1.02)),('mao'+n,k+1,(s*.76,.76,.3))]
for s,n in ((-1,'D'),(1,'E')): k=len(B);B+=[('coxa'+n,1,(s*.26,-.62,.92)),('canela'+n,k,(s*.29,-.74,.52)),('pe'+n,k+1,(s*.29,-.77,.18))]
nome={b[0]:i for i,b in enumerate(B)}
seg=[('quadril',(0,-.75,1.02),(0,-.35,1.15),.42),('coluna',(0,-.35,1.2),(0,.1,1.45),.5),('peito',(0,.15,1.5),(0,.5,1.45),.55),('peito',(0,.5,1.35),(0,.35,.95),.3),('cabeca',(0,.45,2.0),(0,.65,1.9),.36)]
for s,n in ((-1,'D'),(1,'E')): seg+=[('ombro'+n,(s*.62,.5,1.72),(s*.74,.68,1.05),.36),('ante'+n,(s*.74,.68,1.0),(s*.76,.74,.4),.31),('mao'+n,(s*.76,.8,.2),(s*.76,.72,.15),.33),('coxa'+n,(s*.26,-.62,.9),(s*.29,-.73,.56),.24),('canela'+n,(s*.29,-.74,.5),(s*.29,-.77,.22),.2),('pe'+n,(s*.29,-.7,.1),(s*.29,-.8,.1),.2)]
WT=np.zeros((len(V),len(B)))
for n,a,b,r in seg:
    a,b=np.array(a),np.array(b);d=b-a;t=np.clip(((V-a)@d)/(d@d),0,1);e=np.maximum(np.linalg.norm(V-a-t[:,None]*d,axis=1)-r,0);WT[:,nome[n]]=np.maximum(WT[:,nome[n]],np.exp(-(e/.075)**2)+1e-6)
# suaviza pela malha
wl_=[tuple(np.round(x,5)) for x in V];u,inv=np.unique(np.round(V,5),axis=0,return_inverse=True);inv=inv.ravel();ii=inv[idx];A=coo_matrix((np.ones(len(ii)*6),(np.r_[ii[:,0],ii[:,1],ii[:,2],ii[:,1],ii[:,2],ii[:,0]],np.r_[ii[:,1],ii[:,2],ii[:,0],ii[:,0],ii[:,1],ii[:,2]])),shape=(len(u),)*2).tocsr();dg=np.maximum(np.asarray(A.sum(1)).ravel(),1);wu=np.zeros((len(u),len(B)));wu[inv]=WT/WT.sum(1,keepdims=True)
for _ in range(6): wu=.5*wu+.5*(A@wu)/dg[:,None]
WT=wu[inv];o4=np.argsort(-WT,1)[:,:4];w4=np.take_along_axis(WT,o4,1);w4/=w4.sum(1,keepdims=True)
z2y=lambda a:np.stack([a[...,0],a[...,2],-a[...,1]],-1)   # three: x, y cima, z = -y  (frente = -z)
VV=z2y(V);NN=z2y(N)
# pontos para a poeira (superficie)
c=V[idx];ar=np.linalg.norm(np.cross(c[:,1]-c[:,0],c[:,2]-c[:,0]),axis=1);pk=rng.choice(len(idx),900,p=ar/ar.sum())
hd=dict(nv=len(V),ni=int(idx.size),ossos=[[b[0],b[1],z2y(np.array(b[2],float)).round(4).tolist()] for b in B],nucleo=z2y(core).round(4).tolist(),poeira=idx[pk][:,0].tolist())
j=json.dumps(hd).encode();j+=b' '*(-len(j)%4)
UV=uv.astype(np.float32).copy()
open(OUTM+'/monstro.bin','wb').write(np.uint32(len(j)).tobytes()+j+VV.astype('<f4').tobytes()+NN.astype('<f4').tobytes()+UV.astype('<f4').tobytes()+w4.astype('<f4').tobytes()+o4.astype('<u2').tobytes()+idx.astype('<u4').tobytes())
import os;print(os.path.getsize(OUTM+'/monstro.bin')/1e3,'KB cob',cob.mean())
