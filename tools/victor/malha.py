"""malha do rosto: ilha de pele + pescoco extrudado + boca + dobra da palpebra; subdivisao local como operador linear"""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from nucleo import *;from medidas import *;import json,collections
from scipy import sparse as sp
J=json.load(open(S+'w/aux.json'));_,_,Fm=obj(D+'3dobjs/base.obj')
def elip(a,yt,tilt):
    y=yt
    for _ in range(6): fr,tr=np.interp(-y,[-.06,-.035,-.015,.02,.09],[.0615,.0585,.0485,.0455,.042]),np.interp(-y,[-.085,-.063,-.045,0,.06,.09],[-.0385,-.0365,-.0375,-.044,-.050,-.052]);z=(fr+tr)/2+(fr-tr)/2*np.cos(a);y=yt+tilt*z
    return np.array([.0458*np.sin(a),y,z])
US=set(J['pele']);OI={i for s in J['AO'] for r in J['AO'][s][1][3:] for i in r};
BI={i for r in J['AB'][1][7:] for i in r}
F0=[f[1] for f in Fm if f[0]=='body' and set(f[1])<=US and not set(f[1])&OI]
laco=J['laco'];ANL=J['ANL'];n0=19158;AN=9
extra=[];F1=list(F0)
# sentido do laco
ed=set();
for f in F0:
    for a in range(4): ed.add((f[a],f[(a+1)%4]))
yts=np.linspace(.046,-.084,AN+1)[1:];ant=laco;NL=len(laco)
for r,yt in enumerate(yts):
    novo=[n0+r*NL+i for i in range(NL)]
    for i in laco: extra.append(elip(ANL[str(i)],yt,-.40+.25*(r+1)/AN))
    for i in range(NL):
        j=(i+1)%NL;a,b=laco[i],laco[j]
        F1.append([ant[j],ant[i],novo[i],novo[j]] if (a,b) in ed else [ant[i],ant[j],novo[j],novo[i]])
    ant=novo
extra=np.array(extra);NB=n0+len(extra)
def base(V): return np.r_[V,extra]
mapa=np.unique(np.array(F1));inv=-np.ones(NB,int);inv[mapa]=np.arange(len(mapa));FB=inv[np.array(F1)]   # quads, indices compactos
NV=len(mapa)
def catmull(F,n):
    """matriz da subdivisao Catmull-Clark (n -> n+nf+ne) e faces novas"""
    F=np.asarray(F);nf=len(F);E={};ef=collections.defaultdict(list)
    for k,f in enumerate(F):
        for a in range(4):
            e=tuple(sorted((int(f[a]),int(f[(a+1)%4]))))
            if e not in E: E[e]=len(E)
            ef[E[e]].append(k)
    ne=len(E);el=np.array(list(E));M=sp.lil_matrix((n+nf+ne,n))
    fm=sp.csr_matrix((np.full(4*nf,.25),(np.repeat(np.arange(nf),4),F.ravel())),(nf,n))
    em=sp.csr_matrix((np.full(2*ne,.5),(np.repeat(np.arange(ne),2),el.ravel())),(ne,n))
    fe=sp.csr_matrix(([1/len(ef[i]) for i in range(ne) for _ in ef[i]],([i for i in range(ne) for _ in ef[i]],[k for i in range(ne) for k in ef[i]])),(ne,nf))
    bd=np.array([len(ef[i])==1 for i in range(ne)]);Dm=sp.diags(bd.astype(float));In=sp.diags((~bd).astype(float))
    ep=Dm@em+In@(.5*em+.5*fe@fm)
    vf=sp.csr_matrix((np.ones(4*nf),(F.ravel(),np.repeat(np.arange(nf),4))),(n,nf));ve=sp.csr_matrix((np.ones(2*ne),(el.ravel(),np.repeat(np.arange(ne),2))),(n,ne))
    val=np.maximum(np.asarray(vf.sum(1)).ravel(),1);nv=np.maximum(np.asarray(ve.sum(1)).ravel(),1);bv=np.asarray(ve@bd.astype(float)).ravel()>0
    I=sp.identity(n,format='csr');q=sp.diags(1/val)@vf@fm;r=sp.diags(1/nv)@ve@em
    vi=sp.diags(1/val)@(q+2*r)+sp.diags((val-3)/val)@I
    vb=.5*I+.25*(ve@Dm@sp.csr_matrix((np.ones(2*ne),(np.repeat(np.arange(ne),2),el.ravel())),(ne,n))-sp.diags(np.asarray(ve@bd.astype(float)).ravel())@I)
    vp=sp.diags((~bv).astype(float))@vi+sp.diags(bv.astype(float))@vb
    Fn=[]
    for k,f in enumerate(F):
        for a in range(4): Fn.append([int(f[a]),n+nf+E[tuple(sorted((int(f[a]),int(f[(a+1)%4]))))],n+k,n+nf+E[tuple(sorted((int(f[a]),int(f[(a-1)%4]))))]])
    return sp.vstack([vp,fm,ep]).tocsr(),np.array(Fn),E
M1,F1q,E1=catmull(FB,NV)
