"""Roupa do Oliver em 1930, em T-pose, inteira e limpa. Formas medidas na prancha 55; pano, sapato, broche e relogio usam as ferramentas de tools/ossos_oliver.py.
Metros, z para cima, frente = -y, esquerda dele = +x."""
import os,sys,math,numpy as np
AQ=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,os.path.dirname(AQ))
import ossos_oliver as O
from ossos_oliver import selips,smin,sm,casca,corta,tira_ilhas,normais,un,grade,grossa,torno,vira_fora,caixote,fbm,area
from scipy.interpolate import PchipInterpolator as PC
from scipy.spatial.transform import Rotation as Rot
T=os.environ.get('TRAB','/tmp/oliver_1930');K=.002557;CHAO=708
zz=lambda y:(CHAO-np.asarray(y,float))*K
def tab(y,*c):
    z=zz(y);o=np.argsort(z);F=[PC(z[o],np.array(k,float)[o],extrapolate=False) for k in c];a,b=z.min(),z.max();return lambda q:[f(np.clip(q,a,b)) for f in F]
TRONCO=tab((98,103,106,110,116,122,132,150,176,200,230,260,290,312,330,345),(.052,.056,.062,.078,.116,.146,.158,.160,.157,.156,.153,.151,.153,.155,.157,.158),
 (-.034,-.040,-.047,-.054,-.066,-.074,-.083,-.092,-.101,-.108,-.115,-.118,-.118,-.117,-.114,-.112),(.056,.060,.066,.074,.085,.095,.104,.111,.115,.115,.112,.110,.112,.113,.113,.113))
_x=np.array([.10,.15,.18,.258,.386,.514,.598,.66]);BR=[PC(_x,np.array(v)) for v in ((1.441,1.437,1.437,1.436,1.440,1.439,1.434,1.433),(.066,.064,.060,.053,.043,.037,.034,.034),(.020,.020,.020,.020,.019,.018,.018,.018),(.062,.060,.058,.053,.045,.040,.037,.037))]
def d_braco(p,l,f=0):
    x=np.clip(l*p[:,0],.10,.66);cz,rz,cy,ry=[b(x) for b in BR];return selips(p[:,1]-cy,p[:,2]-cz,ry-f,rz-f,2.1)+4*np.maximum(0,.02-l*p[:,0])
def d_tronco(p,f=0):
    a,yf,yb=TRONCO(p[:,2]);return selips(p[:,0],p[:,1]-(yf+yb)/2,a-f,(yb-yf)/2-f,2.45)
PERNA=tab((298,311,317,326,350,372,410,450,500,560,620,668,690),(-.079,-.079,-.080,-.081,-.085,-.087,-.0925,-.097,-.108,-.117,-.123,-.124,-.124),(.0,.0,.0,.0,.001,.003,.006,.008,.014,.022,.027,.028,.028),
 (.061,.064,.071,.081,.085,.084,.079,.070,.063,.062,.060,.058,.058),(.092,.095,.102,.111,.112,.110,.107,.104,.098,.092,.086,.083,.083))
def d_perna(p,l): cx,cy,rx,ry=PERNA(p[:,2]);return selips(p[:,0]+l*cx,p[:,1]-cy,rx,ry,2.15)
VB=1.381                                                                   # fundo do decote
decote=lambda x:VB+.150*np.clip(np.abs(x)/.064,0,1)**1.05
def cardigan():
    def F(p):
        d=d_tronco(p)
        for l in (1,-1): d=smin(d,d_braco(p,l),.030)
        return d
    v,t=casca(F,(-.62,-.15,.99),(.62,.15,1.56),.0062);x,y,z=v.T;ax=np.abs(x);cava=.158+1.3*np.maximum(0,1.392-z);manga=(ax>cava).astype(float)
    a,yf,yb=TRONCO(z);cz,rz,cy,ry=[b(np.clip(ax,.10,.66)) for b in BR];th=np.arctan2(x/a,-(y-(yf+yb)/2)/((yb-yf)/2));th=np.where(th<-np.pi/2,th+2*np.pi,th);tb=np.arctan2((y-cy)/ry,(z-cz)/rz);frente=y<(yf+yb)/2
    su=np.where(manga>0,tb*.045+np.where(x<0,2.,3.),th*.128);tv=np.where(manga>0,-ax,z);k=(manga<1)&(z>1.36);m=sm(1.37,1.44,z)*(ax<.155);as_=np.arcsin(np.clip(x/.17,-1,1));su=np.where(k,su*(1-m)+.128*np.where(frente,as_,np.pi-as_)*m,su);tv=tv+np.where((manga<1)&(z>1.40),.8*np.maximum(0,.098-(yb-yf)/2),0)
    gola=np.where(frente,(decote(x)-z)*.40,np.minimum(1.522+.10*ax-z,.05));gola=np.where(ax<.078,gola,.05);f=np.minimum(.05,np.minimum(gola,np.where(manga>0,.5955-ax,z-1.0135)))
    f=np.minimum(f,.05);at=np.c_[su,tv,manga,gola,np.abs(ax-cava),f];v,t,at=corta(v,t,f,at);return tira_ilhas(v,t,500,at)
def calca():
    def F(p): d=smin(d_perna(p,1),d_perna(p,-1),.004+.10*sm(.855,.925,p[:,2]));return np.maximum(d,.0035-np.abs(p[:,0])-.1*sm(.852,.864,p[:,2]))
    v,t=casca(F,(-.21,-.14,.075),(.21,.15,1.045),.0070);x,y,z=v.T;cx,cy,rx,ry=PERNA(z);th=np.arctan2(np.abs(x)+cx,-(y-cy))*np.sign(x+1e-9);f=np.minimum(np.minimum(z-.082-.09*np.maximum(0,.0-y),1.032-z),.05);at=np.c_[th*.076+np.where(x<0,0,1.),z,(x>0)*1.,1.032-z,0*x,f];v,t,at=corta(v,t,f,at);return tira_ilhas(v,t,500,at)
def camisa():
    """Peito dentro do decote e punhos."""
    v,t=casca(lambda p:d_tronco(p,.008),(-.2,-.15,1.28),(.2,.15,1.56),.0075);x,y,z=v.T;a,yf,yb=TRONCO(z);fr=y<(yf+yb)/2+.03;f=np.minimum(.05,np.minimum(np.minimum(1.4975+.9*np.maximum(0,np.abs(x)-.020),1.54)-z,np.minimum(z-1.335,np.where(fr,.098-np.abs(x),.085-np.abs(x))*1.)));f=np.where(~fr,np.minimum(f,z-1.47),f)
    at=np.c_[np.arctan2(x/a,-(y-(yf+yb)/2)/((yb-yf)/2))*.12,z,0*x,0*x,0*x,f];v,t,at=corta(v,t,f,at);return tira_ilhas(v,t,200,at)
GX=(.0545,.0505,-.001);GOLA=lambda f:np.where(f<.5,1.5545+.008*sm(.5,0,f),1.5000+.0545*np.sin(np.pi*np.clip(f,.5,1)))                     # colarinho justo no pescoco; altura da borda conforme a volta
PX=lambda x,y:((x-401)*K,(CHAO-y)*K)
def pecas():
    Q=[]
    def poe(nome,no,mat,v,t,alvo,osso,cor=None,pano=None): Q.append(dict(nome=nome,no=no,mat=mat,v=np.asarray(v,float),t=t,alvo=alvo,osso=osso,cor=cor,pano=pano))
    for s,w in (('d',-1),('e',1)):
        for n,v,t,c,al in O.sapato():
            v=v*[1,1,1] if s=='d' else v*[-1,1,1];t=t if s=='d' else t[:,::-1];g=math.radians(8*w);R=np.array([[math.cos(g),-math.sin(g),0],[math.sin(g),math.cos(g),0],[0,0,1]]);poe(n+'_'+s,'sapatos','couro' if n not in('vira','salto') else 'sola',v@R.T+[w*.126,.048,0],t,int(al*(1.5 if n in('vira','salto') else .85)),'pe_'+s,c)
        # meia curta, para nao ver vazio entre calca e sapato
        a_=np.arange(28)*2*np.pi/28;h=np.linspace(.055,.135,6);P=np.stack([np.stack([w*.123+.034*np.cos(a_)*(1+.1*(q<.07)),.045+.044*np.sin(a_),0*a_+q],-1) for q in h]);t=grade(6,28,True);v=P.reshape(-1,3);t=t if (normais(v,t)*(v-[w*.123,.045,.1]))[:,:2].sum(1).mean()>0 else t[:,::-1];poe('meia_'+s,'sapatos','meia',v,t,200,'pe_'+s,np.zeros((len(v),3)))
        # punho da camisa: tubo dobrado com costura
        x=np.array([.560,.600,.628,.6315,.6315,.628,.600]);r=np.array([.031,.0312,.0315,.0310,.0292,.0286,.0286]);a_=np.arange(64)*2*np.pi/64;P=np.stack([np.stack([np.full(64,q)*w,.018+rr*1.08*np.cos(a_),1.431+rr*.98*np.sin(a_)],-1) for q,rr in zip(x,r)]);v=P.reshape(-1,3);t=grade(7,64,True);N=normais(v,t);t=t if (N[:64]*(v[:64]-[0,.018,1.431]))[:,1:].sum(1).mean()>0 else t[:,::-1]
        poe('punho_'+s,'camisa','camisa',v,t,260,'antebraco_'+s,np.c_[np.tile(a_*.03,7),np.repeat(.64-x,64),np.repeat(np.array([.072,.032,.0035,.001,.001,.0035,.03]),64)])
    # colarinho abotoado: pe e aba, pontas presas com botao
    nu,nv=241,36;ph=np.linspace(-np.pi+.075,np.pi-.075,nu);vv=np.linspace(0,1,nv);P_,V_=np.meshgrid(ph,vv,indexing='ij');fr_=np.abs(P_)/np.pi;topo=GOLA(fr_);rx,ry,cy0=GX;bx=np.sin(P_)*rx;by=cy0+np.cos(P_)*ry
    comp=.041+.018*sm(.58,.965,fr_);cai=V_*comp;ab=.0040*np.sin(np.minimum(V_*9,np.pi/2))+.20*cai+.16*cai*sm(.5,1,fr_)+.0035*np.sin(V_*np.pi)*sm(.7,1,fr_);ox,oy=np.sin(P_),np.cos(P_)*.9
    aba=np.stack([bx+ox*ab+np.sign(bx)*.030*V_*sm(.82,1,fr_),by+oy*ab-.010*sm(.75,1,fr_)*V_,topo+.0022*np.sin(np.minimum(V_*9,np.pi))-cai*.95],-1);aba[...,2]+=.0006*fbm(P_*4,V_*2,5);a_,yf,yb=TRONCO(aba[...,2].ravel());c_,d_=(yf+yb)/2,(yb-yf)/2-.008;fx=aba[...,0].ravel();ps=(c_-d_*np.maximum(0,1-np.minimum(1,np.abs(fx)/(a_-.008))**2.45)**(1/2.45)).reshape(V_.shape)-.0032;aba[...,1]=np.where(fr_>.62,-smin(-aba[...,1],-ps,-.006) if 0 else np.minimum(aba[...,1],aba[...,1]*(1-sm(.10,.40,V_))+np.minimum(aba[...,1],ps)*sm(.10,.40,V_)),aba[...,1])
    v=aba.reshape(-1,3);at=np.stack([P_*.062,cai,np.minimum(comp*(1-V_),(np.pi-.075-np.abs(P_))*.056)+.0002],-1).reshape(-1,3);t=grade(nu,nv);t=t if (normais(v,t)*np.c_[v[:,0],v[:,1],0*v[:,0]]).sum(1).mean()>0 else t[:,::-1];pts=[aba[i,int(nv*.80)] for i in (int(nu*.045),int(nu*.955))];nn=normais(v,t).reshape(nu,nv,3);npt=[nn[i,int(nv*.80)] for i in (int(nu*.045),int(nu*.955))]
    v,t=grossa(v,t,.0017);poe('aba','camisa','camisa',v,t,760,'peito',np.r_[at,at])
    V2=np.linspace(0,1,10);P2,W2=np.meshgrid(ph,V2,indexing='ij');f2=np.abs(P2)/np.pi;v=np.stack([np.sin(P2)*(rx-.0026)*(1+.16*W2),cy0+np.cos(P2)*(ry-.0026)*(1+.10*W2),GOLA(f2)-.0005-W2*.040],-1).reshape(-1,3);t=grade(nu,10);t=t if (normais(v,t)*np.c_[v[:,0],v[:,1],0*v[:,0]]).sum(1).mean()>0 else t[:,::-1];a2=np.stack([P2*.062,W2*.036,.01+0*P2],-1).reshape(-1,3);v,t=grossa(v,t,.0014);poe('pe_gola','camisa','camisa',v,t,220,'peito',np.r_[a2,a2])
    bt,btf=torno([(0,.0008),(.0035,.0009),(.0046,.0016),(.0054,.0014),(.0056,.0),(0,-.0008)],24)
    for i,(c,n) in enumerate(zip(pts,npt)): n=un(n);e1=un(np.cross([0,0,1.],n));M=np.c_[e1,np.cross(n,e1),n];poe(f'botaozinho{i}','camisa','botao_claro',bt@M.T+c+n*.0006,btf,40,'peito',np.c_[bt[:,:2]*1.6,0*bt[:,0]])
    # gravata com no meio windsor
    yfr=lambda z:TRONCO(z)[1]+.0055*sm(1.43,1.475,z);Z0=1.488;zg=np.linspace(Z0-.010,1.345,70);aa=np.linspace(-1,1,31);Z_,A_=np.meshgrid(zg,aa,indexing='ij');lg=np.interp(Z_,[1.34,1.40,1.45,Z0-.03,Z0-.01],[.0225,.0205,.0165,.0118,.0110]);yf=yfr(Z_.ravel()).reshape(Z_.shape)
    v=np.stack([A_*lg,yf+.0062-.0050*np.sqrt(np.maximum(0,1-A_**2))*sm(1.345,1.39,Z_)-.0050*sm(1.35,1.42,Z_)+.006*(A_*lg/.03)**2+.0014*np.exp(-(A_/.24)**2)*np.exp(-((Z_-(Z0-.030))/.022)**2)+.0006*fbm(A_*1.5,Z_*28,4)+.0085*sm(1.402,1.372,Z_),Z_],-1).reshape(-1,3);t=grade(70,31);t=t if normais(v,t)[:,1].mean()<0 else t[:,::-1];v,t=grossa(v,t,.0026);poe('pala','gravata','gravata',v,t,260,'gravata1',np.zeros((len(v),3)))
    th=np.linspace(0,2*np.pi,49)[:-1];hz=np.linspace(-1,1,28);H_,T_=np.meshgrid(hz,th,indexing='ij');lar=np.interp(H_,[-1,-.9,0,.85,1],[.0098,.0112,.0142,.0180,.0165]);pr=np.interp(H_,[-1,-.85,0,.85,1],[.0055,.0076,.0092,.0084,.0062]);ce=lambda q:np.sign(q)*np.abs(q)**.75
    k=np.stack([ce(np.cos(T_))*lar+.0014*H_,ce(np.sin(T_))*pr-.0009*np.exp(-((np.cos(T_)-.30-.35*H_)/.09)**2)*(np.sin(T_)<0)+.0005*np.sin(T_*3+H_*5),H_*.0175],-1).reshape(-1,3);t=grade(28,48,True);n0=len(k);k=np.r_[k,[[0,0,-.0175],[0,0,.0175]]];t=np.r_[t,[(j,(j+1)%48,n0) for j in range(48)],[(27*48+(j+1)%48,27*48+j,n0+1) for j in range(48)]];t=vira_fora(k,t);yn=float(yfr(np.array([Z0]))[0]);k=k@Rot.from_euler('x',20,degrees=True).as_matrix().T+[0,yn-.0035,Z0];poe('no','gravata','gravata',k,t,210,'peito',np.zeros((len(k),3)))
    # botoes do cardigan, broche, relogio
    v,t=torno([(0,.0012),(.0045,.0012),(.0058,.0016),(.0068,.0030),(.0080,.0030),(.0088,.0018),(.0088,.0),(.0080,-.0010),(0,-.0010)],48)
    for i,y in enumerate((182,211,240,269,304)): poe(f'botao{i}','cardigan','botao',v@np.diag([1,1,1.25]),t,64,'peito' if i<2 else 'coluna2' if i<4 else 'coluna1',np.c_[v[:,:2],0*v[:,0]],(.0,(CHAO-y)*K))
    b=next(p for p in BROCHE);poe('broche','broche','broche',b['v'],b['t'],360,'peito',b['cor'],PX(437,158))
    c=np.array([.648,.018,1.431]);ei=np.array([-1.,0,0]);d=np.array([0,0,1.]);l_=np.cross(ei,d);a=np.linspace(0,2*np.pi,97)[:-1];rd,rl=.0255,.0315;B=[]
    for lado in (0,1):
        for hh in np.linspace(-1,1,9): o=lado*.0019+(.0003*(1-hh**8) if lado else 0);B.append(c+np.outer(np.cos(a)*(rd+o),d)+np.outer(np.sin(a)*(rl+o),l_)+ei*hh*.0088)
    B=np.array(B);B[9:]=B[9:][::-1];v=np.r_[B.reshape(-1,3),B[0]];t=grade(19,96,True);v,t=O.solda(v,t,1e6);t=t if (normais(v,t)*(v-c)*[0,1,1]).sum(1).mean()>0 else t[:,::-1];poe('pulseira','relogio','couro',v,t,240,'mao_e',np.repeat([[1.,0,0]],len(v),0));M=np.c_[np.cross(ei,d),ei,d];cx=c+d*(rd+.0008)
    v,t=torno([(0,-.0005),(.0150,-.0005),(.0172,.0012),(.0176,.0040),(.0172,.0062),(.0158,.0074),(.0149,.0070),(.0146,.0060),(0,.0060)],64);poe('caixa','relogio','relogio',v*[.9,.9,.85]@M.T+cx,t,300,'mao_e',np.c_[v[:,:2],(np.hypot(v[:,0],v[:,1])<.0147)*(v[:,2]>.005)*1.])
    v,t=torno([(0,.0206),(.0017,.0206),(.0021,.0198),(.0021,.0172),(0,.0172)],14);v=v[:,[2,1,0]]+[0,0,.0034];poe('coroa','relogio','latao',v@M.T+cx,vira_fora(v,t),40,'mao_e',0*v)
    for g in (-.45,.65): v,t=caixote((-.00055,.00055),(-.002,.0112 if g>0 else .0078),(.0060,.0066));R=Rot.from_euler('z',g*2).as_matrix();poe(f'ponteiro{g}','relogio','ponteiro',(v@R.T)@M.T+cx,t,12,'mao_e',0*v)
    return Q
def broche():
    V=[];F=[];C=[];n=0
    for a in np.radians(np.linspace(-74,74,9)):
        L=.0188+.0032*math.cos(a);q=np.linspace(0,1,14);e=np.linspace(-1,1,13);Q_,E_=np.meshgrid(q,e,indexing='ij');w=.0005+.0027*Q_**.9*np.sqrt(np.maximum(0,1-np.maximum(0,(Q_-.84)/.165)**2));h=.0010+.0022*np.sqrt(np.maximum(0,1-E_**2))*(.5+.5*Q_)-.0006*(np.abs(E_)<.62)*(Q_>.15)*(Q_<.93);x=E_*w;y=.002+Q_*L
        v=np.stack([x*math.cos(a)+y*math.sin(a),-x*math.sin(a)+y*math.cos(a),h],-1).reshape(-1,3);t=grade(14,13);t=t if normais(v,t)[:,2].mean()>0 else t[:,::-1];v,t=grossa(v,t,.0016,np.repeat([[0,0,1.]],len(v),0));V.append(v);F.append(t+n);n+=len(v);es=((np.abs(E_)<.62)&(Q_>.15)&(Q_<.93)).astype(float).ravel();C.append(np.r_[es,0*es])
    for z_,r1,yc in ((.0030,.0034,.0005),(.0024,.0021,-.0038)): v,t=torno([(0,z_),(r1*.6,z_*.9),(r1,z_*.4),(r1,-.0005),(0,-.0005)],20);V.append(v+[0,yc,0]);F.append(t+n);n+=len(v);C.append(np.zeros(len(v)))
    v=np.concatenate(V);return [dict(v=v-[0,.010,0],t=np.concatenate(F),cor=np.c_[np.concatenate(C),v[:,:2]])]
BROCHE=broche()
# ---- caimento: o corpo por baixo e o proprio manequim um pouco menor
CFG=dict(calca=dict(esp=.0030,ce=1e-8,cb=1.5e-7,folga=1.002,forma=.05,forma_fim=.012,atrito=.4,preso=lambda v,a:.08*sm(.96,1.02,v[:,2])),
 cardigan=dict(esp=.0030,ce=2e-8,cb=3e-7,folga=1.006,forma=.04,forma_fim=.0045,atrito=.4,preso=lambda v,a:.05*sm(1.47,1.51,v[:,2])+.04*sm(1.045,1.02,v[:,2])+.05*sm(.555,.585,np.abs(v[:,0]))))
def cai(nome,R,quadros=34):
    v0,t,a=R[nome];cfg=CFG[nome];E,L,B,Lb=O.arestas(v0,t)
    if nome=='cardigan':                                                   # sobra de pano ao longo da manga: vira dobra
        for A_,M_ in ((E,L),(B,Lb)): d_=un(v0[A_[:,0]]-v0[A_[:,1]]);ax=np.abs(v0[A_[:,0],0]);M_*=1+.055*np.abs(d_[:,0])**2*sm(.19,.27,ax)*sm(.57,.52,ax)
    else:
        for A_,M_ in ((E,L),(B,Lb)): d_=un(v0[A_[:,0]]-v0[A_[:,1]]);z=v0[A_[:,0],2];M_*=1+.006*np.abs(d_[:,2])**2*sm(.95,.8,z)
    fo=.0085 if nome=='cardigan' else .013
    def F(p):
        if nome=='calca': return np.maximum(smin(d_perna(p,1),d_perna(p,-1),.004+.10*sm(.855,.925,p[:,2])),.0035-np.abs(p[:,0])-.1*sm(.852,.864,p[:,2]))+fo
        d=d_tronco(p,fo)
        for l in (1,-1): d=np.minimum(d,d_braco(p,l,.012))
        return d
    lo,hi=v0.min(0)-.04,v0.max(0)+.04;h=.0045;g=[np.arange(p,q,h) for p,q in zip(lo,hi)];G=np.stack(np.meshgrid(*g,indexing='ij'),-1);D=np.clip(F(G.reshape(-1,3)),-.03,.03).reshape(G.shape[:3]).astype('f4')
    x=v0.copy();v=np.zeros_like(x);w=np.ones(len(x));ka0=cfg['preso'](v0,a);cam=np.zeros(6);p=np.zeros((0,2),np.int64);sub=12;dt=1/60/sub
    for q in range(quadros): s=sm(0,10,q);ka=np.maximum(ka0,cfg['forma']*(1-s)+cfg['forma_fim']*s);O._passo(x,v,w,E,L*cfg['folga'],cfg['ce'],B,Lb*cfg['folga'],cfg['cb'],v0,ka,D,lo,h,cfg['esp'],dt,sub,cfg['atrito'],cam,.9985 if q<quadros*.7 else .98,p,.004)
    es=np.linalg.norm(x[E[:,0]]-x[E[:,1]],axis=1)/L;print(nome,len(v0),len(t),'estica',np.percentile(es,[50,95]).round(3),'desloca mm',(1000*np.percentile(np.linalg.norm(x-v0,axis=1),[50,95])).round(1));return x
def faz():
    R=dict(cardigan=cardigan(),calca=calca(),camisa=camisa());X={k:cai(k,R) for k in ('cardigan','calca')};X['camisa']=R['camisa'][0];P=pecas()
    for p in P:
        if p['pano'] is not None: o,M=O.quadro(R['cardigan'][0],R['cardigan'][1],X['cardigan'],p['pano']);p['v']=p['v']@M.T+o+M[:,2]*.0036
        p['lv'],p['lt']=O.menos(p['v'],p['t'],p['alvo'])
    return R,X,P
if __name__=='__main__':
    import time;t0=time.time();R,X,P=faz();np.save(T+'/roupa.npy',np.array(dict(R=R,X=X,P=P),dtype=object),allow_pickle=True);print(round(time.time()-t0,1),'s',sum(len(p['lt']) for p in P))
