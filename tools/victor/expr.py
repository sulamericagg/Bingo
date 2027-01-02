"""formas de expressao: alvos CC0 do MakeHuman levados pela mesma deformacao que casou a malha com a prancha"""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from monta import *
Rb=np.load(S+'w/rbf.npz');V0h=np.load(S+'w/V0.npy')*.1-[0,.56,0]
ss=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def leva(V,idx):
    r=V.copy()
    for a in range(0,len(idx),3000):
        q=V[idx[a:a+3000]];o=np.ones((len(q),1));K=lambda X:np.linalg.norm(q[:,None]-X[None],axis=2)
        r[idx[a:a+3000]]+=np.c_[np.c_[K(Rb['P']),q,o]@Rb['wx'],np.c_[K(Rb['Pz']),q,o]@Rb['wz']]
    return r
ALL=np.unique(np.r_[np.array(J['pele']),np.arange(13380,19158)]);ALL=ALL[(V0h[ALL][:,1]>.05)];R0=leva(V0h,ALL)
U='expression/units/caucasian/'
def mistura(d,lado=0):
    """soma de alvos; lado +1 = esquerdo do personagem (+x)"""
    Z=sum(w*delta(U+n) for n,w in d.items())*.1
    if lado: Z=Z*ss(lado*V0h[:,0],-.012,.012)[:,None]
    V=V0h+Z;mv=ALL[np.linalg.norm(Z[ALL],axis=1)>1e-7];r=np.zeros_like(V0h);r[mv]=leva(V,mv)[mv]-R0[mv];return r
def pisca(s,q=1.0):
    """fecha a palpebra rodando em volta do globo; devolve delta nos vertices compactos"""
    c=np.array(J['OC'][s]);ex,den=J['AO'][s];RO=J['RO'];D_=np.zeros((NV,3));X0=V1-c
    o=OLHO[int(s)];zc=c[2]+RO
    yl=lambda x,L:np.interp(x,*(lambda p:(p[np.argsort(p[:,0]),0],p[np.argsort(p[:,0]),1]))(np.array([[fx(a,zc),fy(b)] for a,b in L])))
    viz_=[int(inv[i]) for r in ex for i in r if inv[i]>=0];nr={int(inv[i]):k for k,r in enumerate(ex) for i in r if inv[i]>=0}
    for k,r in enumerate(den[:3]):
        for i in r:
            if inv[i]>=0 and int(inv[i]) not in nr: nr[int(inv[i])]=-k
    for i,k in nr.items():
        p=V1[i];ys,yi=yl(p[0],o['sup']),yl(p[0],o['inf']);alvo=yi+.10*(ys-yi);cima=p[1]>(ys+yi)/2
        f=1. if k<=3 else float(1-ss(k,3,11.5));f*=q
        ref=ys if cima else yi;dy=(alvo-ref)*f
        rr=np.hypot(X0[i][1],X0[i][2]);a=np.arctan2(X0[i][1],X0[i][2]);rl=max(rr,.004);da=dy/max(np.sqrt(max(RO**2-(p[0]-c[0])**2,1e-6)),.006)
        nova=np.array([X0[i][0],rl*np.sin(a+da),rl*np.cos(a+da)]);d=nova-X0[i]
        if k>3: d=d*np.array([1,1,1.])
        D_[i]=d
    return D_
def nivel(d): return d[mapa[mapa<n0]]
_am=np.ones(NV);_v=set(int(inv[i]) for i in laco);_c=set(_v)
for _k in range(6):
    for _i in _c: _am[_i]=ss(_k/6.,0,1)
    _n=set()
    for _f in FB:
        if set(map(int,_f))&_c: _n|=set(map(int,_f))
    _c=_n-_v;_v|=_c
_am[mapa>=n0]=0
def bd(Dd):
    r=np.zeros((NV,3));m=mapa<n0;r[m]=Dd[mapa[m]];r*=_am[:,None]
    # o pescoco extrudado nao mexe; some suave perto do laco
    return r
def bochecha(s):
    p=foto(V1);cx_,cy_=mv((430 if s<0 else 1022,940));w=np.exp(-((p[:,0]-cx_-s*-25)/95)**2-((p[:,1]-cy_)/95)**2)*(V1[:,2]>.03)*(~inte);return w[:,None]*np.array([0,.0042,.0030])
def expressoes():
    E={}
    E['jawOpen']={'mouth-open':.55}
    E['mouthClose']={'mouth-compression':.55}
    E['mouthFrownLeft']=({'mouth-depression':.9},1);E['mouthFrownRight']=({'mouth-depression':.9},-1)
    E['mouthStretchLeft']=({'mouth-retraction':.9,'neck-platysma':.5},1);E['mouthStretchRight']=({'mouth-retraction':.9,'neck-platysma':.5},-1)
    E['mouthPucker']={'mouth-protusion':.9,'mouth-pursing':.25}
    E['browDownLeft']={'eyebrows-left-down':1.};E['browDownRight']={'eyebrows-right-down':1.}
    E['browInnerUp']={'eyebrows-left-inner-up':1.,'eyebrows-right-inner-up':1.}
    E['noseSneerLeft']=({'nose-left-elevation':.9,'mouth-elevation':.25},1);E['noseSneerRight']=({'nose-right-elevation':.9,'mouth-elevation':.25},-1)
    G={'mouth-open':.95,'mouth-upward-retraction':.95,'mouth-elevation':.35,'mouth-retraction':.35,'nose-left-elevation':.7,'nose-right-elevation':.7,'eyebrows-left-down':.7,'eyebrows-right-down':.7,'neck-platysma':.9}
    Ch={'mouth-open':.34,'mouth-depression':.85,'mouth-retraction':.55,'eyebrows-left-inner-up':1.,'eyebrows-right-inner-up':1.,'nose-left-elevation':.3,'nose-right-elevation':.3,'neck-platysma':.4}
    R={};cheio={}
    for n,d in {**E,'grito':G,'choro':Ch}.items(): cheio[n]=mistura(*(d if isinstance(d,tuple) else (d,)));R[n]=bd(cheio[n])
    pr=np.zeros(NV,bool);pr[[int(inv[i]) for s in J['AO'] for r in J['AO'][s][0][:4]+J['AO'][s][1][:3] for i in r if inv[i]>=0]]=True
    for n in R: R[n][pr]=0                     # palpebra so se mexe pelas formas dela
    fundo=np.array([int(inv[i]) for r in J['AB'][1][2:] for i in r if inv[i]>=0])
    gr=np.zeros(NV)
    for k_,r in enumerate(J['AB'][1]): gr[[int(inv[i]) for i in r if inv[i]>=0]]=min(max(k_-1,0)/3.,1)
    gr=gr[fundo]
    for n in R:                                # parede da boca nunca passa para fora da bochecha
        d=R[n][fundo];x=V1[fundo][:,0];fo=np.sign(x)*d[:,0];am_=np.clip(np.linalg.norm(d,axis=1)/.010,0,1);d[:,0]=np.where(fo>0,0,d[:,0])-x*.22*am_;ba=ss(-d[:,1],.002,.012);d[:,1]*=(1-.22*ba*gr);d[:,2]-=.013*ba*gr;R[n][fundo]=d
    a=pisca('1');b=pisca('-1');R['eyeBlinkLeft'],R['eyeBlinkRight']=a,b
    R['cheekSquintLeft']=bochecha(1)+pisca('1',.16);R['cheekSquintRight']=bochecha(-1)+pisca('-1',.16)
    R['grito']=R['grito']+.25*(a+b)+.7*(bochecha(1)+bochecha(-1));R['choro']=R['choro']+.30*(a+b)+.6*(bochecha(1)+bochecha(-1))
    return R,cheio
ORD=['jawOpen','eyeBlinkLeft','eyeBlinkRight','browDownLeft','browDownRight','browInnerUp','mouthFrownLeft','mouthFrownRight','mouthStretchLeft','mouthStretchRight','mouthPucker','mouthClose','noseSneerLeft','noseSneerRight','cheekSquintLeft','cheekSquintRight','grito','choro']
if __name__=='__main__':
    import rend,bpy,olho;R,_=expressoes();print({n:round(float(abs(R[n]).max()*1000),1) for n in ORD})
    Vo,Uo,Fo=olho.malha_olho();rend.limpa();rend.luz();m=rend.mat('p',(.5,.5,.5));mo=rend.mat('o',img=S+'w/victor_olho_cor.jpg',rug=.1)
    for k,n in enumerate(['']+ORD):
        d=np.zeros(3);ox=(k%7)*.22;oy=-(k//7)*.30;V=P1+(M1@R[n] if n else 0);V=V+[ox,oy,0];rend.malha('r'+n,V,F1q,mat=m)
        for s,c in J['OC'].items(): rend.malha('e',Vo+np.array(c)+[ox,oy,0],Fo,uv=Uo,T=Fo,mat=mo)
    rend.cam(0,(.22*3,-.13,0),1.5,2000,1200);rend.tira(S+'w/expr.png',8)
