import numpy as np,numba as nb,os
S=os.environ.get('TRAB','/tmp/oliver_1930');I=S+'/ict/';Vv=S+'/rosto/';os.makedirs(Vv+'o',exist_ok=True);os.makedirs(S+'/out',exist_ok=True)
def le():
    Q=[];T=[];UV=[];m=None;M=[]
    for l in open(I+'generic_neutral_mesh.obj'):
        if l.startswith('vt '): UV.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('usemtl'): m=l.split()[1]
        elif l.startswith('f '):
            c=[x.split('/') for x in l.split()[1:]];Q.append([int(x[0])-1 for x in c]);T.append([int(x[1])-1 for x in c]);M.append(m)
    return Q,T,np.array(UV),np.array(M)
def tri(Q,T=None,M=None):
    F=[];G=[];K=[];O=[]
    for i,q in enumerate(Q):
        for j in range(1,len(q)-1):
            F.append((q[0],q[j],q[j+1]));O.append(i)
            if T is not None: t=T[i];G.append((t[0],t[j],t[j+1]))
    return np.array(F),np.array(G),np.array(O)
@nb.njit(cache=True)
def raster(P,F,H,W):
    """P: x,y em pixels, z maior = mais perto. Devolve triangulo, pesos e profundidade."""
    T=np.full((H,W),-1,np.int64);B=np.zeros((H,W,3),np.float32);Z=np.full((H,W),-1e9)
    for q in range(len(F)):
        a,b,c=P[F[q,0]],P[F[q,1]],P[F[q,2]];d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(d)<1e-9: continue
        for y in range(max(0,int(min(a[1],b[1],c[1])-.5)),min(H,int(max(a[1],b[1],c[1])+1.5))):
            for x in range(max(0,int(min(a[0],b[0],c[0])-.5)),min(W,int(max(a[0],b[0],c[0])+1.5))):
                px,py=x+.5,y+.5;u=((px-a[0])*(c[1]-a[1])-(py-a[1])*(c[0]-a[0]))/d;v=((b[0]-a[0])*(py-a[1])-(b[1]-a[1])*(px-a[0]))/d;w=1-u-v
                if u>=-1e-7 and v>=-1e-7 and w>=-1e-7:
                    z=w*a[2]+u*b[2]+v*c[2]
                    if z>Z[y,x]: Z[y,x]=z;T[y,x]=q;B[y,x,0]=w;B[y,x,1]=u;B[y,x,2]=v
    return T,B,Z
def normais(v,t):
    n=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]);r=np.zeros_like(v,dtype=float)
    for k in range(3): np.add.at(r,t[:,k],n)
    return r/np.maximum(np.linalg.norm(r,axis=1,keepdims=True),1e-12)
def pinta(P,N,F,cor,H,W,luz=(.3,.5,.8)):
    """Sombreado simples: cor por triangulo ou vertice"""
    T,B,Z=raster(P,F,H,W);im=np.ones((H,W,3));y,x=np.where(T>=0);f=F[T[y,x]];b=B[y,x][:,:,None];n=(N[f]*b).sum(1);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    l=np.array(luz)/np.linalg.norm(luz);s=.42+.5*np.clip(n@l,0,1)+.22*np.clip(n[:,2],0,1);c=cor[T[y,x]] if len(cor)==len(F) else (cor[f]*b).sum(1);im[y,x]=np.clip(c*s[:,None],0,1);return im,T,B,Z
