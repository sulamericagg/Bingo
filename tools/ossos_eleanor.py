"""Eleanor em esqueleto, com o vestido rasgado (capitulo 3). Gera eleanor_ossos.glb, eleanor_ossos_lod.glb e as tres texturas.

Ossos: "Female Human Skeleton - ZBrush - Anatomy Study", de Ruslan Gadzhiev (CC BY 4.0), modificado: proporcoes, pose e reducao.
  https://sketchfab.com/3d-models/female-human-skeleton-zbrush-anatomy-study-5f28b52cab3e439490727e0aede55a6b
  Baixe o OBJ original (formato "source") e passe em --obj. Vestido, gola, cinto, broche e sapatos sao modelados aqui.
Texturas de base: as pbr-*.jpg do dono do projeto (--refs). Elas NAO ficam no repositorio.

Uso (so CPU, Python 3.13):
  pip install bpy numpy scipy shapely pillow
  python3 tools/ossos_eleanor.py --obj esqueleto.OBJ --refs pasta_pbr --trabalho /tmp/eleanor              # pose do jogo, grava em jogo/assets/modelos
  python3 tools/ossos_eleanor.py --obj esqueleto.OBJ --refs pasta_pbr --trabalho /tmp/eleanor --pose pe    # em pe, so para comparar com a prancha
  --sem-simular reaproveita a simulacao do pano ja guardada em --trabalho

Espaco: metros, z para cima, frente = -y, esquerda dela = +x, origem na base da camara (o glb sai com y para cima).
"""
import sys, os, math, time, argparse
import numpy as np
import bpy
from PIL import Image
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from scipy.interpolate import PchipInterpolator, RegularGridInterpolator
import shapely
from shapely.geometry import Polygon, LineString, MultiPolygon
# parte 1: esqueleto (separa, ajusta proporcoes, poe na pose)
ESC=.102
def rot(eixo,graus):
    a=np.asarray(eixo,float); a=a/np.linalg.norm(a); t=math.radians(graus)
    K=np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]]); return np.eye(3)+math.sin(t)*K+(1-math.cos(t))*K@K
X,Y,Z=np.eye(3)
def uni(v): v=np.asarray(v,float); return v/np.linalg.norm(v)
def quadro(d,h):
    d=uni(d); h=np.asarray(h,float); h=uni(h-d*(h@d)); return np.c_[d,h,np.cross(d,h)]
def le_obj(p):
    V=[];F=[]
    for l in open(p,errors='ignore'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('f '): F.append([int(t.split('/')[0])-1 for t in l.split()[1:4]])
    return np.array(V),np.array(F)
# ordem das pecas no arquivo original (componentes ligados, lado esquerdo dela = +x)
VERT=[99,110,112,108,109,111,106,104,105,101,98,97,95,94,88,84,81,79,80,78,74,75,77,76]
NV=['C%d'%i for i in range(1,8)]+['T%d'%i for i in range(1,13)]+['L%d'%i for i in range(1,6)]
LADO_E={'cost1':131,'cost2':128,'cost3':123,'cost4':125,'cost5':127,'cost6':124,'cost11':133,'cost12':136,'clav':129,'escap':159,
 'umero':181,'radio':183,'ulna':182,'femur':150,'patela':161,'tibia':151,'fibula':172,
 'mc1':208,'pp1':209,'dp1':210,'mc2':203,'mc3':198,'mc4':195,'mc5':187,'pp2':204,'pp3':199,'pp4':194,'pp5':186,
 'mp2':206,'mp3':200,'mp4':192,'mp5':185,'dp2':207,'dp3':201,'dp4':193,'dp5':184}
def carrega(obj):
    V,F=le_obj(obj)
    E=np.r_[F[:,:2],F[:,1:]]
    n,lab=connected_components(coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(len(V),)*2),directed=False)
    assert n==211,n
    P=np.c_[V[:,0],-V[:,2],V[:,1]]*ESC
    # o rotulo segue a menor posicao ordenada, igual ao mapa acima
    ordem=np.lexsort((V[:,2],V[:,1],V[:,0])); rank={}
    for i in ordem:
        if lab[i] not in rank: rank[lab[i]]=len(rank)
    lab=np.array([rank[l] for l in lab])
    cen=np.array([P[lab==c].mean(0) for c in range(n)]); nf=np.bincount(lab[F[:,0]],minlength=n)
    nome={}
    nome[61]='cranio'; nome[70]='mandibula'; nome[107]='esterno'; nome[65]='sacro'; nome[32]='bacia'
    for c,s in zip(VERT,NV): nome[c]=s
    for k,c in LADO_E.items():
        nome[c]=k+'_e'; m=cen*[-1,1,1]; d=np.linalg.norm(m-cen[c],axis=1); nome[int(d.argmin())]=k+'_d'
    for c in range(n):
        if c in nome or nf[c]<=16: continue
        y=cen[c]/ESC; s='_e' if y[0]>0 else '_d'
        if y[2]>6: nome[c]='dente_cima' if y[2]>6.262 else 'dente_baixo'
        elif y[2]>-2: nome[c]='carpo'+s
        elif y[2]<-7: nome[c]=('dedao' if -y[1]>1.27 and abs(y[0])<.5 else 'dedosp' if -y[1]>1.12 else 'pe')+s
        else: print('?',c,y)
    return P,F,lab,nome
def suave(x,a,b): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
class Esqueleto:
    def __init__(s,obj):
        P,F,lab,nome=carrega(obj); keep=np.isin(lab,list(nome))
        s.F0=F; s.grupos={}
        nomes=sorted(set(nome.values())); s.nomes=nomes; idx={n:i for i,n in enumerate(nomes)}
        gv=np.array([idx[nome[l]] if l in nome else -1 for l in lab])
        novo=np.cumsum(gv>=0)-1; s.P=P[gv>=0].copy(); s.g=gv[gv>=0]; s.F=novo[F[gv[F[:,0]]>=0]]
        s.comp=lab[gv>=0]; s.idx=idx
        s.proporcao()
        s.articula()
    def m(s,n): return s.g==s.idx[n]
    def c(s,n): return s.P[s.m(n)].mean(0)
    def proporcao(s):
        P=s.P
        # cranio da prancha: caixa mais redonda e comprida atras, orbitas altas e redondas, nariz maior
        cab=np.isin(s.g,[s.idx[k] for k in('cranio','mandibula','dente_cima','dente_baixo')])
        q=P[cab]; c0=np.array([0,-.005,.70])
        w=suave(q[:,1],-.005,.085)*suave(q[:,2],.63,.68); q[:,1]+=w*.016
        for sx in(1,-1):
            o=np.array([sx*.0325,-.085,.6975]); d=(q-o)/[.022,.045,.020]; r=np.exp(-(d**2).sum(1)**1.5*.55)
            q[:,2]+=r*(q[:,2]-o[2])*.30; q[:,0]+=r*(q[:,0]-o[0])*.04
        o=np.array([0,-.100,.666]); d=(q-o)/[.014,.03,.018]; r=np.exp(-(d**2).sum(1)**1.5*.6)
        q[:,0]+=r*q[:,0]*.28; q[:,2]+=r*(q[:,2]-o[2])*.12
        P[cab]=q
        # canela mais curta na prancha (salto); pes sobem junto
        zj,za=-3.42*ESC,-7.45*ESC; z=P[:,2]; enc=.90
        can=np.isin(s.g,[s.idx[k+l] for k in('tibia','fibula') for l in('_e','_d')]); pe=np.isin(s.g,[i for n,i in s.idx.items() if n[:-2] in('pe','dedao','dedosp')])
        P[can,2]=zj+(P[can,2]-zj)*enc; P[pe,2]+=(za-zj)*(enc-1)
        # orbita e nariz mais fundos
        cr=s.m('cranio'); q=P[cr]
        for sx in(1,-1):
            o=np.array([sx*.0335,-.070,.6975]); d=(q-o)/[.0165,.030,.0155]; r=np.clip(1.15-np.sqrt((d**2).sum(1)),0,1)
            q[:,1]+=suave(r,0,.5)*np.clip(q[:,1]+.086,0,.02)*.55
        P[cr]=q
        # rotula encosta no femur e e maior
        for a,sx in(('_e',1),('_d',-1)):
            k=s.m('patela'+a); c=P[k].mean(0); P[k]=c+(P[k]-c)*1.22+[0,.006,0]
            # coxa um pouco mais comprida
            k=s.m('femur'+a); P[k,2]=.013+(P[k,2]-.013)*np.where(P[k,2]<.013,1.045,1)
            k=s.m('patela'+a); P[k,2]-=.0145
            for n in('tibia','fibula','pe','dedao','dedosp'): P[s.m(n+a),2]-=.0150
            # pe mais fino e alinhado, para caber no sapato
            k=np.isin(s.g,[s.idx[n+a] for n in('pe','dedao','dedosp')]); q=P[k]; c0=np.array([sx*.0565,.0]); th=-sx*math.radians(5); d=q[:,:2]-c0; w=suave(-q[:,1],-.03,.03)
            d=np.c_[d[:,0]*math.cos(th)-d[:,1]*math.sin(th),d[:,0]*math.sin(th)+d[:,1]*math.cos(th)]; d[:,0]=d[:,0]*(1-.24*w)-sx*.006*w; w2=suave(q[:,1],.02,.05); cm=sx*-.001; d[:,0]=cm+(d[:,0]-cm)*(1-.16*w2); q[:,:2]=c0+d; P[k]=q
            # mao maior (prancha: 17,5 cm do punho a ponta)
            k=np.isin(s.g,[i for n,i in s.idx.items() if n.endswith(a) and n[:2] in('mc','pp','mp','dp','ca')]); o=np.array([sx*.303,.022,.006]); P[k]=o+(P[k]-o)*1.24
            # antebraco mais curto
            k=np.isin(s.g,[s.idx['radio'+a],s.idx['ulna'+a]]); k2=np.isin(s.g,[i for n,i in s.idx.items() if n.endswith(a) and n[:2] in('mc','pp','mp','dp','ca')])
            c0=np.array([sx*.212,.022,.217]); d=np.array([sx*.303,.022,.006])-c0; L2=np.linalg.norm(d); d/=L2
            h=(P[k]-c0)@d; P[k]-=np.outer(np.clip(h,0,None)*.09,d); P[k2]-=d*L2*.09
        k=s.m('bacia'); P[k,0]*=1-.09*suave(P[k,2],.02,.09)
        # caixa toracica da prancha: mais estreita embaixo
        k=np.isin(s.g,[i for n,i in s.idx.items() if n[:4]=='cost']); z=P[k,2]; f=1-.20*suave(-z,-.42,-.28); P[k,0]*=f
        P[k,2]+=suave(-z,-.36,-.20)*.016
        k=np.isin(s.g,[i for n,i in s.idx.items() if n[:4]=='cost']); w=suave(-P[k,2],-.36,-.27); P[k,1]=np.where(P[k,1]<0,P[k,1]*(1-.20*w),P[k,1])
        k=np.isin(s.g,[i for n,i in s.idx.items() if n[:4]=='cost' or n[0]=='T' or n[:5]=='escap']); y=P[k,1]; P[k,1]=np.where(y>.03,.03+(y-.03)*.86,y)
        s.P=P
    def articula(s):
        J={}; P=s.P
        for a in('_e','_d'):
            sx=1 if a=='_e' else -1
            f=P[s.m('femur'+a)]; top=f[f[:,2]>f[:,2].max()-.045]; cab=top[sx*top[:,0]<sx*top[:,0].mean()-.012] if sx*1 else top
            J['quadril'+a]=cab.mean(0)
            inf=f[f[:,2]<f[:,2].min()+.035]; J['joelho'+a]=np.array([ (inf[:,0].min()+inf[:,0].max())/2, (inf[:,1].min()+inf[:,1].max())/2+.004, f[:,2].min()+.022])
            t=P[s.m('tibia'+a)]; b=t[t[:,2]<t[:,2].min()+.02]; J['tornoz'+a]=np.array([b[:,0].mean(),b[:,1].mean(),b[:,2].min()+.006])
            h=P[s.m('umero'+a)]; top=h[h[:,2]>h[:,2].max()-.035]; J['ombro'+a]=top.mean(0)
            inf=h[h[:,2]<h[:,2].min()+.02]; J['cotov'+a]=np.array([(inf[:,0].min()+inf[:,0].max())/2,(inf[:,1].min()+inf[:,1].max())/2,h[:,2].min()+.010])
            r=P[s.m('radio'+a)]; u=P[s.m('ulna'+a)]; b=np.r_[r[r[:,2]<r[:,2].min()+.012],u[u[:,2]<u[:,2].min()+.012]]; J['punho'+a]=b.mean(0)-[0,0,.004]
            cl=P[s.m('clav'+a)]; J['ecl'+a]=cl[np.abs(cl[:,0])<np.abs(cl[:,0]).min()+.01].mean(0)
            for d in range(1,6):
                for k in(['mc','pp','dp'] if d==1 else ['mc','pp','mp','dp']):
                    q=P[s.m(f'{k}{d}{a}')]; ax=np.linalg.svd(q-q.mean(0),full_matrices=False)[2][0]; ax*=-np.sign(ax[2]) # aponta p/ baixo
                    pr=(q-q.mean(0))@ax; J[f'{k}{d}{a}']=q[pr<pr.min()+.004].mean(0); J[f'{k}{d}{a}_fim']=q[pr>pr.max()-.003].mean(0)
            mt=P[s.m('pe'+a)]; fr=mt[mt[:,1]<mt[:,1].min()+.02]; J['bola'+a]=np.array([fr[:,0].mean(),fr[:,1].min()+.004,fr[:,2].mean()])
        mb=P[s.m('mandibula')]; J['atm']=np.array([0,mb[mb[:,2]>mb[:,2].max()-.006][:,1].mean(),mb[:,2].max()-.004])
        for i,n in enumerate(NV):
            q=P[s.m(n)]; corpo=q[(np.abs(q[:,0])<.014)&(q[:,1]<q[:,1].min()+.025)]; J[n]=np.array([0,corpo[:,1].mean(),corpo[:,2].min()])
        cr=P[s.m('cranio')]; J['cranio']=np.array([0,J['C1'][1]+.004,P[s.m('C1')][:,2].max()-.006])
        s.J=J
    # ---------------------------------------------------------------- pose
    def pose(s,p):
        """p: dicionario de numeros. devolve vertices posados e transformacoes (R,t) por grupo."""
        J=s.J; T={}
        def ap(R,piv,novo): return (R,np.asarray(novo)-R@piv)   # x -> R x + t, levando piv em novo
        def mul(A,B): return (A[0]@B[0],A[0]@B[1]+A[1])
        def gira(A,R,piv): # gira no mundo em torno do ponto de repouso piv ja transformado por A
            q=A[0]@piv+A[1]; return (R@A[0],q-R@(q-A[1]))
        em=lambda A,x:A[0]@x+A[1]
        Rb=rot(Z,p['bac_z'])@rot(Y,p['bac_y'])@rot(X,p['bac_x'])
        cb=(J['quadril_e']+J['quadril_d'])/2
        B=ap(Rb,cb,p['bac_pos']); T['bacia']=T['sacro']=B
        A=B; col={}
        for n in NV[::-1]:
            k={'L':'lom','T':'tor','C':'cer'}[n[0]]; q={'L':5,'T':12,'C':7}[n[0]]
            R=A[0]@rot(Z,p[k+'_z']/q)@rot(Y,p[k+'_y']/q)@rot(X,p[k+'_x']/q)@A[0].T
            A=gira(A,R,J[n]); T[n]=col[n]=A
        R=A[0]@rot(Z,p['cab_z'])@rot(Y,p['cab_y'])@rot(X,p['cab_x'])@A[0].T
        C=gira(A,R,J['cranio']); T['cranio']=T['dente_cima']=C
        T['mandibula']=T['dente_baixo']=mul(C,(lambda R:(R,J['atm']-R@J['atm']+np.array([p['mand_l'],0,0])))(rot(Z,p['mand_l']*500)@rot(X,p['mand'])))
        s.col=col
        # caixa toracica: mistura as vertebras pela altura
        cx=col['T5']
        for a in('_e','_d'):
            sx=1 if a=='_e' else -1
            base=col['T4']
            Rc=base[0]@rot(Y,-sx*p['omb_cai'+a])@rot(Z,sx*p['omb_fr'+a])@base[0].T
            CL=gira(base,Rc,J['ecl'+a]); T['clav'+a]=CL
            omb=em(CL,J['ombro'+a])
            SC=gira(CL,rot(CL[0]@Z,-sx*p['omb_fr'+a]*.5),J['ombro'+a]); T['escap'+a]=SC
            # braco: dois ossos por IK
            pu=np.array(p['punho'+a]); l1=np.linalg.norm(J['cotov'+a]-J['ombro'+a]); l2=np.linalg.norm(J['punho'+a]-J['cotov'+a])
            if p.get('braco_rel'): pu=pu+0
            co,pu=s.ik(omb,pu,l1,l2,np.array(p['polo_c'+a])); s.fim=getattr(s,'fim',{}); s.fim['cotov'+a]=co; s.fim['punho'+a]=pu; s.fim['ombro'+a]=omb
            h1=uni(np.cross(co-omb,pu-co)+1e-6*X); d0=J['cotov'+a]-J['ombro'+a]; h0=-X  # dobra do cotovelo gira em torno de -x (mao vai p/ frente)
            R=quadro(co-omb,h1)@quadro(d0,h0).T; T['umero'+a]=ap(R,J['cotov'+a],co)
            d0=J['punho'+a]-J['cotov'+a]; U=quadro(pu-co,h1)@quadro(d0,h0).T; T['ulna'+a]=ap(U,J['punho'+a]*0+J['cotov'+a],co)
            pr=rot(pu-co,sx*p['prona'+a]) # pronacao: radio e mao giram no eixo do antebraco
            T['radio'+a]=None
            s._prona=getattr(s,'_prona',{}); s._prona[a]=(T['ulna'+a],uni(pu-co),sx*p['prona'+a],co)
            M=ap(pr@U,J['punho'+a],pu); R=M[0]@rot(Y,sx*p['mao_y'+a])@rot(X,p['mao_x'+a])@M[0].T; M=gira(M,R,J['punho'+a])
            T['carpo'+a]=M
            for d in range(1,6):
                ab=p['abre'+a]*(d-3)*-sx
                L=M; flex=p['dedos'+a][d-1]
                ks=['mc','pp','dp'] if d==1 else ['mc','pp','mp','dp']
                for i,k in enumerate(ks):
                    if d==1: ang=flex[i]; R0=rot(X,-ang*.55)@rot(Y,sx*ang*.75)
                    else: R0=rot(X,-(0 if i==0 else flex[i-1]))@(rot(Y,ab) if i==1 else np.eye(3))
                    R=L[0]@R0@L[0].T; L=gira(L,R,J[f'{k}{d}{a}']); T[f'{k}{d}{a}']=L
                s.fim[f'dedo{d}{a}']=em(L,J[f"{ks[-1]}{d}{a}_fim"])
            # perna
            q=em(B,J['quadril'+a]); to=np.array(p['tornoz'+a]); l1=np.linalg.norm(J['joelho'+a]-J['quadril'+a]); l2=np.linalg.norm(J['tornoz'+a]-J['joelho'+a])
            jo,to=s.ik(q,to,l1,l2,np.array(p['polo_j'+a])); s.fim['joelho'+a]=jo; s.fim['tornoz'+a]=to; s.fim['quadril'+a]=q
            h1=uni(np.cross(jo-q,to-jo)); h0=X
            fx=math.degrees(math.acos(np.clip(uni(jo-q)@uni(to-jo),-1,1)))
            R=quadro(jo-q,h1)@quadro(J['joelho'+a]-J['quadril'+a],h0).T; FE=ap(R,J['joelho'+a],jo); T['femur'+a]=FE
            PA=gira(FE,rot(h1,fx*.75),J['joelho'+a]); cp=em(PA,s.c('patela'+a)); T['patela'+a]=(PA[0],PA[1]+uni(jo-cp)*0)
            TI=ap(quadro(to-jo,h1)@quadro(J['tornoz'+a]-J['joelho'+a],h0).T,J['tornoz'+a],to); T['tibia'+a]=T['fibula'+a]=TI
            FO=mul(TI,(lambda R:(R,J['tornoz'+a]-R@J['tornoz'+a]))(rot(Z,sx*p['pe_z'+a])@rot(Y,p['pe_y'+a])@rot(X,p['pe_x'+a])))
            T['pe'+a]=FO
            for k in('dedao','dedosp'):
                R=FO[0]@rot(X,p['artelho'+a])@FO[0].T; T[k+a]=gira(FO,R,J['bola'+a])
        V=s.P.copy(); ct=np.array([J['T%d'%i][2] for i in range(1,13)]); Rs=[col['T%d'%i] for i in range(1,13)]
        for n,i in s.idx.items():
            m=s.g==i; q=s.P[m]
            if n.startswith('cost') or n=='esterno':
                z=q[:,2]+(.0 if n!='esterno' else 0)+np.clip(-q[:,1],0,.1)*.35
                u=np.interp(z,ct[::-1],np.arange(12)[::-1].astype(float)); u=5.5+(u-5.5)*.75
                lo=np.clip(np.floor(u).astype(int),0,10); w=u-lo; out=np.zeros_like(q)
                for k in range(12):
                    a=q@Rs[k][0].T+Rs[k][1]; out+=a*(((lo==k)*(1-w)+(lo+1==k)*w)[:,None])
                V[m]=out
            elif n.startswith('radio'):
                U,e,ang,co=s._prona[n[5:]]; a=q@U[0].T+U[1]; h=(a-co)@e; L=np.linalg.norm(J['punho'+n[5:]]-J['cotov'+n[5:]]); w=suave(h/L,.06,.95)*.94+.06*suave(h/L,0,.06)
                out=a.copy(); r=a-co
                for j in range(len(a)):
                    out[j]=co+rot(e,ang*w[j])@r[j]
                V[m]=out
            elif n.startswith('ulna'):
                V[m]=q@T[n][0].T+T[n][1]
            else: V[m]=q@T[n][0].T+T[n][1]
        # a rotula encosta de fato no femur/tibia (1 mm), em qualquer dobra
        for a in('_e','_d'):
            k=s.m('patela'+a); jo=s.fim['joelho'+a]; osso=cKDTree(V[s.m('femur'+a)|s.m('tibia'+a)])
            for _ in range(12):
                d=osso.query(V[k])[0].min()-.0010
                if d<.0004: break
                mv=uni(jo-V[k].mean(0))*d; V[k]+=mv; T['patela'+a]=(T['patela'+a][0],T['patela'+a][1]+mv)
        s.T=T; return V
    def discos(s):
        """cartilagem seca entre as vertebras: aneis no repouso e a vertebra de cima/baixo de cada anel"""
        out=[]; J=s.J; th=np.linspace(0,2*math.pi,11)[:-1]
        for a,b in zip(NV[1:-1],NV[2:]):   # a em cima, b embaixo
            A=s.P[s.m(a)]; B=s.P[s.m(b)]; z0=J[a][2]; ca=A[(np.abs(A[:,2]-z0)<.006)&(np.abs(A[:,0])<.03)&(A[:,1]<J[a][1]+.016)]
            if len(ca)<5: continue
            rx=np.abs(ca[:,0]).max()*.93; y0,y1=ca[:,1].min(),ca[:,1].max(); cb=B[(np.abs(B[:,0])<.012)&(np.abs(B[:,1]-J[a][1])<.012)]; zb=cb[:,2].max() if len(cb) else z0-.003; cy=(y0+y1)/2; ry=(y1-y0)/2*.95
            an=lambda z,f:np.c_[rx*f*np.cos(th),cy+ry*f*np.sin(th),np.full(10,z)]; out.append((a,b,an(z0+.0022,.97),an((z0+zb)/2,1.0),an(zb-.0022,.97)))
        return out
    @staticmethod
    def ik(a,b,l1,l2,polo):
        v=b-a; d=np.linalg.norm(v); D=min(d,(l1+l2)*.9995); v=v/d; b=a+v*D
        x=(l1*l1-l2*l2+D*D)/(2*D); h=math.sqrt(max(l1*l1-x*x,0)); n=polo-v*(polo@v); return a+v*x+uni(n)*h,b
EMPE=dict(bac_pos=[0,-.008,.885],bac_x=0,bac_y=0,bac_z=0,lom_x=0,lom_y=0,lom_z=0,tor_x=0,tor_y=0,tor_z=0,cer_x=14,cer_y=0,cer_z=0,cab_x=-14,cab_y=0,cab_z=0,mand=0,mand_l=0)
for a,sx in(('_e',1),('_d',-1)):
    EMPE.update({'omb_cai'+a:0,'omb_fr'+a:0,'punho'+a:[sx*.252,-.006,.888],'polo_c'+a:[sx*.3,1,0],'prona'+a:75,'mao_y'+a:-9,'mao_x'+a:-8,'abre'+a:1.5,
     'dedos'+a:[[0,8,10],[8,18,14],[8,18,14],[8,18,14],[8,18,14]],'tornoz'+a:[sx*.100,.022,.140],'polo_j'+a:[sx*.05,-1,0],'pe_x'+a:25,'pe_y'+a:0,'pe_z'+a:0,'artelho'+a:-22})

# pose do jogo: desabou de joelhos, sentada nos proprios calcanhares, escorada no encosto
JOGO=dict(EMPE,bac_pos=[.0,.262,.690],bac_x=-4,bac_y=-2,bac_z=8,lom_x=8,lom_y=-3,lom_z=-3,tor_x=10,tor_y=-4,tor_z=-5,cer_x=17,cer_y=-13,cer_z=-6,cab_x=5,cab_y=-12,cab_z=-5,mand=22,mand_l=-.003)
JOGO.update({'omb_cai_e':8,'omb_cai_d':8,'omb_fr_e':5,'omb_fr_d':14,
 'punho_e':[.268,.245,.668],'polo_c_e':[.6,.5,0],'prona_e':60,'mao_y_e':-20,'mao_x_e':-12,'dedos_e':[[5,12,14],[10,22,16],[14,26,18],[18,30,20],[22,34,22]],
 'punho_d':[-.030,.100,.720],'polo_c_d':[-1,-.2,0],'prona_d':120,'mao_y_d':0,'mao_x_d':38,'dedos_d':[[6,14,16],[16,28,18],[20,32,22],[24,36,24],[28,38,26]],
 'tornoz_e':[-.03,.150,.515],'polo_j_e':[.232,-.262,-.33],'tornoz_d':[-.245,.055,.512],'polo_j_d':[.17,-.36,-.15],
 'pe_x_e':57,'pe_x_d':57,'pe_y_e':30,'pe_y_d':20,'pe_z_e':0,'pe_z_d':15,'artelho_e':-22,'artelho_d':-22})
ARCO={'punho_d':[-.13,-.17,.10],'polo_c_d':[0,-.3,0]}   # desvio do braco no meio do caminho, para a mao passar por fora da saia
def mistura(a,b,t):
    r={}
    for k in a:
        u,v=a[k],b[k]
        if isinstance(u,list) and isinstance(u[0],list): r[k]=[[x+(y-x)*t for x,y in zip(p,q)] for p,q in zip(u,v)]
        elif isinstance(u,list): r[k]=[x+(y-x)*t for x,y in zip(u,v)]
        else: r[k]=u+(v-u)*t
    for k,d in ARCO.items(): r[k]=[x+y*math.sin(math.pi*t**1.0) for x,y in zip(r[k],d)]
    return r

# parte 2: molde do vestido (superficie + planificacao + rasgos) e malha
K=1.7056e-3   # metros por pixel da prancha
ZW,ZU,ZT=1.088,1.238,1.0   # cintura, cava
_t=np.array([ # z, meia largura, frente, costas
[.300,.262,.150,.165],[.400,.248,.142,.152],[.478,.237,.139,.145],[.546,.227,.136,.141],[.614,.215,.131,.137],[.682,.204,.127,.133],[.750,.195,.123,.130],[.819,.186,.123,.126],
[.887,.174,.124,.117],[.955,.159,.123,.104],[1.023,.133,.115,.082],[1.057,.115,.109,.067],[1.088,.1015,.104,.0585],[1.126,.1005,.104,.061],[1.160,.108,.108,.070],[1.194,.1155,.116,.080],
[1.228,.1215,.126,.087],[1.262,.134,.1265,.094],[1.296,.148,.1265,.100],[1.330,.157,.1265,.104],[1.44,.165,.1265,.104]])
aZ,fZ,bZ=[PchipInterpolator(_t[:,0],_t[:,i]) for i in(1,2,3)]
def sv(x,a,b): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def zs(x): x=np.abs(x); return np.where(x<.075,1.4165+(.075-x)*.25,1.4165-(x-.075)*.24-((x-.075)*4)**2*.02)   # linha do ombro
def ys(z): return .016*sv(z,1.18,1.40)
def xcava(z): # borda da cava (frente e costas) em x
    return np.interp(z,[1.0,ZU,1.262,1.30,1.345,1.380,1.3994],[9,float(aZ(ZU)),.1275,.1305,.1365,.1435,.1485])
ZS_OMB=1.3975
def tronco(p,z,lado):
    """p em [-1,1], lado=-1 frente, +1 costas"""
    p=np.asarray(p,float); z=np.asarray(z,float)
    a=aZ(z); xm=np.minimum(a,xcava(z)); k=1-.38*sv(z,ZU-.02,1.33)
    x=xm*np.sin(p*math.pi/2*k)/np.sin(math.pi/2*k)
    D=np.where(lado<0,fZ(z),bZ(z)); tau=np.clip((z-1.24)/(zs(x)-1.24),0,1)
    cap=(1-tau**1.5)**.6 if lado<0 else (1-tau**3)**.5
    n=2.25; h=np.clip(1-np.abs(x/a)**n,0,1)**(1/n); yy=ys(z)
    # busto: leve separacao no centro
    bu=0
    if lado<0: bu=.006*np.exp(-((np.abs(x)-.062)/.034)**2-((z-1.222)/.034)**2)
    y=yy+lado*((D+lado*-1*yy if lado<0 else D-yy)*h*cap+bu*np.clip(h*2,0,1))
    return np.stack([x,y,z+0*x],-1)
_rg=np.random.default_rng(7)
_K=np.array([5,7,8,9,11,13]); _W=np.array([.35,.6,.75,.8,.45,.3]); _F=_rg.uniform(0,6.28,6)
def prega(phi): return (np.cos(phi[...,None]*_K+_F)*_W).sum(-1)/1.55
def saia(p,z,lado):
    p=np.asarray(p,float); z=np.asarray(z,float); th=p*math.pi/2
    n=2.25-.2*sv(ZW-z,0,.12); a=aZ(z); D=fZ(z) if lado<0 else bZ(z)
    phi=np.where(lado<0,th,math.pi-th)
    e=2/n; sx=np.sin(th); cx=np.cos(th)
    x=a*np.sign(sx)*np.abs(sx)**e; yy=ys(z); y=yy+lado*(D+(yy if lado<0 else -yy))*np.abs(cx)**e
    d=np.maximum(ZW-z,0); am=.038*sv(d,.0,.40)+.0025*sv(d,0,.03)
    fr=.0042*sv(d,.0,.018)*(1-sv(d,.05,.17))*np.cos(phi*31+2.2*np.sin(phi*3+1))
    of=am*(prega(phi)-.55)+fr
    nx=sx/np.maximum(a,1e-3); ny=lado*cx/np.maximum(D,1e-3); q=np.hypot(nx,ny)
    return np.stack([x+of*nx/q,y+of*ny/q,z+0*x],-1)
def _ang(v): return v/np.linalg.norm(v,axis=-1,keepdims=True)
class Manga:
    """phi: 0 no ombro, +pi/2 na frente, pi embaixo do braco. s de 0 (cava) a 1 (barra)"""
    def __init__(m,sx,omb,cot,pun,comp=.345):
        m.sx=sx; z=np.r_[np.linspace(ZU,1.262,5)[:-1],np.linspace(1.262,1.345,9)[:-1],np.linspace(1.345,ZS_OMB,8)]
        m.zc=z
        F=tronco(np.full_like(z,sx),z,-1); B=tronco(np.full_like(z,sx),z,1); B[-1]=F[-1]; B[0]=F[0]
        L=np.r_[F[::-1],B[1:]]; d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(L,axis=0),axis=1))]; i=len(z)-1
        m.phi=np.r_[d[:i+1]/d[i]*math.pi,math.pi+(d[i+1:]-d[i])/(d[-1]-d[i])*math.pi]; m.loop=L
        m.omb,m.cot,m.pun=[np.array(q,float) for q in(omb,cot,pun)]; m.comp=comp
    def arco(m,ph): ph=np.mod(ph,2*math.pi); return np.stack([np.interp(ph,m.phi,m.loop[:,i]) for i in range(3)],-1)
    def eixo(m,t): # t em metros a partir do ombro
        l=np.linalg.norm(m.cot-m.omb); d1=_ang(m.cot-m.omb); d2=_ang(m.pun-m.cot); t=np.asarray(t)[...,None]
        q=np.where(t<l,m.omb+d1*t,m.cot+d2*(t-l)); w=sv(t,l-.07,l+.07); return q,_ang(d1*(1-w)+d2*w)
    def __call__(m,ph,s):
        ph,s=np.broadcast_arrays(np.asarray(ph,float),np.asarray(s,float)); t0=.085; t=t0+(m.comp-t0)*np.clip((s-.25)/.75,-.0,1)
        def anel(t):
            c,d=m.eixo(t); up=np.array([m.sx,0,.25]); e1=_ang(up-d*(d@up)[...,None]); e2=np.cross(d,e1); e2=e2*np.sign(-e2[...,1:2]+1e-12)
            f=(t-t0)/(m.comp-t0); rx=.040+.010*f+.0; ry=.052-.001*f; 
            r=1+.05*np.cos(5*ph+1.3+3*f)*sv(f,0,1)+.03*np.cos(9*ph-2*f)*f
            return c+[0,.003,0]+(e1*(np.cos(ph)*rx*r)[...,None]+e2*(np.sin(ph)*ry*r)[...,None]),d
        P1,d1=anel(t)
        w=np.clip(s/.25,0,1); P0=m.arco(ph); R1,dd=anel(np.full(ph.shape,t0))
        topo=(1+np.cos(ph))/2; c0=P0+np.stack([m.sx*(.012+.022*topo),0*ph,.009*topo-.004*(1-topo)],-1)
        c1=R1-dd*(.008+.040*topo)[...,None]
        w=w[...,None]; Bz=(1-w)**3*P0+3*(1-w)**2*w*c0+3*(1-w)*w*w*c1+w**3*R1
        fr=.0016*np.cos(ph*22)*np.exp(-((w[...,0]-.12)/.12)**2)*topo*np.minimum(w[...,0]*12,1); Bz=Bz+np.stack([m.sx*fr,0*fr,fr],-1)
        return np.where(s[...,None]<.25,Bz,P1)
# ------------------------------------------------------------------ planificacao por comprimento de arco
class Molde:
    def __init__(m,f,pa,pb,ta,tb,n=141,k=181,pc=0.0,reto=False):
        """f(p,t)->3D. planifica: v=arco em t, u=arco em p"""
        p=np.linspace(pa,pb,n); t=np.linspace(ta,tb,k); m.f=f; G=f(p[:,None]*np.ones(k),np.ones((n,1))*t)
        du=np.linalg.norm(np.diff(G,axis=0),axis=-1); U=np.r_[np.zeros((1,k)),np.cumsum(du,0)]
        ic=np.interp(pc,p,np.arange(n)); i0=int(ic); U-=U[i0]+(U[min(i0+1,n-1)]-U[i0])*(ic-i0)
        if reto: U=np.tile(U.mean(1,keepdims=True),(1,k))
        dv=np.linalg.norm(np.diff(G,axis=1),axis=-1).mean(0); V=np.r_[0,np.cumsum(dv)]; V=np.tile(V,(n,1))
        m.p,m.t,m.U,m.V=p,t,U,V
        R=RegularGridInterpolator
        m.iu=R((p,t),U,bounds_error=False,fill_value=None); m.v1=V[0]
    def uv(m,p,t): p,t=np.broadcast_arrays(np.asarray(p,float),np.asarray(t,float)); return np.stack([m.iu(np.stack([p,t],-1)).reshape(p.shape),np.interp(t,m.t,m.v1)],-1)
    def pt(m,uv):
        uv=np.asarray(uv,float); t=np.interp(uv[:,1],m.v1,m.t); p=np.empty(len(uv)); ft=(t-m.t[0])/(m.t[-1]-m.t[0])*(len(m.t)-1); i=np.clip(ft.astype(int),0,len(m.t)-2); w=ft-i
        for j in range(len(uv)):
            c=m.U[:,i[j]]*(1-w[j])+m.U[:,i[j]+1]*w[j]; p[j]=np.interp(uv[j,0],c,m.p)
        return p,t
    def sobe(m,uv): return m.f(*m.pt(uv))
# ------------------------------------------------------------------ rasgos
def rasga(pts,rng,amp=.006,passo=.006,fecha=True):
    """transforma um contorno liso em borda esfiapada (dentes irregulares em varias escalas)"""
    L=LineString(np.r_[pts,pts[:1]] if fecha else pts); n=max(int(L.length/passo),8); q=[]; s=0
    while s<L.length: q.append(s); s+=passo*rng.choice([.6,.8,1,1.4,2.2],p=[.25,.25,.25,.15,.1])
    if not fecha: q.append(L.length)
    P=np.array([L.interpolate(s).coords[0] for s in q]); T=np.array([np.subtract(L.interpolate(min(s+.002,L.length)).coords[0],L.interpolate(max(s-.002,0)).coords[0]) for s in q]); T/=np.linalg.norm(T,axis=1,keepdims=True)+1e-9
    N=np.c_[-T[:,1],T[:,0]]; m=len(P); lento=np.interp(np.arange(m),np.arange(0,m+6,5),rng.normal(0,.7,len(np.arange(0,m+6,5))))
    d=amp*(lento*.55+np.where(np.arange(m)%2==0,1,-1)*rng.uniform(.1,1,m)*.55)
    if not fecha: d[0]=d[-1]=0
    return P+N*d[:,None]
def limpo(g):
    g=g.buffer(0); 
    if isinstance(g,MultiPolygon): g=max(g.geoms,key=lambda q:q.area)
    return g
def im(pts,ox,oy,k): # ponto do recorte ampliado -> pixel da prancha
    return [(x/k+ox,y/k+oy) for x,y in pts]
def frente(px): return np.array([((x-303)*K,(1000-y)*K) for x,y in px])
def tras(px): return np.array([(-(x-1226)*K,(1000-y)*K) for x,y in px])
B=2.9/1.0244
PEITO=frente(im([(416,655),(424,612),(434,612),(436,660),(440,690),(447,735),(470,757),(500,780),(519,830),(521,900),(517,960),(498,1010),(470,1082),(430,1117),(395,1115),(350,1080),(320,1030),(302,950),(310,850),(345,782),(400,742),(418,700)],180,5,3.4))
COSTA1=tras(im([(1780,650),(1805,625),(1822,640),(1832,690),(1880,760),(1932,800),(1945,880),(1940,960),(1950,1020),(1915,1075),(1885,1097),(1850,1060),(1830,1000),(1810,930),(1800,850),(1815,770),(1790,700)],1070-1496/3.4,5,3.4))
COSTA2=tras(im([(2215,680),(2235,690),(2232,760),(2226,840),(2228,940),(2220,1000),(2190,1060),(2165,1072),(2140,1030),(2133,950),(2150,900),(2172,830),(2170,760),(2195,710)],1070-1496/3.4,5,3.4))
ZIPER=tras(im([(2012,600),(2026,598),(2030,660),(2029,720),(2023,760),(2018,720),(2014,660)],1070-1496/3.4,5,3.4))
SF=[frente(im(q,130,390,B)) for q in(
 [(322,-22),(340,-10),(360,15),(350,62),(335,88),(318,52),(312,10)],
 [(553,92),(566,120),(602,166),(570,218),(542,170)],
 [(415,398),(446,470),(422,545),(392,515),(368,488),(382,430)],
 [(245,428),(262,520),(236,615),(221,560),(232,470)],
 [(733,485),(752,560),(736,615),(720,540)],
 [(297,566),(330,655),(346,750),(338,900),(330,1400),(240,1400),(256,1000),(266,800),(285,700)],
 [(690,615),(722,690),(727,800),(722,1000),(735,1400),(645,1400),(655,1000),(650,790),(668,700)])]
ob=1050-1624/2.9
ST=[tras(im(q,ob,390,B)) for q in(
 [(1962,35),(2006,58),(1997,150),(1972,205),(1945,160),(1938,82)],
 [(2190,55),(2222,95),(2196,138),(2170,100)],
 [(1905,566),(1940,700),(1946,830),(1932,900),(1935,1400),(1845,1400),(1850,900),(1860,700),(1870,625)],
 [(2260,566),(2308,700),(2322,850),(2330,1000),(2335,1400),(2245,1400),(2250,1000),(2240,850),(2246,700)],
 [(2340,238),(2362,300),(2360,402),(2335,330)],
 [(1815,278),(1823,312),(1806,385),(1797,330)])]
def barra(rng,ua,ub,vbase,dens=1.0):
    """linha da barra em pontas compridas; devolve pontos (u, v) com v para baixo = menor"""
    P=[]; u=ua
    while u<ub:
        w=rng.choice([.014,.024,.040,.055],p=[.3,.3,.25,.15])*rng.uniform(.8,1.25); fundo=rng.choice([.02,.05,.08,.115],p=[.25,.3,.27,.18])*rng.uniform(.7,1.25); topo=rng.choice([.005,.03,.065],p=[.45,.35,.2])*rng.uniform(.5,1.3)
        P+= [(u,topo),(u+w*rng.uniform(.10,.25),-fundo*rng.uniform(.05,.35)),(u+w*rng.uniform(.30,.48),-fundo*.62),(u+w*rng.uniform(.52,.62),-fundo),(u+w*rng.uniform(.66,.74),-fundo*.55),(u+w*rng.uniform(.80,.92),-fundo*rng.uniform(-.1,.35))]; u+=w
    P=np.array(P); P=P[P[:,0]<ub-.002]; P[0,0]=ua; P=np.r_[P,[(ub,rng.uniform(-.02,.01))]]; P[:,1]+=vbase(P[:,0]); return P
class Painel: pass
def paineis(omb,cot,pun,semente=3):
    """omb,cot,pun: juntas dos bracos em pe (dict _e/_d). devolve lista de paineis com poligono em coordenadas do molde (metros)"""
    rng=np.random.default_rng(semente); R=[]
    zc=Manga(1,omb['_e'],cot['_e'],pun['_e']).zc
    def borda(m,ps,ts): return m.uv(np.array(ps),np.array(ts))
    zl=np.linspace(ZW,ZU,13); pw=np.linspace(-1,1,45)
    for lado,nome in((-1,'corpo_f'),(1,'corpo_t')):
        f=lambda p,z,l=lado: tronco(p,z,l)
        m=Molde(f,-1,1,ZW,1.445)
        def px(x,z): # p a partir de x
            xm=np.minimum(aZ(z),xcava(z)); k=1-.38*sv(z,ZU-.02,1.33); return np.arcsin(np.clip(x/xm*np.sin(math.pi/2*k),-1,1))/(math.pi/2*k)
        xo=np.linspace(.1483,.075,9); dec=(1.381 if lado<0 else 1.408)
        xn=np.linspace(.075,-.075,19)[1:-1]; zn=dec+(1.4165-dec)*np.abs(xn/.075)**2.2
        C=[]; fix=[]
        C+=list(borda(m,pw,np.full(45,ZW)))[:-1]
        C+=list(borda(m,np.ones(13),zl))[:-1]
        C+=list(borda(m,np.ones(len(zc)),zc))[:-1]
        zo=np.minimum(zs(xo),1.4165); zo[0]=ZS_OMB; C+=list(borda(m,np.r_[1,px(xo[1:],zo[1:])],zo))
        C+=list(borda(m,px(xn,zn),zn))
        C+=list(borda(m,np.r_[px(-xo[::-1][:-1],zo[::-1][:-1]),-1],zo[::-1]))[:-1]
        C+=list(borda(m,-np.ones(len(zc)),zc[::-1]))[:-1]
        C+=list(borda(m,-np.ones(13),zl[::-1]))[:-1]
        g=Polygon(C); assert g.is_valid,nome
        fur=[PEITO] if lado<0 else [COSTA1,COSTA2,ZIPER]
        for i,h in enumerate(fur):
            fino=lado>0 and i==2
            uv=m.uv(px(h[:,0],h[:,1]),h[:,1]); uv=np.array([LineString(np.r_[uv,uv[:1]]).interpolate(s).coords[0] for s in np.arange(0,Polygon(uv).length,.008)])
            g=g.difference(limpo(Polygon(rasga(uv,rng,.0015 if fino else .0065,.006))))
        for _ in range(9): # furinhos de traca
            c=rng.uniform([-.10,.03],[.10,.24]); g=furo(g,c,rng,rng.uniform(.0025,.006))
        pr=[(.126,1.31),(.101,1.288),(.087,1.25),(.078,1.20),(.068,1.14),(.062,1.088)] if lado<0 else [(.126,1.30),(.096,1.26),(.076,1.18),(.060,1.088)]
        cs=[np.array([m.uv(px(a*sx,b),b).ravel() for a,b in pr]) for sx in(1,-1)]+[np.array([m.uv(0.,b).ravel() for b in np.linspace(ZW,1.40,12)])]
        R.append(dict(nome=nome,m=m,pol=limpo(g),borda=np.array(C),cost=cs))
    zsk=np.r_[np.linspace(ZW,1.0,9)[:-1],np.linspace(1.0,.60,24)]
    for lado,nome in((-1,'saia_f'),(1,'saia_t')):
        f=lambda p,d,l=lado: saia(p,ZW-np.asarray(d,float),l)
        m=Molde(f,-1,1,0,.80,n=361)
        hem=lambda z0: None
        pu=lambda x,z: np.sign(x)*np.arcsin(np.clip(np.abs(x)/aZ(z),0,1)**((2.25-.2*sv(ZW-z,0,.12))/2))/(math.pi/2)
        C=list(borda(m,np.sign(pw)*np.arcsin(np.abs(np.sin(pw*math.pi/2))**(2.25/2))/(math.pi/2),np.zeros(45)))  # cintura, nos mesmos pontos do corpo
        vb=m.uv(0,ZW-.415)[1]; ua=m.uv(-1,ZW-.415)[0]; ub=m.uv(1,ZW-.415)[0]
        desce=list(borda(m,np.ones(len(zsk)),ZW-zsk))[1:]; sobe=list(borda(m,-np.ones(len(zsk)),ZW-zsk))[1:][::-1]
        b=barra(rng,ua+.004,ub-.004,lambda u:np.full_like(u,0.)); b[:,1]=vb-b[:,1]
        b=rasga(b[::-1],rng,.0035,.007,False)
        g=limpo(Polygon(C+desce+list(b)+sobe))
        for i,h in enumerate(SF if lado<0 else ST):
            if Polygon(h).area>.02: c=np.median(h[:,0]); f_=1+.62*np.clip((.70-h[:,1])/.15,0,1); h=np.c_[c+(h[:,0]-c)*f_,h[:,1]]
            uv=m.uv(pu(h[:,0],h[:,1]),ZW-h[:,1]); uv=np.array([LineString(np.r_[uv,uv[:1]]).interpolate(s).coords[0] for s in np.arange(0,Polygon(uv).length,.010)])
            g=g.difference(limpo(Polygon(rasga(uv,rng,.0075,.007))))
        for sg in(-1,1): # fenda lateral, do lado de ca da costura
            z=np.array([.69,.60,.50,.44,.30]); w=np.array([.012,.034,.046,.052,.07]); 
            u1=m.uv(np.full(5,sg*1.03),ZW-z); u2=u1.copy(); u2[:,0]-=sg*w; h=np.r_[u1,u2[::-1]]; h=np.array([LineString(np.r_[h,h[:1]]).interpolate(s).coords[0] for s in np.arange(0,Polygon(h).length,.010)])
            g=g.difference(limpo(Polygon(rasga(h,rng,.006,.007))))
        for _ in range(46): # rendado perto da barra
            u=rng.uniform(ua,ub); g=furo(g,(u,vb+rng.normal(-.035,.035)),rng,rng.uniform(.003,.0075),alto=1.8)
        for _ in range(7): g=furo(g,(rng.uniform(ua*.7,ub*.7),rng.uniform(.1,.5)),rng,rng.uniform(.003,.006))
        R.append(dict(nome=nome,m=m,pol=limpo(g),borda=np.array(C+desce+sobe),cost=[np.array([m.uv(q,d).ravel() for d in np.linspace(0,.78,40)]) for q in(0.,.37,-.37)]))
    for a,sx in(('_e',1),('_d',-1)):
        M=Manga(sx,omb[a],cot[a],pun[a]); f=lambda q,s,M=M: M(q+math.pi,s)   # q em [-pi,pi], costura embaixo do braco
        m=Molde(f,-math.pi,math.pi,0,1)
        q=np.r_[M.phi[M.phi>=math.pi-1e-9]-math.pi-math.pi*0, ]  # de tras: phi pi..2pi -> q 0..pi
        ph=M.phi; qq=np.where(ph<=math.pi+1e-9,ph,ph)-math.pi     # phi 0..2pi -> q -pi..pi ; costura no OMBRO?
        # costura embaixo do braco: q=0 corresponde a phi=pi; cortamos em phi=pi e recentramos em phi=0
        f=lambda q,s,M=M: M(q,s); m=Molde(f,-math.pi,math.pi,0,1)
        q=np.r_[ph[ph>math.pi+1e-9]-2*math.pi,ph[ph<=math.pi+1e-9]]; q=np.r_[-math.pi,q]; q=np.unique(np.round(q,9)); q[0]=-math.pi; q[-1]=math.pi
        ss=np.linspace(0,.80,15)
        C=list(borda(m,q,np.zeros(len(q)))); desce=list(borda(m,np.full(15,math.pi),ss))[1:]; sobe=list(borda(m,np.full(15,-math.pi),ss))[1:][::-1]
        vb=m.uv(0,.90)[1]; ua,ub=m.uv(-math.pi,.90)[0],m.uv(math.pi,.90)[0]
        b=barra(rng,ua+.003,ub-.003,lambda u:0*u); b[:,1]=vb-b[:,1]*1.0; b=rasga(b[::-1],rng,.003,.006,False)
        g=limpo(Polygon(C+desce+list(b)+sobe))
        # janela no alto, por fora, mostrando o umero; e fenda de baixo ate a barra
        v=lambda s:np.interp(s,[0,1],[0,1])
        def hp(L): uv=m.uv(np.array([x for x,_ in L]),np.array([y for _,y in L])); return np.array([LineString(np.r_[uv,uv[:1]]).interpolate(s).coords[0] for s in np.arange(0,Polygon(uv).length,.008)])
        for h in([(-.25,.10),(.15,.13),(.55,.24),(.72,.36),(.45,.47),(.10,.53),(-.30,.46),(-.62,.35),(-.50,.20)],[(.0,.60),(.35,.70),(.70,.80),(.95,1.2),(-.85,1.2),(-.60,.80),(-.35,.70)]):
            g=g.difference(limpo(Polygon(rasga(hp(h),rng,.006,.006))))
        for _ in range(12): g=furo(g,(rng.uniform(ua,ub)*.9,rng.uniform(.12,vb)),rng,rng.uniform(.0025,.006),alto=1.6)
        R.append(dict(nome='manga'+a,m=m,pol=limpo(g),borda=np.array(C+desce+sobe),cost=[]))
    for r in R: detalhe(r)
    return R
def _den(L,d):
    L=np.asarray(L,float); o=[L[-1:]]
    for a,b in zip(L[:-1],L[1:]): k=max(int(np.linalg.norm(b-a)/d),1); o.append(a+(b-a)*(np.arange(k)/k)[:,None])
    return np.concatenate(o)
def detalhe(r):
    """pontos da borda rasgada e linhas de costura, para a pintura"""
    b=r['borda']; d=np.concatenate([_den(c.coords,.0012) for c in [r['pol'].exterior]+list(r['pol'].interiors)]); cost=[]
    if len(b)>2:
        f=np.r_[b,b[:1]]; seg=[_den(f[i:i+2],.0012) for i in range(len(b)) if np.linalg.norm(f[i+1]-f[i])<.06]; s=np.concatenate(seg); d=d[cKDTree(s).query(d)[0]>.0025]; cost.append((s,'borda'))
    r['dens']=d if len(d) else np.array([[9.,9.]]); r['cost']=cost+[(_den(c,.0008),'dentro') for c in r.get('cost',[])]
def furo(g,c,rng,r,alto=1.3):
    n=rng.integers(6,10); t=np.linspace(0,2*math.pi,n,endpoint=False)+rng.uniform(0,.3,n); q=r*rng.uniform(.55,1.25,n)
    h=Polygon(np.c_[c[0]+q*np.cos(t),c[1]+alto*q*np.sin(t)])
    if g.contains(h.buffer(.0035)): return g.difference(h)
    return g
def reamostra(anel,passo,fixos):
    """reduz um contorno mantendo os pontos de costura (fixos) e as pontas"""
    P=np.array(anel.coords)[:-1]
    if fixos is not None and len(fixos): # devolve pontos de costura que a booleana descartou por serem colineares
        KD=cKDTree
        fal=fixos[KD(P).query(fixos)[0]>1e-7]; A=P; B=np.roll(P,-1,0); D=B-A; L2=(D**2).sum(1)+1e-18; ins=[]
        for q in fal:
            h=((q-A)*D).sum(1)/L2; d=np.linalg.norm(A+np.clip(h,0,1)[:,None]*D-q,axis=1); i=int(d.argmin())
            if d[i]<2e-6 and 0<h[i]<1: ins.append((i,h[i],q))
        for i,h,q in sorted(ins,key=lambda t:(-t[0],-t[1])): P=np.insert(P,i+1,q,0)
    if fixos is not None and len(fixos):
        fx=cKDTree(fixos).query(P)[0]<1e-7
    else: fx=np.zeros(len(P),bool)
    if fx.any(): P=np.roll(P,-int(np.argmax(fx)),0); fx=np.roll(fx,-int(np.argmax(fx)))
    out=[]; cor=[]; idx=list(np.where(fx)[0])
    def trecho(Q): # entre fixos: simplifica
        L=LineString(Q).simplify(passo*.22); q=np.array(L.coords); r=[q[0]]
        for a,b in zip(q[:-1],q[1:]):
            k=max(int(round(np.linalg.norm(b-a)/passo)),1)
            for j in range(1,k+1): r.append(a+(b-a)*j/k)
        return np.array(r)
    if not idx:
        q=trecho(np.r_[P,P[:1]])[:-1]; return q,np.zeros(len(q),bool)
    for a,b in zip(idx,idx[1:]+[idx[0]+len(P)]):
        Q=np.array([P[i%len(P)] for i in range(a,b+1)])
        if b-a==1 : out.append(Q[:1]); cor.append([True]); continue
        q=trecho(Q)[:-1]; out.append(q); cor.append([True]+[False]*(len(q)-1))
    return np.concatenate(out),np.concatenate(cor)
def malha(R,passo,borda,sub=None):
    """triangula todos os paineis. devolve uv por vertice, tri, painel, se e borda rasgada"""
    V=[];T=[];Pn=[];Uv=[];Torn=[];off=0; pd,bd=passo,borda
    for ip,r in enumerate(R):
        passo=pd[r['nome'][:4]] if isinstance(pd,dict) else pd; borda=bd[r['nome'][:4]] if isinstance(bd,dict) else bd
        g=r['pol']; rings=[g.exterior]+list(g.interiors); pts=[];tr=[];ed=[];n=0
        for c in rings:
            if Polygon(c).area<(borda*.55)**2*.9: continue
            q,fx=reamostra(c,min(borda,max(LineString(c).length/10,.0022)),r['borda'])
            if len(q)<3: continue
            pts.append(q); tr.append(~fx); ed+=[(n+i,n+(i+1)%len(q)) for i in range(len(q))]; n+=len(q)
        P=np.concatenate(pts); nb=len(P); tr=np.concatenate(tr)
        x0,y0,x1,y1=g.bounds; h=passo*.866; rng=np.random.default_rng(ip)
        gx=np.arange(x0,x1,passo); gy=np.arange(y0,y1,h); X=np.array([(x+(passo/2 if j%2 else 0),y) for j,y in enumerate(gy) for x in gx])+rng.uniform(-.12,.12,(len(gx)*len(gy),2))*passo
        I=shapely.contains_xy(g,X[:,0],X[:,1]); X=X[I]
        # distancia a borda: pontos densos
        dens=np.concatenate([np.array([LineString(c).interpolate(s).coords[0] for s in np.arange(0,LineString(c).length,borda*.5)]) for c in rings])
        X=X[cKDTree(dens).query(X)[0]>passo*.45]; P=np.r_[P,X]
        vo,eo,fo,ov,oe,of=delaunay_2d_cdt([Vector(p) for p in P],ed,[],0,1e-9)
        Q=np.array([tuple(v) for v in vo]); F=np.array([f for f in fo if len(f)==3]); cen=Q[F].mean(1); F=F[shapely.contains_xy(g,cen[:,0],cen[:,1])]
        a=Q[F]; ar=cz(a[:,1]-a[:,0],a[:,2]-a[:,0]); F=F[np.abs(ar)>1e-10]; ar=ar[np.abs(ar)>1e-10]; F[ar<0]=F[ar<0][:,::-1]
        torn=np.array([any(i<nb and tr[i] for i in o) if len(o) else True for o in ov])
        usa=np.unique(F); mp=-np.ones(len(Q),int); mp[usa]=np.arange(len(usa)); Q=Q[usa]; F=mp[F]; torn=torn[usa]
        V.append(r['m'].sobe(Q)); Uv.append(Q); T.append(F+off); Pn.append(np.full(len(Q),ip)); Torn.append(torn); off+=len(Q)
    return np.concatenate(V),np.concatenate(T),np.concatenate(Uv),np.concatenate(Pn),np.concatenate(Torn)
def unica(v,T):
    """so a peca principal: retalho solto cairia no chao"""
    l=solda(v,T)[2]; f=l[T]; E=np.r_[f[:,:2],f[:,1:]]; n=l.max()+1; _,c=connected_components(coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(n,n)),directed=False); k=c[f[:,0]]; return T[k==np.bincount(k).argmax()]
def orienta(v,T,pn,R,Jt):
    """deixa todos os triangulos virados para fora no repouso"""
    T=T.copy()
    for ip,r in enumerate(R):
        k=pn[T[:,0]]==ip; f=T[k]; a=v[f]; n=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0])
        if r['nome'].startswith('manga'): s=r['nome'][5:]; c=(Jt['ombro'][s]+Jt['cotov'][s])/2; q=a.mean(1)-c; d=Jt['cotov'][s]-Jt['ombro'][s]; d=d/np.linalg.norm(d); q=q-np.outer(q@d,d)
        else: q=a.mean(1)*[1,1,0]
        if (n*q).sum()<0: T[k]=f[:,::-1]
    return T
def cz(a,b): return a[:,0]*b[:,1]-a[:,1]*b[:,0]
def solda(V,T,eps=3e-4):
    pr=cKDTree(V).query_pairs(eps,output_type='ndarray'); n,l=connected_components(coo_matrix((np.ones(len(pr)),(pr[:,0],pr[:,1])),shape=(len(V),)*2),directed=False)
    W=np.zeros((n,3)); np.add.at(W,l,V); W/=np.bincount(l)[:,None]; F=l[T]; F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]; return W,F,l

# parte 3: volumes de colisao e simulacao do pano
def _rev(P,eixo,n,dirs,inf,ref=None):
    """casca ao redor de uma nuvem: fatias ao longo do eixo, funcao suporte em cada fatia"""
    e=uni(eixo); a=np.cross(e,[0,0,1.] if abs(e[2])<.9 else [0,1.,0]); a=uni(a); b=np.cross(e,a); h=P@e; lo,hi=h.min(),h.max(); th=np.linspace(0,2*math.pi,dirs,endpoint=False)
    D=np.cos(th)[:,None]*a+np.sin(th)[:,None]*b; L=np.linspace(lo,hi,n); pas=(hi-lo)/(n-1); V=[]; W=[]
    for l in L:
        m=np.abs(h-l)<=pas*.75; Q=P[m] if m.sum()>3 else P[np.argsort(np.abs(h-l))[:6]]
        c=(Q.min(0)+Q.max(0))/2; c=c+e*(l-c@e); s=((Q-c)@D.T).max(0)+inf
        V.append(c+D*np.minimum(s,np.roll(s,1)*1.3)[:,None])
    V=np.array(V); V[0]-=e*inf; V[-1]+=e*inf; n_=dirs; F=[]
    for i in range(n-1):
        for j in range(n_): F.append((i*n_+j,i*n_+(j+1)%n_,(i+1)*n_+(j+1)%n_,(i+1)*n_+j))
    F.append(tuple(range(n_))[::-1]); F.append(tuple((n-1)*n_+j for j in range(n_))); return V.reshape(-1,3),F
class Colisor:
    def __init__(s,e,inf=.0025,sap=None):
        s.e=e; s.lista=[]
        P=e.P; g=lambda *n:P[np.isin(e.g,[i for k,i in e.idx.items() if k in n])]
        caixa=[k for k in e.idx if k.startswith(('cost','T'))]+['esterno']; Z=[0,0,1]; J=e.J
        q=g(*caixa); s.add('caixa',q[q[:,2]<.50],Z,15,20,inf)
        s.add('caixa',q[q[:,2]>.44],Z,6,20,inf)
        for a in('_e','_d'):
            sx=1 if a=='_e' else -1
            s.add('clav'+a,g('clav'+a),[1,0,0],7,8,inf); s.add('escap'+a,g('escap'+a),Z,7,12,inf)
            s.add('umero'+a,g('umero'+a),J['cotov'+a]-J['ombro'+a],9,8,inf); s.add('ulna'+a,g('ulna'+a),J['punho'+a]-J['cotov'+a],6,8,inf); s.add('radio_'+a,g('radio'+a),J['punho'+a]-J['cotov'+a],6,8,inf)
            s.add('carpo'+a,g('carpo'+a,*['mc%d'%i+a for i in range(2,6)]),Z,4,8,inf)
            s.add('femur'+a,g('femur'+a),J['joelho'+a]-J['quadril'+a],10,8,inf); s.add('patela'+a,g('patela'+a),Z,4,8,inf); s.add('tibia'+a,g('tibia'+a,'fibula'+a),J['tornoz'+a]-J['joelho'+a],8,10,inf); s.add('pe'+a,sap[a] if sap else g('pe'+a),[0,1,0],7,10,inf)
        q=g('bacia','sacro')
        for a,b in((.03,.11),(-.05,.04)):
            s.add('bacia',q[(q[:,2]>a)&(q[:,2]<b)],Z,6,20,inf)
        s.add('lombar',g('L1','L2','L3','L4','L5'),Z,6,10,inf); s.add('cervical',g(*['C%d'%i for i in range(1,8)]),Z,6,8,inf); s.add('cranio',g('cranio','mandibula'),Z,8,14,inf)
        F=[];o=0; s.g=[]
        for n,V,f in s.lista: F+=[tuple(i+o for i in q) for q in f]; o+=len(V); s.g+=[n]*len(V)
        s.F=F; s.V=np.concatenate([v for _,v,_ in s.lista]); s.g=np.array(s.g)
    def add(s,n,P,e,k,d,i): V,F=_rev(P,e,k,d,i); s.lista.append((n,V,F))
    def pose(s):
        """usa as transformacoes da ultima e.pose()"""
        e=s.e; T=e.T; out=np.empty_like(s.V); J=e.J
        ct=np.array([J['T%d'%i][2] for i in range(1,13)]); Rs=[e.col['T%d'%i] for i in range(1,13)]
        for n in dict.fromkeys(s.g):
            m=s.g==n; q=s.V[m]
            if n=='caixa':
                z=q[:,2]+np.clip(-q[:,1],0,.1)*.35; u=5.5+(np.interp(z,ct[::-1],np.arange(12)[::-1].astype(float))-5.5)*.75; lo=np.clip(np.floor(u).astype(int),0,10); w=u-lo; o=0
                for k in range(12): o=o+(q@Rs[k][0].T+Rs[k][1])*(((lo==k)*(1-w)+(lo+1==k)*w)[:,None])
                out[m]=o
            elif n in('lombar','cervical'):
                N=['L%d'%i for i in range(1,6)] if n=='lombar' else ['C%d'%i for i in range(1,8)]; c=np.array([J[k][2] for k in N]); u=np.interp(q[:,2],c[::-1],np.arange(len(N))[::-1].astype(float)); lo=np.clip(np.floor(u).astype(int),0,len(N)-2); w=u-lo; o=0
                for k in range(len(N)): o=o+(q@T[N[k]][0].T+T[N[k]][1])*(((lo==k)*(1-w)+(lo+1==k)*w)[:,None])
                out[m]=o
            elif n.startswith('radio_'): A=T['carpo'+n[6:]]; U=T['ulna'+n[6:]]; h=(q-J['cotov'+n[6:]])@uni(J['punho'+n[6:]]-J['cotov'+n[6:]]); w=np.clip(h/.2,0,1)[:,None]; out[m]=(q@U[0].T+U[1])*(1-w)+(q@A[0].T+A[1])*w
            else: out[m]=q@T[n][0].T+T[n][1]
        return out

# parte 4: gola, cinto, fivela, broche e sapatos (repouso = pose em pe da prancha)
def grade(f,us,vs,fecha_u=False,inv=False):
    """malha em grade + uv em metros. f(u,v)->3D"""
    U,V=np.meshgrid(us,vs,indexing='ij'); P=f(U,V); n,m=U.shape
    du=np.linalg.norm(np.diff(P,axis=0),axis=-1).mean(1); dv=np.linalg.norm(np.diff(P,axis=1),axis=-1).mean(0)
    uv=np.stack(np.meshgrid(np.r_[0,np.cumsum(du)],np.r_[0,np.cumsum(dv)],indexing='ij'),-1)
    F=[]
    for i in range(n-1):
        for j in range(m-1): a,b,c,d=i*m+j,(i+1)*m+j,(i+1)*m+j+1,i*m+j+1; F+= [(a,b,c),(a,c,d)]
    F=np.array(F); uv=uv.reshape(-1,2)
    if inv: F=F[:,::-1]; uv=uv*[-1,1]
    return P.reshape(-1,3),F,uv
def tampa(P,inv=False):
    """leque plano de um contorno, uv por projecao"""
    c=P.mean(0); a=P[0]-c; a/=np.linalg.norm(a); n=np.zeros(3)
    for i in range(len(P)): n+=np.cross(P[i]-c,P[(i+1)%len(P)]-c)
    n/=np.linalg.norm(n); b=np.cross(n,a); V=np.r_[P,[c]]; k=len(P); F=np.array([(i,(i+1)%k,k) for i in range(k)]); uv=np.c_[(V-c)@a,(V-c)@b]
    if inv: F=F[:,::-1]; uv=uv*[-1,1]
    return V,F,uv
class Junta:
    def __init__(s): s.V=[];s.F=[];s.uv=[];s.ch=[];s.mat=[];s.nome=[];s.n=0;s.c=0;s.info=[]
    def poe(s,V,F,uv,mat,nome,**k):
        s.V.append(np.asarray(V,float)); s.F.append(np.asarray(F)+s.n); s.uv.append(np.asarray(uv,float)); s.ch.append(np.full(len(F),s.c)); s.n+=len(V); s.info.append(dict(mat=mat,nome=nome,**k)); s.c+=1; return s.c-1
    def fim(s): return np.concatenate(s.V),np.concatenate(s.F),np.concatenate(s.uv),np.concatenate(s.ch),s.info
# ---------------------------------------------------------------- gola: duas metades de pontas redondas
def _sup(x,z,lado): # ponto na superficie do corpo por (x,z)
    xm=np.minimum(aZ(z),xcava(z)); k=1-.38*sv(z,ZU-.02,1.33); p=np.arcsin(np.clip(x/xm*np.sin(math.pi/2*k),-1,1))/(math.pi/2*k); return tronco(p,z,lado)
def molde_gola(sx):
    # interno: decote; externo: linha da prancha. s: 0 centro da frente .. 1 centro das costas
    def cam(pts): # pts (x,z,lado) -> curva 3D
        P=np.array([_sup(np.array(x),np.array(min(z,zs(x)-.0004)),l) for x,z,l in pts]); return P
    zi=lambda x,c:c+(1.4165-c)*np.abs(x/.075)**2.2
    xi=np.linspace(0.004,.0745,9); I=[(x,zi(x,1.381),-1) for x in xi]+[(x,zi(x,1.408),1) for x in xi[::-1]]
    E=[(.006,1.372,-1),(.018,1.360,-1),(.036,1.3535,-1),(.058,1.3535,-1),(.078,1.3625,-1),(.093,1.378,-1),(.104,1.395,-1),(.1085,1.4075,-1),(.1075,1.4055,1),(.101,1.399,1),(.090,1.390,1),(.074,1.3815,1),(.056,1.377,1),(.038,1.3765,1),(.022,1.381,1),(.0105,1.390,1),(.005,1.398,1)]
    PI,PE=cam(I),cam(E)
    def curva(P,k): # ombro sempre em s=.5, para a gola nao torcer
        d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; h=(d[k-1]+d[k])/2; d=np.where(d<h,d/h*.5,.5+(d-h)/(d[-1]-h)*.5); return [PchipInterpolator(d,P[:,i]) for i in range(3)]
    ci,ce=curva(PI,9),curva(PE,8)
    # superficie densa do corpo para assentar a gola
    zz=np.linspace(1.30,1.4165,110); pp=np.linspace(-1,1,181); G=np.concatenate([tronco(pp[:,None]*np.ones(110),np.ones((181,1))*zz,l).reshape(-1,3) for l in(-1,1)])
    G=G[G[:,2]<=zs(G[:,0])+1e-6]; T=cKDTree(G); cen=np.array([0,.01,1.30])
    def f(s,r):
        s,r=np.broadcast_arrays(np.asarray(s,float),np.asarray(r,float)); a=np.stack([c(s) for c in ci],-1); b=np.stack([c(s) for c in ce],-1)
        P=a+(b-a)*r[...,None]; d,i=T.query(P.reshape(-1,3),k=90); w=np.exp(-((d-d[:,:1])/.0045)**2); w/=w.sum(1,keepdims=True); Q=(G[i]*w[...,None]).sum(1).reshape(P.shape)
        n=Q-cen; n/=np.linalg.norm(n,axis=-1,keepdims=True)
        # dobra junto ao decote (pe de gola) e leve ondulacao da borda
        h=.0062+.0070*np.exp(-(r/.16)**2)+.0016*np.sin(s*19+1)*r**2+.0012*np.sin(s*43)*r**3
        P=P*.12+Q*.88+n*h[...,None]; P[...,0]*=sx; return P
    return f
def painel_gola(sx,rng):
    f=molde_gola(sx); m=Molde(f,0,1,0,1,n=121,k=41,reto=True)
    a=np.linspace(0,1,40); C=np.r_[m.uv(a,0*a),m.uv(0*a+1,a)[1:],m.uv(a[::-1],0*a+1)[1:],m.uv(0*a,a[::-1])[1:-1]]
    borda=m.uv(a,0*a)
    ext=np.r_[m.uv(0*a[:4]+.0,a[::-10][:4][::-1]*0+np.linspace(.2,.9,4)),m.uv(a,0*a+.985),m.uv(0*a[:4]+1,np.linspace(.9,.2,4))]
    g=Polygon(C); roi=[]
    # roido: mordidas irregulares na borda de fora
    L=m.uv(a,0*a+1.0); per=np.linalg.norm(L[-1]-L[0]); 
    ln=LineString(L); s=.004
    while s<ln.length-.004:
        c=ln.interpolate(s); r=rng.choice([.0014,.0026,.0055],p=[.55,.3,.15]); q=rng.uniform(0,6.28,1)[0]; t=np.linspace(0,6.283,7,endpoint=False)+q; k=r*rng.uniform(.6,1.3,7)
        g=g.difference(Polygon(np.c_[c.x+k*np.cos(t),c.y+k*np.sin(t)])); s+=rng.choice([.004,.008,.018])*rng.uniform(.7,1.3)
    # furos da prancha: dois na frente e um atras de cada lado
    for (sc,rc,rr) in((.20,.55,.0048),(.30,.72,.0022),(.74,.62,.0038)): 
        c=m.uv(sc+rng.uniform(-.02,.02),rc+rng.uniform(-.08,.08)); g=furo(g,c,rng,rr,1.2)
    return dict(nome='gola'+('_e' if sx>0 else '_d'),m=m,pol=limpo(g),borda=np.array([[9e9,9e9]]))
# ---------------------------------------------------------------- cinto
ZB,HB=1.0885,.0325
def anel_cinto(u,off): # u em [0,1): 0 = frente, cresce para a esquerda dela
    th=np.asarray(u)*2*math.pi; n=2.25; e=2/n; s,c=np.sin(th),np.cos(th); a=aZ(ZW); D=np.where(c>0,fZ(ZW),bZ(ZW)); yy=ys(ZW)
    x=a*np.sign(s)*np.abs(s)**e; y=yy-np.sign(c)*D*np.abs(c)**e; q=np.stack([x/a**2,(y-yy)/D**2],-1); q/=np.linalg.norm(q,axis=-1,keepdims=True); return x+q[...,0]*off,y+q[...,1]*off,q
def cinto(J):
    e=.0034
    def fx(ua,ub,off,h=HB,esp=e,nu=46,nome='cinto',cai=None,pont=False):
        us=np.linspace(ua,ub,nu)
        prof=np.array([(-.5,0),(-.5,.75),(-.46,1),(0,1.06),(.46,1),(.5,.75),(.5,0)])
        def f(U,V):
            k=V*(len(prof)-1); w=np.interp(k,np.arange(len(prof)),prof[:,0]); d=np.interp(k,np.arange(len(prof)),prof[:,1]); o=off(U) if callable(off) else off
            x,y,_=anel_cinto(U%1.0,o+d*esp); hh=h
            if pont: hh=h*np.sqrt(np.clip(1-np.clip((U-(ub-.022))/.022,0,1)**2.2,0,1))
            z=ZB+w*hh+(cai(U) if cai is not None else 0); return np.stack([x,y,z],-1)
        V,F,uv=grade(f,us,np.linspace(0,1,len(prof)),inv=False); J.poe(V,F,uv,'couro_cinto',nome)
        # avesso
        f2=lambda U,V:np.stack([*anel_cinto(U%1.0,off(U) if callable(off) else off)[:2],ZB+(.5-V)*h*(np.sqrt(np.clip(1-np.clip((U-(ub-.022))/.022,0,1)**2.2,0,1)) if pont else 1)+(cai(U) if cai is not None else 0)],-1)
        V,F,uv=grade(f2,us[::2] if nu>20 else us,np.linspace(0,1,2)); J.poe(V,F,uv,'couro_cinto',nome+'_av',esc=.35)
    fx(.018,1.006,.0026)                                # correia
    fx(1.006,1.118,lambda U:.0026+.0040*sv(U,1.006,1.022),nu=14,nome='lingua',cai=lambda U:-.0008*(U-1.0)*8,pont=True)   # ponta que passa pela fivela
    # passador
    def anelp(u0,larg):
        pr=[(-.56,.0),(-.56,1),(.56,1),(.56,0)]
        def f(U,V):
            k=V*3; w=np.interp(k,range(4),[q[0] for q in pr]); d=np.interp(k,range(4),[q[1] for q in pr]); x,y,_=anel_cinto((u0+(U-.5)*larg)%1,.0022+d*.0118); return np.stack([x,y,ZB+w*HB],-1)
        V,F,uv=grade(f,np.linspace(0,1,3),np.linspace(0,1,4)); J.poe(V,F,uv,'couro_cinto','passador')
    anelp(1.094,.016)
    fivela(J)
def tubo(P,r,n,fecha,ups=None):
    P=np.asarray(P,float); m=len(P); r=np.broadcast_to(r,(m,)) if np.ndim(r)<1 else np.asarray(r); T=np.roll(P,-1,0)-np.roll(P,1,0) if fecha else np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True); up=np.array(ups if ups is not None else [0,1.,0]); up=np.broadcast_to(up,P.shape)
    A=np.cross(T,up); A/=np.linalg.norm(A,axis=1,keepdims=True); B=np.cross(A,T); th=np.linspace(0,2*math.pi,n+1)
    idx=np.r_[np.arange(m),0] if fecha else np.arange(m); V=np.array([[P[i]+r[i]*(math.cos(t)*A[i]+math.sin(t)*B[i]) for t in th] for i in idx])
    d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P[idx],axis=0),axis=1))]; uv=np.stack(np.meshgrid(d,th*r.mean(),indexing='ij'),-1); F=[]
    for i in range(len(idx)-1):
        for j in range(n): a,b,c,dd=i*(n+1)+j,(i+1)*(n+1)+j,(i+1)*(n+1)+j+1,i*(n+1)+j+1; F+=[(a,b,c),(a,c,dd)]
    return V.reshape(-1,3),np.array(F),uv.reshape(-1,2)
def fivela(J):
    x0=.006; w,h,rc=.0255,.0205,.006; pts=[]
    for cx,cz,a0 in((w-rc,h-rc,0),(-w+rc,h-rc,90),(-w+rc,-h+rc,180),(w-rc,-h+rc,270)):
        for a in(0,45,90): t=math.radians(a0+a); pts.append((cx+rc*math.cos(t),cz+rc*math.sin(t)))
    def y(x): u=np.arcsin(np.clip(x/aZ(ZW),-1,1))/(2*math.pi); return anel_cinto(u%1,0)[1]
    P=np.array([(x0+a,float(y(x0+a))-.0115,ZB+b) for a,b in pts]); V,F,uv=tubo(P,.0031,6,True); c=P.mean(0); V=c+(V-c)*[1,.75,1]; J.poe(V,F,uv,'latao','fivela')
    P=np.array([(x0-w-.0005,0,0),(x0-w*.7,0,0),(x0-w*.4,0,0),(x0-w*.1,0,0),(x0+w*.12,0,0)]); P[:,1]=[float(y(q))-d for q,d in zip(P[:,0],(.0135,.0140,.0130,.0112,.0095))]; P[:,2]=ZB+.0005
    V,F,uv=tubo(P,[.0021,.0019,.0017,.0014,.0009],5,False,[0,0,1.]); J.poe(V,F,uv,'latao','pino')
# ---------------------------------------------------------------- broche: leque de concha com varetas em relevo
def broche():
    J=Junta(); R=.030; n=11; abre=math.radians(74); c=np.array([0,0,-.0175])
    def f(U,V): # U 0..1 angulo, V 0..1 raio
        t=(U-.5)*2*abre; k=U*n; cr=np.abs(np.sin(k*math.pi)); rr=(.006+(R*(1+.055*cr*V)+.008*(1-np.abs(U-.5)*1.0)-.006)*V); h=.0016+.0030*cr*V**.5+.0035*np.sin(V*math.pi*.55)
        return np.stack([np.sin(t)*rr,-h,c[2]+np.cos(t)*rr],-1)
    V,F,uv=grade(f,np.linspace(0,1,n*2+1),np.array([0,.28,.62,.9,1.])); J.poe(V,F,uv,'latao','leque')
    P=[f(np.array(u),np.array(1.0)) for u in np.linspace(0,1,n*2+1)]; V,F,uv=tubo(np.array(P)+[0,.0005,0],.00105,4,False,[0,1,0]); J.poe(V,F,uv,'latao','aro')
    fb=lambda U,V:f(U,V)*[1,0,1]+[0,-.0002,0]; V,F,uv=grade(fb,np.linspace(0,1,9),np.array([0,1.])); J.poe(V,F,uv,'latao','verso',esc=.3)
    for dx,dz,r in((-.0055,-.0005,.0030),(.0055,-.0005,.0030),(0,-.0048,.0036),(0,.002,.0034)): # voluta do pe do leque
        t=np.linspace(0,2*math.pi,7)[:-1]; V=[(dx,-.0052,c[2]+dz)]+[(dx+r*.62*math.cos(a),-.0043,c[2]+dz+r*.62*math.sin(a)) for a in t]+[(dx+r*math.cos(a),-.0012,c[2]+dz+r*math.sin(a)) for a in t]; F=[(0,1+i,1+(i+1)%6) for i in range(6)]
        for i in range(6): a,b=1+i,1+(i+1)%6; F+=[(a,a+6,b+6),(a,b+6,b)]
        V=np.array(V); J.poe(V,np.array(F),V[:,[0,2]],'latao','voluta')
    return J
# ---------------------------------------------------------------- sapato: frente = -y, origem no chao sob o salto
def sapato(sx):
    """sx=+1 pe esquerdo (dedao para -x)"""
    J=Junta(); m=-sx # lado do dedao
    # contorno da sola (x positivo = lado de fora) ; t 0 no calcanhar
    Y=np.array([.034,.028,.010,-.020,-.055,-.090,-.125,-.155,-.180,-.198,-.2105,-.2165])   # y
    out=np.array([.0,.0165,.0255,.0265,.0270,.0330,.0400,.0395,.0325,.0210,.0085,-.0040]); ins=np.array([.0,.0165,.0250,.0235,.0195,.0250,.0365,.0395,.0355,.0265,.0150,-.0040+.004])
    zc=PchipInterpolator(-Y,[.0585,.0585,.0580,.0530,.0365,.0180,.0062,.0040,.0045,.0060,.0078,.0090])
    fo,fi=PchipInterpolator(-Y,out),PchipInterpolator(-Y,ins)
    def sola(n):
        # parametro em torno do contorno: 0 calcanhar, 1/2 bico; passa por fora
        a=(1-np.cos(np.linspace(0,math.pi,n//2+1)))/2*.55+np.linspace(0,1,n//2+1)*.45; y=Y[0]+(Y[-1]-Y[0])*a
        P=[(fo(-q),q) for q in y]+[(-fi(-q),q) for q in y[::-1][1:-1]]; P=np.array(P,float); return P
    N=44; S0=sola(N); q=np.r_[S0,S0[:1]]; u=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]
    zz=zc(-S0[:,1]); base=np.c_[S0,zz]
    # boca do sapato: sobe no calcanhar, desce pelos lados, decote arredondado no peito do pe
    ty=np.clip((Y[0]-S0[:,1])/(Y[0]+.135),0,1); frac=np.clip((Y[0]-S0[:,1])/(Y[0]-Y[-1]),0,1)
    gar=-.130
    yb=Y[0]-.004-(Y[0]-.004-gar)*(1-(1-frac)**1.25); larg=np.interp(-yb,[-.03,-.015,.02,.06,.095,.118,.130],[.010,.0215,.0245,.0265,.0275,.0200,.0])
    lado=np.sign(np.r_[np.ones(N//2+1),-np.ones(N//2-1)]); cxb=np.interp(-yb,[-.03,.06,.13],[0,.003,.001]); xb=cxb+lado*larg; xb[0]=0; xb[N//2]=.001
    hb=np.interp(-yb,[-.030,-.02,.0,.04,.08,.11,.130],[.131,.127,.113,.0865,.0665,.0565,.0575])
    boca=np.c_[xb,yb,hb]
    f1=np.clip((frac-.35)/.65,0,1)
    def corte(i,V):
        P0=base[i]; P3=boca[i]; alt=np.interp(frac[i],[0,.2,.6,.85,1],[.030,.026,.020,.022,.021]); fora=uni2(S0[i]-np.array([0,np.clip(S0[i,1],-.17,.01)])); 
        bo=np.interp(frac[i],[0,.3,.7,1],[.0045,.0030,.0050,.0035]); P1=P0+np.r_[fora*bo,alt]
        dd=P3-P0; P2=P3+np.r_[fora*np.interp(frac[i],[0,.3,.7,.85,1],[.0035,.004,.010,.020,.040]),np.interp(frac[i],[0,.3,.6,.85,1],[-.030,-.022,-.012,-.001,.0035])]
        V=V[:,None]; return (1-V)**3*P0+3*(1-V)**2*V*P1+3*(1-V)*V*V*P2+V**3*P3
    v=np.linspace(0,1,8); G=np.array([corte(i%N,v) for i in range(N+1)])
    def g2(G,inv=False,esc=1,nome='',mat='couro_sapato',flip=False):
        n,k,_=G.shape; P=G.reshape(-1,3).copy(); dv=np.linalg.norm(np.diff(G,axis=1),axis=-1); vv=np.concatenate([np.zeros((n,1)),np.cumsum(dv,1)],1); uu=np.interp(np.arange(n),np.arange(len(u)),u)[:,None]*np.ones(k); uv=np.stack([uu,vv],-1).reshape(-1,2); F=[]
        for i in range(n-1):
            for j in range(k-1): a,b,c,d=i*k+j,(i+1)*k+j,(i+1)*k+j+1,i*k+j+1; F+=[(a,b,c),(a,c,d)]
        F=np.array(F)
        if inv: F=F[:,::-1]; uv=uv*[-1,1]
        if sx>0: pass
        J.poe(P,F,uv,mat,nome,esc=esc)
    def nor(G): # normal de fora
        a=np.gradient(G,axis=0); b=np.gradient(G,axis=1); a[0]=a[-1]=(G[1]-G[-2]); n=np.cross(a,b); return n/(np.linalg.norm(n,axis=-1,keepdims=True)+1e-12)
    n_=nor(G); s_=np.sign((n_[:,2,:2]*(G[:,2,:2]-np.array([0,-.09]))).sum()); n_*=s_
    g2(G,inv=s_<0,nome='cabedal')
    I=G-n_*.0021; I=I[:,[7,5,3,1]]; rim=np.stack([G[:,7],G[:,7]+[0,0,.0007]-n_[:,7]*.001,I[:,0]],1)
    g2(rim,inv=s_<0,nome='vivo'); g2(I,inv=s_<0,esc=.55,nome='forro')
    # sola: borda com vira
    c0=np.array([0,-.09]); ex=np.array([uni2(S0[i]-np.array([0,np.clip(S0[i,1],-.17,.01)])) for i in range(N)]); So=np.c_[S0+ex*.0022,zz+.0008]; Sb=np.c_[S0+ex*.0018,zz-.0042]; cyc=lambda A:np.r_[A,A[:1]]
    g2(np.stack([cyc(Sb),cyc(So),cyc(base+[0,0,.0016])],1),inv=s_<0,nome='vira',mat='sola')
    for A,inv,nm,esc in((Sb,s_>0,'sola',.6),(np.c_[S0*.96,zz+.0022],s_<0,'palmilha',.6)): # faixas de um lado ao outro
        V=[];F=[];uv=[]; h=N//2
        ids=[(i,(N-i)%N) for i in range(h+1)]
        for i,j in ids: V+=[A[i],(A[i]+A[j])/2,A[j]]
        for k in range(h):
            a=3*k
            for d in(0,1): F+=[(a+d,a+3+d,a+4+d),(a+d,a+4+d,a+1+d)]
        V=np.array(V); F=np.array(F); F=F[[len({tuple(V[q].round(6)) for q in f})==3 for f in F]]; n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]).sum(0)
        if (n[2]>0)!=(nm=='palmilha'): F=F[:,::-1]
        J.poe(V,F,V[:,:2]*([1,1] if nm=='palmilha' else [-1,1]),'sola' if nm=='sola' else 'couro_sapato',nm,esc=esc)
    # salto grosso: contorno D
    t=np.linspace(0,2*math.pi,19)[:-1]
    def D(z): # 0 chao, 1 topo
        w=z; rx=.0185+.0060*w**2; yt=.0235+.0085*w; yf=-.0125-.0115*w**1.6; P=[]
        for a in t:
            c,s=math.cos(a),math.sin(a); x=rx*np.sign(c)*abs(c)**.8; y=(yt if s>0 else -yf)*(abs(s)**(.9 if s>0 else .45))*np.sign(s); P.append((x,y))
        return np.array(P)
    L=[]
    for w in(0,.08,.09,.45,.8,1):
        P=D(w); zt=zc(-np.clip(P[:,1],-.2,.034))-.0036; L.append(np.c_[P,zt*w])
    L=np.array(L).transpose(1,0,2); G2=np.concatenate([L,L[:1]],0); n,k,_=G2.shape; P=G2.reshape(-1,3); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(G2[:,0],axis=0),axis=1))]; vv=np.r_[0,np.cumsum(np.linalg.norm(np.diff(G2[0],axis=0),axis=1))]; uv=np.stack(np.meshgrid(d,vv,indexing='ij'),-1).reshape(-1,2); F=[]
    for i in range(n-1):
        for j in range(k-1): a,b,c,dd=i*k+j,(i+1)*k+j,(i+1)*k+j+1,i*k+j+1; F+=[(a,b,c),(a,c,dd)]
    J.poe(P,np.array(F),uv,'couro_sapato','salto'); V,F,uv=tampa(L[:,0],True); J.poe(V,F,uv,'sola','capa_salto',esc=.6)
    # espelha para o pe certo: contorno feito com x+ = lado de fora; no pe esquerdo fora = +x
    if sx<0:
        for i in range(len(J.V)): J.V[i]=J.V[i]*[-1,1,1]; J.F[i]=J.F[i][:,::-1]; J.uv[i]=J.uv[i]*[-1,1]
    return J
def uni2(v): n=np.linalg.norm(v); return v/n if n>1e-9 else np.array([0,1.])

def sapatos_repouso(e):
    """pontos dos sapatos no referencial de repouso do pe; chamar logo depois de e.pose(EMPE)"""
    r={}
    for a,sx in(('_e',1),('_d',-1)): A=e.T['pe'+a]; tz=e.fim['tornoz'+a]; P=sapato(sx).fim()[0]+[tz[0]+sx*.006,tz[1]+.029,0]; r[a]=(P-A[1])@A[0]
    return r

# parte 5: monta a malha leve final (ossos reduzidos, pano com espessura, acessorios, fiapos, atlas de UV)
def normais(V,F):
    n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); N=np.zeros_like(V)
    for i in range(3): np.add.at(N,F[:,i],n)
    return N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-15)
def bari2(P,A,F,lim=.35,k=14):
    """coordenadas baricentricas de P (2D ou 3D) na malha (A,F) mais proxima"""
    c=A[F].mean(1); k=min(k,len(F)); _,I=cKDTree(c).query(P,k=k); best=np.full(len(P),-9e9); bt=np.zeros(len(P),int); bb=np.zeros((len(P),3))
    for j in range(k):
        t=I[:,j]; a,b,d=A[F[t,0]],A[F[t,1]],A[F[t,2]]; u,v,w=b-a,d-a,P-a; uu,uv,vv,wu,wv=[(x*y).sum(1) for x,y in((u,u),(u,v),(v,v),(w,u),(w,v))]; D=uu*vv-uv*uv+1e-20; s=(vv*wu-uv*wv)/D; r=(uu*wv-uv*wu)/D; B=np.c_[1-s-r,s,r]
        m=np.minimum(B.min(1),0)
        if A.shape[1]==3: q=(A[F[t]]*B[...,None]).sum(1); m=m-np.linalg.norm(P-q,axis=1)*40
        k_=m>best; best[k_]=m[k_]; bt[k_]=t[k_]; bb[k_]=B[k_]
    bb=np.clip(bb,-lim,1+lim); bb/=bb.sum(1,keepdims=True); return bt,bb
def alisa(V,F,it=2,f=.5,trava=None):
    n=len(V); E=np.r_[F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]; E=np.unique(np.sort(E,1),axis=0); g=np.bincount(E.ravel(),minlength=n)[:,None]
    for k in range(it*2):
        S=np.zeros_like(V); np.add.at(S,E[:,0],V[E[:,1]]); np.add.at(S,E[:,1],V[E[:,0]]); d=S/np.maximum(g,1)-V; d[g[:,0]==0]=0
        if trava is not None: d[trava]=0
        V=V+d*(f if k%2==0 else -f*1.03)
    return V
def afasta(V,bvh,d,raio=.022,it=2):
    V=V.copy()
    for _ in range(it):
        for i,p in enumerate(V):
            q,n,t,dist=bvh.find_nearest(Vector(p),raio)
            if q is None: continue
            s=(Vector(p)-q).dot(n)
            if s<d: V[i]=np.array(q+n*d) if s<0 or dist<d*.8 else p+np.array(n)*(d-s)
    return V
def encaixa(V,jogo):
    """limites da camara"""
    if not jogo: return V
    V=V.copy(); V[:,2]=np.maximum(V[:,2],.4712); m=V[:,1]>.3585; V[m,1]=.3585
    r=np.hypot(V[:,0],V[:,1]); m=r>.553; V[m,:2]*=(.553/r[m])[:,None]; return V
def reduz(V,F,alvo):
    if len(F)<=alvo: return V,F
    me=bpy.data.meshes.new('r'); me.from_pydata(V.tolist(),[],F.tolist()); o=bpy.data.objects.new('r',me); bpy.context.scene.collection.objects.link(o)
    m=o.modifiers.new('d','DECIMATE'); m.ratio=alvo/len(F); m.use_collapse_triangulate=True; e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q=e.data
    A=np.empty(len(q.vertices)*3,np.float32); q.vertices.foreach_get('co',A); q.calc_loop_triangles(); T=np.empty(len(q.loop_triangles)*3,np.int32); q.loop_triangles.foreach_get('vertices',T); bpy.data.objects.remove(o); return A.reshape(-1,3).astype(float),T.reshape(-1,3).astype(int)
ALVO={'cranio':3800,'mandibula':1050,'dente_cima':720,'dente_baixo':660,'bacia':640,'sacro':250,'esterno':260,'clav':120,'escap':240,'umero':330,'radio':200,'ulna':200,'femur':350,'patela':100,'tibia':330,'fibula':150,'pe':560,'dedao':40,'dedosp':60,
 'carpo':260,'cost1':110,'cost2':130,'cost3':150,'cost4':160,'cost5':170,'cost6':660,'cost11':80,'cost12':60}
def alvo_de(n):
    b=n[:-2] if n[-2:] in('_e','_d') else n
    if b in ALVO: return ALVO[b]
    if b[0]=='C' : return 150
    if b[0]=='T': return 92
    if b[0]=='L': return 100
    return {'mc':64,'pp':58,'mp':46,'dp':38}[b[:2]]
MATS=['osso','dente','vestido','gola','couro_cinto','couro_sapato','sola','latao','fio']
ENC={'pecas':1.0}
def monta(obj,sim,alvo,passo={'corp':.0220,'saia':.0295,'mang':.0210},borda={'corp':.0088,'saia':.0106,'mang':.0092},semente=3):
    t0=time.time(); jogo=alvo=='jogo'; e=Esqueleto(obj); e.pose(EMPE); Tpe={k:(v[0].copy(),v[1].copy()) for k,v in e.T.items() if v is not None}
    Jt={k:{a:e.fim[k+a].copy() for a in('_e','_d')} for k in('ombro','cotov','punho')}; tz={a:e.fim['tornoz'+a].copy() for a in('_e','_d')}
    R=paineis(Jt['ombro'],Jt['cotov'],Jt['punho'],semente)
    hi=e.pose(JOGO if jogo else EMPE); s=dict(np.load(sim))
    # listas finais
    X=[];F=[];REST=[];CH=[];UVM=[];MAT=[];GRP=[];ESC=[];LAY=[]; off=0; nch=0; inf=[]
    def poe(V,T,rest,uv,mat,nome,esc=1.,lay=0,pan=-1):
        nonlocal off,nch
        X.append(V);F.append(T+off);REST.append(rest);UVM.append(uv if uv is not None else np.zeros((len(V),2)));CH.append(np.full(len(T),nch));off+=len(V);inf.append(dict(nome=nome,mat=MATS.index(mat),esc=esc,lay=lay,uv=uv is not None,pan=pan));nch+=1
    # --- ossos
    Fh=e.F; 
    for n in e.nomes:
        m=e.g==e.idx[n]; ids=np.where(m)[0]; mp=-np.ones(len(e.P),int); mp[ids]=np.arange(len(ids)); f=mp[Fh[m[Fh[:,0]]]]
        v,t=reduz(e.P[ids],f,alvo_de(n))
        if n.startswith(('cost','radio')) or n=='esterno': # ossos que se deformam: campo de deslocamento dos vertices vizinhos
            d,i=cKDTree(e.P[ids]).query(v,k=3); w=1/(d+1e-5); w/=w.sum(1,keepdims=True); V=v+((hi[ids]-e.P[ids])[i]*w[...,None]).sum(1)
        else: V=v@e.T[n][0].T+e.T[n][1]
        ex=1.55 if n in('cranio','mandibula') else 1.7 if n.startswith('dente') else 1.15 if n[:2] in('mc','pp','mp','dp','ca') else .9 if n[0] in 'TL' or n.startswith('cost') else 1.
        poe(V,t,v,None,'dente' if n.startswith('dente') else 'osso',n,ex)
    for a_,b_,r0,r1,r2 in e.discos():
        Ta,Tb=e.T[a_],e.T[b_]; q0=r0@Ta[0].T+Ta[1]; q2=r2@Tb[0].T+Tb[1]; q1=((r1@Ta[0].T+Ta[1])+(r1@Tb[0].T+Tb[1]))/2; f=[]
        for i in range(10):
            k=(i+1)%10
            for h in(0,10): f+=[(i+h,i+h+10,k+h+10),(i+h,k+h+10,k+h)]
        poe(np.r_[q0,q1,q2],np.array(f),np.r_[r0,r1,r2],None,'osso','disco_'+a_,.8)
    bones=BVHTree.FromPolygons([tuple(p) for p in hi],[tuple(map(int,f)) for f in Fh])
    print('ossos',sum(map(len,F)),'%.0fs'%(time.time()-t0))
    # --- pano da simulacao, suavizado e sem atravessar osso
    W=s['W'].astype(float); l_=s['l']; s['T']=orienta((s['W0']-(np.array([0,.235,.47]) if jogo else 0))[l_],s['T'],s['pn'],R,Jt); SF=l_[s['T']]; SF=SF[(SF[:,0]!=SF[:,1])&(SF[:,1]!=SF[:,2])&(SF[:,0]!=SF[:,2])]; W=alisa(W,SF,2,.5); W=encaixa(W,jogo); W=afasta(W,bones,.0032); W=alisa(W,SF,1,.35); W=encaixa(afasta(W,bones,.0030,it=1),jogo)
    sv_,sT,suv,spn,l=s['uv'],s['T'],s['uv'],s['pn'],s['l']; Wv=W[l]; NW=normais(W,SF)[l]
    O0=np.zeros(3) if not jogo else np.array([0,.235,.47]); W0=s['W0']-O0; N0=normais(W0,SF)
    v,T,uv,pn,torn=malha(R,passo,borda); T=unica(v,T); T=orienta(v,T,pn,R,Jt); P=np.zeros_like(v); N=np.zeros_like(v)
    for ip in range(len(R)):
        m=pn==ip; ft=sT[spn[sT[:,0]]==ip]; t,b=bari2(uv[m],suv,ft,lim=.8); P[m]=(Wv[ft[t]]*b[...,None]).sum(1); N[m]=(NW[ft[t]]*np.clip(b,0,1)[...,None]).sum(1)
    N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
    # costuras coladas: media das copias
    _,_,lb=solda(v,T); cn=np.bincount(lb)[:,None]; A=np.zeros((lb.max()+1,3)); np.add.at(A,lb,P); P=(A/cn)[lb]; A=np.zeros((lb.max()+1,3)); np.add.at(A,lb,N); N=A[lb]; N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
    P=encaixa(afasta(P,bones,.0030,it=1),jogo); esp=.0011
    sent=np.sign(((normais(P,T))*N).sum(1).mean()) or 1
    Ext=encaixa(P+N*esp,jogo); Int=encaixa(afasta(P-N*esp,bones,.0008,it=1),jogo)
    # orientacao: normal para fora = lado de fora do vestido em repouso
    cen=np.array([0,.01,0]); nr=normais(v,T); 
    for ip,r in enumerate(R):
        m=pn==ip; f=T[pn[T[:,0]]==ip]; mn=-np.ones(len(v),int); mn[m]=np.arange(m.sum()); f=mn[f]; rv=v[m]
        sg=1; r['sg']=1; fo=f
        # N da simulacao segue a orientacao de SF (=T do molde); corrige o sinal
        a=P[m]+N[m]*esp*sg; b=P[m]-N[m]*esp*sg; a=encaixa(a,jogo); b=encaixa(afasta(b,bones,.0006,it=1),jogo)
        poe(a,fo,rv,uv[m]*[1,1],'vestido',r['nome'],1.,0,ip); poe(b,fo[:,::-1],rv,uv[m]*[1,1],'vestido',r['nome']+'_av',.5,1,ip)
        # borda rasgada com espessura
        E={}
        for x in fo:
            for i in range(3): E[(x[i],x[(i+1)%3])]=1
        B=[(i,j) for (i,j) in E if (j,i) not in E]; tm=torn[m]; B=[(i,j) for i,j in B if tm[i] or tm[j]]
        if B:
            B=np.array(B); k=len(B); V=np.r_[a[B[:,0]],a[B[:,1]],b[B[:,1]],b[B[:,0]]]; i=np.arange(k); ff=np.r_[np.c_[i,i+3*k,i+2*k],np.c_[i,i+2*k,i+k]]
            rr=np.r_[rv[B[:,0]],rv[B[:,1]],rv[B[:,1]],rv[B[:,0]]]; u=uv[m]; r['borda_idx']=(B,a,b,u); 
            # uv: reaproveita a faixa externa junto a borda (sem custo de atlas)
            cm=u.mean(0); ub=np.r_[u[B[:,0]],u[B[:,1]],u[B[:,1]],u[B[:,0]]]
            poe(V,ff,rr,ub,'vestido',r['nome']+'_bd',1.,2,ip); inf[-1]['dono']=nch-3
    print('pano',sum(map(len,F)),'%.0fs'%(time.time()-t0))
    # --- gola: presa no corpo do vestido
    corpo=np.isin(s['pn'][np.r_[sT[:,0]]],[0,1]); ftc=SF if False else np.array([[l[i] for i in f] for f in sT[corpo]]); NWw=normais(W,SF)
    def veste(p): # repouso -> pose
        t,b=bari2(p,W0,ftc,lim=.5,k=20); f=ftc[t]; q=(W0[f]*b[...,None]).sum(1); n=(N0[f]*b[...,None]).sum(1); n/=np.linalg.norm(n,axis=1,keepdims=True); h=((p-q)*n).sum(1); tg=p-q-n*h[:,None]; nb=(NWw[f]*b[...,None]).sum(1); nb/=np.linalg.norm(nb,axis=1,keepdims=True); return (W[f]*b[...,None]).sum(1)+nb*h[:,None]
    cv=[k for k in range(nch) if inf[k]['nome'] in('corpo_f','corpo_t','manga_e','manga_d')]; Xa=np.concatenate(X); Fa=np.concatenate([F[k] for k in cv]); bvv=BVHTree.FromPolygons([tuple(p) for p in Xa],[tuple(map(int,f)) for f in Fa])
    rg=np.random.default_rng(11); GO=[]
    for sx in(1,-1):
        r=painel_gola(sx,rg); gv,gT,gu,gp,gt=malha([r],.0125,.0062); q=veste(gv); q=alisa(q,gT,3,.5); 
        for _ in range(4): q=alisa(afasta(q,bvv,.0034,.03,it=1),gT,1,.45)
        q=afasta(q,bones,.003,it=1); q=encaixa(afasta(q,bvv,.0030,.03,it=1),jogo); n=normais(q,gT); nr=normais(gv,gT); sg=np.sign((nr*(gv-[0,.01,1.25])).sum(1).mean()); fo=gT if sg>0 else gT[:,::-1]; n=n*sg
        a,b=encaixa(q+n*.0016,jogo),encaixa(q-n*.0008,jogo); poe(a,fo,gv,gu,'gola',r['nome'],1.25,0,100+(sx<0)); poe(b,fo[:,::-1],gv,gu,'gola',r['nome']+'_av',.5,1,100+(sx<0))
        E={(x[i],x[(i+1)%3]) for x in fo for i in range(3)}; B=np.array([(i,j) for i,j in E if (j,i) not in E]); B=B[np.lexsort((B[:,1],B[:,0]))]; k=len(B); i=np.arange(k)
        poe(np.r_[a[B[:,0]],a[B[:,1]],b[B[:,1]],b[B[:,0]]],np.r_[np.c_[i,i+3*k,i+2*k],np.c_[i,i+2*k,i+k]],np.r_[gv[B[:,0]],gv[B[:,1]],gv[B[:,1]],gv[B[:,0]]],np.r_[gu[B[:,0]],gu[B[:,1]],gu[B[:,1]],gu[B[:,0]]],'gola',r['nome']+'_bd',1.25,2,100+(sx<0)); inf[-1]['dono']=nch-3; r.pop('cost',None); detalhe(r); GO.append(r)
    # --- cinto: anel rigido de couro preso na vertebra L3, tombado para a frente
    J=Junta(); cinto(J); L=e.T['L3']; L0=Tpe['L3']; pv=L[0]@e.J['L3']+L[1]; Rg=rot(L[0]@np.array([1.,0,0]),14 if jogo else 0)
    def anel(p): return (((p-L0[1])@L0[0])@L[0].T+L[1]-pv)@Rg.T+pv
    for V,f,u,i in zip(J.V,J.F,J.uv,J.info):
        q=anel(V); y=q[:,1]; lim=.3575
        if jogo: y=np.where(y>lim-.012,lim-.012+.012*np.tanh((y-lim+.012)/.03),y); q[:,1]=y
        poe(q,f-f.min(),V,u,i['mat'],i['nome'],i.get('esc',1.)*1.1)
    # --- broche
    c0=np.array([.0955,0,1.3455]); c0=_sup(np.array(c0[0]),np.array(c0[2]),-1); dx,dz=[_sup(np.array(c0[0]+a),np.array(c0[2]+b),-1) for a,b in((.012,0),(0,.012))]
    def qd(o,a,b): x=uni(a-o); n=uni(np.cross(x,b-o)); return np.c_[x,-n,np.cross(-n*-1,x)*1.0]
    def base(o,a,b): x=uni(a-o); z=b-o; z=uni(z-x*(x@z)); return np.c_[x,np.cross(z,x),z]
    p0=np.stack([c0,dx,dz]); p1=veste(p0); M=base(*p1); BR=broche(); bz=np.array([0,0,0.])
    # sobe o broche ate nenhum ponto ficar enterrado no pano ou na gola
    cv=[k for k in range(nch) if inf[k]['nome'] in('corpo_f','gola_e','manga_e')]; Xa=np.concatenate(X); bvb=BVHTree.FromPolygons([tuple(p) for p in Xa],[tuple(map(int,f)) for k in cv for f in F[k]]); nb=-M[:,1]; alt=[.0030]
    for V in BR.V:
        for q in p1[0]+(V@M.T):
            h=bvb.ray_cast(Vector(q+nb*.05),Vector(-nb),.10)
            if h[0] is not None: alt.append((np.array(h[0])-q)@nb+.0004)
    alt=float(np.clip(np.percentile(alt,88),.003,.012)); print('broche sobe %.4f'%alt)
    for V,f,u,i in zip(BR.V,BR.F,BR.uv,BR.info): poe(p1[0]+nb*alt+(V@M.T),f-f.min(),c0+V,u,i['mat'],i['nome'],1.5*i.get('esc',1.))
    # --- sapatos
    for sx,a in((1,'_e'),(-1,'_d')):
        S_=sapato(sx); A=Tpe['pe'+a]; B_=e.T['pe'+a]; o=np.array([tz[a][0]+sx*.006,tz[a][1]+.029,0])
        for V,f,u,i in zip(S_.V,S_.F,S_.uv,S_.info): w=V+o; q=((w-A[1])@A[0])@B_[0].T+B_[1]; poe(q,f-f.min(),V,u,i['mat'],i['nome']+a,i.get('esc',1.))
    print('acessorios',sum(map(len,F)),'%.0fs'%(time.time()-t0))
    # --- fiapos: fitas finas presas na borda rasgada, caindo com a gravidade
    rg=np.random.default_rng(5); FV=[];FF=[];FR=[];FU=[];k=0
    for r in R:
        if 'borda_idx' not in r: continue
        B,a,b,u=r['borda_idx']; L_=np.linalg.norm(a[B[:,1]]-a[B[:,0]],axis=1); saia=r['nome'].startswith('saia'); q=(54 if saia else 27)
        # prefere pontas
        g=rg.choice(len(B),min(q,len(B)),replace=False)
        for j in g:
            p=(a[B[j,0]]+b[B[j,0]])/2; d=uni(a[B[j,1]]-a[B[j,0]]); n=uni(np.cross(a[B[j,1]]-a[B[j,0]],b[B[j,0]]-a[B[j,0]])+1e-9); fo=n
            # para fora do pano
            comp=rg.choice([.010,.020,.036],p=[.45,.37,.18])*rg.uniform(.7,1.3); ns=3; w=rg.choice([.0007,.0013]); c=p.copy(); dr=uni(fo*.9+rg.normal(0,.5,3)); P_=[p-dr*.003]
            for h in range(ns): dr=uni(dr+np.array([0,0,-.75])+rg.normal(0,.28,3)); c=c+dr*comp/ns; P_.append(c)
            P_=np.array(P_); P_=encaixa(P_,jogo); sd=uni(np.cross(dr,rg.normal(0,1,3))); larg=w*np.array([1,1,.8,.35])
            V=np.concatenate([[P_[h]-sd*larg[h],P_[h]+sd*larg[h]] for h in range(ns+1)]); f=[]
            for h in range(ns): i=2*h; f+=[(i,i+1,i+3),(i,i+3,i+2)]
            FV.append(V);FF.append(np.array(f)+k);k+=len(V);FR.append(V*0+p);FU.append(np.array([[x*.0016,h*.012] for h in range(ns+1) for x in(0,1)]))
    poe(np.concatenate(FV),np.concatenate(FF),np.concatenate(FR),np.concatenate(FU),'fio','fiapos',1.)
    X=np.concatenate(X);F=np.concatenate(F);CH=np.concatenate(CH)
    print('total',len(F),'%.0fs'%(time.time()-t0))
    return dict(X=X,F=F,CH=CH,REST=np.concatenate(REST),UVM=np.concatenate(UVM),inf=inf,R=R,GO=GO,e=e,hi=hi,sim=dict(W=W,F=SF,l=l,uv=suv,T=sT,pn=spn),bones=bones,Tpe=Tpe,tz=tz)
def visiveis(X,F,fixos,nd=72):
    """tira triangulos que nunca sao vistos de fora (nenhum raio escapa)"""
    bvh=BVHTree.FromPolygons([tuple(p) for p in X],[tuple(map(int,f)) for f in F]); i=np.arange(nd)+.5; ph=np.arccos(1-2*i/nd); th=math.pi*(1+5**.5)*i; D=np.c_[np.cos(th)*np.sin(ph),np.sin(th)*np.sin(ph),np.cos(ph)]; DV=[Vector(d) for d in D]
    rng=np.random.default_rng(0); rng.shuffle(DV); D=np.array([tuple(d) for d in DV]); A=X[F]; n=np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-15; ok=fixos.copy()
    W=np.array([[1/3,1/3,1/3],[.8,.1,.1],[.1,.8,.1],[.1,.1,.8]])
    for f in np.where(~fixos)[0]:
        fr=D@n[f]; ix=np.where(fr>.06)[0]; achou=False
        for w in W:
            o=Vector(w@A[f]+n[f]*2e-4)
            for j in ix:
                if bvh.ray_cast(o,DV[j],3.)[0] is None: achou=True; break
            if achou: break
        ok[f]=achou
    return ok

# parte 6: atlas de UV, assados (cor, normal GL, rugosidade) e sombra de contato
# -------------------------------------------------------------- ruido
def _h(i,j,k,s):
    n=(i*374761393+j*668265263+k*2147483647+s*1274126177)&0xffffffff; n=((n^(n>>13))*1274126177)&0xffffffff; return ((n^(n>>16))&0xffff)/65535.
def ruido(P,esc,s=0):
    q=np.asarray(P,np.float64)/esc; i=np.floor(q).astype(np.int64); f=q-i; f=f*f*(3-2*f); r=0
    for a in(0,1):
        for b in(0,1):
            for c in(0,1): r=r+_h(i[:,0]+a,i[:,1]+b,i[:,2]+c,s)*np.where(a,f[:,0],1-f[:,0])*np.where(b,f[:,1],1-f[:,1])*np.where(c,f[:,2],1-f[:,2])
    return r
def fbm(P,esc,o=4,s=0):
    r=0;w=0;a=1.
    for k in range(o): r=r+a*ruido(P,esc/2**k,s+k*17); w+=a; a*=.55
    return r/w
def sm(x,a,b): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
# -------------------------------------------------------------- atlas
def atlas(M,F,CH,tam,marg=4):
    """desdobra ossos, escala todas as ilhas em metros x importancia e empacota. devolve uv por canto"""
    X,REST,UVM,inf=M['X'],M['REST'],M['UVM'],M['inf']; UV=np.zeros((len(F),3,2)); temuv=np.array([i['uv'] for i in inf])[CH]; lay=np.array([i['lay'] for i in inf])[CH]; esc=np.array([i['esc'] for i in inf])[CH]
    UV[temuv]=UVM[F[temuv]]
    falta=np.where(~temuv)[0]
    for v in range(6): # projeta; o que cair em cima de outra parte da mesma ilha e projetado de novo, separado
        q=projeta(REST,F[falta]); ruim=sobreposto(q) if v<5 else np.zeros(len(falta),bool); UV[falta[~ruim]]=q[~ruim]+[40.*(v+1),0]; print('  uv dos ossos: %d triangulos, %d sobrepostos'%(len(falta),ruim.sum())); falta=falta[ruim]
        if not len(falta): break
    UV*=esc[:,None,None]
    # empacota com o blender: uma malha so, com cantos separados por ilha (carta)
    emp=(lay!=2)
    fio=np.array([i['mat']==MATS.index('fio') for i in inf])[CH]; emp&=~fio
    ix=np.where(emp)[0]
    # junta vertices por (carta, uv) para definir ilhas
    chv=CH[ix]; cor=np.c_[np.repeat(chv,3),np.round(UV[ix].reshape(-1,2),7)]; _,pr,inv=np.unique(cor,axis=0,return_index=True,return_inverse=True); inv=inv.ravel().reshape(-1,3); ok=(inv[:,0]!=inv[:,1])&(inv[:,1]!=inv[:,2])&(inv[:,0]!=inv[:,2]); print('degenerados',(~ok).sum()); ixk=ix[ok]; invk=inv[ok]
    c2=cor[pr]; me=bpy.data.meshes.new('p'); me.from_pydata(np.c_[c2[:,1],c2[:,2],c2[:,0]].tolist(),[],invk.tolist()); o=bpy.data.objects.new('p',me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active=o; o.select_set(True)
    l=me.uv_layers.new(name='uv'); lv=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',lv); l.data.foreach_set('uv',c2[lv][:,1:].astype(np.float32).ravel()/4)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,rotate_method='ANY',scale=True,margin_method='FRACTION',margin=marg/tam/2,shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
    q=np.empty(len(me.loops)*2,np.float32); l=me.uv_layers['uv']; l.data.foreach_get('uv',q); q=q.reshape(-1,3,2).astype(float); bpy.data.objects.remove(o); U=np.zeros((len(F),3,2)); U[ixk]=q
    # canto para os fiapos
    # carta -> transformacao afim, para bordas de espessura e LOD
    AF={}
    for c in np.unique(CH[ixk]):
        k=ixk[CH[ixk]==c]
        if not inf[c]['uv']: continue
        a=(UVM[F[k]]).reshape(-1,2); b=U[k].reshape(-1,2); 
        if len(a)<3: continue
        S,res,_,_=np.linalg.lstsq(np.c_[a,np.ones(len(a))],b,rcond=None); e=np.abs(np.c_[a,np.ones(len(a))]@S-b).max()
        if e<2e-4: AF[c]=S
    for c in np.unique(CH[lay==2]):
        k=np.where(CH==c)[0]; d=ixk[CH[ixk]==inf[c]['dono']]
        if not len(d): d=ixk[CH[ixk]==inf[c]['dono']+1]
        if not len(d): print('sem carta',inf[c]['nome']); continue
        U[k]=U[d].reshape(-1,2)[cKDTree(UVM[F[d]].reshape(-1,2)).query(UVM[F[k]].reshape(-1,2))[1]].reshape(-1,3,2)
    return U,AF,fio
def projeta(P,F):
    u_,inv=np.unique(F,return_inverse=True); me=bpy.data.meshes.new('u'); me.from_pydata(P[u_].tolist(),[],inv.reshape(-1,3).tolist()); o=bpy.data.objects.new('u',me); bpy.context.scene.collection.objects.link(o)
    for x in bpy.context.selected_objects: x.select_set(False)
    bpy.context.view_layer.objects.active=o; o.select_set(True); me.uv_layers.new(name='uv'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.0008,area_weight=.4); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=False,margin_method='FRACTION',margin=.0006); bpy.ops.object.mode_set(mode='OBJECT')
    q=np.empty(len(me.loops)*2,np.float32); me.uv_layers['uv'].data.foreach_get('uv',q); q=q.reshape(-1,3,2).astype(float); A=P[F]; a3=np.linalg.norm(np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]),axis=1).sum(); d1,d2=q[:,1]-q[:,0],q[:,2]-q[:,0]; a2=np.abs(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0]).sum(); bpy.data.objects.remove(o); return q*math.sqrt(a3/a2)
def sobreposto(q,tam=3000):
    """triangulos que caem em cima de outro ja colocado"""
    q=(q-q.reshape(-1,2).min(0)); q=q/q.max()*(tam-2)+1; d1,d2=q[:,1]-q[:,0],q[:,2]-q[:,0]; ar=np.abs(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0]); M=np.zeros((tam,tam),bool); ruim=np.zeros(len(q),bool)
    for f in np.argsort(-ar):
        a,b,c=q[f]; x0,y0=np.ceil(q[f].min(0)).astype(int); x1,y1=np.floor(q[f].max(0)).astype(int); D=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if x1<x0 or y1<y0 or abs(D)<1e-9: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); v=((X-a[0])*(c[1]-a[1])-(Y-a[1])*(c[0]-a[0]))/D; w=((b[0]-a[0])*(Y-a[1])-(b[1]-a[1])*(X-a[0]))/D; m=(v>=0)&(w>=0)&(v+w<=1); n=m.sum()
        if not n: continue
        s=M[Y[m],X[m]].sum()
        if s>max(.12*n,1): ruim[f]=True
        else: M[Y[m],X[m]]=True
    return ruim
def raster(U,tam,idx):
    """por texel: triangulo e baricentricas"""
    tri=-np.ones((tam,tam),np.int32); B=np.zeros((tam,tam,3),np.float32); P=U*tam-.5; t2=tri.copy(); B2=B.copy()
    for f in idx:
        p=P[f]; x0,y0=np.floor(p.min(0)-1).astype(int); x1,y1=np.ceil(p.max(0)+1).astype(int); x0,y0=max(x0,0),max(y0,0); x1,y1=min(x1,tam-1),min(y1,tam-1)
        if x1<x0 or y1<y0: continue
        a,b,c=p; D=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(D)<1e-9: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); v=((X-a[0])*(c[1]-a[1])-(Y-a[1])*(c[0]-a[0]))/D; w=((b[0]-a[0])*(Y-a[1])-(b[1]-a[1])*(X-a[0]))/D; u=1-v-w; m=(u>=-.02)&(v>=-.02)&(w>=-.02)
        if m.any(): yy,xx=Y[m],X[m]; tri[yy,xx]=f; B[yy,xx]=np.stack([u,v,w],-1)[m]
        # folga de ~1 px em volta, sem tomar lugar de outro triangulo: evita linha clara na emenda
        L=[np.hypot(*(p[i]-p[j])) for i,j in((1,2),(2,0),(0,1))]; e=[1.1*l/abs(D) for l in L]; m=(u>=-e[0])&(v>=-e[1])&(w>=-e[2])&(t2[y0:y1+1,x0:x1+1]<0)
        if m.any(): yy,xx=Y[m],X[m]; q=np.clip(np.stack([u,v,w],-1)[m],0,1); t2[yy,xx]=f; B2[yy,xx]=q/q.sum(1,keepdims=True)
    k=(tri<0)&(t2>=0); tri[k]=t2[k]; B[k]=B2[k]; return tri,B
def ler(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32)/255
def amostra(T,uv,tile):
    h,w=T.shape[:2]; x=(uv[:,0]/tile*w)%w; y=(-uv[:,1]/tile*h)%h; i=x.astype(int)%w; j=y.astype(int)%h; fx,fy=(x-np.floor(x))[:,None],(y-np.floor(y))[:,None]; i2,j2=(i+1)%w,(j+1)%h
    return (T[j,i]*(1-fx)+T[j,i2]*fx)*(1-fy)+(T[j2,i]*(1-fx)+T[j2,i2]*fx)*fy
def triplano(T,P,N,tile):
    w=np.abs(N)**4; w/=w.sum(1,keepdims=True); return amostra(T,P[:,[1,2]],tile)*w[:,:1]+amostra(T,P[:,[0,2]],tile)*w[:,1:2]+amostra(T,P[:,[0,1]],tile)*w[:,2:]
def dist_linha(p,L):
    """distancia de pontos 2D/3D a uma polilinha densa"""
    return cKDTree(L).query(p)[0]
def densa(L,d):
    L=np.asarray(L,float); o=[]
    for a,b in zip(L[:-1],L[1:]): k=max(int(np.linalg.norm(b-a)/d),1); o.append(a+(b-a)*(np.arange(k)/k)[:,None])
    o.append(L[-1:]); return np.concatenate(o)
def suturas(e,Tpe):
    """linhas de sutura em direcoes a partir do centro do cranio (coordenadas de repouso). pontos medidos na prancha"""
    A=Tpe['cranio']; inv=lambda p:(np.asarray(p,float)-A[1])@A[0]; c=np.array([0,.012,.705]); K=1.7056e-3; rng=np.random.default_rng(4); out=[]
    lat=lambda f,z: [.071,-f,z]   # pontos do perfil, na lateral
    s=lambda P: np.array([inv(p) for p in P])
    cor=[[0,.001,1.69],[.030,.000,1.682],[.052,-.002,1.664],[.066,-.005,1.640],[.070,-.006,1.622],[.069,-.014,1.600],[.066,-.022,1.580]]
    esc=[[.070,-.006,1.622],[.072,.012,1.622],[.073,.030,1.612],[.073,.043,1.600],[.072,.050,1.588],[.069,.060,1.577],[.064,.071,1.572]]
    lam=[[0,.096,1.622],[.014,.100,1.613],[.030,.099,1.603],[.043,.094,1.590],[.054,.085,1.577],[.064,.071,1.572],[.064,.066,1.555]]
    sag=[[0,.001,1.69],[0,.03,1.69],[0,.062,1.672],[0,.085,1.645],[0,.096,1.622]]
    for nome,L,amp in(('cor',cor,1.3),('esc',esc,1.0),('lam',lam,2.0),('sag',sag,1.5)):
        for sx in((1,-1) if nome!='sag' else(1,)):
            P=s([[p[0]*sx,p[1],p[2]] for p in L])-c; P/=np.linalg.norm(P,axis=1,keepdims=True); P=densa(P,.012); n=len(P); P/=np.linalg.norm(P,axis=1,keepdims=True); T=np.gradient(P,axis=0); N=np.cross(P,T); N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
            z=np.zeros(n)
            for k,a in((9,.9),(4,.8),(2,.55)): z+=np.interp(np.arange(n),np.arange(0,n+k,k),rng.normal(0,a,len(np.arange(0,n+k,k))))
            z[0]=z[-1]=0; P=P+N*(z*amp*.0015/.075)[:,None]; out.append(densa(P,.003))
    return c,np.concatenate(out)
def assa(M,ok,ref,tam=2048,ao_am=24,log=True):
    t0=time.time(); X,REST,UVM,inf=M['X'],M['REST'],M['UVM'],M['inf']; F=M['F'][ok]; CH=M['CH'][ok]; e=M['e']; R=M['R']
    U,AF,fio=atlas(M,F,CH,tam); print('atlas %.0fs'%(time.time()-t0))
    lay=np.array([i['lay'] for i in inf])[CH]; matf=np.array([i['mat'] for i in inf])[CH]
    tri,B=raster(U,tam,np.where((lay!=2)&~fio)[0]); print('raster %.0fs cobertura %.3f'%(time.time()-t0,(tri>=0).mean()))
    # lugar dos fiapos
    livre=nd.minimum_filter((tri<0).astype(np.uint8),size=(13,13),mode='constant',cval=0); yy,xx=np.where(livre>0); k=len(yy)//2; assert len(yy),'sem lugar para os fiapos'
    cy,cx=yy[k],xx[k]; uf=UVM[F[fio]]; U[fio]=np.stack([(cx-2+uf[...,0]/.0016*4)/tam,(cy-2+uf[...,1]/.036*4)/tam],-1)
    fm=np.zeros((tam,tam),bool); fm[cy-6:cy+7,cx-6:cx+7]=True
    iy,ix=np.where(tri>=0); f=tri[iy,ix]; b=B[iy,ix].astype(np.float64); n=len(f); it=lambda A:(A[F[f]]*b[...,None]).sum(1)
    VN=normais(X,F); p=it(X); r=it(REST); uvm=it(UVM); N=it(VN); N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12; mt=matf[f]; ch=CH[f]
    pan=np.array([i['pan'] for i in inf])[ch]; ly=lay[f]
    a3=np.linalg.norm(np.cross(X[F[:,1]]-X[F[:,0]],X[F[:,2]]-X[F[:,0]]),axis=1); d1,d2=U[:,1]-U[:,0],U[:,2]-U[:,0]; a2=np.abs(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0]); ppm=(np.sqrt(a2/np.maximum(a3,1e-12))*tam)[f]
    print('px por metro: mediana',np.median(ppm).round(),'| texels',n)
    # ------------------------------------------- normal de alta
    H=N.copy(); s=M['sim']; NW=normais(s['W'],s['F'])[s['l']]
    for ip in range(len(R)):
        m=np.where((pan==ip))[0]
        if not len(m): continue
        ft=s['T'][s['pn'][s['T'][:,0]]==ip]
        for q in np.array_split(m,max(len(m)//150000,1)): t,bb=bari2(uvm[q],s['uv'],ft,lim=.6,k=7); H[q]=(NW[ft[t]]*np.clip(bb,0,1)[...,None]).sum(1)*np.where(ly[q]==1,-1,1)[:,None]
    Fh=e.F; NH=normais(M['hi'],Fh); NR=normais(e.P,Fh); rn=np.zeros((n,3))
    for c in np.unique(ch[mt<2]):
        m=np.where(ch==c)[0]
        if inf[c]['nome'].startswith('disco'): rn[m]=N[m]; continue
        g=np.where(e.g==e.idx[inf[c]['nome']])[0]; d,i=cKDTree(e.P[g]).query(r[m],k=4); w=1/(d+2e-4); q=NH[g][i]; w=w*np.clip((q*N[m][:,None]).sum(-1)+.15,0,1)+1e-9; w/=w.sum(1,keepdims=True); H[m]=(q*w[...,None]).sum(1); rn[m]=(NR[g][i]*w[...,None]).sum(1)
    H/=np.linalg.norm(H,axis=1,keepdims=True)+1e-12; ru=(H*N).sum(1)<.1; H[ru]=N[ru]
    print('normal alta %.0fs'%(time.time()-t0))
    # ------------------------------------------- sombra de contato (cycles)
    ao=ao_bake(X,F,U,tam,ao_am,~((lay==2)|fio)); AO=np.clip(ao[iy,ix],0,1); print('ao %.0fs'%(time.time()-t0), AO.mean().round(2))
    # ------------------------------------------- pintura
    C=np.zeros((n,3)); Ru=np.zeros(n); Z=np.zeros(n); T={k:ler(f'{ref}/pbr-{v}-basecolor.jpg') for k,v in dict(osso='osso-envelhecido',vest='vestido-azul-deteriorado',gola='gola-deteriorada',couro='couro-azul-petroleo',latao='latao-dourado').items()}; TR=ler(f'{ref}/pbr-osso-envelhecido-roughness.jpg'); md={k:v.reshape(-1,3).mean(0) for k,v in T.items()}
    c_=lambda *q:np.array(q)/255.
    def mix(a,b,w): w=np.asarray(w)[:,None]; return a*(1-w)+b*w
    # osso
    m=mt<2; P=r[m]; n0=rn[m]; n0/=np.linalg.norm(n0,axis=1,keepdims=True)+1e-9; ac=AO[m]
    tx=triplano(T['osso'],P,n0,.30)/md['osso']; col=c_(190,171,142)*(1+(tx-1)*.85); g1=fbm(P,.055,4,1); g2=fbm(P,.014,4,2); g3=fbm(P,.0045,3,3)
    col=mix(col,c_(216,201,174),sm(g1,.50,.70)*.60); col=mix(col,c_(146,112,76),sm(g2,.48,.72)*.62*sm(g1,.25,.6)); col=mix(col,c_(104,72,44),sm(g2*.5+g3*.5,.57,.70)*.62)
    gv=fbm(P*[1,1,.16],.0075,3,71); lg=np.isin(np.array([i['nome'][:5] for i in inf])[ch[m]],['tibia','femur','fibul','umero','radio','ulna_']); col=mix(col,c_(122,88,56),lg*sm(gv,.54,.72)*.45)
    poro=sm(ruido(P,.0021,5),.80,.93)*sm(fbm(P,.02,2,6),.42,.62); col=mix(col,c_(92,62,38),poro*.55); z=-poro*.00022+(g3-.5)*.00022
    # rachaduras finas no sentido do osso
    rj=np.abs(fbm(P*[1,1,.12],.008,3,8)-.5); longo=np.isin(np.array([i['nome'][:5] for i in inf])[ch[m]],['tibia','femur','fibul','umero','radio','ulna_']); ra=longo*sm(.008-rj,0,.007)*sm(fbm(P,.04,2,9),.52,.66); col=mix(col,c_(84,56,34),ra*.6); z-=ra*.00035
    su=1-ac; col=mix(col,c_(76,56,39),np.clip(sm(su,.18,.85)*.86,0,1)); col=mix(col,c_(26,19,13),sm(su,.62,.96)*.82)
    nom=np.array([i['nome'] for i in inf]); cr=nom[ch[m]]=='cranio'
    if cr.any():
        c,L=suturas(e,M['Tpe']); d=P[cr]-c; rr=np.linalg.norm(d,axis=1); d/=rr[:,None]; ds=cKDTree(L).query(d)[0]*rr; fora=sm((n0[cr]*d).sum(1),.35,.6)*sm(rr,.055,.066); var=.55+.45*ruido(P[cr],.006,12)
        k=sm(.00125-ds,0,.0008)*fora*var; h=sm(.0055-ds,0,.0055)*fora; cc=col[cr]; cc=mix(cc,c_(128,92,56),h*.42); cc=mix(cc,c_(52,34,20),k*.92); zc=z[cr]-k*.00085+h*(1-k)*.00018
        # fundo das orbitas e do nariz bem escuro; testa e cocuruto gastos e claros
        q=P[cr]; o=np.zeros(len(q))
        for sx in(1,-1): w=(q-np.array([sx*.0325,-.066,.6975]))/[.0175,.024,.0165]; dn=(np.array([sx*.0325,-.080,.6975])-q); dn/=np.linalg.norm(dn,axis=1,keepdims=True)+1e-9; o=np.maximum(o,(1-sm(np.sqrt((w**2).sum(1)),.55,1.05))*sm((n0[cr]*dn).sum(1),.0,.35)*(1-sm(np.abs(q[:,0]),.046,.050)*sm(q[:,1],-.078,-.070)))   # so a parede de dentro da orbita
        w=(q-np.array([0,-.076,.664]))/[.0125,.018,.018]; o=np.maximum(o,1-sm(np.sqrt((w**2).sum(1)),.5,1.0)); na_=(1-sm(np.abs(q[:,0]),.0095,.0125))*sm(q[:,2],.654,.659)*(1-sm(q[:,2],.681,.686))*sm(q[:,1],-.0895,-.0835)*(q[:,1]<-.03); o=np.maximum(o,na_*1.15); cc=mix(cc,c_(22,16,11),np.clip(o*.95,0,.96)); cc=mix(cc,c_(222,205,174),sm(q[:,2],.72,.775)*.30*(1-h)); col[cr]=cc; z[cr]=zc
    di=np.char.startswith(nom[ch[m]],'disco'); col[di]=mix(np.tile(c_(96,68,44),(di.sum(),1)),c_(52,35,22),sm(su[di]*.6+g3[di]*.5,.3,.8))
    de=mt[m]==1; 
    if de.any(): dc=mix(np.tile(c_(214,196,156),(de.sum(),1)),c_(168,128,76),sm(su[de],.3,.85)*.9); dc=mix(dc,c_(70,46,28),sm(su[de],.72,.97)*.8); dc=dc*(1+(fbm(P[de],.006,3,21)[:,None]-.5)*.22); col[de]=dc; z[de]*=.3
    C[m]=col; Z[m]=z; Ru[m]=np.clip(.66+(triplano(TR,P,n0,.30)[:,0]-.8)*.5+su*.20-sm(g1,.5,.75)*.08,.35,.95); Ru[np.where(m)[0][de]]-=.26
    # vestido
    for ip,rr_ in enumerate(R):
        m=np.where(pan==ip)[0]
        if not len(m): continue
        q=uvm[m]; mo=rr_['m']; ac=AO[m]; su=1-ac; av=ly[m]==1; tx=amostra(T['vest'],q+ip*.37,.62)/md['vest']; col=c_(24,42,46)*(1+(tx-1)*.9); P3=np.c_[q,np.full(len(q),ip*3.7)]
        g1=fbm(P3,.11,4,31); g2=fbm(P3*[1,.45,1],.011,4,32); g3=fbm(P3*[1,.40,1],.0042,3,33); gr=ruido(P3,.0019,37)-.5+.6*(ruido(P3,.0034,38)-.5); g4=fbm(P3,.03,4,34)
        col=mix(col,c_(36,60,64),sm(g1,.5,.75)*.45); col=mix(col,c_(14,24,27),sm(1-g1,.5,.75)*.55)   # desbotado e manchado
        torn=rr_['dens']; dt=cKDTree(torn).query(q)[0]; f1=np.exp(-dt/.0075); f2=np.exp(-dt/.030)
        col=mix(col,c_(84,70,53),np.clip(sm(g2,.52,.74)*(.05+.62*f2)+sm(g4*.5+g3*.5,.58,.72)*.26,0,.8)); col=mix(col,c_(122,106,82),sm(g3,.50,.70)*f1*.90); col=mix(col,c_(96,82,62),sm(g3,.66,.76)*sm(g1,.4,.62)*.45)
        Ns=H[m]; col=mix(col,c_(108,100,86),sm(Ns[:,2],.45,.95)*sm(g4,.3,.65)*.22*(~av))   # poeira assentada em cima
        # costuras
        h=np.zeros(len(m)); L=rr_['cost']
        for ln,tipo in L:
            d=cKDTree(ln).query(q)[0]; k=sm(.0016-d,0,.0013); pf=sm(.006-d,0,.006); fr=.5+.5*np.sin((q[:,0]+q[:,1])*2100); h+=-k*.0009+pf*(1-k)*.00045*(.65+.35*fr); col=mix(col,c_(11,20,24),k*.72*(~av)); col=mix(col,c_(70,84,82),sm(.0022-np.abs(d-.0036),0,.0012)*sm(fr,.55,.8)*.22*(~av))
        ux=ppm[m]; tw=np.sin((q[:,0]+q[:,1]*.8)*2*math.pi/.0042)*.5+np.sin((q[:,0]-q[:,1])*2*math.pi/.0060)*.25; h+=tw*.00013+(g3-.5)*.00055*(.35+f2)+(g4-.5)*.0011
        # franzido e vincos finos perto da cintura
        if rr_['nome'].startswith('saia'): w=np.exp(-((q[:,1]-.03)/.05)**2); h+=.0016*w*np.sin(q[:,0]*2*math.pi/.016+3*np.sin(q[:,0]*23)); col=col*(1+.20*w*np.sin(q[:,0]*2*math.pi/.016+3*np.sin(q[:,0]*23)))[:,None]
        h+=.0015*(fbm(P3*[1,.45,1],.034,3,36)-.5)
        col=mix(col,c_(10,15,16),sm(su,.25,.95)*.72); col=col*np.where(av,.62,1)[:,None]; col=col*(1+gr*.34)[:,None]; C[m]=col; Z[m]=h+gr*.00016; Ru[m]=np.clip(.90+(g4-.5)*.12,.7,1)
    # gola
    for j,g in enumerate(M['GO']):
        m=np.where(pan==100+j)[0]
        if not len(m): continue
        q=uvm[m]; P3=np.c_[q,np.full(len(q),50+j*2.3)]; su=1-AO[m]; tx=amostra(T['gola'],q+j*.31,.30)/md['gola']; col=c_(201,184,150)*(1+(tx-1)*.55); g1=fbm(P3,.030,4,41); g2=fbm(P3,.008,4,42); dt=cKDTree(g['dens']).query(q)[0]; f1=np.exp(-dt/.0045)
        col=mix(col,c_(222,209,180),sm(g1,.5,.72)*.5); col=mix(col,c_(150,118,78),sm(g2,.52,.74)*.5); col=mix(col,c_(116,82,48),np.clip(f1*(.35+sm(g2,.4,.65)*.6),0,.9)); col=mix(col,c_(72,52,34),sm(su,.3,.95)*.75)
        d=np.abs(dt-.0055); k=sm(.0012-d,0,.0010); tw=np.sin(q[:,0]*2*math.pi/.0030)*np.sin(q[:,1]*2*math.pi/.0030); C[m]=col; Z[m]=-k*.00035+tw*.00009+(g2-.5)*.0007; Ru[m]=.88
    # couro, sola, latao
    for nm,bs,cl,es in(('couro_sapato',(30,41,44),(128,100,68),(12,16,18)),('couro_cinto',(44,44,44),(120,94,64),(15,15,15)),('sola',(86,62,42),(120,92,62),(30,21,14))):
        m=np.where(mt==MATS.index(nm))[0]
        if not len(m): continue
        P=r[m]+ch[m][:,None]*.013; su=1-AO[m]; tx=triplano(T['couro'],P,np.abs(N[m])+.01,.22)/md['couro']; g1=fbm(P,.022,4,51); g2=fbm(P,.0062,4,52); g3=fbm(P,.0022,3,53); col=c_(*bs)*(1+(tx-1)*.9)
        cv=curv(X,F,VN)[F[f[m]]]; cv=(cv*b[m]).sum(1); ed=sm(cv,.10,.55); g=sm(g2,.48,.70)
        col=mix(col,c_(*cl),np.clip(sm(g1*.35+g2*.35+g3*.30,.545,.64)*.50+ed*sm(g2*.6+g3*.4,.42,.62)*.85,0,.85)); col=mix(col,c_(*es),sm(su,.3,.95)*.80); C[m]=col; h=(g3-.5)*.00022-sm(.03-np.abs(g1-.5),0,.03)*.00010
        if nm=='couro_sapato': # costuras: biqueira curva, lateral e atras
            q=r[m].copy(); sd=np.where(q[:,0]>0,1,-1); cab=np.isin(nom[ch[m]],['cabedal_e','cabedal_d']); tz0=e_torn(M); q0=q-np.where((sd>0)[:,None],tz0['_e'],tz0['_d'])
            d1=np.abs(q0[:,1]+.150+ (q0[:,0]/.040)**2*.016); d2=np.where(np.abs(q0[:,1]-.0)<.02,np.abs(q0[:,1]+.030+.10*(q0[:,2]-.07)),1); d2=np.abs(q0[:,1]+.022+.12*(q0[:,2]-.06)); d3=np.where(q0[:,1]>.02,np.abs(q0[:,0]),1)
            for d in(d1,d2,d3): k=sm(.0013-d,0,.0009)*cab; pf=sm(.0035-d,0,.0035)*cab; h+=-k*.0007+pf*(1-k)*.0002; C[m]=mix(C[m],c_(150,122,86),pf*(1-k)*.30); C[m]=mix(C[m],c_(12,17,19),k*.8)
        if nm=='couro_cinto': # pesponto nas bordas e furos
            zc=np.abs(np.abs(r[m][:,2]-pecas_ZB())-.0118); k=sm(.0010-zc,0,.0008)*sm(np.sin(r[m][:,0]*1500),-.3,.3); h-=sm(.0012-zc,0,.0010)*.0003; C[m]=mix(C[m],c_(124,104,76),k*.55)
            for xf in(-.034,-.052,.050,.066): 
                d=np.hypot(r[m][:,0]-xf,r[m][:,2]-pecas_ZB()); k=sm(.0024-d,0,.0010)*(r[m][:,1]<0); C[m]=mix(C[m],c_(8,8,8),k*.95); h-=k*.0008
        Z[m]=h; Ru[m]=np.clip((.46 if nm=='couro_sapato' else .55 if nm=='couro_cinto' else .8)+(g1-.4)*.5+ed*.15,.3,.95)
    m=np.where(mt==MATS.index('latao'))[0]
    if len(m): P=r[m]; su=1-AO[m]; tx=triplano(T['latao'],P,np.abs(N[m])+.01,.12)/md['latao']; g1=fbm(P,.0035,4,61); col=c_(196,148,62)*(1+(tx-1)*.8); col=mix(col,c_(232,192,104),sm(g1,.52,.72)*.45); col=mix(col,c_(96,66,26),sm(1-g1,.52,.70)*.50); col=mix(col,c_(44,29,12),sm(su,.22,.85)*.85); zz=(g1-.5)*.00010
    if len(m):
        le=nom[ch[m]]=='leque'
        if le.any(): # sulcos entre as varetas do leque
            u_=uvm[m[le]]; cu=np.abs(np.sin(u_[:,0]/UVM[M['F'][M['CH']==ch[m[le]][0]]][...,0].max()*11*math.pi)); k=sm(.42-cu,0,.30); cl_=sm(cu,.75,.98); q=mix(col[le],c_(58,38,14),k*.85); col[le]=mix(q,c_(240,206,126),cl_*.45); zz[le]+=cu*.0011
    if len(m): C[m]=col; Z[m]=zz; Ru[m]=.34+.25*sm(1-g1,.45,.7)+su*.2
    print('pintura %.0fs'%(time.time()-t0))
    # ------------------------------------------- altura -> normal; composicao no espaco tangente do three.js
    im=lambda A:cheio(A,iy,ix,tam)
    zi=im(Z[:,None])[...,0]; gy,gx=np.gradient(zi); m_=tri>=0
    gx=gx[iy,ix]*ppm; gy=gy[iy,ix]*ppm; lim=np.hypot(gx,gy); k=np.minimum(1,.9/np.maximum(lim,1e-9)); gx*=k; gy*=k
    A=X[F]; q0,q1=(A[:,1]-A[:,0]),(A[:,2]-A[:,0]); s0,s1=U[:,1]-U[:,0],U[:,2]-U[:,0]; dt=(s0[:,0]*s1[:,1]-s0[:,1]*s1[:,0]); sg=np.sign(dt)[f][:,None]
    a=np.cross(q1[f],N); b_=np.cross(N,q0[f]); Tn=(a*s0[f][:,:1]+b_*s1[f][:,:1])*sg; Bn=(a*s0[f][:,1:]+b_*s1[f][:,1:])*sg; es=np.sqrt(np.maximum((Tn**2).sum(1),(Bn**2).sum(1)))[:,None]+1e-20; Tn/=es; Bn/=es
    nx,ny,nz=(H*Tn).sum(1),(H*Bn).sum(1),np.maximum((H*N).sum(1),.15); nt=np.stack([nx/nz-gx,ny/nz-gy,np.ones(n)],-1); nt/=np.linalg.norm(nt,axis=1,keepdims=True)
    CI=im(C); CI[fm]=np.array([62,62,54])/255; NI=im(nt); NI[fm]=[0,0,1]; NI/=np.linalg.norm(NI,axis=-1,keepdims=True)+1e-9; RI=im(Ru[:,None])[...,0]; RI[fm]=.95
    u8=lambda A:(np.clip(A,0,1)*255+.5).astype(np.uint8)[::-1]
    print('fim %.0fs'%(time.time()-t0)); return dict(U=U,F=F,CH=CH,VN=VN,c=u8(CI),n=u8(NI*.5+.5),r=u8(RI),AF=AF,ao=u8(ao))
def pecas_ZB(): return ZB
def e_torn(M): J=M['tz']; return {a:np.array([J[a][0]+sx*.006,J[a][1]+.029,0]) for a,sx in(('_e',1),('_d',-1))}
def curv(X,F,VN):
    E=np.r_[F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]; d=X[E[:,1]]-X[E[:,0]]; l=np.linalg.norm(d,axis=1)+1e-9; k=-(d/l[:,None]*VN[E[:,0]]).sum(1); s=np.zeros(len(X)); c=np.zeros(len(X)); np.add.at(s,E[:,0],k); np.add.at(c,E[:,0],1); return s/np.maximum(c,1)
def cheio(A,iy,ix,tam):
    I=np.zeros((tam,tam,A.shape[1])); m=np.ones((tam,tam),bool); I[iy,ix]=A; m[iy,ix]=False; j=nd.distance_transform_edt(m,return_distances=False,return_indices=True); return I[j[0],j[1]]
def ao_bake(X,F,U,tam,am,usa):
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=am; sc.cycles.use_denoising=False
    if sc.world is None: sc.world=bpy.data.worlds.new('w')
    sc.world.light_settings.distance=.16
    def ob(nome,f,u=None):
        me=bpy.data.meshes.new(nome); k,inv=np.unique(f,return_inverse=True); me.from_pydata(X[k].tolist(),[],inv.reshape(-1,3).tolist()); me.shade_smooth(); o=bpy.data.objects.new(nome,me); sc.collection.objects.link(o)
        if u is not None: l=me.uv_layers.new(name='uv'); l.data.foreach_set('uv',u.astype(np.float32).ravel())
        return o
    o=ob('ao',F[usa],U[usa]); z=ob('resto',F[~usa]) if (~usa).any() else None
    img=bpy.data.images.new('ao',tam,tam,float_buffer=True); mt=bpy.data.materials.new('ao'); mt.use_nodes=True; nn=mt.node_tree.nodes.new('ShaderNodeTexImage'); nn.image=img; mt.node_tree.nodes.active=nn; o.data.materials.append(mt)
    for q in bpy.context.selected_objects: q.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.bake(type='AO',margin=4,use_clear=True); a=np.empty(tam*tam*4,np.float32); img.pixels.foreach_get(a); a=a.reshape(tam,tam,4)[...,0]
    for q in(o,z):
        if q: bpy.data.objects.remove(q)
    return nd.gaussian_filter(a,.7)

# parte 7: versao leve e arquivos finais
def objeto(nome,X,F,U,N=None):
    k,inv=np.unique(F,return_inverse=True); inv=inv.reshape(-1,3); me=bpy.data.meshes.new(nome); me.from_pydata(X[k].tolist(),[],inv.tolist()); l=me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv',U.astype(np.float32).ravel()); me.validate(); me.shade_smooth()
    if N is not None: me.normals_split_custom_set_from_vertices(N[k].tolist())
    o=bpy.data.objects.new(nome,me); bpy.context.scene.collection.objects.link(o); return o
def tira(o):
    me=o.data; me.calc_loop_triangles(); n=len(me.loop_triangles); V=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',V); T=np.empty(n*3,np.int32); me.loop_triangles.foreach_get('vertices',T); L=np.empty(n*3,np.int32); me.loop_triangles.foreach_get('loops',L); u=np.empty(len(me.loops)*2,np.float32); me.uv_layers[0].data.foreach_get('uv',u); N=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('normal',N)
    return V.reshape(-1,3).astype(float),T.reshape(-1,3),u.reshape(-1,2)[L].reshape(-1,3,2),N.reshape(-1,3)
PESO={'osso':4700,'dente':420,'vestido':4000,'gola':330,'couro_cinto':260,'couro_sapato':760,'sola':190,'latao':260}
def leve(X,F,U,mat,lay,VN,grp):
    """pano com uma face so (material dos dois lados), sem fiapos; cada material com seu orcamento; mesmas UVs"""
    GV=[];GF=[];GU=[];GN=[];off=0
    for m,n in PESO.items():
        k=(mat==MATS.index(m))
        if m in('vestido','gola'): k&=(lay==0)
        if not k.any(): continue
        o=objeto(m,X,F[k],U[k]); d=o.modifiers.new('d','DECIMATE'); d.ratio=min(1,n/k.sum()); d.use_collapse_triangulate=True
        e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me=bpy.data.meshes.new_from_object(e); me.validate(); q=bpy.data.objects.new('q',me); V,T,u,N=tira(q); bpy.data.objects.remove(o); GV.append(V);GF.append(T+off);GU.append(u);GN.append(N);off+=len(V)
    return np.concatenate(GV),np.concatenate(GF),np.concatenate(GU),np.concatenate(GN)
def grava(nome,X,F,U,N,arq):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    o=objeto(nome,X,F,U,N); m=bpy.data.materials.new('eleanor_ossos'); m.use_nodes=True; m.use_backface_culling=False; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=.8; b.inputs['Metallic'].default_value=0; o.data.materials.append(m)
    for q in bpy.context.selected_objects: q.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active=o
    bpy.ops.export_scene.gltf(filepath=arq,export_format='GLB',use_selection=True,export_yup=True,export_normals=True,export_texcoords=True,export_tangents=False,export_materials='EXPORT',export_image_format='NONE',export_animations=False,export_skins=False,export_morph=False,export_extras=False,export_apply=False)

# ================================================================ simulacao do pano
CINTO_X=14.   # o cinto tomba para a frente quando ela desaba
def simula(obj,alvo,arq,passo=.0125,borda=.0095,nf=None):
    """pano com colisao nos ossos: em pe (poucos quadros) ou caindo da pose em pe para a pose da camara"""
    jogo=alvo=='jogo'; nf=nf or (170 if jogo else 24); e=Esqueleto(obj); e.pose(EMPE); J={k:{a:e.fim[k+a].copy() for a in('_e','_d')} for k in('ombro','cotov','punho')}
    R=paineis(J['ombro'],J['cotov'],J['punho']); v,T,uv,pn,torn=malha(R,passo,borda); T=unica(v,T); u_=np.unique(T); mp=np.full(len(v),-1); mp[u_]=np.arange(len(u_)); v,uv,pn,torn,T=v[u_],uv[u_],pn[u_],torn[u_],mp[T]
    W,F,l=solda(v,T); pain=np.zeros(len(W),int); pain[l]=pn; C=Colisor(e,sap=sapatos_repouso(e)); off=np.array([0,.235,.47]) if jogo else np.zeros(3)
    ini=dict(EMPE)
    for k in('bac_pos','punho_e','punho_d','tornoz_e','tornoz_d'): ini[k]=list(np.array(ini[k])+off)
    NK=18 if jogo else 1; F0=8; F1=70 if jogo else 9
    # pontos guiados: gola segue T3, ombros seguem as escapulas, cintura segue o cinto rigido em L3
    cint=np.abs(W[:,2]-ZW)<.004; gola=(W[:,2]>1.376)&(np.abs(W[:,0])<.082); ombro={a:(W[:,2]>1.374)&(W[:,0]*sx>=.082)&(W[:,0]*sx<.152)&(pain<2) for a,sx in(('_e',1),('_d',-1))}
    dz=np.array([0,0,EMPE['bac_pos'][2]]); e.pose(EMPE); g0=lambda n:(e.T[n][0].copy(),e.T[n][1]-dz); T3,L3=g0('T3'),g0('L3'); E0={a:g0('escap'+a) for a in ombro}; X=W-dz
    leva=lambda A,B:((X-A[1])@A[0])@B[0].T+B[1]
    def ancora(t):
        L=e.T['L3']; r=rot(L[0]@np.array([1.,0,0]),t*CINTO_X); pv=L[0]@e.J['L3']+L[1]; O=np.where(gola[:,None],leva(T3,e.T['T3']),(leva(L3,L)-pv)@r.T+pv)
        for a in ombro: O=np.where(ombro[a][:,None],leva(E0[a],e.T['escap'+a]),O)
        return O
    Ks=[];As=[]
    for k in range(NK+1): t=k/NK; t=t*t*(3-2*t); e.pose(mistura(ini,JOGO,t) if jogo else ini); Ks.append(C.pose()); As.append(ancora(t))
    W0=W+off; bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.frame_start=1; sc.frame_end=nf; sc.render.fps=24
    def cria(nome,V,Fc): me=bpy.data.meshes.new(nome); me.from_pydata(np.asarray(V).tolist(),[],[tuple(map(int,f)) for f in Fc]); me.update(); o=bpy.data.objects.new(nome,me); sc.collection.objects.link(o); return o
    def chaves(o,pos):
        o.shape_key_add(name='b'); n=len(pos); fr=[F0+(F1-F0)*j/(n-1) for j in range(n)]
        for i,p in enumerate(pos):
            k=o.shape_key_add(name='k%d'%i); k.data.foreach_set('co',np.asarray(p,np.float32).ravel())
            for j in(i-1,i,i+1):
                if 0<=j<n: k.value=1. if j==i else 0.; k.keyframe_insert('value',frame=fr[j])
        for ly in o.data.shape_keys.animation_data.action.layers:
            for st in ly.strips:
                for cb in st.channelbags:
                    for c in cb.fcurves:
                        for q in c.keyframe_points: q.interpolation='LINEAR'
    def colide(o,ext,at): o.modifiers.new('c','COLLISION'); s=o.collision; s.thickness_outer=ext; s.thickness_inner=.02; s.cloth_friction=at; s.damping=.5; s.use_normal=False; s.use_culling=False
    o=cria('corpo',Ks[0],C.F); chaves(o,Ks); colide(o,.0035,6.); CX=[(0,1,5,4),(2,6,7,3),(0,2,3,1),(4,5,7,6),(0,4,6,2),(1,3,7,5)]
    if jogo:
        colide(cria('encosto',[(x,y,z) for z in(.40,2.3) for y in(.36,.46) for x in(-.56,.56)],CX),.003,6.)   # parede inteira: nada vai para tras do encosto
        colide(cria('piso',[(x,y,z) for z in(.30,.47) for y in(-1,1) for x in(-1,1)],CX),.0035,20.)
        n=40; c=[(.552*math.cos(a*2*math.pi/n),.552*math.sin(a*2*math.pi/n)) for a in range(n)]; colide(cria('vidro',[(x,y,z) for z in(.40,2.4) for x,y in c],[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]),.004,6.)
    pan=cria('pano',W0,F); vg=pan.vertex_groups.new(name='pin')
    if jogo:
        omb=ombro['_e']|ombro['_d']
        for sel,w in((gola,.9),(cint,.75),(omb,.6)):
            for i in np.where(sel)[0]: vg.add([int(i)],w,'REPLACE')
        chaves(pan,[np.where((gola|cint|omb)[:,None],a,W0) for a in As])
    else:
        h=np.clip((1.02-W[:,2])/.25,0,1)*np.isin(pain,[2,3]); man=np.isin(pain,[4,5])&(W[:,2]<1.20)
        for i in range(len(W)): vg.add([i],float(.55 if man[i] else .985-.93*h[i]),'REPLACE')
    m=pan.modifiers.new('cl','CLOTH'); s=m.settings; c=m.collision_settings; s.quality=8; s.mass=.25; s.air_damping=1.2; s.tension_stiffness=s.compression_stiffness=28; s.shear_stiffness=12; s.bending_model='ANGULAR'; s.bending_stiffness=.9; s.tension_damping=s.compression_damping=6; s.shear_damping=6; s.bending_damping=1.; s.vertex_group_mass='pin'; s.pin_stiffness=1.
    c.use_collision=True; c.collision_quality=3; c.distance_min=.003; c.use_self_collision=True; c.self_distance_min=.0028; c.self_friction=6; c.impulse_clamp=0; m.point_cache.frame_start=1; m.point_cache.frame_end=nf; t0=time.time()
    for f in range(1,nf+1):
        sc.frame_set(f)
        if f%40==0: print('quadro',f,'%.0fs'%(time.time()-t0),flush=True)
    o=pan.evaluated_get(bpy.context.evaluated_depsgraph_get()); q=np.empty(len(W)*3,np.float32); o.data.vertices.foreach_get('co',q); np.savez(arq,W=q.reshape(-1,3),F=F,W0=W0,uv=uv,pn=pn,l=l,T=T,torn=torn)
def main():
    a=argparse.ArgumentParser(); a.add_argument('--obj',required=True); a.add_argument('--refs',required=True); a.add_argument('--trabalho',required=True); a.add_argument('--pose',choices=['jogo','pe'],default='jogo'); a.add_argument('--saida'); a.add_argument('--tam',type=int,default=2048); a.add_argument('--sem-simular',action='store_true'); a=a.parse_args()
    os.makedirs(a.trabalho,exist_ok=True); sim=os.path.join(a.trabalho,f'sim_{a.pose}.npz'); saida=a.saida or (os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','jogo','assets','modelos') if a.pose=='jogo' else a.trabalho); nome='eleanor_ossos' if a.pose=='jogo' else 'eleanor_ossos_pe'
    if not a.sem_simular or not os.path.exists(sim): simula(a.obj,a.pose,sim)
    bpy.ops.wm.read_factory_settings(use_empty=True); M=monta(a.obj,sim,a.pose); ok=visiveis(M['X'],M['F'],np.array([M['inf'][i]['mat']==MATS.index('fio') for i in M['CH']])); print('triangulos',ok.sum()); Q=assa(M,ok,a.refs,a.tam)
    for k in 'cnr': Image.fromarray(Q[k]).save(os.path.join(saida,f'{nome}_{k}.jpg'),quality=91 if k!='r' else 86,subsampling=0 if k=='n' else 2,optimize=True)
    mat=np.array([M['inf'][i]['mat'] for i in Q['CH']]); lay=np.array([M['inf'][i]['lay'] for i in Q['CH']]); grava(nome,M['X'],Q['F'],Q['U'],Q['VN'],os.path.join(saida,nome+'.glb'))
    V,F,U,N=leve(M['X'],Q['F'],Q['U'],mat,lay,Q['VN'],None); print('triangulos lod',len(F)); grava(nome+'_lod',V,F,U,N,os.path.join(saida,nome+'_lod.glb'))
if __name__=='__main__': main()
