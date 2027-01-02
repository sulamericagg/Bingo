from base import *
import json
from scipy.optimize import lsq_linear
from scipy.spatial.transform import Rotation as R
a=np.load(Vv+'ajuste2.npz');V=a['V'];q=a['q'];d=np.load(I+'ict.npz');EX=d['ex'].astype(float);NM=[str(x) for x in d['nomes']];m=np.load(Vv+'marcos.npz');c=np.load(Vv+'corr.npz');ok=c['ok'];f,b=c['f'][ok],c['b'][ok][:,:,None]
C=R.from_rotvec(q[100:103]).as_matrix();LF=m['frente'][:,:2][ok];ne=m['neutro'][:,:2][ok]
def sim(a_,b_):
    ma,mb=a_.mean(0),b_.mean(0);X,Y=a_-ma,b_-mb;s=(X*Y).sum()/(X*X).sum();return s,mb-s*ma
s,t=sim(LF,ne);esc=q[103]*s
B=np.stack([((EX[k][f]*b).sum(1)@C.T)[:,:2]*[1,-1]*esc for k in range(53)],2)      # n,2,53
PES={}
rig=np.isin(np.where(ok)[0],[168,6,197,195,5,4,33,133,362,263,127,356,234,454])
def resolve(n,extra=None):
    al=m[n][:,:2][ok];s2,t2=sim(al[rig],ne[rig]);dl=(al-t2*0)*1.;dl=(al-al[rig].mean(0))*np.clip(s2,.97,1.03)+ne[rig].mean(0)-ne
    w=np.ones(len(dl));A=(B*w[:,None,None]).reshape(-1,53);y=(dl*w[:,None]).ravel();lam=np.full(53,3.5);livre=np.ones(53,bool)
    for k,x in enumerate(NM):
        if x.startswith('eyeLook') or x in('jawLeft','jawRight','mouthLeft','mouthRight','cheekPuff_L','cheekPuff_R'): livre[k]=0
    A2=np.r_[A,np.diag(lam)][:,livre];r=lsq_linear(A2,np.r_[y,np.zeros(53)],(0,1.15));p=np.zeros(53);p[livre]=r.x
    # simetriza metade para nao copiar ruido
    for k,x in enumerate(NM):
        if x.endswith('_L'): j=NM.index(x[:-1]+'R');md=(p[k]+p[j])/2;p[k],p[j]=.4*p[k]+.6*md,.4*p[j]+.6*md
    print(n,'erro px antes/depois',np.linalg.norm(dl,axis=1).mean().round(2),np.linalg.norm((B@p)-dl,axis=1).mean().round(2),{NM[k]:round(float(p[k]),2) for k in np.argsort(-p)[:12] if p[k]>.06});return p
for n in ('sorriso','medo','surpresa','tristeza','raiva'): PES[n]=resolve(n)
np.savez(Vv+'pesos.npz',nomes=NM,**PES)
# ---- pesos conferidos a olho + ajuste livre pequeno pelos pontos da foto: cada emocao vira uma forma so
LR=lambda n,v:{n+'_L':v,n+'_R':v}
BASE=dict(sorriso={**LR('mouthSmile',.88),**LR('cheekSquint',.55),**LR('eyeSquint',.35),**LR('mouthDimple',.25),**LR('mouthPress',.35)},
 medo={**LR('browInnerUp',1.),**LR('browDown',.30),**LR('eyeWide',.9),'jawOpen':.20,**LR('mouthStretch',.55),**LR('mouthLowerDown',.60),**LR('mouthUpperUp',.35),**LR('mouthFrown',.35),**LR('noseSneer',.15)},
 surpresa={**LR('browInnerUp',1.05),**LR('browOuterUp',1.1),**LR('eyeWide',1.),'jawOpen':.62,'mouthFunnel':.30,**LR('mouthUpperUp',.12)},
 tristeza={**LR('browInnerUp',1.),**LR('browDown',.18),**LR('mouthFrown',.75),**LR('eyeSquint',.25),**LR('eyeBlink',.16),'mouthShrugLower':.45,**LR('mouthPress',.15)},
 raiva={**LR('browDown',1.25),**LR('noseSneer',.60),**LR('eyeSquint',.60),**LR('cheekSquint',.35),**LR('mouthPress',.55),**LR('mouthFrown',.40),'mouthShrugLower':.35})
import scipy.sparse as sp,scipy.sparse.linalg as sl
Q,T,UV,M=le();F,G,O=tri(Q,T);n=11248;Ff=F[(F<n).all(1)];k=np.round(V[:n]*1e4).astype(np.int64);_,i0,inv=np.unique(k,axis=0,return_index=True,return_inverse=True);inv=inv.ravel();N=len(i0)
e=np.concatenate([Ff[:,[0,1]],Ff[:,[1,2]],Ff[:,[2,0]]]);e=inv[np.r_[e,e[:,::-1]]];e=e[e[:,0]!=e[:,1]];A=sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(N,N)).tocsr();A.data[:]=1;L=sp.diags(1/np.asarray(A.sum(1)).ravel())@A-sp.eye(N)
ido=np.where(ok)[0];oval=np.isin(ido,[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109])
dentroB=np.isin(ido,[78,191,80,81,82,13,312,311,310,415,308,324,318,402,317,14,87,178,88,95]);f_=c['f'][ok];b_=c['b'][ok]
Cs=sp.coo_matrix((b_.ravel(),(np.repeat(np.arange(len(f_)),3),inv[f_].ravel())),(len(f_),N)).tocsr();FO={}
for nome,B0 in BASE.items():
    p=np.zeros(53)
    for x,v in B0.items(): p[NM.index(x)]=v
    al=m[nome][:,:2][ok];s2,t2=sim(al[rig],ne[rig]);dl=(al-al[rig].mean(0))*np.clip(s2,.97,1.03)+ne[rig].mean(0)-ne;res=dl-B@p;w=np.where(oval,0.,1.)*np.where(dentroB,.5,1.);W2=sp.diags(w**2);lam=5.
    AA=(Cs.T@W2@Cs+lam**2*(L.T@L)*.55+.03*sp.eye(N)).tocsc();lu=sl.splu(AA);d2=np.stack([lu.solve(Cs.T@(w**2*res[:,i]/esc)) for i in range(2)],1)
    # so na frente do rosto; sem mexer em orelha e pescoco
    X=V[i0];fr=np.clip((X[:,2]-3)/4,0,1)*np.clip((X[:,1]+12)/3,0,1)*np.clip((8-np.abs(X[:,0]))/2,0,1);D=np.zeros((N,3));D+=(d2*[1,-1]@C[:2])*fr[:,None];D=np.clip(D,-.55,.55);tot=np.tensordot(p,EX,1);tot[:n]+=D[inv];FO[nome]=tot
    fim=((tot[f]*b).sum(1)@C.T)[:,:2]*[1,-1]*esc;print(nome,'erro px: sem nada',np.linalg.norm(dl,axis=1)[~oval].mean().round(2),'pesos',np.linalg.norm(res,axis=1)[~oval].mean().round(2),'final',np.linalg.norm(fim-dl,axis=1)[~oval].mean().round(2));PES[nome]=p
np.savez(Vv+'formas.npz',**FO);np.savez(Vv+'pesos.npz',nomes=NM,**PES)
