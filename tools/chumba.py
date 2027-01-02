"""Chumbador: nada entra em seco. Roda em toda sala, depois do cenario pronto.
 - ponta de cano que chega numa parede, piso ou teto ganha canopla/flange aparafusada, cordao de solda e massa borrada na parede; se faltar um pouco, o cano cresce ate encostar
 - cano que atravessa uma parede no meio do caminho ganha a mesma peca nos dois pontos
 - trecho comprido sem apoio ganha abracadeira presa na parede, ou tirante preso no teto
 Devolve o que nao deu para prender, para arrumar a mao."""
import math,random
from geo import *
from mathutils.bvhtree import BVHTree
CANO={'latao','cobrevivo','ferro','vinho','turquesa','petroleo','vermelho','amarelo','zinco','aco'}
def base(p,n): return T(*p)@Vector(n).to_track_quat('Z','Y').to_matrix().to_4x4()
def massa(P,mat,M,r0,r1,seed):
    """massa em volta: alta junto do cano e sumindo na parede, com borda irregular"""
    g=random.Random(seed);n=22;f=[g.uniform(0,6.28) for _ in range(3)];b=lambda a:1+.13*math.sin(2*a+f[0])+.09*math.sin(5*a+f[1])+.05*math.sin(9*a+f[2]);v=[];R_=[(r0*.9,.010),(r0+(r1-r0)*.45,.007),(r1,.0006)]
    for i,(r,z) in enumerate(R_):
        for k in range(n): a=2*math.pi*k/n;q=r*(1 if i==0 else b(a));v.append(tuple(M@Vector((q*math.cos(a),q*math.sin(a),z))))
    fs=[(i*n+k,(i+1)*n+k,(i+1)*n+(k+1)%n,i*n+(k+1)%n) for i in range(2) for k in range(n)];P.add(v,fs,[uvcaixa(v,q,mat) for q in fs],mat)
def canopla(P,p,n,r,mat,ms,R_,seed):
    M=base(p,n);met='latao' if mat=='latao' else 'ferro'
    if r<.045: torno(P,met,[(R_,0),(R_,.005),(R_*.9,.009),(r+.010,.018),(r+.006,.030),(r*.9,.031)],18,M)
    else:
        torno(P,met,[(R_,0),(R_,.016),(R_-.006,.022),(r+.018,.022),(r+.012,.030),(r+.005,.040),(r*.9,.041)],24,M);k=6 if r<.1 else 8
        for i in range(k): a=2*math.pi*(i+.5)/k;q=(R_+r+.018)/2;cil(P,'ferro',max(.007,r*.10),.018,.034,6,M@T(q*math.cos(a),q*math.sin(a),0),b=.002)
    if ms: massa(P,ms,M,R_,R_*1.42+.012,seed)
def chumba(P,sala=''):
    tb=[t for t in getattr(P,'tb',[]) if t['m'] in CANO and .010<=t['r']];fora=[]
    if not tb: return fora
    meu=set()
    for t in P.tb: meu|=set(range(*t['f']))
    V=[Vector(v) for v in P.v];F=[f for i,f in enumerate(P.f) if i not in meu];mt=[m for i,m in enumerate(P.m) if i not in meu];B=BVHTree.FromPolygons(V,F);area=lambda i:sum(((V[F[i][k]]-V[F[i][0]]).cross(V[F[i][k+1]]-V[F[i][0]])).length/2 for k in range(1,len(F[i])-1))
    temM=next((m for m in ('reboco','concreto') if m in P.m),None);feitos=[];cont=[0,0,0,0]
    def plano(p,n,R_):
        u=n.orthogonal().normalized();w=n.cross(u)
        for k in range(8):
            a=k*math.pi/4;h=B.ray_cast(p+u*(R_*math.cos(a))+w*(R_*math.sin(a))+n*.03,-n,.05)
            if h[0] is None or abs((h[0]-p).dot(n))>.006: return False
        return True
    def poe(p,n,t,i):
        if any((p-q).length<t['r']*1.2 and abs(n.dot(m))>.8 and n.dot(m)>0 for q,m in feitos): return True
        for f in (1.75,1.5,1.3):
            R_=t['r']*f+.014
            if plano(p,n,R_): feitos.append((p,n));canopla(P,p,n,t['r'],t['m'],temM if mt[i] in('reboco','concreto','tijolo','azulcreme','ladrilho') and area(i)>.25 else None,R_,len(feitos));return True
        return False
    for t in tb:
        W=t['w'];r=t['r'];L=sum((b-a).length for a,b in zip(W,W[1:]))
        if L<.3 or t['solto']==2: continue
        for a,b in ((W[1],W[0]),(W[-2],W[-1])):     # pontas
            d=(b-a).normalized();lg=min(.3,(b-a).length*.9);o=b-d*lg;h=B.ray_cast(o,d,lg+.16)
            if h[0] is None:
                k=B.find_nearest(b,r+.05)
                if k[0] is None and not any(u is not t and min((q-b).length for q in u['w'])<u['r']+r+.06 for u in P.tb) and not any(u is not t and any(((b-p0)-(q-p0)*max(0,min(1,(b-p0).dot(q-p0)/max(1e-9,(q-p0).length_squared)))).length<u['r']+r+.04 for p0,q in zip(u['w'],u['w'][1:])) for u in P.tb): fora.append(f'{sala} PONTA SOLTA {t["m"]} r{r:.3f} em ({b.x:.2f},{b.y:.2f},{b.z:.2f})')
                continue
            n=h[1].normalized();n=-n if n.dot(d)>0 else n
            if n.dot(d)>-.55: continue
            s=(h[0]-b).dot(d)
            if s>.002: cil(P,t['m'],r,-.02,s+.01,14 if r>.05 else 10,base(b,d),tampa=False);cont[3]+=1
            if poe(h[0],n,t,h[2]): cont[0]+=1
        for a,b in zip(W,W[1:]):                     # travessias
            d=b-a;D=d.length
            if D<.1: continue
            d/=D
            for o,e,l in ((a,d,D),(b,-d,D)):
                q=.06
                while q<l-.06:
                    h=B.ray_cast(o+e*q,e,l-.06-q)
                    if h[0] is None: break
                    n=h[1].normalized();n=-n if n.dot(e)>0 else n
                    if n.dot(e)<-.7 and mt[h[2]] in('reboco','concreto','tijolo','azulcreme','ladrilho','terrazzo','madeira','vinho') and area(h[2])>.12 and poe(h[0],n,t,h[2]): cont[1]+=1
                    q+=h[3]+.004
        if t['solto'] or L<1.3 or r<.013: continue   # apoios
        passo=1.5 if r<.03 else 2.3;nx=max(1,round(L/passo));alvo=[L*(i+.5)/nx for i in range(nx)];ac=0
        for a,b in zip(W,W[1:]):
            d=b-a;D=d.length
            for s in [s for s in alvo if ac<=s<ac+D]:
                if D<.25: continue
                p=a+d*min(max((s-ac)/D,.12/D if D>.3 else .5),1-.12/D if D>.3 else .5);e=d/D;k=B.find_nearest(p,r+.02)
                if k[0] is not None: continue
                u=Vector((0,0,1)) if abs(e.z)<.7 else Vector((1,0,0));u=(u-e*u.dot(e)).normalized();w=e.cross(u);mel=None
                for g in range(8):
                    c=(u*math.cos(g*math.pi/4)+w*math.sin(g*math.pi/4)).normalized();h=B.ray_cast(p,c,.6)
                    if h[0] is None or c.z<-.5 and abs(e.z)<.7: continue
                    if abs(h[1].normalized().dot(c))>.96 and area(h[2])>.03 and (mel is None or h[3]<mel[3]-.01): mel=(h[0],c,h[2],h[3])
                if mel is None and abs(e.z)<.7:
                    h=B.ray_cast(p,u,4)
                    if h[0] is not None and abs(h[1].normalized().dot(u))>.9: mel=(h[0],u,h[2],h[3])
                if mel is None: fora.append(f'{sala} SEM APOIO {t["m"]} r{r:.3f} em ({p.x:.2f},{p.y:.2f},{p.z:.2f})');continue
                q,c,i,di=mel;M=base(p,e);lg=.03 if r>.03 else .018;cont[2]+=1
                torno(P,'ferro',[(r*.97,-lg/2),(r+.006,-lg/2),(r+.006,lg/2),(r*.97,lg/2)],16,M);M2=base(p,c)
                cil(P,'ferro',.008 if r<.05 else .011,r,di,8,M2,tampa=False);cil(P,'ferro',.017,r+.003,r+.019,6,M2,b=.002)
                cil(P,'ferro',.030 if r<.05 else .042,di-.008,di,14,M2,b=.002);cil(P,'ferro',.015,di-.020,di-.008,6,M2,b=.002)
            ac+=D
    print(f'CHUMBA {sala}: pontas {cont[0]} travessias {cont[1]} apoios {cont[2]} emendas {cont[3]} pendentes {len(fora)}')
    for x in fora: print('  ',x)
    return fora
