"""Cena da gosma: 'engolido' (a gosma cobre o Victor) e 'rompe' (explode para fora dela). Continuam do fim de leva_pancada, na mesma origem.
O giro do quadril vai por quaternio; braco, mao, perna e pe soltos param no chao; a mao pode seguir o rosto; joelhos ficam ancorados."""
from anima import *
import anima
from scipy.spatial.transform import Rotation as Ro
def Qz(th,ro=0,az=90): return rot([0,1,0],az)@rot([1,0,0],th)@rot([0,1,0],ro)     # 90 de brucos, 0 em pe, -90 de costas; ro rola no proprio eixo
EXT=dict(hre=0.,hrd=0.)          # 1 = alvo da mao e dado no espaco da cabeca
B2={**PAR,**EXT}
def canais2(chaves,n):
    c=[(t,{k:v for k,v in d.items() if k!='hm'}) for t,d in chaves];P0={**B2,**chaves[0][1]};P0.pop('hm',None);velho=dict(anima.PAR);anima.PAR.update(EXT);C=canais(c,n,P0);[anima.PAR.pop(k) for k in EXT]
    tt=[];q=[]
    for t,d in chaves:
        if 'hm' in d or 'hr' in d: tt.append(t);q.append(Ro.from_matrix(d['hm'] if 'hm' in d else Re(d['hr'])).as_quat())
    q=np.array(q)
    for i in range(1,len(q)): q[i]*=1 if q[i]@q[i-1]>=0 else -1
    v=PchipInterpolator(tt,q,axis=0)(np.clip(np.arange(n)/30.,tt[0],tt[-1])) if len(q)>1 else np.repeat(q,n,0);C['hq']=Ro.from_quat(v).as_matrix();return C
def gira_para(G,i,de,para): G[i]=mira(un(de),un(para))@G[i]
def ergue(d,y0,ymin):
    """direcao d a partir da altura y0: sobe o bastante para a ponta ficar em ymin, mantendo o comprimento"""
    l=np.linalg.norm(d)
    if y0+d[1]>=ymin: return None
    y=min(ymin-y0,l*.98);h=np.array([d[0],0,d[2]]);nh=np.linalg.norm(h);h=h/nh if nh>1e-4 else L(1,0,0);return h*math.sqrt(max(l*l-y*y,0))+L(0,y,0)
def quadro2(C,f,chao=True):
    """membros soltos com chao; pes presos pelo mesmo calculo de antes quando ike/ikd"""
    g=lambda k:C[k][f];D={k:C[k][f:f+1] for k in C if k!='hq'};G0=C['hq'][f]
    # giro do quadril entra como euler zero + matriz: refaz a cadeia
    G=[None]*B;X=np.zeros((B,3));loc={'quadril':G0,'coluna1':Re(g('c1')),'coluna2':Re(g('c2')),'peito':Re(g('pt')),'pescoco':Re(g('pc')),'cabeca':Re(g('cb'))}
    for s,n in (('e','ane'),('d','and_')): loc|={'clavicula_'+s:Re(g('cl'+s)),'braco_'+s:Re(g('br'+s)),'antebraco_'+s:Re(g(n)),'mao_'+s:Re(g('ma'+s)),'coxa_'+s:Re(g('cx'+s)),'canela_'+s:Re(g('cn'+s)),'pe_'+s:Re(g('pe'+s))}
    for i,n in enumerate(NO):
        p=PAI[i];Gp=np.eye(3) if p<0 else G[p];X[i]=POS[i]+g('h') if p<0 else X[p]+Gp@(POS[i]-POS[p])
        if G[i] is None: G[i]=Gp@loc.get(n,np.eye(3))
        s=n[-1];pos=lambda a,b:G[ix(a+s)]@(POS[ix(b+s)]-POS[ix(a+s)])
        if n.startswith('coxa_'):
            c,k,d=ix('canela_'+s),ix('pe_'+s),ix('dedos_'+s);w=float(g('ik'+s)[0]);G[c]=G[i]@loc['canela_'+s];G[k]=G[c]@loc['pe_'+s];G[d]=G[k]
            if w>0:
                fx,fz,fy,yaw,pit=g('f'+s);RF=rot([0,1,0],yaw)@rot([1,0,0],pit);a=POS[d]+L(fx,fy,fz)+RF@(POS[k]-POS[d]);A,Bq,_=dois(X[i],a,np.linalg.norm(POS[c]-POS[i]),np.linalg.norm(POS[k]-POS[c]),un(rot([0,1,0],yaw)@g('j'+s)),POS[c]-POS[i],POS[k]-POS[c],np.cross(POS[c]-POS[i],L(0,0,1)));gc,gk=loc['canela_'+s],loc['pe_'+s]
                G[i]=mistura(G[i],A,w) if w<1 else A;G[c]=mistura(G[c],Bq,w) if w<1 else Bq;G[k]=mistura(G[k],RF,w) if w<1 else RF;G[d]=G[k] if pit<=0 or w<1 else rot([0,1,0],yaw)
            if chao and w<1:
                v=G[c]@(POS[k]-POS[c]);yk=(X[i]+G[i]@(POS[c]-POS[i]))[1];e=ergue(v,yk,.082)
                if e is not None: M=mira(un(v),un(e));G[c]=M@G[c];G[k]=M@G[k];v=e
                ya=yk+v[1];m=1. if s=='e' else -1.
                for pt in (L(.158*m,.0,.19),L(.139*m,0,-.10),L(.19*m,0,.10),L(.095*m,0,.10),L(.15*m,.062,.15),L(.15*m,.10,.05),L(.19*m,.045,.08),L(.095*m,.045,.08),L(.139*m,.08,-.105)):
                    v=G[k]@(pt-POS[k]);e=ergue(v,ya,.004)
                    if e is not None: G[k]=mira(un(v),un(e))@G[k]
                G[d]=G[k]
        if n.startswith('braco_'):
            a,m=ix('antebraco_'+s),ix('mao_'+s);w=float(g('h'+s+'w')[0]);G[a]=G[i]@loc['antebraco_'+s];l1=POS[a]-POS[i];l2=POS[m]-POS[a]
            if w>0:
                r=float(g('hr'+s)[0]);cb=ix('cabeca');o=g('h'+s);al=o
                if r>0: al=(1-r)*o+r*(X[cb]+G[cb]@o) if r<1 else X[cb]+G[cb]@o
                po=g('c'+s);po=G[ix('peito')]@po if r>.5 else po
                A,Bq,_=dois(X[i],al,np.linalg.norm(l1),np.linalg.norm(l2),un(np.array(po,float)),l1,l2,np.cross(l1,L(.0,0,-1)));G[i]=mistura(G[i],A,w) if w<1 else A;G[a]=mistura(G[a],Bq,w) if w<1 else Bq
            if chao:
                v=G[i]@l1;e=ergue(v,X[i][1],.060)
                if e is not None: M=mira(un(v),un(e));G[i]=M@G[i];G[a]=M@G[a];v=e
                ye=X[i][1]+v[1];v=G[a]@l2;e=ergue(v,ye,.058)
                if e is not None: G[a]=mira(un(v),un(e))@G[a];v=e
                yp=ye+v[1];G[m]=G[a]@loc['mao_'+s];v=G[m]@(un(junta('mao_fim'+('_e' if s=='e' else '_d')) -POS[m])*.19);v=v+(G[ix('peito')]@L(0,.05,0) if v[1]<-.15 else 0);e=ergue(v,yp,.022)
                if e is not None: G[m]=mira(un(G[m]@(junta('mao_fim'+('_e' if s=='e' else '_d'))-POS[m])),un(e))@G[m]
            else: G[m]=G[a]@loc['mao_'+s]
    return G,X
_S=None
def apoio(G,X):
    """ponto mais baixo do que sustenta o corpo: tronco, quadril, coxa, joelho e cabeca"""
    global _S
    if _S is None:
        Z=pickle.load(open(SAI+'malha_longe.pkl','rb'));ok=[ix(n) for n in NO if n.split('_')[0] in('quadril','coluna1','coluna2','peito','clavicula','pescoco','cabeca','coxa','canela','braco')];_S={}
        for k in('camisa','calca','perna_e','ombro_e','cinto','suspensorio'):
            d=Z[k];m=np.isin(d['J'][:,0],ok)&~((d['J'][:,0]>=ix('canela_e'))&(d['V'][:,1]<.44))&~(np.isin(d['J'][:,0],[ix('braco_e'),ix('braco_d')])&(d['V'][:,1]<1.40));_S[k]={q:d[q][m] for q in'VJW'}
    G=np.array(G);c=ix('cabeca');return min(min(p[:,1].min() for p in pele(_S,G,X)),(X[c]+G[c]@L(0,.11,.02))[1]-.108)
PONTOS=((.19,0,.155),(.118,0,.165),(.172,0,-.085),(.108,0,-.085),(.185,.02,.17),(.115,.02,.17),(.17,.02,-.095),(.108,.02,-.095),(.158,.0,.19),(.139,0,-.10),(.19,0,.10),(.095,0,.10),(.15,.062,.15),(.15,.10,.05),(.19,.045,.08),(.095,.045,.08),(.139,.08,-.105))
def piso(G,X,preso):
    """palavra final do chao: joelho, tornozelo, pe, cotovelo, punho e mao. preso[s]: pe ja plantado, nao mexe"""
    for s,m in (('e',1.),('d',-1.)):
        i,c,k,d=(ix(a+s) for a in('coxa_','canela_','pe_','dedos_'))
        if not preso[s]:
            v=G[i]@(POS[c]-POS[i]);e=ergue(v,X[i][1],.066)
            if e is not None: M=mira(un(v),un(e));G[i]=M@G[i];v=e
            X[c]=X[i]+v;w=G[c]@(POS[k]-POS[c]);e=ergue(w,X[c][1],.084)
            if e is not None: M=mira(un(w),un(e));G[c]=M@G[c];G[k]=M@G[k];G[d]=M@G[d];w=e
            X[k]=X[c]+w
            for _ in range(3):
                for p in PONTOS:
                    v=G[k]@(L(p[0]*m,p[1],p[2])-POS[k]);e=ergue(v,X[k][1],.005)
                    if e is not None: M=mira(un(v),un(e));G[k]=M@G[k];G[d]=M@G[d]
            G[d]=G[k].copy();X[d]=X[k]+G[k]@(POS[d]-POS[k])
        i,c,k=(ix(a+s) for a in('braco_','antebraco_','mao_'));v=G[i]@(POS[c]-POS[i]);e=ergue(v,X[i][1],.058)
        if e is not None: M=mira(un(v),un(e));G[i]=M@G[i];v=e
        X[c]=X[i]+v;w=G[c]@(POS[k]-POS[c]);e=ergue(w,X[c][1],.056)
        if e is not None: M=mira(un(w),un(e));G[c]=M@G[c];G[k]=M@G[k];w=e
        X[k]=X[c]+w;v=G[k]@(un(junta('mao_fim_'+s)-POS[k])*.19);e=ergue(v,X[k][1],.020)
        if e is not None: G[k]=mira(un(v),un(e))@G[k]
def gravata2(G,X):
    """mola mais dura e com chao: a ponta nunca passa do piso; de costas ela deita no peito"""
    n=len(G);q,a,b=ix('peito'),ix('gravata1'),ix('gravata2');x=np.zeros(2);v=np.zeros(2)
    for f in range(n):
        d=G[f][q].T@L(0,-1,0);al=np.array([-math.degrees(math.atan2(max(d[2],0),max(-d[1],.25))),np.clip(math.degrees(math.atan2(d[0],max(-d[1],.35))),-20,20)*(1 if d[2]>-.5 else .5)])
        if f==0: x=al.copy()
        for _ in range(8): v+=((al-x)*420-v*30)/240;x=x+v/240
        x[0]=np.clip(x[0],-85,1.5)
        for k in np.linspace(1,0,11):
            g=G[f][q]@rot([1,0,0],x[0]*.62*k)@rot([0,0,1],x[1]*.6);h=g@rot([1,0,0],x[0]*.38*k)@rot([0,0,1],x[1]*.4);pa=X[f][q]+G[f][q]@(POS[a]-POS[q]);pb=pa+g@(POS[b]-POS[a]);p=pb+h@(L(0,1.125,.165)-POS[b])
            if min(pb[1],p[1])>.035: break
        G[f][a]=g;G[f][b]=h;x[0]*=.5+.5*k
def locais(G): return np.stack([G[:,i] if p<0 else np.einsum('fji,fjk->fik',G[:,p],G[:,i]) for i,p in enumerate(PAI)],1)
def globais(Lc,h):
    G=np.zeros_like(Lc);X=np.zeros(Lc.shape[:2]+(3,))
    for i,p in enumerate(PAI): G[:,i]=Lc[:,i] if p<0 else G[:,p]@Lc[:,i];X[:,i]=h if p<0 else X[:,p]+np.einsum('fij,j->fi',G[:,p],POS[i]-POS[p])
    return G,X
def alisa(G,X,lim=34):
    """tira o tranco de um quadro so em braco, mao e pe"""
    Lc=locais(G);n=len(G)
    for i,nm in enumerate(NO):
        if nm.split('_')[0] not in('braco','antebraco','mao','pe','canela','coxa'): continue
        q=Ro.from_matrix(Lc[:,i]).as_quat()
        for f in range(1,n): q[f]*=1 if q[f]@q[f-1]>=0 else -1
        for _ in range(6):
            a=np.degrees(2*np.arccos(np.clip(np.abs((q[1:]*q[:-1]).sum(1)),0,1)));m=np.zeros(n);m[1:][a>lim]=1;m[:-1][a>lim]=1
            if not m.any(): break
            k=np.clip(gaussian_filter1d(m,1.5)*3,0,1)[:,None];s=gaussian_filter1d(q,1.1,axis=0,mode='nearest');q=q*(1-k)+s*k;q/=np.linalg.norm(q,axis=1,keepdims=True)
        Lc[:,i]=Ro.from_quat(q).as_matrix()
    return globais(Lc,X[:,0])
def emenda(a,alvo,fim=False,dur=9):
    """o primeiro (ou ultimo) quadro fica igual ao da animacao vizinha; a diferenca se dissolve em poucos quadros"""
    Lc=locais(a['G']);n=len(Lc);La=locais(alvo[0][None])[0];j=n-1 if fim else 0;h=a['X'][:,0].copy();dh=alvo[1]-h[j]
    D=[Ro.from_matrix(La[i]@Lc[j,i].T).as_rotvec() for i in range(B)]
    for f in range(n):
        k=1-float(suave(0,dur,abs(f-j)))
        if k<=0: continue
        h[f]+=dh*k
        for i in range(B): Lc[f,i]=Ro.from_rotvec(D[i]*k).as_matrix()@Lc[f,i]
    a['G'],a['X']=globais(Lc,h)
    for f in range(n):
        if f!=j: piso(a['G'][f],a['X'][f],a['pr'][f])
def deitado(K):
    """de costas, o arco apoia ombro e quadril ao mesmo tempo: a bacia compensa metade da coluna"""
    for t,d in K:
        if 3.5<t<5.2:
            s=sum(d[c][0] for c in('c1','c2','pt'));ro=ROLA[t];d['hm']=Qz(-89-.5*s,ro);
            for c in('pc','cb'): d[c]=(d[c][0]*(.18 if d[c][0]<0 else .8),*d[c][1:])
ROLA={3.52:-4,3.68:8,3.82:-12,3.98:10,4.10:-6,4.26:0,4.38:14,4.54:-14,4.70:10,4.88:-4,5.08:-14}
def gera2(chaves,dur,ancora=(),cola=99.,treme=None):
    n=int(round(dur*30))+1;C=canais2(chaves,n);t=np.arange(n)/30.
    if treme: treme(C,t)
    for v in range(3):
        for a,b,ossos in ancora:      # o osso de apoio fica parado em planta; o desvio segue adiante
            X=np.array([quadro2(C,f)[1] for f in range(n)]);p=X[:,[ix(o) for o in ossos]].mean(1)[:,[0,2]];i,j=int(a*30),int(b*30);d=np.zeros((n,2));d[i:j+1]=p[i]-p[i:j+1];d[j+1:]=d[j];C['h'][:,[0,2]]+=d
        mn=np.array([apoio(*quadro2(C,f)) for f in range(n)]);k=1-suave(cola-.15,cola,t);e=-mn+.002;e=np.where(e>0,e,e*k);
        if v<2: e=gaussian_filter1d(e,.7,mode='nearest')
        C['h'][:,1]+=e
    Q=[quadro2(C,f) for f in range(n)];G=np.array([q[0] for q in Q]);X=np.array([q[1] for q in Q]);pr=[{s:C['ik'+s][f,0]>.999 for s in 'ed'} for f in range(n)]
    # alisar move o pe plantado: nesses quadros a perna volta ao calculo exato
    G0,X0=G.copy(),X.copy()
    for _ in range(4):
        G,X=alisa(G,X);mn=np.array([apoio(G[f],X[f]) for f in range(n)]);X[:,:,1]+=np.where(pr[0]['e'] if 0 else np.array([p['e'] and p['d'] for p in pr]),0,np.maximum(0,-mn))[:,None]
        for f in range(n):
            for s in 'ed':
                if pr[f][s] and np.abs(X[f,0]-X0[f,0]).max()<1e-6:
                    for b in('coxa_','canela_','pe_','dedos_'): G[f,ix(b+s)]=G0[f,ix(b+s)];X[f,ix(b+s)]=X0[f,ix(b+s)]
            for s in 'ed':   # mao apoiada no chao tambem nao sai do lugar
                if C['h'+s+'w'][f,0]>.999 and C['hr'+s][f,0]<.001 and f>20 and f<45:
                    for b in('braco_','antebraco_','mao_'): G[f,ix(b+s)]=G0[f,ix(b+s)]
            piso(G[f],X[f],pr[f])
    G=[list(g) for g in G];gravata2(G,X);return dict(G=np.array(G),X=X,falta=0,C=C,pr=pr)
def R_(ex,ey,ez): return dict(c1=(ex*.9,ey*.8,ez*.9),c2=(ex*1.05,ey,ez),pt=(ex*1.05,ey*1.1,ez))
def clipes2(C0,ini=None,fim=None):
    """C0: canais do ultimo quadro de leva_pancada"""
    C0={k:tuple(v) if len(v)>1 else float(v[0]) for k,v in C0.items()};C0.update(EXT);HM=Re(C0['hr']);x0,z0=.42,.02;A={};I={}
    le,ld=(.86,.075,-.22),(.83,.075,.27);cima=dict(ce=(0,.2,-1),cd=(0,.2,1))
    K=[(0,{**C0,'hm':HM,'he':le,'hd':ld}),
     # 1: gosma bate na nuca; esmaga, ele empurra o chao e levanta o tronco; bate de novo
     (.10,dict(**R_(15,0,4),pc=(30,0,-16),cb=(24,0,-10),cld=(0,8,-9),hm=HM,brd=(-50,0,24))),
     (.34,dict(**R_(2,0,2),hm=Qz(84,-38),pc=(4,0,0),cb=(-8,0,0),hew=.0,hdw=.0,cxe=(-34,0,0),cxd=(-62,0,10),cne=(48,0,0),cnd=(82,0,0),cle=(0,0,0),cld=(0,0,0))),
     (.52,dict(hew=1.,hdw=1.,he=le,hd=ld,**cima,hm=Qz(80,-10),cxe=(0,0,4),cxd=(-26,0,10),cne=(12,0,0),cnd=(44,0,0),pee=(52,0,0),ped=(50,0,0),h=(x0,-.75,z0))),
     (.70,dict(**R_(-13,3,0),hm=Qz(76,2),pc=(-22,8,0),cb=(-28,6,6),cle=(0,0,9),cld=(0,0,-9),cxe=(6,0,5),cxd=(4,0,8),cne=(6,0,0),cnd=(26,0,0))),
     (.86,dict(**R_(-12,-5,2),pc=(-16,-12,0),cb=(-30,-10,-8),cnd=(8,0,0),cne=(34,0,0))),
     (.97,dict(**R_(3,0,-3),hm=Qz(81,-6),pc=(20,0,8),cb=(16,0,6),cle=(0,0,14),cld=(0,0,-14))),
     (1.16,dict(**R_(-14,0,0),hm=Qz(75,4),pc=(-24,-6,0),cb=(-30,0,0),cxe=(0,0,5),cxd=(0,0,8),cne=(20,0,0),cnd=(14,0,0),cle=(0,0,4),cld=(0,0,-4))),
     # 2: puxa os joelhos, senta nos calcanhares, arranca a gosma do rosto
     (1.40,dict(**R_(4,0,0),hm=Qz(80,0),cxe=(-96,0,6),cxd=(-62,0,10),cne=(112,0,0),cnd=(92,0,0),pc=(8,0,0),cb=(-6,0,0),h=(.47,-.55,z0),hew=1.,hdw=1.)),
     (1.55,dict(**R_(4,-9,0),hm=Qz(36,0.0),cxe=(-84,0,6),cxd=(-78,0,10),cne=(128,0,0),cnd=(126,0,0),h=(.48,-.5,z0),hew=1.,hdw=.5,hrd=0.,hre=0.,he=le,hd=ld)),
     (1.72,dict(**R_(-6,0,0),hm=Qz(2,-0.9),cxe=(-34,0,8),cxd=(-32,0,10),cne=(124,0,0),cnd=(122,0,0),pee=(46,0,0),ped=(46,0,0),pc=(-10,0,0),cb=(-14,0,0),hew=1.,hdw=1.,hre=1.,hrd=1.,he=(.16,.05,.26),hd=(-.13,.06,.20),ce=(1,-.5,-.2),cd=(-1,-.5,-.2),mae=(-22,0,0),mad=(-22,0,0))),
     (1.84,dict(**R_(-11,9,3),hm=Qz(-9,1.2),pc=(-24,10,4),cb=(-30,8,6),he=(.065,.045,.165),hd=(-.07,.05,.16))),
     (2.00,dict(**R_(-8,-15,-4),hm=Qz(-4,-1.5),pc=(-18,-16,0),cb=(-26,-14,-8),he=(.27,-.06,.33),hd=(-.06,.07,.155),mae=(18,0,0))),
     (2.13,dict(**R_(-12,12,4),hm=Qz(-11,1.5),pc=(-26,18,4),cb=(-32,12,8),he=(.07,.05,.16),hd=(-.30,-.10,.31),mae=(-24,0,0),mad=(18,0,0))),
     (2.30,dict(**R_(4,-6,0),hm=Qz(9,-0.6),pc=(14,-8,0),cb=(12,-6,0),he=(.06,.08,.165),hd=(-.065,.06,.17),mad=(-24,0,0))),
     (2.46,dict(**R_(-14,0,0),hm=Qz(-13,0.0),pc=(-28,0,0),cb=(-34,0,0),he=(.30,-.02,.36),hd=(-.32,-.01,.35),mae=(20,0,0),mad=(20,0,0))),
     (2.62,dict(**R_(-6,20,6),hm=Qz(-4,2.1),pc=(-16,20,8),cb=(-22,14,10),he=(.06,.02,.17),hd=(-.06,.09,.165),mae=(-20,0,0),mad=(-20,0,0))),
     (2.78,dict(**R_(-10,-20,-6),hm=Qz(-8,-2.2),pc=(-20,-22,-6),cb=(-28,-14,-10),he=(.24,-.14,.30),hd=(-.07,.05,.16),mae=(22,0,0))),
     (2.94,dict(**R_(-15,6,2),hm=Qz(-15,0.6),pc=(-28,8,0),cb=(-34,4,4),he=(.07,.06,.165),hd=(-.28,-.08,.33),mae=(-22,0,0),mad=(20,0,0))),
     (3.12,dict(**R_(-16,-6,-4),hm=Qz(-24,-0.9),pc=(-26,0,0),cb=(-30,-6,-6),hew=1.,hdw=1.,he=(.10,.06,.20),hd=(-.20,.0,.28),cxe=(-30,0,8),cxd=(-28,0,10),cne=(124,0,0),cnd=(122,0,0))),
     # 3: escorrega, cai de costas; espasmos
     (3.34,dict(**R_(4,0,0),hm=Qz(-55,-8),pc=(18,0,0),cb=(10,0,0),hew=.0,hdw=.0,bre=(-70,0,40),brd=(-60,0,-48),ane=(-30,0,0),and_=(-26,0,0),cxe=(-62,0,10),cxd=(-40,0,12),cne=(92,0,0),cnd=(112,0,0))),
     (3.52,dict(**R_(8,0,0),hm=Qz(-88,-4),pc=(12,0,0),cb=(4,0,0),bre=(-30,0,64),brd=(-22,0,-70),ane=(-12,0,0),and_=(-14,0,0),cxe=(-96,0,12),cxd=(-78,0,16),cne=(60,0,0),cnd=(84,0,0),pee=(10,0,0),ped=(10,0,0),mae=(-30,0,0),mad=(-30,0,0))),
     (3.68,dict(**R_(-15,0,2),hm=Qz(-84,8),pc=(-22,10,0),cb=(-20,8,0),bre=(-94,0,18),brd=(-10,0,-52),ane=(-62,0,0),and_=(-34,0,0),cxe=(-18,0,10),cxd=(-92,0,14),cne=(18,0,0),cnd=(108,0,0))),
     (3.82,dict(**R_(13,0,-6),hm=Qz(-86,-12),pc=(24,-12,0),cb=(18,-8,0),bre=(-6,0,58),brd=(-104,0,-16),ane=(-8,0,0),and_=(-58,0,0),cxe=(-100,0,14),cxd=(-24,0,12),cne=(112,0,0),cnd=(14,0,0))),
     (3.98,dict(**R_(-18,0,4),hm=Qz(-85,10),pc=(-26,8,0),cb=(-24,14,0),bre=(-112,0,26),brd=(-4,0,-66),ane=(-40,0,0),and_=(-10,0,0),cxe=(-30,0,10),cxd=(-84,0,18),cne=(50,0,0),cnd=(62,0,0))),
     (4.10,dict(**R_(-4,0,-8),hm=Qz(-87,-6),pc=(4,-22,0),cb=(0,-16,0),brd=(-132,0,-20),and_=(-44,0,0),bre=(-8,0,72),ane=(-6,0,0),cxe=(-88,0,8),cxd=(-14,0,12),cne=(34,0,0),cnd=(10,0,0))),
     (4.26,dict(**R_(-21,0,0),hm=Qz(-83,0),pc=(-30,0,0),cb=(-26,0,0),bre=(-20,0,48),brd=(-16,0,-50),ane=(-58,0,0),and_=(-62,0,0),cxe=(-44,0,12),cxd=(-52,0,14),cne=(92,0,0),cnd=(98,0,0))),
     (4.38,dict(**R_(15,0,6),hm=Qz(-88,14),pc=(28,10,0),cb=(20,0,0),bre=(-86,0,10),brd=(-96,0,-10),ane=(-82,0,0),and_=(-74,0,0),cxe=(-106,0,10),cxd=(-90,0,12),cne=(122,0,0),cnd=(70,0,0))),
     (4.54,dict(**R_(-19,0,-5),hm=Qz(-84,-14),pc=(-24,-16,0),cb=(-24,-10,0),bre=(-4,0,76),brd=(-64,0,-62),ane=(-10,0,0),and_=(-12,0,0),cxe=(-12,0,10),cxd=(-70,0,20),cne=(8,0,0),cnd=(110,0,0))),
     (4.70,dict(**R_(6,0,8),hm=Qz(-87,10),pc=(14,18,0),cb=(10,10,0),bre=(-98,0,30),brd=(-6,0,-44),ane=(-70,0,0),and_=(-36,0,0),cxe=(-84,0,12),cxd=(-20,0,12),cne=(96,0,0),cnd=(24,0,0))),
     (4.88,dict(**R_(-20,0,2),hm=Qz(-83,-4),pc=(-28,-4,0),cb=(-22,-6,0),bre=(-52,0,58),brd=(-90,0,-24),ane=(-22,0,0),and_=(-56,0,0),cxe=(-36,0,10),cxd=(-58,0,14),cne=(70,0,0),cnd=(94,0,0))),
     (5.08,dict(**R_(7,0,0),hm=Qz(-88,-14),pc=(14,0,0),cb=(10,0,0),bre=(-70,0,20),brd=(-60,0,-8),ane=(-50,0,0),and_=(-84,0,0),cxe=(-70,0,8),cxd=(-62,0,10),cne=(84,0,0),cnd=(88,0,0))),
     # 4: vira para o lado direito, encolhe; braco esquerdo esticado para cima
     (5.40,dict(**R_(13,0,0),hm=Qz(-90,-62),pc=(18,0,6),cb=(14,0,4),cxe=(-88,0,2),cxd=(-84,0,4),cne=(104,0,0),cnd=(98,0,0),brd=(-76,0,18),and_=(-104,0,0),bre=(-84,0,8),ane=(-34,0,0),pee=(24,0,0),ped=(24,0,0))),
     (5.72,dict(**R_(9,-4,-5),hm=Qz(-90,-84),pc=(2,8,16),cb=(-6,10,10),bre=(-92,0,62),ane=(-10,0,0),cle=(0,0,16),mae=(-14,0,0),cxe=(-96,0,0),cxd=(-92,0,4),cne=(112,0,0),cnd=(106,0,0))),
     (6.05,dict(**R_(12,-3,-4),hm=Qz(-90,-82),pc=(10,4,12),cb=(4,6,6),bre=(-86,0,70),ane=(-4,0,0),cle=(0,0,20),mae=(-26,0,0),cxe=(-102,0,0),cxd=(-98,0,4),cne=(118,0,0),cnd=(112,0,0))),
     (6.30,dict(**R_(17,0,-2),pc=(20,0,8),cb=(14,0,4),bre=(-96,0,52),ane=(-34,0,0),cle=(0,0,10),mae=(6,0,0))),
     (6.48,dict(**R_(11,-4,-5),pc=(4,8,12),cb=(-4,8,8),bre=(-84,0,74),ane=(-3,0,0),cle=(0,0,22),mae=(-30,0,0))),
     (7.00,dict(**R_(14,-2,-3),hm=Qz(-90,-84),pc=(14,2,8),cb=(10,2,4),bre=(-86,0,70),ane=(-8,0,0),cle=(0,0,17),mae=(-18,0,0),cxe=(-106,0,0),cxd=(-102,0,4),cne=(122,0,0),cnd=(116,0,0))),
     # 5: afunda e para encolhido
     (7.28,dict(**R_(17,0,0),pc=(22,0,0),cb=(16,0,0),bre=(-90,0,42),ane=(-44,0,0),cle=(0,0,4),mae=(14,0,0))),
     (7.58,dict(**R_(20,0,0),hm=Qz(-90,-90),pc=(28,0,-4),cb=(20,0,-4),bre=(-74,0,-6),ane=(-112,0,0),cle=(0,-10,-4),brd=(-72,0,14),and_=(-116,0,0),cxe=(-114,0,0),cxd=(-110,0,4),cne=(130,0,0),cnd=(124,0,0),mae=(24,0,0))),
     (7.74,dict(**R_(18,0,0),pc=(26,0,-6),cb=(18,0,-4)))]
    FET=dict(**R_(19,0,0),hm=Qz(-90,-90),pc=(27,0,-6),cb=(19,0,-4),bre=(-74,0,-8),ane=(-112,0,0),cle=(0,-10,-4),brd=(-72,0,14),and_=(-116,0,0),cxe=(-115,0,-7),cxd=(-111,0,4),cne=(130,0,0),cnd=(124,0,0),mae=(24,0,0),pee=(24,0,0),ped=(24,0,0))
    K.append((8.,FET));deitado(K)
    def tr(C,t):
        k=suave(.45,.6,t)*(1-suave(1.25,1.4,t))*1.3+suave(1.7,1.8,t)*(1-suave(3.1,3.3,t))*1.9+suave(3.6,3.8,t)*(1-suave(5.0,5.3,t))*1.6+suave(5.6,5.8,t)*(1-suave(7.2,7.6,t))*1.2
        for i,(c,a) in enumerate((('pt',1.3),('c2',1.),('pc',2.2),('cb',2.8),('cxe',1.6),('cxd',1.6))): C[c][:,0]+=tremor(t,i,a)*k;C[c][:,2]+=tremor(t,i+9,a*.6)*k
        q=suave(5.7,5.9,t)*(1-suave(7.,7.4,t));C['bre'][:,2]+=tremor(t,4,4.5)*q;C['ane'][:,0]-=np.abs(tremor(t,5,7.))*q;C['mae'][:,0]+=tremor(t,6,13.)*q;C['mae'][:,2]+=tremor(t,7,8.)*q
        C['cxe'][:,0]+=14*np.exp(-((t-6.3)/.06)**2);C['cnd'][:,0]-=30*np.exp(-((t-6.72)/.07)**2)
    a=gera2(K,8.,ancora=((1.74,3.14,('canela_e','canela_d')),(3.56,5.1,('coluna2',)),(5.75,8.,('coluna1',))),treme=tr);A['engolido']=a
    if ini is not None: emenda(a,ini)
    F=a['X'][-1];I['engolido']=dict(laco=False,comeca='fim de leva_pancada, mesma origem',gosma_bate_s=[.1,.97],rosto_s=[1.84,3.12],costas_no_chao_s=3.52,braco_para_cima_s=[5.72,7.0],mao_para_cima='esquerda',monte=dict(centro=(F[[ix('quadril'),ix('peito'),ix('canela_e'),ix('cabeca')]].mean(0)*[1,0,1]).round(3).tolist(),nota='onde ele para encolhido'))
    # ---------------- rompe
    CF={k:tuple(a['C'][k][-1]) if a['C'][k].shape[1:]!=(3,3) and a['C'][k].shape[1]>1 else float(a['C'][k][-1][0]) for k in a['C'] if k!='hq'};H0=a['C']['hq'][-1];ox,oz=float(F[0,0])-.10,float(F[0,2])+.10
    N={**PAR,'h':(ox,-.045,oz)};pe,pd=(ox+.045,oz+.09,0,12,0),(ox-.04,oz-.09,0,-14,0);solto=lambda p:(p[0],p[1],.07,p[3],0)
    AB=dict(**R_(-14,0,0),pc=(-14,0,0),cb=(-22,0,0),cle=(0,-8,12),cld=(0,8,-12),bre=(8,0,84),brd=(8,0,-84),ane=(-16,0,0),and_=(-16,0,0),mae=(-26,0,0),mad=(-26,0,0))
    K=[(0,{**CF,'hm':H0,'fe':solto(pe),'fd':solto(pd),'ike':0.,'ikd':0.}),
     (.16,dict(**R_(22,0,0),hm=H0,pc=(32,0,0),cb=(24,0,0),cxe=(-120,0,0),cxd=(-116,0,4),cne=(134,0,0),cnd=(130,0,0),bre=(-82,0,-14),ane=(-122,0,0))),
     (.30,dict(**R_(14,0,0),hm=Re((24,0,30)),bre=(-50,0,26),brd=(-40,0,-22),ane=(-60,0,0),and_=(-60,0,0),cxe=(-122,0,4),cxd=(-118,0,-4),cne=(132,0,0),cnd=(130,0,0),ike=.0,ikd=.0,fe=solto(pe),fd=solto(pd),h=(ox-.01,-.62,oz-.08))),
     (.38,dict(ike=1.,ikd=1.,fe=(pe[0],pe[1],.02,12,0),fd=(pd[0],pd[1],.02,-14,0))),
     (.48,dict(**R_(14,0,0),hm=Re((26,4,0)),pc=(14,0,0),cb=(4,0,0),ike=1.,ikd=1.,fe=pe,fd=pd,h=(ox,-.50,oz-.09),bre=(16,0,22),brd=(16,0,-22),ane=(-66,0,0),and_=(-66,0,0),cle=(0,0,-4),cld=(0,0,4),mae=(0,0,0),mad=(0,0,0))),
     (.58,dict(**R_(16,0,0),hm=Re((30,2,0)),h=(ox,-.50,oz-.09),bre=(26,0,16),brd=(26,0,-16))),
     (.80,dict(**R_(-4,0,0),hm=Re((4,0,0)),h=(ox,-.11,oz+.02),pc=(0,0,0),cb=(-4,0,0),bre=(12,0,58),brd=(12,0,-58),ane=(-40,0,0),and_=(-40,0,0))),
     (.97,{**AB,**R_(-18,0,0),'hm':Re((-10,0,0)),'h':(ox,-.050,oz+.055),'bre':(14,0,98),'brd':(14,0,-98),'ane':(-8,0,0),'and_':(-8,0,0),'cb':(-28,0,0)}),
     (1.20,{**AB,'hm':Re((-6,0,0)),'h':(ox,-.085,oz+.035)}),
     (1.62,{**AB,**R_(-12,0,0),'hm':Re((-5,0,0)),'h':(ox,-.075,oz+.035),'bre':(8,0,76),'brd':(8,0,-76)}),
     (1.92,dict(**R_(7,0,0),hm=Re((6,0,0)),h=(ox,-.090,oz),pc=(12,0,0),cb=(6,0,0),bre=(4,0,18),brd=(4,0,-18),ane=(-24,0,0),and_=(-24,0,0),cle=(0,0,-2),cld=(0,0,2),mae=(0,0,0),mad=(0,0,0))),
     (2.2,{**{k:v for k,v in N.items() if k not in('hr','hew','hdw','he','hd','ce','cd','cxe','cxd','cne','cnd','pee','ped')},'hm':np.eye(3),'fe':pe,'fd':pd})]
    def tr2(C,t):
        k=suave(.85,1.0,t)*(1-suave(1.6,1.9,t))+.8*suave(.05,.12,t)*(1-suave(.25,.35,t))
        for i,(c,a_) in enumerate((('pt',1.4),('pc',1.8),('cb',2.4),('bre',2.),('brd',2.),('ane',2.))): C[c][:,0]+=tremor(t,i,a_)*k
    A['rompe']=gera2(K,2.2,cola=.30,treme=tr2)
    emenda(A['rompe'],(a['G'][-1],a['X'][-1,0]))
    if fim is not None: emenda(A['rompe'],(fim[0],fim[1]+L(ox,0,oz)),True)
    I['rompe']=dict(laco=False,comeca='fim de engolido',em_pe_s=.97,fim_em=[round(ox,3),0,round(oz,3)],nota='termina na pose inicial de grita, deslocado de fim_em');return A,I
def relatorio():
    A=pickle.load(open(SAI+'anim_bruta.pkl','rb'));S=pickle.load(open(SAI+'malha_longe.pkl','rb'))
    for n in('leva_pancada','caido','levanta_furia','engolido','rompe'):
        a=A[n];G,X=globais(locais(a['G']),a['X'][:,0]);mn=[min((p[:,1].min()*1000,k) for k,p in zip(S,pele(S,G[f],X[f]))) for f in range(len(G))];o=int(np.argmin([m[0] for m in mn]));mf=np.array([[(X[f,ix('mao_'+s)]+G[f,ix('mao_'+s)]@(un(junta('mao_fim_'+s)-POS[ix('mao_'+s)])*.19))[1]*1000 for s in 'ed'] for f in range(len(G))]);Lc=locais(G);v=np.degrees(np.arccos(np.clip((np.einsum('fbij,fbij->fb',Lc[1:],Lc[:-1])-1)/2,-1,1)));f,b=np.unravel_index(v.argmax(),v.shape)
        print('%-13s chao %.1f mm (%s, quadro %d)  mao %.1f mm  maior giro local %.0f graus (%s, quadro %d)'%(n,mn[o][0],mn[o][1],o,mf.min(),v.max(),NO[b],f))
if __name__=='__main__': relatorio()
