"""A coisa do chiclete: casca de chocolate rachada com garras e listras de goma. Os tentaculos e a bolha sao feitos ao vivo no jogo.
polvo.py PASTA_PBR SAIDA_MODELOS SAIDA_TEX . Metros, z para cima, frente = +y. Centro da casca na origem."""
import sys,json,math,numpy as np,cv2,xatlas,bpy
from skimage import measure
from PIL import Image
PB,OM,OT=sys.argv[1:4];h=.032;g=[np.arange(-1.45,1.45,h),np.arange(-1.45,1.45,h),np.arange(-1.35,.75,h)];X,Y,Z=np.meshgrid(*g,indexing='ij')
def smin(a,b,k): q=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-q)+a*q-k*q*(1-q)
def cap(a,b,r0,r1):
    a,b=np.array(a),np.array(b);d=b-a;t=np.clip(((X-a[0])*d[0]+(Y-a[1])*d[1]+(Z-a[2])*d[2])/(d@d),0,1);return np.sqrt((X-a[0]-t*d[0])**2+(Y-a[1]-t*d[1])**2+(Z-a[2]-t*d[2])**2)-(r0+(r1-r0)*t)
ell=lambda rx,rz,z0:(np.sqrt((X/rx)**2+(Y/rx)**2+((Z-z0)/rz)**2)-1)*min(rx,rz)*1.05
D=ell(.86,.60,0.);D=np.maximum(D,-(Z+.22));D=np.maximum(D,-ell(.72,.50,-.08))  # casca oca
rg=np.random.default_rng(6)
for i in range(13):
    a=2*math.pi*(i+.25*rg.uniform(-1,1))/13;c,s=math.cos(a),math.sin(a);L=rg.uniform(.85,1.1);p=[(.74,-.08),(.95,-.30),(1.05,-.30-.38*L),(.98,-.30-.85*L)];r=[.17,.125,.07,.012]
    for k in range(3): D=smin(D,cap((p[k][0]*c,p[k][0]*s,p[k][1]),(p[k+1][0]*c,p[k+1][0]*s,p[k+1][1]),r[k],r[k+1]),.05)
B=np.array([.06,.46,.44]);RB=.50
ang=np.arctan2(Z-B[2],X-B[0]);dente=.045*np.sin(ang*7+1)+.03*np.sin(ang*13+.5)+.02*np.sin(ang*23)
D=np.maximum(D,-(np.sqrt((X-B[0])**2+(Y-B[1])**2+(Z-B[2])**2)-(RB-.02+dente)))
D+=.010*np.sin(X*13+1)*np.sin(Y*12+2)*np.sin(Z*14)+.006*np.sin(X*29)*np.sin(Y*31+1)*np.sin(Z*27+2)
v,f,_,_=measure.marching_cubes(D,0,spacing=(h,)*3);v=v+[q[0] for q in g]
bpy.ops.wm.read_factory_settings(use_empty=True);me=bpy.data.meshes.new('m');me.from_pydata(v.tolist(),[],f[:,::-1].tolist());o=bpy.data.objects.new('m',me);bpy.context.scene.collection.objects.link(o);m=o.modifiers.new('d','DECIMATE');m.ratio=min(1,7600/len(f));me=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();me.calc_loop_triangles();v=np.array([p.co[:] for p in me.vertices]);f=np.array([t.vertices[:] for t in me.loop_triangles])
c=v[f];
if np.einsum('ij,ij->i',c[:,0],np.cross(c[:,1],c[:,2])).sum()<0: f=f[:,::-1]
n=np.zeros_like(v);c=v[f];q=np.cross(c[:,1]-c[:,0],c[:,2]-c[:,0])
for i in range(3): np.add.at(n,f[:,i],q)
n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12
vm,idx,uv=xatlas.parametrize(v.astype(np.float32),f.astype(np.uint32),n.astype(np.float32));V=v[vm];N=n[vm];print('verts',len(V),'tris',len(idx))
S=1024;P=np.zeros((S,S,3));Q=np.zeros((S,S,3));cob=np.zeros((S,S),bool);U=uv*S
for t in idx:
    a,b,c=U[t];lo=np.maximum(np.floor(np.minimum(np.minimum(a,b),c)).astype(int),0);hi=np.minimum(np.ceil(np.maximum(np.maximum(a,b),c)).astype(int),S-1);xs,ys=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1));d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    if abs(d)<1e-9 or xs.size==0: continue
    w0=((b[1]-c[1])*(xs+.5-c[0])+(c[0]-b[0])*(ys+.5-c[1]))/d;w1=((c[1]-a[1])*(xs+.5-c[0])+(a[0]-c[0])*(ys+.5-c[1]))/d;k=(w0>-.03)&(w1>-.03)&(1-w0-w1>-.03);w=np.stack([w0[k],w1[k],1-w0[k]-w1[k]],1);P[ys[k],xs[k]]=w@V[t];Q[ys[k],xs[k]]=w@N[t];cob[ys[k],xs[k]]=True
p=P[cob];q=Q[cob];q/=np.linalg.norm(q,axis=1,keepdims=True)+1e-9;w=np.abs(q)**4;w/=w.sum(1,keepdims=True)
def tri(im,e):
    im=im.astype(np.float32);H=im.shape[0];im=im.reshape(H,H,-1);s=lambda a,b:im[((b/e)%1*H).astype(int)%H,((a/e)%1*H).astype(int)%H];return s(p[:,1],p[:,2])*w[:,:1]+s(p[:,0],p[:,2])*w[:,1:2]+s(p[:,0],p[:,1])*w[:,2:]
ch=PB+'/Chocolate-Rachado';col=tri(cv2.imread(ch+'/BaseColor.jpg'),.85)[:,::-1];hg=tri(cv2.imread(ch+'/Height.png',0),.85)[:,0];go=tri(cv2.imread(PB+'/Chiclete-Viscoso/BaseColor.jpg'),.7)[:,::-1]
col=(col@np.array([.35,.5,.15]))[:,None];col=(col/col.mean())**1.25*np.array([74,42,28]);r=np.hypot(p[:,0],p[:,1]);on=.02*np.sin(np.arctan2(p[:,1],p[:,0])*5+1)+.012*np.sin(np.arctan2(p[:,1],p[:,0])*11);zz=p[:,2]+on
fa=sum(np.clip((.040-np.abs(zz-z0))/.012,0,1) for z0 in (.10,.27,.43));fa=np.clip(fa,0,1)*(r>.3)*(q[:,2]>-.2)*(np.linalg.norm(p/np.array([.80,.80,.55]),axis=1)>.98)*(hg>np.percentile(hg,7))
dent=(np.linalg.norm(p/np.array([.74,.74,.52]),axis=1)<1.)&(p[:,2]>-.25);col=np.where(dent[:,None],go*.62,col);col=col*(1-fa[:,None])+go*.95*fa[:,None];bor=np.abs(np.linalg.norm(p-B,axis=1)-RB);col*=(.55+.45*np.clip(bor/.06,0,1))[:,None]
hg=hg/255*1.-fa*.25;T=np.zeros((S,S,3),np.float32);HH=np.zeros((S,S),np.float32);RO=np.zeros((S,S),np.float32);T[cob]=col;HH[cob]=hg;RO[cob]=np.where(dent|(fa>.5),60,105)
from scipy.ndimage import distance_transform_edt as edt
ix=edt(~cob,return_distances=False,return_indices=True);T=T[ix[0],ix[1]];HH=HH[ix[0],ix[1]];RO=RO[ix[0],ix[1]]
dx=cv2.Sobel(HH,cv2.CV_32F,1,0)*1.1;dy=cv2.Sobel(HH,cv2.CV_32F,0,1)*1.1;l=np.sqrt(1+dx*dx+dy*dy)
Image.fromarray(np.clip(T,0,255).astype(np.uint8)).save(OT+'/polvo_c.jpg',quality=90);Image.fromarray(np.clip(np.stack([(-dx/l*.5+.5)*255,(dy/l*.5+.5)*255,RO],2),0,255).astype(np.uint8)).save(OT+'/polvo_n.jpg',quality=90,subsampling=0)
y=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1);hd=json.dumps(dict(nv=len(V),ni=int(idx.size),bolha=[B[0],B[2],-B[1]],rb=RB)).encode();hd+=b' '*(-len(hd)%4)
open(OM+'/polvo.bin','wb').write(np.uint32(len(hd)).tobytes()+hd+y(V).astype('<f4').tobytes()+y(N).astype('<f4').tobytes()+uv.astype('<f4').tobytes()+idx.astype('<u4').tobytes())
