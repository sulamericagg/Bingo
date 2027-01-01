"""Reorganiza as ilhas do UV de luz: corta aneis/canos compridos, alinha e garante espessura minima em texels."""
import numpy as np,bpy
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
def arruma(objs,tam,fill=.62):
    D=[]
    for o in objs:
        me=o.data;nl=len(me.loops);uv=np.empty(nl*2,np.float32);me.uv_layers['luz'].data.foreach_get('uv',uv);uv=uv.reshape(-1,2).astype(np.float64)
        vi=np.empty(nl,np.int64);me.loops.foreach_get('vertex_index',vi);np_=len(me.polygons);ls=np.empty(np_,np.int64);lt=np.empty(np_,np.int64);me.polygons.foreach_get('loop_start',ls);me.polygons.foreach_get('loop_total',lt)
        fl=np.empty(nl,np.int64)
        fl[np.concatenate([np.arange(a,a+b) for a,b in zip(ls,lt)])]=np.repeat(np.arange(np_),lt)
        nx=np.arange(nl)+1;nx[ls+lt-1]=ls;q=np.round(uv*2e5).astype(np.int64)
        a=np.where(vi<vi[nx],np.arange(nl),nx);b=np.where(vi<vi[nx],nx,np.arange(nl))
        K=np.stack([vi[a],vi[b],q[a,0],q[a,1],q[b,0],q[b,1]],1);_,inv=np.unique(K,axis=0,return_inverse=True);inv=inv.ravel();od=np.argsort(inv,kind='stable');s=inv[od];m=s[1:]==s[:-1];f1=fl[od[1:]][m];f0=fl[od[:-1]][m]
        n,lab=connected_components(coo_matrix((np.ones(len(f0)),(f0,f1)),shape=(np_,np_)),directed=False);D.append([o,uv,fl,lab,n])
    P=[]
    for i,(o,uv,fl,lab,n) in enumerate(D):
        ll=lab[fl];od=np.argsort(ll,kind='stable');co=np.split(od,np.cumsum(np.bincount(ll,minlength=n))[:-1])
        me=o.data
        for L in co: P.append((i,L))
    def area(uv,fl,L):
        # area por leque de cada face
        f=fl[L];od=np.argsort(L);L=L[od];f=f[od];ini=np.r_[True,f[1:]!=f[:-1]];st=np.flatnonzero(ini);g=np.cumsum(ini)-1;nx=np.arange(len(L))+1;en=np.r_[st[1:],len(L)]-1;nx[en]=st;p=uv[L];r=p[nx];c=p[:,0]*r[:,1]-p[:,1]*r[:,0];return np.abs(np.bincount(g,c)).sum()/2,L,g
    S=sum(area(D[i][1],D[i][2],L)[0] for i,L in P);tx=np.sqrt(S/fill)/tam;out=[]
    pil=list(P)
    while pil:
        i,L=pil.pop();uv,fl=D[i][1],D[i][2];A,L,g=area(uv,fl,L);p=uv[L]
        c=p-p.mean(0);ev=np.linalg.eigh(c.T@c+np.eye(2)*1e-18)[1];pr=c@ev
        if np.ptp(pr[:,0])*np.ptp(pr[:,1])<np.ptp(p[:,0])*np.ptp(p[:,1])*.97: p=pr;uv[L]=p
        w=np.ptp(p,0);B=w[0]*w[1]
        if g[-1]>1 and max(w)>14*tx and A/max(B,1e-12)<.45:
            ax=int(np.argmax(w));cf=np.bincount(g,p[:,ax])/np.bincount(g);md=(cf.min()+cf.max())/2;m=(cf<md)[g]
            if 0<m.sum()<len(m): pil+=[(i,L[m]),(i,L[~m])];continue
        out.append((i,L))
    x=0
    for i,L in out:
        uv=D[i][1];p=uv[L];p=p-p.min(0);w=p.max(0);k=np.maximum(1,2.6*tx/np.maximum(w,1e-9));k=np.where(w<1e-9,1,k)
        if w.max()<8*tx: k*=1.25
        p=p*k;uv[L]=p+[x,0];x+=p[:,0].max()+4*tx
    for o,uv,*_ in D: o.data.uv_layers['luz'].data.foreach_set('uv',uv.astype(np.float32).ravel())
    print('ilhas',len(P),'->',len(out))
