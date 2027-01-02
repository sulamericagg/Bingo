"""Animacoes do Victor, 30 quadros por segundo. Poses-chave em graus; pe plantado gira em torno da planta (bola do pe), entao nao escorrega; gravata com mola."""
from comum import *
import pickle,json
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d
ix=NO.index;B=len(NO)
def Re(v):
    x,y,z=v;return rot([0,1,0],y)@rot([1,0,0],x)@rot([0,0,1],z)
PAR=dict(h=(0,-.014,0),hr=(0,0,0),c1=(0,0,0),c2=(1,0,0),pt=(2,0,0),pc=(3,0,0),cb=(-2,0,0),cle=(0,0,0),cld=(0,0,0),bre=(4,0,1),brd=(4,0,-1),ane=(-14,0,0),and_=(-14,0,0),mae=(0,0,0),mad=(0,0,0),
 fe=(0,0,0,0,0),fd=(0,0,0,0,0),ike=1.,ikd=1.,cxe=(0,0,0),cxd=(0,0,0),cne=(0,0,0),cnd=(0,0,0),pee=(0,0,0),ped=(0,0,0),je=(.05,0,1),jd=(-.05,0,1),he=(.3,1,.2),hd=(-.3,1,.2),hew=0.,hdw=0.,ce=(.5,-.4,-1),cd=(-.5,-.4,-1))
M_=lambda v:(v[0],-v[1],-v[2])
def canais(chaves,n,base=PAR,laco=False):
    """[(t, {canal: valor})] -> canal por quadro"""
    C={};t=np.arange(n)/30.;c0={**base,**chaves[0][1]};T=(n-1)/30.
    for k in PAR:
        P=[(a,d[k]) for a,d in chaves if k in d]
        if not P or P[0][0]>0: P=[(0,c0[k])]+P
        tt=np.array([p[0] for p in P],float);v=np.array([np.atleast_1d(p[1]) for p in P],float)
        C[k]=np.repeat(v[:1],n,0) if len(tt)==1 else PchipInterpolator(tt,v,axis=0)(np.clip(t,tt[0],tt[-1]))
    return C
def dois(h,a,l1,l2,polo,d0,e0,lado0):
    """cadeia de dois ossos: devolve rotacoes globais"""
    d=a-h;D=np.linalg.norm(d);d=d/max(D,1e-6);falta=max(0,D-(l1+l2)*.9995);D=min(max(D,abs(l1-l2)+.02),(l1+l2)*.9995);ca=(l1*l1+D*D-l2*l2)/(2*l1*D);an=math.acos(max(-1,min(1,ca)));s=un(np.cross(d,polo));p=np.cross(s,d);j=h+d*(l1*ca)+p*(l1*math.sin(an));e=h+d*D
    def b(x,s_): x=un(x);y=un(s_-x*(s_@x));return np.stack([x,y,np.cross(x,y)],1)
    return b(j-h,s)@b(d0,lado0).T,b(e-j,s)@b(e0,lado0).T,falta
def quadro(C,f):
    R=[np.eye(3)]*B;G=[None]*B;X=np.zeros((B,3));g=lambda k:C[k][f]
    loc={'quadril':Re(g('hr')),'coluna1':Re(g('c1')),'coluna2':Re(g('c2')),'peito':Re(g('pt')),'pescoco':Re(g('pc')),'cabeca':Re(g('cb'))}
    for s,n in (('e','ane'),('d','and_')): loc|={'clavicula_'+s:Re(g('cl'+s)),'braco_'+s:Re(g('br'+s)),'antebraco_'+s:Re(g(n)),'mao_'+s:Re(g('ma'+s)),'coxa_'+s:Re(g('cx'+s)),'canela_'+s:Re(g('cn'+s)),'pe_'+s:Re(g('pe'+s))}
    falta=0;slerp=lambda A,B_,w:A if w<=0 else B_ if w>=1 else mistura(A,B_,w)
    for i,n in enumerate(NO):
        p=PAI[i];Gp=np.eye(3) if p<0 else G[p];X[i]=POS[i]+g('h') if p<0 else X[p]+Gp@(POS[i]-POS[p])
        if G[i] is None: G[i]=Gp@loc.get(n,np.eye(3))
        s=n[-1]
        if n.startswith('coxa_') and g('ik'+s)[0]>0:
            fx,fz,fy,yaw,pit=g('f'+s);b0=POS[ix('dedos_'+s)];RF=rot([0,1,0],yaw)@rot([1,0,0],pit);bola=b0+L(fx,fy,fz);a=bola+RF@(POS[ix('pe_'+s)]-b0);c,k=ix('canela_'+s),ix('pe_'+s);A,Bq,fl=dois(X[i],a,np.linalg.norm(POS[c]-POS[i]),np.linalg.norm(POS[k]-POS[c]),un(rot([0,1,0],yaw)@g('j'+s)),POS[c]-POS[i],POS[k]-POS[c],np.cross(POS[c]-POS[i],L(0,0,1)));w=float(g('ik'+s)[0]);falta=max(falta,fl*w)
            G[i]=slerp(G[i],A,w);G[c]=slerp(G[i]@loc['canela_'+s],Bq,w);G[k]=slerp(G[c]@loc['pe_'+s],RF,w);d=ix('dedos_'+s);G[d]=slerp(G[k],rot([0,1,0],yaw) if pit>0 else RF,w)
            if w<1:   # no meio da troca entre perna solta e pe preso, a sola nao passa do chao
                l1,l2=np.linalg.norm(POS[c]-POS[i]),np.linalg.norm(POS[k]-POS[c]);X1=X[i]+G[i]@(POS[c]-POS[i]);X2=X1+G[c]@(POS[k]-POS[c]);m=-1. if s=='d' else 1.;pts=np.array([(.139*m+a_,0,b_) for a_,b_ in((-.032,-.10),(.03,-.10),(-.04,.10),(.05,.10),(-.01,.19),(.04,.185))]);y=(X2+(pts-POS[k])@G[k].T)[:,1].min()
                if y<0: G[i],G[c],_=dois(X[i],X2-L(0,y,0),l1,l2,un(X1-(X[i]+X2)/2+1e-6),POS[c]-POS[i],POS[k]-POS[c],np.cross(POS[c]-POS[i],L(0,0,1)))
        if n.startswith('braco_') and g('h'+s+'w')[0]>0:
            c,k=ix('antebraco_'+s),ix('mao_'+s);A,Bq,_=dois(X[i],g('h'+s),np.linalg.norm(POS[c]-POS[i]),np.linalg.norm(POS[k]-POS[c]),g('c'+s),POS[c]-POS[i],POS[k]-POS[c],np.cross(POS[c]-POS[i],L(.0,0,-1)));w=float(g('h'+s+'w')[0]);G[i]=slerp(G[i],A,w);G[c]=slerp(G[i]@loc['antebraco_'+s],Bq,w)
    return G,X,falta
def mistura(A,B_,w):
    from scipy.spatial.transform import Rotation as Ro
    d=Ro.from_matrix(A.T@B_).as_rotvec();return A@Ro.from_rotvec(d*w).as_matrix()
def gravata(G,laco):
    """mola amortecida: cai para o chao quando o peito inclina para a frente, deita no peito quando inclina para tras"""
    n=len(G);q=ix('peito');al=[]
    for g in G: d=g[q].T@L(0,-1,0);al.append((-math.degrees(math.atan2(max(d[2],0),max(-d[1],.15))),max(-32,min(32,math.degrees(math.atan2(d[0],max(-d[1],.3)))))))
    al=np.array(al);al[:,1]=np.clip(al[:,1],-20,20);al[:,0]-=.45*np.maximum(0,np.abs(al[:,1])-8);x=al[0].copy();v=np.zeros(2);o=np.zeros((n,2));volta=3 if laco else 1
    for r in range(volta):
        for f in range(n):
            for _ in range(4): v+=((al[f]-x)*130-v*9)/120;x=x+v/120
            x[0]=min(x[0],1.5);o[f]=x
    for f,g in enumerate(G):
        a,b=ix('gravata1'),ix('gravata2');g[a]=g[q]@rot([1,0,0],o[f,0]*.62)@rot([0,0,1],o[f,1]*.6);z=o[max(0,f-2)];g[b]=g[a]@rot([1,0,0],z[0]*.38)@rot([0,0,1],z[1]*.4)
def gera(chaves,dur,laco=False,ruido=None,base=PAR,solo=False,cola=None):
    n=int(round(dur*30))+1;C=canais(chaves,n,base)
    if ruido: ruido(C,np.arange(n)/30.)
    S=pickle.load(open(SAI+'malha_longe.pkl','rb')) if solo else None
    for volta in range(7 if solo else 1):
        Q=[quadro(C,f) for f in range(n)];G=[q[0] for q in Q]
        if solo:   # nada entra no chao
            X=np.array([q[1] for q in Q]);mn=minimo(S,np.array(G),X);e=np.maximum(0,-mn+.001)
            if cola and volta<5: t=np.arange(n)/30.;k=suave(cola[0]-.12,cola[0],t)*(1-suave(cola[1],cola[1]+.12,t));e=e+np.minimum(0,-mn+.001)*k   # entre apoios, o corpo nao paira
            if laco: e[:]=e.max()
            if np.abs(e).max()<.002: break
            e=gaussian_filter1d(e,.8,mode='nearest') if cola and volta<5 else np.maximum(gaussian_filter1d(np.maximum.reduce([np.roll(e,k) for k in range(-2,3)]),2,mode='nearest'),0);C['h'][:,1]+=e
    if solo:   # alisa a troca entre perna solta e pe preso
        from scipy.spatial.transform import Rotation as Ro
        for s in 'ed':
            w=C['ik'+s][:,0];m=(w>.001)&(w<.999);
            if not m.any(): continue
            k=gaussian_filter1d(np.maximum.reduce([np.roll(m*1.,j) for j in range(-2,3)]),1.)[:,None]
            from scipy.ndimage import distance_transform_edt as dt
            k=k*np.clip(dt(w<.999)/3.,0,1)[:,None]      # pe ja plantado fica intocado
            for b in('coxa_','canela_','pe_','dedos_'):
                i=ix(b+s);p=PAI[i];Lc=np.array([g[p].T@g[i] for g in G]);q=Ro.from_matrix(Lc).as_quat()
                for f in range(1,n): q[f]*=1 if q[f]@q[f-1]>=0 else -1
                q=q*(1-k)+gaussian_filter1d(q,1.6,axis=0,mode='nearest')*k;q=Ro.from_quat(q).as_matrix()
                for f in range(n): G[f][i]=G[f][p]@q[f]
        h=np.zeros(n)
        for f in range(n):
            for i in range(1,B): Q[f][1][i]=Q[f][1][PAI[i]]+G[f][PAI[i]]@(POS[i]-POS[PAI[i]])
        e=np.maximum(0,-minimo(S,np.array(G),np.array([q[1] for q in Q])));e=np.where(C['ike'][:,0]+C['ikd'][:,0]>1.999,0,e)
        for f in range(n): Q[f][1][:,1]+=e[f]
    if solo:
        from anima2 import gravata2;gravata2(G,np.array([q[1] for q in Q]))
    else: gravata(G,laco)
    X=np.array([q[1] for q in Q]);return dict(G=np.array(G),X=X,falta=max(q[2] for q in Q),C=C)
def pele(S,G,X):
    """vertices de todas as pecas num quadro"""
    A=G;t=X-np.einsum('bij,bj->bi',A,POS);o=[]
    for d in S.values():
        w=d['W']/255.;V=d['V'];P=np.zeros_like(V)
        for k in range(4): j=d['J'][:,k];P+=w[:,[k]]*(np.einsum('vij,vj->vi',A[j],V)+t[j])
        o.append(P)
    return o
def minimo(S,G,X): return np.array([min(p[:,1].min() for p in pele(S,G[f],X[f])) for f in range(len(G))])
# ------------------------------------------------------------ poses
LEAN=dict(h=(0,-.040,-.215),hr=(-12,0,0),c1=(1,0,0),c2=(3,0,0),pt=(5,2,1),pc=(20,2,2),cb=(18,4,3),cle=(0,0,-3),cld=(0,0,3),bre=(14,0,0),brd=(12,0,0),ane=(-10,0,0),and_=(-14,0,0),mae=(4,0,0),mad=(4,0,0),fe=(.01,.03,0,6,0),fd=(-.02,.0,0,-9,0),je=(.12,0,1),jd=(-.10,0,1))
SOLO=dict(h=(.42,-.767,.02),hr=(21,-4,-95.7),c1=(8,0,5.6),c2=(9,0,7),pt=(6,-3,1.1),pc=(10,0,-13),cb=(8,0,-10),cle=(0,-22,-12.4),cld=(0,12,0),bre=(-86,0,-18.7),brd=(-50,0,24),ane=(-60.8,0,0),and_=(-53.2,0,0),mae=(6,0,0),mad=(14,0,0),ike=0.,ikd=0.,cxe=(-28,0,-1.2),cxd=(-56.5,0,15.6),cne=(27.6,0,0),cnd=(56.3,0,0),pee=(14.3,0,5.3),ped=(17.7,0,0))   # angulos achados por minimizacao: ombro, quadril, perna e antebraco de baixo encostam no chao
def onda(t,T,f=0): return np.sin(2*np.pi*(t/T+f))
def tremor(t,s,a): return a*(np.sin(t*41+s)*.5+np.sin(t*67+2.1*s)*.35+np.sin(t*23+3*s)*.3)
def clipes():
    A={};I={}
    # 1 escorado: respira fundo e fraco, encostado
    T=5.
    def r(C,t):
        b=.5-.5*np.cos(2*np.pi*t/T);b=b**1.6;h=np.exp(-((t-3.3)/.16)**2)*.25;k=b+h
        C['pt'][:,0]-=5.5*k;C['c2'][:,0]-=2.5*k;C['cle'][:,2]+=4.5*k;C['cld'][:,2]-=4.5*k;C['pc'][:,0]+=2.5*k-1.5*onda(t,T,.1);C['cb'][:,0]+=1.5*onda(t,T,-.1);C['cb'][:,2]+=1.6*onda(t,T,.3);C['bre'][:,2]+=1.5*k;C['brd'][:,2]-=1.3*k;C['ane'][:,0]-=2*k;C['h'][:,1]+=.003*k;C['mae'][:,0]+=3*onda(t,T,.2)
    A['escorado']=gera([(0,LEAN)],T,True,r);I['escorado']=dict(laco=True,nota='costas num encosto inclinado 12 graus; pes na origem')
    # 2 desperta
    V=L(.150,1.395,.135);K=[(0,LEAN),(.45,dict(pt=(9,2,1),pc=(25,2,2),cb=(21,4,3),c2=(4,0,0))),(.95,dict(pt=(-10,0,0),c2=(-5,0,0),cle=(0,0,8),cld=(0,0,-8),bre=(20,0,8),brd=(20,0,-9),ane=(-26,0,0),and_=(-30,0,0),pc=(14,0,1),cb=(8,2,2),h=(0,-.034,-.205))),(1.30,dict(pc=(-4,-2,0),cb=(-8,-3,0))),(1.62,dict(pc=(6,-2,0),cb=(4,-3,0),pt=(-4,0,0),cle=(0,0,2),cld=(0,0,-2),brd=(12,0,-3),and_=(-18,0,0))),(1.7,dict(hew=0.,he=(.27,1.02,-.06))),(2.05,dict(hew=1.,he=(.285,1.13,.055),c2=(-2,0,0))),(2.62,dict(he=tuple(V+[.012,.012,-.03]),mae=(-30,0,0),pt=(-1,-7,0),cle=(0,-10,5))),(2.82,dict(he=tuple(V),mae=(-62,0,0))),(3.3,dict(pc=(11,-4,0),cb=(7,-4,2),pt=(2,-7,0),h=(.004,-.034,-.190))),(4.5,dict(he=tuple(V+[0,-.012,0]),mae=(-62,0,0),pt=(0,-7,0),c2=(0,0,0),pc=(8,-4,0),cb=(3,-4,0),h=(.004,-.036,-.190),cle=(0,-10,3)))]
    def r(C,t):
        k=suave(.6,.95,t)*(1-suave(1.5,2.3,t))+.25*suave(1.5,2.3,t)
        for c,s,a in (('pt',0,.9),('pc',1,.8),('cb',2,1.1),('brd',3,1.2),('mad',4,2.)): C[c][:,0]+=tremor(t,s,a)*k
        C['pt'][:,0]-=2.2*np.sin(np.clip(t-2.9,0,9)*4.2)*suave(2.9,3.2,t)
    A['desperta']=gera(K,4.5,ruido=r);I['desperta']=dict(laco=False,vidro_z=.19,mao='esquerda',toque_s=2.82)
    FIM={k:A['desperta']['C'][k][-1] for k in PAR}
    # 3 cambaleia: esquerdo, direito, mao num apoio a direita e a frente
    AP=L(-.36,1.00,1.16);f0=FIM['fe'];g0=FIM['fd'];fe1=(.05,.50,0,10,0);fd1=(-.05,.93,0,-14,0)
    K=[(0,FIM),(.30,dict(h=(-.035,-.055,-.20),hr=(-9,0,-2),c2=(6,0,0),pc=(14,0,0),cb=(8,0,0),hew=1.,fe=tuple(f0))),(.48,dict(hew=0.,fe=(.02,.06,.0,7,38))),(.72,dict(fe=(.07,.34,.10,12,18),h=(-.02,-.075,.06),hr=(6,4,-4),c1=(6,0,0),c2=(8,0,0),pt=(7,6,3),bre=(-22,0,26),brd=(24,0,-30),ane=(-44,0,0),and_=(-40,0,0),mae=(0,0,0))),(.95,dict(fe=fe1,h=(.055,-.105,.32),hr=(11,3,-7),pc=(8,0,8),cb=(-4,0,7),fd=(g0[0],g0[1],0,g0[3],34))),(1.18,dict(fe=fe1,h=(.075,-.125,.44),hr=(12,-2,-9),c1=(8,0,4),pt=(10,-5,6),bre=(10,0,36),brd=(-18,0,-22),and_=(-52,0,0),fd=(-.02,.06,.03,-9,52))),(1.52,dict(fd=(-.07,.58,.11,-14,20),h=(.03,-.095,.62),hr=(14,-6,2))),(1.80,dict(fd=fd1,h=(-.02,-.135,.78),hr=(17,-4,6),c1=(11,0,-2),c2=(10,0,0),pt=(9,-6,-3),pc=(12,0,-6),cb=(-6,0,-5),bre=(22,0,22),ane=(-36,0,0),hdw=0.,hd=(-.36,1.10,1.02),fe=(fe1[0],fe1[1],0,fe1[3],24))),(2.0,dict(hdw=1.,hd=tuple(AP+[.01,.05,-.04]),cld=(0,8,6),mad=(-20,0,0))),(2.12,dict(hd=tuple(AP),mad=(-58,0,0),h=(-.055,-.165,.84),hr=(19,-4,7))),(2.45,dict(h=(-.06,-.205,.84),pt=(13,-4,-4),pc=(20,0,-4),cb=(6,0,-4),c2=(13,0,0),fe=(fe1[0],fe1[1],0,fe1[3],30),bre=(6,0,8),ane=(-22,0,0))),(3.1,dict(h=(-.055,-.150,.82),pt=(7,-4,-3),pc=(14,0,-4),cb=(0,0,-3),c2=(9,0,0))),(4.,dict(h=(-.055,-.158,.82),hr=(17,-4,6),pt=(8,-4,-3),pc=(17,0,-4),cb=(3,0,-3),hd=tuple(AP),mad=(-58,0,0),fd=fd1,fe=(fe1[0],fe1[1],0,fe1[3],30)))]
    A['cambaleia']=gera(K,4.,base={**PAR,**FIM},ruido=lambda C,t:[C[c].__setitem__((slice(None),0),C[c][:,0]+tremor(t,i,.5)) for i,c in enumerate(('pt','pc','cb','bre'))]);I['cambaleia']=dict(laco=False,comeca='fim de desperta',apoio=AP.round(3).tolist(),mao='direita',toque_s=2.12,passos_s=[.95,1.80])
    # 4 ajoelha
    K=[(0,PAR),(.35,dict(h=(.02,-.045,.015),c2=(7,0,0),pt=(8,0,0),pc=(12,0,0),cb=(8,0,0))),(.42,dict(fd=(0,0,0,0,0))),(.60,dict(fd=(-.005,-.16,.05,0,30),h=(.05,-.10,-.02),hr=(6,0,-3))),(.85,dict(fd=(-.01,-.34,0,-3,52),h=(.045,-.21,-.03),hr=(10,0,-4),bre=(-4,0,12),brd=(10,0,-16),ane=(-34,0,0),and_=(-34,0,0))),(1.22,dict(fd=(-.01,-.34,0,-3,66),h=(.02,-.435,.0),hr=(12,0,-2),c1=(6,0,0),c2=(12,0,0),pt=(12,0,2),pc=(18,0,0),cb=(10,0,0),fe=(0,0,0,0,10))),(1.32,dict(h=(.015,-.452,.0),fe=(0,0,0,0,26),ike=1.)),(1.55,dict(fe=(.0,-.19,.045,0,48),h=(.0,-.446,.01))),(1.80,dict(fe=(.01,-.355,0,3,68),h=(0,-.462,.0),hr=(13,0,0),bre=(8,0,4),brd=(8,0,-4),ane=(-12,0,0),and_=(-12,0,0))),(2.0,dict(h=(0,-.470,-.02),c2=(16,0,0),pt=(16,0,0),pc=(26,0,0),cb=(16,0,0),hr=(8,0,0))),(2.45,dict(h=(0,-.464,-.03),hr=(5,0,0),c2=(12,0,0),pt=(11,0,0),pc=(21,0,0),cb=(12,0,0),bre=(5,0,3),brd=(5,0,-3),ane=(-14,0,0),and_=(-14,0,0))),(3.,dict(h=(0,-.466,-.03),hr=(5,0,0),pt=(12,0,0),pc=(22,0,0),cb=(13,0,0),fd=(-.01,-.34,0,-3,66),fe=(.01,-.355,0,3,68)))]
    A['ajoelha']=gera(K,3.,solo=True);I['ajoelha']=dict(laco=False,joelhos_s=[1.22,1.80])
    # 5 olha_maleta: fechos, tampa, olhar, volta
    a,b=L(.135,.985,.375),L(-.135,.985,.375);u,w=L(.15,1.225,.500),L(-.15,1.225,.500)
    K=[(0,PAR),(.3,dict(h=(0,-.012,.0),hr=(-2,0,0),pc=(0,0,0),hew=0.,hdw=0.,he=(.27,1.03,.10),hd=(-.27,1.03,.10))),(.9,dict(h=(0,-.030,-.075),hr=(16,0,0),c1=(9,0,0),c2=(11,0,0),pt=(8,0,0),pc=(16,0,0),cb=(12,0,0),hew=1.,hdw=1.,he=tuple(a+[.03,.04,-.05]),hd=tuple(b+[-.03,.04,-.05]))),(1.2,dict(he=tuple(a),hd=tuple(b),mae=(10,0,0),mad=(10,0,0))),(1.38,dict(he=tuple(a-[0,.006,0]),hd=tuple(b-[0,.006,0]),mae=(20,0,0),mad=(20,0,0),pt=(9,0,0))),(1.5,dict(he=tuple(a+[0,.012,0]),hd=tuple(b+[0,.012,0]),mae=(4,0,0),mad=(4,0,0))),(1.85,dict(he=tuple(a+[0,.11,.01]),hd=tuple(b+[0,.11,.01]),pt=(6,0,0),pc=(18,0,0))),(2.35,dict(he=tuple(u),hd=tuple(w),mae=(-18,0,0),mad=(-18,0,0),h=(0,-.032,-.07),hr=(18,0,0))),(2.9,dict(he=tuple(a+[.03,.015,.00]),hd=tuple(w),hr=(20,-3,0),c1=(11,0,0),c2=(13,0,0),pt=(10,-5,0),pc=(22,4,0),cb=(17,6,4))),(3.9,dict(he=tuple(a+[.03,.012,.00]),hd=tuple(w),pt=(10,5,0),pc=(22,-4,0),cb=(18,-7,-3),hr=(20,3,0))),(4.3,dict(hr=(17,0,0),pc=(14,0,0),cb=(4,0,0),pt=(7,0,0),he=tuple(a+[.05,.03,-.06]),hd=tuple(b+[-.05,.05,-.06]),hew=1.,hdw=1.)),(4.8,dict(hew=0.,hdw=0.,he=(.27,1.0,.10),hd=(-.27,1.0,.10),h=(0,-.02,-.03),hr=(6,0,0),c1=(3,0,0),c2=(4,0,0))),(5.4,{k:v for k,v in PAR.items() if k[:2] not in('he','hd')})]
    A['olha_maleta']=gera(K,5.4);I['olha_maleta']=dict(laco=False,maleta=dict(fechos=[a.round(3).tolist(),b.round(3).tolist()],tampa_aberta=[u.round(3).tolist(),w.round(3).tolist()]),abre_s=[1.5,2.35])
    # 6 leva_pancada: cano vem da direita dele
    K=[(0,PAR),(.10,dict(pc=(3,0,0),cb=(-2,0,0),h=(0,-.014,0),hr=(0,0,0))),(.17,dict(cb=(10,-22,-24),pc=(8,-10,-20),pt=(3,-3,-3))),(.27,dict(cb=(14,-26,-30),pc=(10,-14,-26),pt=(6,-6,-10),c2=(5,0,-7),hr=(2,-3,-4),h=(.03,-.02,.0),cld=(0,0,-10),brd=(-8,0,-18),bre=(0,0,14))),(.50,dict(cb=(8,-10,-8),pc=(14,-8,-20),pt=(10,-6,-12),c2=(9,0,-9),c1=(4,0,-7),hr=(7,-4,-11),h=(.09,-.085,.01),brd=(-36,0,-34),bre=(-26,0,34),and_=(-50,0,0),ane=(-44,0,0),fd=(0,0,0,0,0),fe=(0,0,0,0,0),ike=1.,ikd=1.)),(.72,dict(h=(.17,-.24,.02),hr=(10,-5,-27),fd=(.01,0,0,0,24),fe=(0,0,0,0,0),ikd=1.,ike=1.,je=(.5,0,1),jd=(.15,0,1))),(.92,dict(h=(.28,-.49,.03),hr=(11,-6,-52),pt=(9,-5,-2),c2=(8,0,-4),bre=(-72,0,24),ane=(-30,0,0),brd=(-58,0,-26),fd=(.01,0,.05,0,24),fe=(0,0,.05,0,0),ikd=.1,ike=.25)),(1.13,dict(h=(.39,-.73,.02),hr=(16,-6,-86),ike=0.,ikd=0.,cxe=(-44,0,4),cxd=(-58,0,10),cne=(66,0,0),cnd=(80,0,0),c1=(7,0,4),c2=(8,0,4),pt=(5,-4,4),pc=(8,0,-10),cb=(4,0,-12),bre=(-84,0,-16),ane=(-50,0,0),cle=(0,-22,-3),brd=(-64,0,-8))),(1.24,dict(pc=(14,0,-22),cb=(10,0,-18),h=(.415,-.767,.02),hr=(20,-5,-97),brd=(-50,0,18),and_=(-54,0,0))),(1.38,dict(h=(.42,-.755,.02),hr=(20,-4,-93),pc=(11,0,-8),cb=(7,0,-6),cxd=(-48,0,12),cxe=(-26,0,2),cnd=(68,0,0),cne=(36,0,0))),(1.62,{k:v for k,v in SOLO.items() if k not in('ike','ikd')}),(2.2,SOLO)]
    A['leva_pancada']=gera(K,2.2,solo=True,cola=(.75,9));I['leva_pancada']=dict(laco=False,impacto_s=.13,bate_no_chao_s=1.2,cai='lado esquerdo dele (+x)')
    C0={k:A['leva_pancada']['C'][k][-1] for k in PAR}
    # 7 caido
    T=4.
    def r(C,t):
        b=(.5-.5*np.cos(2*np.pi*t/T))**1.4;C['pt'][:,0]-=3.2*b;C['c2'][:,0]-=1.8*b;C['cld'][:,2]-=3.5*b;C['brd'][:,0]+=1.5*b;C['pc'][:,0]+=1.2*b;C['cb'][:,0]+=.8*onda(t,T,.0);C['mad'][:,0]+=3*(np.exp(-((t-2.9)/.07)**2)+np.exp(-((t-3.1)/.07)**2))
    A['caido']=gera([(0,C0)],T,True,r);I['caido']=dict(laco=True,comeca='fim de leva_pancada, mesmo ponto de origem')
    # 8 levanta_furia
    x=.44;AB=dict(c1=(-9,0,0),c2=(-11,0,0),pt=(-13,0,0),pc=(-10,0,0),cb=(-14,0,0),cle=(0,-8,12),cld=(0,8,-12),bre=(8,0,74),brd=(8,0,-74),ane=(-30,0,0),and_=(-30,0,0),mae=(-22,0,0),mad=(-22,0,0))
    pe=(x+.035,.07,0,14,0);pd=(x-.035,-.05,0,-14,0)
    K=[(0,C0),(.22,dict(c1=(15,0,3),c2=(17,0,3),pt=(15,-4,4),pc=(22,0,-4),cb=(14,0,-2),cxe=(-62,0,2),cxd=(-82,0,4),cne=(92,0,0),cnd=(112,0,0),brd=(-58,0,-2),and_=(-82,0,0),bre=(-76,0,-18),ane=(-70,0,0),hr=(20,-6,-92),h=(.40,-.755,.0))),(.45,dict(ike=0.,ikd=0.,fe=(pe[0],pe[1],.075,pe[3],0),fd=(pd[0],pd[1],.075,pd[3],0),hr=(26,-4,-52),h=(.43,-.66,-.04),bre=(-62,0,26),brd=(-54,0,-18),ane=(-26,0,0),and_=(-34,0,0))),(.72,dict(ike=1.,ikd=1.,hr=(40,0,-14),h=(.44,-.47,-.06),c1=(16,0,0),c2=(15,0,0),pt=(14,0,0),pc=(4,0,0),cb=(-8,0,0),fe=pe,fd=pd,cle=(0,0,0),cld=(0,0,0),bre=(6,0,22),brd=(6,0,-22),ane=(-58,0,0),and_=(-58,0,0))),(.86,dict(hr=(38,0,-4),h=(.44,-.44,-.05),pt=(16,0,0),pc=(8,0,0),bre=(24,0,16),brd=(24,0,-16))),(1.12,dict(hr=(6,0,0),h=(x,-.13,.03),c1=(2,0,0),c2=(0,0,0),pt=(0,0,0),pc=(6,0,0),cb=(4,0,0),bre=(10,0,50),brd=(10,0,-50),ane=(-50,0,0),and_=(-50,0,0))),(1.34,dict(hr=(-8,0,0),h=(x,-.055,.065),**{**AB,'c1':(-12,0,0),'c2':(-15,0,0),'pt':(-17,0,0),'pc':(-14,0,0),'cb':(-19,0,0),'bre':(14,0,86),'brd':(14,0,-86),'ane':(-20,0,0),'and_':(-20,0,0)})),(1.62,dict(hr=(-5,0,0),h=(x,-.085,.045),**AB)),(2.7,dict(hr=(-5,0,0),h=(x,-.055,.045),fe=pe,fd=pd,ike=1.,ikd=1.,**AB))]
    def r(C,t):
        k=suave(1.2,1.5,t)
        for i,c in enumerate(('pt','pc','cb','bre','brd','ane','and_')): C[c][:,0]+=tremor(t,i,1.1)*k
        C['pt'][:,0]+=2*np.sin((t-1.6)*5)*suave(1.6,1.9,t)
    A['levanta_furia']=gera(K,2.7,ruido=r,solo=True,cola=(-1,.80));I['levanta_furia']=dict(laco=False,comeca='caido',em_pe_s=1.34,fim_em=[x,0,0])
    # 9 grita
    BS=dict(fe=(.045,.09,0,12,0),fd=(-.04,-.09,0,-14,0));N={**PAR,**BS,'h':(0,-.045,0)}
    K=[(0,N),(.42,dict(h=(0,-.060,-.045),hr=(-5,0,0),c1=(-4,0,0),c2=(-7,0,0),pt=(-11,0,0),pc=(-6,0,0),cb=(-4,0,0),cle=(0,0,11),cld=(0,0,-11),bre=(20,0,14),brd=(20,0,-14),ane=(-40,0,0),and_=(-40,0,0))),(.62,dict(h=(0,-.12,.055),hr=(15,0,0),c1=(9,0,0),c2=(9,0,0),pt=(6,0,0),pc=(20,0,0),cb=(-34,0,0),cle=(0,8,4),cld=(0,-8,-4),bre=(34,0,30),brd=(34,0,-30),ane=(-26,0,0),and_=(-26,0,0),mae=(-16,0,0),mad=(-16,0,0))),(.78,dict(h=(0,-.105,.045),hr=(12,0,0),pc=(17,0,0),cb=(-28,0,0))),(1.75,dict(h=(0,-.115,.050),hr=(14,0,0),c1=(10,0,0),c2=(11,0,0),pt=(9,0,0),pc=(18,0,0),cb=(-30,0,0),bre=(30,0,26),brd=(30,0,-26))),(2.15,dict(h=(0,-.075,.0),hr=(8,0,0),c2=(13,0,0),pt=(13,0,0),pc=(16,0,0),cb=(4,0,0),cle=(0,0,-2),cld=(0,0,2),bre=(4,0,8),brd=(4,0,-8),ane=(-22,0,0),and_=(-22,0,0))),(2.8,N)]
    def r(C,t):
        k=suave(.58,.66,t)*(1-suave(1.7,2.0,t))
        for i,(c,a) in enumerate((('pt',1.),('pc',1.5),('cb',2.4),('bre',1.6),('brd',1.6),('mae',3.),('mad',3.))): C[c][:,0]+=tremor(t,i,a)*k
        C['cb'][:,1]+=7*np.sin(t*15)*k;C['cb'][:,2]+=4*np.sin(t*15+1)*k
    A['grita']=gera(K,2.8,ruido=r);I['grita']=dict(laco=False,grito_s=[.6,1.8])
    # 10 anda_pesado: no lugar; pe de apoio anda para tras na velocidade dita
    T=1.3;P=.60;vel=2*P/T;n=int(T*30)+1;t=np.arange(n)/30.;C=canais([(0,PAR)],n);apo=.62
    def pe_(ph):
        ph=np.mod(ph,1);z=np.zeros(n);y=np.zeros(n);p=np.zeros(n);curso=2*P*apo
        for i,a in enumerate(ph):
            if a<apo:
                z[i]=curso/2-2*P*a;p[i]=-16*(1-suave(0,.09,a))+34*suave(apo-.20,apo,a)
            else:
                q=(a-apo)/(1-apo);e=q*q*(3-2*q);d=2*P*(1-apo);z[i]=-curso/2-(-curso)*0+(curso)*(e)-d*0;h1=1-q;z[i]=-curso/2*(1-e)+curso/2*e-2*P*(1-apo)*(q-e)*.55*0;y[i]=.070*np.sin(np.pi*q)**1.2;p[i]=34*(1-suave(0,.55,q))-16*suave(.55,1,q)+10*np.sin(np.pi*q)
        return z,y,p
    ph=t/T
    for s,of,lx,yw in (('e',0,.0,9),('d',.5,0,-11)):
        z,y,p=pe_(ph+of);cal=np.minimum(p,0);b0=POS[ix('dedos_'+s)];# no calcanhar: gira em volta do salto
        c=L(0,0,-.095);dy=-np.sin(np.radians(-cal))*0;off=np.array([(rot([1,0,0],a)@(c-L(0,b0[1],b0[2]))-(c-L(0,b0[1],b0[2]))) for a in cal]);C['f'+s]=np.stack([0*t+(-.030 if s=='e' else .030),z-off[:,2]-.02,y-off[:,1],0*t+yw,p],1)
    w=2*np.pi*ph;C['h'][:,0]=.030*np.sin(w+.55);C['h'][:,1]=-.066-.022*np.cos(2*w-.75);C['h'][:,2]=.01*np.sin(2*w)
    C['hr']=np.stack([6+1.5*np.cos(2*w),-6.5*np.cos(w),3.2*np.sin(w+.3)],1);C['c1']=np.stack([4+0*w,3*np.cos(w),-2.2*np.sin(w+.3)],1);C['c2']=np.stack([6+1.2*np.cos(2*w-.6),4*np.cos(w),-2.6*np.sin(w)],1);C['pt']=np.stack([8+1.8*np.cos(2*w-1.),5*np.cos(w-.2),-1.5*np.sin(w-.2)],1);C['pc']=np.stack([10+1.5*np.cos(2*w-1.5),-3*np.cos(w-.3),1.5*np.sin(w)],1);C['cb']=np.stack([-10-2*np.cos(2*w-1.9),-3*np.cos(w-.3),0*w],1)
    C['bre']=np.stack([2+13*np.cos(w-.35),0*w,5+1.5*np.sin(w)],1);C['brd']=np.stack([2-11*np.cos(w-.35),0*w,-6+1.5*np.sin(w)],1);C['ane']=np.stack([-20+7*np.cos(w-.8),0*w,0*w],1);C['and_']=np.stack([-20-7*np.cos(w-.8),0*w,0*w],1);C['cle'][:,2]=-3+1.5*np.cos(2*w);C['cld'][:,2]=3-1.5*np.cos(2*w);C['mae'][:,0]=5*np.cos(w-1.2);C['mad'][:,0]=-5*np.cos(w-1.2)
    Q=[quadro(C,f) for f in range(n)];G=[q[0] for q in Q];gravata(G,True);A['anda_pesado']=dict(G=np.array(G),X=np.array([q[1] for q in Q]),falta=max(q[2] for q in Q),C=C);I['anda_pesado']=dict(laco=True,velocidade_m_s=round(vel,3),nota='anda no lugar: mova o personagem para +z nessa velocidade e o pe nao escorrega')
    return A,I
def maos_no_piso(G,h):
    """a mao (feita por outra sessao, uns 19 cm) deita no chao em vez de atravessar"""
    from anima2 import ergue
    for f in range(len(G)):
        X=np.zeros((B,3))
        for i,p in enumerate(PAI): X[i]=h[f] if p<0 else X[p]+G[f][p]@(POS[i]-POS[p])
        for s in 'ed':
            k=ix('mao_'+s);v=G[f][k]@(un(junta('mao_fim_'+s)-POS[k])*.19);e=ergue(v,X[k][1],.020)
            if e is not None: G[f][k]=mira(un(v),un(e))@G[f][k]
def saida():
    from glb import quat
    A,I=clipes()
    for a in A.values(): maos_no_piso(a['G'],a['X'][:,0])
    import anima2;c=A['caido'];Gc=[list(g) for g in c['G']];anima2.gravata2(Gc,c['X']);c['G']=np.array(Gc);P,g=A['leva_pancada'],A['grita'];A2,I2=anima2.clipes2({k:v[-1] for k,v in P['C'].items()},(P['G'][-1],P['X'][-1,0]),(g['G'][0],g['X'][0,0]));A|=A2;I|=I2;O={}
    for n,a in A.items():
        G=a['G'].copy()
        if I[n]['laco']: G[-1]=G[0];a['X'][-1]=a['X'][0]
        Lc=np.stack([G[:,i] if p<0 else np.einsum('fji,fjk->fik',G[:,p],G[:,i]) for i,p in enumerate(PAI)],1);F=len(G);O[n]=(quat(Lc.reshape(-1,3,3)).reshape(F,B,4),a['X'][:,0]);I[n]['duracao_s']=round((F-1)/30,3);I[n]['quadril_final']=a['X'][-1,0].round(3).tolist()
    pickle.dump(O,open(SAI+'anim.pkl','wb'));pickle.dump(A,open(SAI+'anim_bruta.pkl','wb'));json.dump(I,open(SAI+'anim.json','w'),ensure_ascii=False,indent=1);return A,I
def confere():
    """falta de perna, pe no chao, escorregao do pe plantado, malha abaixo do chao, emenda do laco"""
    A,I=saida();S=pickle.load(open(SAI+'malha_longe.pkl','rb'))
    for n,a in A.items():
        G,X=a['G'],a['X'];mn=minimo(S,G,X);es=0
        for s in 'ed':
            k=ix('dedos_'+s);p=X[:,k];c=a['C'];pl=(c['f'+s][:,2]<.001)&(c['ik'+s][:,0]>.999);d=np.diff(p,axis=0)
            if n=='anda_pesado': d[:,2]+=I[n]['velocidade_m_s']/30
            q=pl[1:]&pl[:-1]&(np.abs(np.diff(c['f'+s][:,:2],axis=0)).sum(1)<(.06 if n=='anda_pesado' else 1e-6));
            if n=='anda_pesado': q&=c['f'+s][1:,4]>-.01;q&=c['f'+s][:-1,4]>-.01
            if q.any(): es=max(es,np.linalg.norm(d[q][:,[0,2]],axis=1).max())
        v=np.degrees(np.array([max(np.arccos(np.clip((np.trace(G[f].transpose(0,2,1)@G[f+1],axis1=1,axis2=2)-1)/2,-1,1))) for f in range(len(G)-1)]));print('%-14s %.2fs perna curta %.1f mm  escorrega %.2f mm/quadro  chao min %.1f mm  maior giro %.0f graus/quadro'%(n,(len(G)-1)/30,a['falta']*1000,es*1000,mn.min()*1000,v.max()))
if __name__=='__main__':
    import anima;anima.confere()      # o mesmo modulo que anima2 importa
