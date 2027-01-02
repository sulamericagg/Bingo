"""Junta o Oliver de 1930: textura da roupa, da mao e da boca, malha enxuta, esqueleto, formas de expressao e de fala, e grava os glb.
Espera em $TRAB/rosto os resultados das etapas do rosto (ajuste, pele, olho, cabelo, expressoes)."""
import os,sys,json,struct,math,ctypes as ct,numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
import roupa as RP,mao as MA,ossos_oliver as O
from ossos_oliver import sm,un,normais,fbm,ruido,tom,srgb,r3,busca,trico,grad_pano
import meshoptimizer as mo
from meshoptimizer import simplifier as ms
T=RP.T;RO=T+'/rosto/';AQ=os.path.dirname(os.path.abspath(__file__));SAI=os.environ.get('SAIDA',os.path.join(AQ,'..','..','jogo','assets','modelos'));p_=ct.POINTER
ms.lib.meshopt_simplifyWithAttributes.argtypes=[p_(ct.c_uint),p_(ct.c_uint),ct.c_size_t,p_(ct.c_float),ct.c_size_t,ct.c_size_t,p_(ct.c_float),ct.c_size_t,p_(ct.c_float),ct.c_size_t,p_(ct.c_ubyte),ct.c_size_t,ct.c_float,ct.c_uint,p_(ct.c_float)];ms.lib.meshopt_simplifyWithAttributes.restype=ct.c_size_t
def reduz(x,t,at,w,n,err=1.):
    if n>=len(t): return t
    so=np.zeros(t.size,'u4');k=mo.simplify_with_attributes(so,t.ravel().astype('u4'),x.astype('f4').copy(),at.astype('f4').copy(),np.array(w,'f4'),target_index_count=int(n)*3,target_error=err,result_error=np.zeros(1,'f4'));return so[:k].reshape(-1,3).astype(int)
# ---------------------------------------------------------------- esqueleto: nomes do corpo do Victor; z para cima aqui
L=lambda *a:np.array(a,float)
J={'quadril':L(0,.0,.965),'coluna1':L(0,.0,1.07),'coluna2':L(0,.012,1.19),'peito':L(0,.022,1.32),'pescoco':L(0,.012,1.515),'cabeca':L(0,-.004,1.605),'clavicula':L(.022,-.005,1.475),'braco':L(.160,.018,1.440),'antebraco':L(.405,.019,1.431),'mao':L(.636,.018,1.431),
 'coxa':L(.088,.0,.915),'canela':L(.106,.008,.505),'pe':L(.123,.044,.092),'dedos':L(.144,-.085,.028),'gravata1':L(0,-.078,1.490),'gravata2':L(0,-.100,1.400)}
OSS=[('quadril',None),('coluna1','quadril'),('coluna2','coluna1'),('peito','coluna2'),('pescoco','peito'),('cabeca','pescoco')]
for s in 'ed': OSS+=[('clavicula_'+s,'peito'),('braco_'+s,'clavicula_'+s),('antebraco_'+s,'braco_'+s),('mao_'+s,'antebraco_'+s)]
for s in 'ed': OSS+=[('coxa_'+s,'quadril'),('canela_'+s,'coxa_'+s),('pe_'+s,'canela_'+s),('dedos_'+s,'pe_'+s)]
OSS+=[('gravata1','peito'),('gravata2','gravata1')];FAL=[f'{d}_{k}' for d in ('polegar','indicador','medio','anelar','minimo') for k in (1,2,3)]
for s in 'ed': OSS+=[(f'{n}_{s}',('mao' if n[-1]=='1' else n[:-1]+str(int(n[-1])-1))+'_'+s) for n in FAL]
OSS+=[('globo_e','cabeca'),('globo_d','cabeca')]                            # o olhar gira aqui
NO=[o for o,_ in OSS];PAI=[NO.index(p) if p else -1 for _,p in OSS]
VIC=dict(braco=(L(.152,.020,1.480),L(.224,.022,1.212)),antebraco=(L(.224,.022,1.212),L(.266,-.030,.950)))             # braco solto do Victor: as rotacoes dele valem aqui
def juntas(Jm):
    P=[]
    for n in NO:
        s=n[-2:]; b=n[:-2] if s in('_e','_d') else n;p=Jm[b] if b in Jm else J[b];P.append(p*([-1,1,1] if s=='_d' else [1,1,1]))
    return np.array(P)
def rotos():
    """Rotacao de repouso no mundo. Braco em T carrega a rotacao que o levaria ao braco solto do Victor."""
    from scipy.spatial.transform import Rotation as R
    Rw={n:np.eye(3) for n in NO}
    for s,w in (('e',1),('d',-1)):
        m=np.array([w,1,1.])
        def gira(a,b): a,b=un(a),un(b);v=np.cross(a,b);c=a@b;K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
        b=gira((VIC['braco'][1]-VIC['braco'][0])*m,(J['antebraco']-J['braco'])*m);a=gira((VIC['antebraco'][1]-VIC['antebraco'][0])*m,(J['mao']-J['antebraco'])*m);Rw['braco_'+s]=b;Rw['antebraco_'+s]=a
        for n in ['mao']+FAL: Rw[f'{n}_{s}']=a
    return [Rw[n] for n in NO]
def topo4(W):
    """{osso: peso} -> 4 maiores"""
    n=len(next(iter(W.values())));M=np.zeros((n,len(NO)))
    for k,w in W.items(): M[:,NO.index(k)]+=w
    i=np.argsort(-M,1)[:,:4];w=np.take_along_axis(M,i,1);w=np.maximum(w,0);w/=np.maximum(w.sum(1,keepdims=True),1e-9);return i,w
def peso(tipo,v,osso=None):
    x,y,z=v.T;ax=np.abs(x);o=0*x+1.
    if tipo=='osso': return {osso:o}
    if tipo=='calca':
        c=sm(.985,.875,z);e=sm(-.025,.025,x);k=sm(.565,.445,z);W={'quadril':1-c}
        for s,l in (('e',e),('d',1-e)): W['coxa_'+s]=c*l*(1-k);W['canela_'+s]=c*l*k
        return W
    if tipo=='tronco':
        W={};b=sm(.135,.205,ax)*sm(1.30,1.37,z);c=sm(.05,.13,ax)*sm(1.40,1.46,z)*(1-b)*.6;a=sm(.375,.435,ax)*b
        for s,l in (('e',x>=0),('d',x<0)): W['braco_'+s]=(b-a)*l;W['antebraco_'+s]=a*l;W['clavicula_'+s]=c*l
        r=1-b-c;q=sm(1.06,.99,z);d=sm(1.02,1.10,z);f=sm(1.14,1.22,z);g=sm(1.25,1.34,z);W['quadril']=r*(1-d)*1.;W['coluna1']=r*d*(1-f);W['coluna2']=r*f*(1-g);W['peito']=r*g;return W
    if tipo=='cabeca':
        a=sm(1.475,1.525,z);b=sm(1.535,1.600,z+.25*np.clip(-y-.02,0,.1)*0);return {'peito':1-a,'pescoco':a*(1-b),'cabeca':a*b}
    if tipo=='gravata': a=sm(1.47,1.43,z);return {'gravata1':1-a,'gravata2':a}
# ---------------------------------------------------------------- roupa: malha enxuta e atlas
DENS=dict(cardigan=1.0,calca=.80,camisa=.9,couro=.95,sola=.6,meia=.35,gravata=1.25,botao=1.9,botao_claro=1.8,broche=2.6,relogio=2.6,latao=2.,ponteiro=1.5)
def roupa_enxuta():
    import xatlas
    R,X,P=RP.faz();A=[]
    for nome,no,n,e in (('cardigan','cardigan',4700,.0036),('calca','calca',3500,.0020),('camisa','camisa',360,0.)):
        v0,t,a=R[nome];x=X[nome];lv,lt=O.enxuga(x,t,n);N=normais(lv,lt);ti,w,d=O.no_alto(x,t,lv,N);A.append(dict(nome=nome,no=no,mat=nome,x=lv+N*e*.5,t=lt,dens=DENS[nome],hi=(x,t,a),rest=(v0[ti]*w[:,:,None]).sum(1),peso=('calca',None) if nome=='calca' else ('tronco',None),e=e,N=N))
    for p in P: A.append(dict(nome=p['nome'],no=p['no'],mat=p['mat'],x=p['lv'],t=p['lt'],dens=DENS[p['mat']],hi=(p['v'],p['t'],p['cor']),rest=p['lv'],peso=('gravata',None) if p['nome']=='pala' else ('osso',p['osso']),e=0))
    at=xatlas.Atlas()
    for a in A: at.add_mesh((a['rest']*a['dens']).astype('f4'),a['t'].astype('u4'))
    c,p=xatlas.ChartOptions(),xatlas.PackOptions();c.max_cost=8.;c.normal_deviation_weight=1.;p.padding=5;p.texels_per_unit=1150.;p.resolution=0;at.generate(c,p);W=max(at.width,at.height);print('atlas roupa',at.width,at.height,round(at.utilization,2),'texel mm',round(1000*W/1150/2048,2))
    for i,a in enumerate(A):
        vm,ft,uv=at[i];N0=normais(a['x'],a['t']);a['uv']=uv*[at.width/W,at.height/W];a['vm']=vm;a['t0']=a['t'];a['t']=ft.astype(int);a['x']=a['x'][vm];a['n']=N0[vm]
        if a['e']:                                                         # beirada com espessura: barra, punho, gola, boca da calca
            t=a['t'];tt=vm[t];n=tt.max()+1;k=np.concatenate([tt[:,0]*n+tt[:,1],tt[:,1]*n+tt[:,2],tt[:,2]*n+tt[:,0]]);r=np.concatenate([tt[:,1]*n+tt[:,0],tt[:,2]*n+tt[:,1],tt[:,0]*n+tt[:,2]]);b=np.where(~np.isin(k,r))[0];f=b%len(t);q=b//len(t);i0,i1,i2=t[f,q],t[f,(q+1)%3],t[f,(q+2)%3];x,uv,N_=a['x'],a['uv'],a['n'];m=len(b);o=len(x);z=np.arange(m);ins=lambda i:uv[i]+un(uv[i2]-uv[i])*2.5/2048
            fora=un(x[i0]-x[i2]);X2=np.concatenate([x[i0],x[i1],x[i0]-N_[i0]*a['e'],x[i1]-N_[i1]*a['e']]);a['x']=np.r_[x,X2];a['n']=np.r_[N_,np.tile(fora,(4,1))];a['uv']=np.r_[uv,uv[i0],uv[i1],ins(i0),ins(i1)];a['t']=np.r_[t,np.c_[z+m,z,z+2*m]+o,np.c_[z+m,z+2*m,z+3*m]+o];a['nb']=len(t)
        else: a['nb']=len(a['t'])
    return A
def assa_roupa(A,S=2048):
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector as RI
    TR=np.full((S,S),-1,np.int64);BA=np.zeros((S,S,3));X=[];F=[];U=[];N0=[];dono=[];o=0
    for i,a in enumerate(A): t=a['t'][:a['nb']];X.append(a['x']);F.append(t+o);U.append(a['uv']);N0.append(a['n']);dono+=[i]*len(t);o+=len(a['x'])
    X,F,U,N0=map(np.concatenate,(X,F,U,N0));dono=np.array(dono);O._pinta(U.astype(float),F.astype(np.int64),S,TR,BA);yy,xx=np.where(TR>=0);q=TR[yy,xx];b=np.clip(BA[yy,xx],0,1);b/=b.sum(1,keepdims=True);tr=F[q];P=(X[tr]*b[:,:,None]).sum(1);N=un((N0[tr]*b[:,:,None]).sum(1));quem=dono[q];n=len(q)
    Nh=N.copy();at=np.zeros((n,6));ex=np.zeros((n,3));P0=P.copy();gs=np.zeros((n,3));gt=np.zeros((n,3));od=np.argsort(quem,kind='stable');ini=np.searchsorted(quem[od],np.arange(len(A)+1))
    for i,a in enumerate(A):
        z=od[ini[i]:ini[i+1]]
        if not len(z): continue
        x,t,c=a['hi'];nh=normais(x,t);d,k=cKDTree(x).query(P[z],k=6,workers=4);ac=(nh[k]*N[z][:,None]).sum(-1);w=np.maximum(ac,.02)/(d+.0005)**2;w/=w.sum(1,keepdims=True);Nh[z]=un((nh[k]*w[:,:,None]).sum(1))
        if a['mat'] in('cardigan','calca','camisa') and a['nome']==a['mat']:
            g=grad_pano(x,t,c);j=k[np.arange(len(z)),(d+.02*(ac<.2)).argmin(1)];dl=P[z]-x[j];at[z]=c[j];at[z,0]+=(g[0][j]*dl).sum(1);at[z,1]+=(g[1][j]*dl).sum(1);at[z,3]=(c[k,3]*w).sum(1);at[z,4]=(c[k,4]*w).sum(1);at[z,5]=(c[k,5]*w).sum(1);gs[z]=(g[0][k]*w[:,:,None]).sum(1);gt[z]=(g[1][k]*w[:,:,None]).sum(1)
        elif c is not None: c=np.asarray(c,float).reshape(len(x),-1)[:,:3];ex[z,:c.shape[1]]=(c[k]*w[:,:,None]).sum(1)
    # sombra de contato suave
    ri=RI(trimesh.Trimesh(X,F,process=False));met=np.arange(n)[(yy%2==0)&(xx%2==0)];nd_=32;rg=np.random.default_rng(5);tg=un(np.cross(Nh[met],[.3,.8,.52]));bt=np.cross(Nh[met],tg);o_=P[met]+N[met]*6e-4;oc=np.zeros(len(met))
    for j in range(nd_): u=np.sqrt((j+.5)/nd_);f=j*2.39996+rg.random(len(met))*.8;d=Nh[met]*np.sqrt(1-u*u)+(tg*np.cos(f)[:,None]+bt*np.sin(f)[:,None])*u;li=(d*N[met]).sum(1)>.02;oc+=ri.intersects_any(o_,d)|~li
    im=np.zeros((S//2,S//2));m_=np.zeros_like(im);im[yy[met]//2,xx[met]//2]=1-oc/nd_;m_[yy[met]//2,xx[met]//2]=1;im=nd.gaussian_filter(im,.8)/np.maximum(nd.gaussian_filter(m_,.8),1e-3);ao=np.clip(im[np.minimum(yy//2,S//2-1),np.minimum(xx//2,S//2-1)],0,1)
    mat=np.array([a['mat'] for a in A])[quem];nomes=np.array([a['nome'] for a in A])[quem];cor=np.zeros((n,3));rug=np.full(n,.8);rel=np.zeros((n,3));mist=lambda a,b,k:a*(1-np.asarray(k)[:,None])+np.asarray(b)*np.asarray(k)[:,None]
    def gran(z,p,f,am,s=0): e=.00035;rel[z]+=np.stack([r3(p+np.eye(3)[c]*e,f,s,2)-r3(p-np.eye(3)[c]*e,f,s,2) for c in range(3)],1)/(2*e)*am
    # cardigan: jersey, canelado na barra, punho, gola e vista
    z=np.where(mat=='cardigan')[0];su,tv,mg,li,ca,bo=at[z].T;x_,y_,z_=P[z].T;ax=np.abs(x_);fr=(y_<.01);corpo=mg<.5;zb=np.where(corpo,tv,0);xm=-tv;barra=sm(1.083,1.078,zb)*corpo;pu=sm(.502,.507,xm)*~corpo;vis=fr&corpo&(ax<.0155)&(z_<RP.VB+.004);gol=corpo&(li<.0098)&(z_>RP.VB-.002)&(ax<.10)
    sulco=np.maximum(np.maximum(barra,pu),(vis|gol)*1.);sl,tl=su.copy(),tv.copy();sl=np.where(gol&~vis,np.where(fr,z_*1.06,np.arctan2(x_,.12)*.14),sl);tl=np.where(gol&~vis,li,tl);e=.0005;h0=trico(sl,tl,sulco);dhs=(trico(sl+e,tl,sulco)-trico(sl-e,tl,sulco))/(2*e);dht=(trico(sl,tl+e,sulco)-trico(sl,tl-e,sulco))/(2*e)
    gv=gol&~vis;a_=np.where(gv,0,dhs);b_=np.where(gv&fr,dhs*1.06,np.where(gv,0,dht));rel[z]+=(gs[z]*a_[:,None]+gt[z]*b_[:,None])*.00080;rel[z]+=(gs[z]*(np.where(gv&~fr,dhs,0))[:,None])*.0008
    lis=lambda t_,a,b:sm(a-.0010,a+.0010,t_)*sm(b+.0010,b-.0010,t_);on=.0005*fbm(su/.006,tv/.05,91);Lb=np.maximum(lis(zb+on,1.0560,1.0735),lis(zb+on,1.0275,1.0440))*corpo*(1-vis*1.);Lp=np.maximum(lis(xm+on,.5445,.5625),lis(xm+on,.5165,.5345))*~corpo;ll=np.maximum(Lb,Lp)
    c=np.repeat([tom(198,142,44)],len(z),0);c=mist(c,tom(172,118,34),.35*sm(-.1,.6,fbm(su/.06,tv/.08,21)));c=c*(1-ll[:,None])+np.asarray(tom(64,34,26))*ll[:,None];fio=.76+.34*np.clip(h0/.62,0,1)*(1-sulco)+sulco*(.34*np.clip(h0/1.15,0,1));c=c*fio[:,None]*(1+.13*ruido(su/.0011,tv/.0019,5)+.07*ruido(su/.0045,tv/.0037,6))[:,None];c*=(1-.38*np.exp(-(ca/.0016)**2)*(z_>1.34))[:,None]
    lv=np.where(fr&corpo&(z_<RP.VB),np.abs(ax-.0158),9);c*=(1-.35*np.exp(-(lv/.0011)**2))[:,None];lg=np.where(corpo&(ax<.11)&(z_>RP.VB-.005),np.abs(li-.0102),9);c*=(1-.30*np.exp(-(lg/.0007)**2))[:,None];cor[z]=c;rug[z]=.92
    # calca: la fria azul marinho, vinco, pregas, costura lateral, bolso
    z=np.where(mat=='calca')[0];su,tv,la,co,_,bo=at[z].T;th=np.where(la>.5,su-1,su)/.076;x_,y_,z_=P[z].T;c=np.repeat([tom(37,40,58)],len(z),0)*(1+.13*ruido(su/.0012,tv/.0030,6)+.10*ruido(su/.0034,tv/.0011,16)+.06*fbm(su/.05,tv/.09,31))[:,None];tf=np.abs(th)-.03;tb=np.pi-np.abs(th)-.03;vf=np.exp(-(tf/.022)**2)*sm(.13,.2,tv);vb=np.exp(-(tb/.022)**2)*sm(1.,.93,tv);c*=(1+.20*(vf+vb))[:,None]
    rel[z]+=gs[z]*((-(vf*tf+0*tb)*2/.022**2/.076*np.sign(th)*.0013)+(vb*tb)*2/.022**2/.076*np.sign(th)*.0013)[:,None];lat=np.exp(-((np.abs(th)-np.pi/2)*.076/.0010)**2);c*=(1-.35*lat)[:,None]
    for p0,am in ((.34,.0016),(.62,.0013)): q_=(np.abs(th)-p0)*.076;fa=sm(.80,.97,tv);g=np.exp(-(q_/.0022)**2)*fa;c*=(1-.42*g)[:,None];rel[z]+=gs[z]*(-g*2*q_/.0022**2*np.sign(th)*am*.8)[:,None]                       # pregas da cintura
    fl=(np.abs(x_)<.016)&(y_<-.03)&(z_>.88);bf=np.exp(-((x_-.0135)/.0008)**2)*(y_<-.03)*(z_>.885);ce=np.exp(-(x_/.0007)**2)*((z_>.855));c*=(1-.35*np.maximum(bf,ce*(1-(y_<-.03)*(z_>.885))))[:,None];bn=np.exp(-((bo-.030)/.0007)**2)*(tv<.5);c*=(1-.25*bn)[:,None];cor[z]=c;rug[z]=.86;e=.0006;rr=lambda a,b:fbm(a/.0035,b/.006,41)*.00012;rel[z]+=gs[z]*((rr(su+e,tv)-rr(su-e,tv))/(2*e))[:,None]+gt[z]*((rr(su,tv+e)-rr(su,tv-e))/(2*e))[:,None]
    # camisa
    z=np.where(mat=='camisa')[0];pa=nomes[z]=='camisa';su=np.where(pa,at[z,0],ex[z,0]);tv=np.where(pa,at[z,1],ex[z,1]);bo=np.where(pa,.05,ex[z,2]);c=np.repeat([tom(226,221,212)],len(z),0)*(1+.05*ruido(su/.0009,tv/.0009,7)+.02*fbm(su/.02,tv/.03,8))[:,None];pes=np.exp(-((bo-.0055)/.00045)**2);c*=(1-.16*pes*(np.sin(su/.0010*np.pi)>-.1))[:,None];vi=pa&(np.abs(P[z,0])<.02);c*=(1-.14*np.exp(-((np.abs(P[z,0])-.0165)/.0006)**2)*vi)[:,None];cor[z]=c;rug[z]=.82;gran(z,P0[z],150,.00022,11)
    # gravata
    z=np.where(mat=='gravata')[0];p=P0[z];sg=(p[:,0]+p[:,2])/.0019;c=np.repeat([tom(27,34,60)],len(z),0)*(1+.11*np.sin(2*np.pi*sg)+.13*ruido(p[:,0]/.0012,p[:,2]/.0012,2))[:,None];cor[z]=c;rug[z]=.80;gran(z,p,90,.00022,14)
    # couro vinho polido, sola, meia
    z=np.where((mat=='couro')|(mat=='sola'))[0];p=P0[z];so=mat[z]=='sola';e_=ex[z];pul=nomes[z]=='pulseira';m=r3(p,28,71);c=np.where(so[:,None],tom(48,30,26),np.where(pul[:,None],tom(88,44,28),tom(74,32,31)));c=c*(1+.10*m)[:,None];c=mist(c,tom(40,12,14),.35*sm(.1,.7,r3(p,14,72))*~so*~pul);c*=np.where(so,1,np.clip(e_[:,0],.3,1))[:,None];c=mist(c,tom(112,56,48),.16*e_[:,1]*~so);cor[z]=c;rug[z]=np.where(so,.62,np.where(pul,.5,.36+.06*m));gran(z,p,420,.00004,22)
    z=np.where(mat=='meia')[0];cor[z]=tom(24,26,38);rug[z]=.95;gran(z,P0[z],500,.0002,3)
    z=np.where((mat=='botao')|(mat=='botao_claro'))[0];e_=ex[z];cl=mat[z]=='botao_claro';r_=np.hypot(e_[:,0],e_[:,1]);fu=np.min([np.hypot(e_[:,0]-a*.0019,e_[:,1]-b_*.0019) for a in (1,-1) for b_ in (1,-1)],0);linha=(np.minimum(np.abs(e_[:,0]-.0019),np.abs(e_[:,0]+.0019))<.00045)&(np.abs(e_[:,1])<.0019);c=np.where(cl[:,None],tom(222,212,190),tom(98,52,34))*(1+.18*r3(P0[z]+quem[z][:,None]*.1,260,81,2)*~cl)[:,None];c=mist(c,tom(26,14,12),sm(.00105,.0006,fu)*np.where(cl,.5,1));c=mist(c,tom(190,140,64),1.*linha*~cl);cor[z]=c;rug[z]=.32
    z=np.where(mat=='broche')[0];es=ex[z,0];c=mist(np.repeat([tom(206,158,76)],len(z),0),tom(236,222,190),.55*sm(.35,.65,es));cor[z]=c;rug[z]=.28
    z=np.where((mat=='relogio')|(mat=='latao')|(mat=='ponteiro'))[0];e_=ex[z];r_=np.hypot(e_[:,0],e_[:,1]);an=np.arctan2(e_[:,0],e_[:,1]);mt_=(e_[:,2]>.5)&(mat[z]=='relogio');c=np.repeat([tom(214,170,92)],len(z),0);tic=(np.abs((an/(2*np.pi)*12+.5)%1-.5)*r_*2*np.pi/12<.00050)&(r_>.0108)&(r_<.0136);mm=np.repeat([tom(240,232,212)],len(z),0);mm=mist(mm,tom(34,26,22),tic*1.);c=np.where(mt_[:,None],mm,c);c=np.where((mat[z]=='ponteiro')[:,None],tom(24,20,20),c);cor[z]=c;rug[z]=np.where(mt_,.22,.24)
    cor*=(.42+.58*ao**.9)[:,None]
    rl=rel-Nh*(rel*Nh).sum(1)[:,None];m=np.linalg.norm(rl,axis=1,keepdims=True);rl*=np.minimum(1,1./np.maximum(m,1e-9));Nf=un(Nh-rl);ntx=tangente(X,U,tr,N,Nf);grava('oliver_1930_roupa',S,yy,xx,np.clip(cor,0,1),ntx,rug)
def tangente(X,U,tr,N,Nf):
    """normal do mundo -> espaco de tangente do three.js (GL, verde para cima)"""
    e1,e2=X[tr[:,1]]-X[tr[:,0]],X[tr[:,2]]-X[tr[:,0]];u=U.copy();u[:,1]*=-1;s1,s2=u[tr[:,1]]-u[tr[:,0]],u[tr[:,2]]-u[tr[:,0]];q1,q0=np.cross(e2,N),np.cross(N,e1);Tg=q1*s1[:,:1]+q0*s2[:,:1];Bt=q1*s1[:,1:]+q0*s2[:,1:];k=1/np.sqrt(np.maximum(np.maximum((Tg**2).sum(1),(Bt**2).sum(1)),1e-30))[:,None];Tg*=k;Bt*=k
    tt,bb,tb=(Tg*Tg).sum(1),(Bt*Bt).sum(1),(Tg*Bt).sum(1);de=tt*bb-tb**2+1e-9;a,b,c=(Nf*Tg).sum(1),(Nf*Bt).sum(1),np.maximum((Nf*N).sum(1),.08);r=un(np.c_[(a*bb-b*tb)/de,(b*tt-a*tb)/de,c]);r[~np.isfinite(r).all(1)]=[0,0,1];return r
def grava(nome,S,yy,xx,cor,ntx,rug,fundo=None):
    C=np.zeros((S,S,3));N_=np.zeros((S,S,3));N_[...,2]=1;R=np.full((S,S),.8);M=np.zeros((S,S),bool);C[yy,xx]=cor;N_[yy,xx]=ntx;R[yy,xx]=rug;M[yy,xx]=1;i=nd.distance_transform_edt(~M,return_indices=True)[1];C,N_,R=C[i[0],i[1]],N_[i[0],i[1]],R[i[0],i[1]];g=lambda a:np.clip(np.round(a*255),0,255).astype('u1')
    Image.fromarray(g(srgb(C))).save(f'{SAI}/{nome}_c.jpg',quality=90,subsampling=0);Image.fromarray(g(N_*.5+.5)).save(f'{SAI}/{nome}_n.jpg',quality=88,subsampling=0);Image.fromarray(g(R)).save(f'{SAI}/{nome}_r.jpg',quality=86)
if __name__=='__main__':
    import time;t0=time.time();A=roupa_enxuta();print({n:sum(len(a['t']) for a in A if a['no']==n) for n in dict.fromkeys(a['no'] for a in A)},round(time.time()-t0,1));assa_roupa(A);np.save(T+'/roupa_leve.npy',np.array(A,dtype=object),allow_pickle=True);print(round(time.time()-t0,1),'s')
