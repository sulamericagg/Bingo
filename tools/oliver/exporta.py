"""Cabeca, maos, esqueleto e formas: grava oliver_1930.glb e oliver_1930_lod.glb com as texturas ao lado."""
import os,sys,json,struct,shutil,numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
import monta as M,mao as MA,ossos_oliver as O
from ossos_oliver import sm,un,normais,tom,srgb,r3
T,RO,SAI=M.T,M.RO,M.SAI;ESC=.00892;DY=-.007;ZQ=1.5625+10.15*ESC                 # unidade do ICT -> metro; queixo na altura da prancha
mundo=lambda V:np.c_[V[:,0],-V[:,2],V[:,1]]*ESC+[0,DY,ZQ]
dirz=lambda D:np.c_[D[:,0],-D[:,2],D[:,1]]*ESC
def ict():
    Q=[];FT=[];UV=[];MT=[];m=None
    for l in open(T+'/ict/generic_neutral_mesh.obj'):
        if l.startswith('vt '): UV.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('usemtl'): m=l.split()[1][2:]
        elif l.startswith('f '):
            c=[x.split('/') for x in l.split()[1:]]
            for j in range(1,len(c)-1): Q.append([int(c[k][0])-1 for k in (0,j,j+1)]);FT.append([int(c[k][1])-1 for k in (0,j,j+1)]);MT.append(m)
    return np.array(Q),np.array(FT),np.array(UV),np.array(MT)
LR=lambda n,v:{n+'_L':v,n+'_R':v}
VIS=dict(REST={},AA={'jawOpen':.62,**LR('mouthLowerDown',.25),**LR('mouthUpperUp',.12)},EE={'jawOpen':.14,**LR('mouthStretch',.45),**LR('mouthSmile',.30),**LR('mouthLowerDown',.35),**LR('mouthUpperUp',.18)},IH={'jawOpen':.22,**LR('mouthStretch',.25),**LR('mouthSmile',.12),**LR('mouthLowerDown',.28),**LR('mouthUpperUp',.12)},
 OH={'jawOpen':.42,'mouthFunnel':.62,'mouthPucker':.25},OU={'jawOpen':.16,'mouthPucker':.85,'mouthFunnel':.35},MBP={'mouthRollLower':.35,'mouthRollUpper':.35,**LR('mouthPress',.45)},FV={'jawOpen':.07,'mouthRollLower':.55,**LR('mouthUpperUp',.28)},L={'jawOpen':.30,**LR('mouthLowerDown',.22),**LR('mouthUpperUp',.12)},
 SZ={'jawOpen':.05,**LR('mouthStretch',.30),**LR('mouthLowerDown',.38),**LR('mouthUpperUp',.22)},CH_J={'jawOpen':.10,'mouthFunnel':.60,**LR('mouthLowerDown',.30),**LR('mouthUpperUp',.25)},TDN={'jawOpen':.18,**LR('mouthLowerDown',.24),**LR('mouthUpperUp',.10)},KG={'jawOpen':.26,**LR('mouthStretch',.12),**LR('mouthLowerDown',.18)},RR={'jawOpen':.17,'mouthFunnel':.45,'mouthPucker':.30})
DIR=dict(jawOpen='jawOpen',eyeBlinkLeft='eyeBlink_L',eyeBlinkRight='eyeBlink_R',browDownLeft='browDown_L',browDownRight='browDown_R',browInnerUp=('browInnerUp_L','browInnerUp_R'),browOuterUpLeft='browOuterUp_L',browOuterUpRight='browOuterUp_R',eyeWideLeft='eyeWide_L',eyeWideRight='eyeWide_R',mouthFrownLeft='mouthFrown_L',mouthFrownRight='mouthFrown_R',mouthSmileLeft='mouthSmile_L',mouthSmileRight='mouthSmile_R',mouthStretchLeft='mouthStretch_L',mouthStretchRight='mouthStretch_R',mouthPucker='mouthPucker',mouthClose='mouthClose',cheekSquintLeft='cheekSquint_L',cheekSquintRight='cheekSquint_R')
def dentro_gola(X):
    """o pescoco passa por dentro do colarinho: nada de pele furando o pano"""
    rx,ry,cy=M.RP.GX;X=X.copy();p=X[:14062];f=np.abs(np.arctan2(p[:,0],p[:,1]-cy))/np.pi;topo=M.RP.GOLA(f);r=np.hypot(p[:,0]/rx,(p[:,1]-cy)/ry);l=.925+.10*np.maximum(0,topo-p[:,2])/.04;k=sm(topo+.040,topo+.000,p[:,2]);p[:,:2]=(p[:,:2]-[0,cy])*(1-k+k*np.minimum(1,l/np.maximum(r,1e-6)))[:,None]+[0,cy];return X
def boca_assenta():
    """dentes de cima descem ate aparecer sob o labio; lingua baixa e recuada, para a boca aberta ter fundo escuro"""
    import scipy.sparse as sp;from scipy.sparse.csgraph import connected_components as cc
    V=np.load(RO+'ajuste2.npz')['V'].copy();F,G,UV,MT=ict();fg=MT=='GumsTongue';gg=G[fg];A=sp.coo_matrix((np.ones(len(gg)*2),(np.r_[gg[:,0],gg[:,1]],np.r_[gg[:,1],gg[:,2]])),(len(UV),)*2);lb=np.unique(cc(A,False)[1][gg[:,0]],return_inverse=True)[1];tip=np.array([1,2,1,1,2,2,2,2,3,2,3])[lb];v=lambda k:np.unique(F[fg][tip==k])
    c=np.r_[v(1),np.arange(17039,19247)];V[c]+=np.array([0,-.42,-.12])*sm(4.5,8.,V[c][:,2])[:,None];l=np.setdiff1d(v(3),v(2));V[l,1]=-4.70+(V[l,1]+4.70)*.62;V[l,2]-=.7*sm(4,8,V[l,2]);b=np.setdiff1d(np.r_[v(2),np.arange(19247,21451)],v(3));V[b,1]-=.18*sm(4.5,8.,V[b,2]);return V,l
def formas():
    d=np.load(T+'/ict/ict.npz');E=d['ex'].astype(float);N=[str(x) for x in d['nomes']];F={}
    for k,v in DIR.items(): F[k]=sum(E[N.index(x)] for x in ((v,) if isinstance(v,str) else v))
    e=np.load(RO+'formas.npz')
    for k in ('sorriso','medo','surpresa','tristeza','raiva'): F[k]=e[k]
    for k,v in VIS.items(): F[k]=sum((E[N.index(x)]*p for x,p in v.items()),np.zeros_like(E[0]))
    for s in 'LR': F['raiva']=F['raiva']+.45*E[N.index('browDown_'+s)]-.45*E[N.index('mouthUpperUp_'+s)];F['medo']=F['medo']+.35*E[N.index('eyeWide_'+s)]-.30*E[N.index('mouthLowerDown_'+s)]
    V,il=boca_assenta();g=sm(7.,9.3,V[il][:,2])                             # ponta da lingua sobe em L, T-D-N e R
    for k,a,b in (('L',1.5,.5),('TDN',1.1,.35),('RR',.8,-.5),('KG',0,0)): D=F[k].copy();D[il]+=np.c_[0*g,g*a,g*b]+(np.c_[0*g,(1-g)*.9,0*g] if k=='KG' else 0);F[k]=D
    # palpebra nunca entra no olho: cada forma, no fim do caminho, fica por fora da bola
    for a,b in ((21451,22221),(23021,23791)):
        B=V[a:b];c=B.mean(0);c=np.linalg.lstsq(np.c_[2*B,np.ones(len(B))],(B**2).sum(1),rcond=None)[0][:3];rb=np.linalg.norm(B-c,axis=1);kb=cKDTree((B-c)/rb[:,None]);p0=np.where(np.linalg.norm(V[:9409]-c,axis=1)<rb.max()*1.6)[0]
        for k in F:
            if k in VIS: continue
            Q=V[p0]+F[k][p0]-c;mv=np.abs(F[k][p0]).max(1)>.02;r=np.linalg.norm(Q,axis=1);_,i=kb.query(Q/r[:,None],k=12);al=rb[i].max(1)+.10;d=np.where(mv&(Q[:,2]>0)&(r>rb.min()*.8),np.maximum(0,al-r),0);D=F[k].copy();D[p0]+=Q/r[:,None]*d[:,None];F[k]=D
    return F
def junta_uv(F,G,UV):
    """vertice unico por (posicao, uv)"""
    k=F.ravel().astype(np.int64)*200000+G.ravel();u,i,inv=np.unique(k,return_index=True,return_inverse=True);return F.ravel()[i],UV[G.ravel()[i]],inv.reshape(-1,3)
def textura_mao(x,t,uv1,jt,w,nomes,S=1024):
    """pele feita por conta: tom da prancha, vermelho nas juntas e pontas, dobras, veias leves e unha limpa"""
    TR=np.full((S,S),-1,np.int64);BA=np.zeros((S,S,3));O._pinta(uv1.reshape(-1,2).astype(float),np.arange(len(t)*3).reshape(-1,3).astype(np.int64),S,TR,BA);yy,xx=np.where(TR>=0);q=TR[yy,xx];b=np.clip(BA[yy,xx],0,1);b/=b.sum(1,keepdims=True);P=(x[t[q]]*b[:,:,None]).sum(1);N=un((normais(x,t)[t[q]]*b[:,:,None]).sum(1));up=N[:,2];n=len(P)
    c=np.repeat([tom(212,160,132)],n,0);ver=np.zeros(n);esc=np.zeros(n);rel=.00005*r3(P,700,31)+.00004*r3(P,1500,32);unha=np.zeros(n);bor=np.zeros(n);pont=np.zeros(n);rug=.52+.05*r3(P,200,4)
    mist=lambda a,b_,k:a*(1-k[:,None])+np.array(b_)*k[:,None]
    c=mist(c,tom(222,164,140),.75*sm(.15,-.5,up));ver+=.30*sm(0,.8,r3(P,55,6))*sm(.2,-.4,up)
    for d in ('polegar','indicador','medio','anelar','minimo'):
        j=[jt[f'{d}_{k}'] for k in (1,2,3)];e=un(j[2]-j[1]);v3=x[w[:,nomes.index(d+'_3')]>.5];L=((v3-j[2])@e).max();cima=np.array([0,-.55,.8]) if d=='polegar' else np.array([0,0,1.]);cima=un(cima-e*(cima@e));la=np.cross(e,cima);r=P-j[2];a_,l,h=r@e,r@la,r@cima;meu=(np.linalg.norm(r-np.outer(np.clip(a_,-.03,L),e),axis=1)<.014)
        for k,jj in enumerate(j):                                          # junta: avermelhada por cima, dobras finas dos dois lados
            s_=(P-jj)@e;di=np.linalg.norm(P-jj,axis=1);g=np.exp(-(di/(.013 if k==0 else .0095))**2);ver+=.55*g*sm(-.1,.5,N@cima)
            if k: perto=np.exp(-(((P-jj)@la)/.008)**2)*(di<.016);on=s_+.0007*r3(P,260,50+k);f=sum(np.exp(-((on-o)/.00042)**2)*p_ for o,p_ in ((-.0022,.7),(0,1.),(.0021,.7)))*perto;rel-=f*.00016;esc+=.20*f
        ver+=.45*sm(.55,1.,a_/L)*meu
        W_=.0062 if d=='polegar' else .0042 if d=='minimo' else .0050;c0=L*.66;hl=L*.27;ee=(np.abs((a_-c0)/hl)**3+np.abs(l/W_)**3)**(1/3);ok=meu&(h>0)&(N@cima>.15);unha=np.maximum(unha,sm(1.03,.96,ee)*ok);bor=np.maximum(bor,np.exp(-((ee-1.04)/.055)**2)*ok);pont=np.maximum(pont,sm(.72,.82,(a_-c0)/hl)*ok*(ee<1));lun=sm(-.55,-.72,(a_-c0)/hl)*(ee<.97)*ok;c=mist(c,tom(232,196,182),.5*lun)
    c=mist(c,tom(206,120,98),np.clip(ver,0,1)*.42);ve=np.exp(-((r3(P*[.45,1,1],60,12))/.07)**2)*sm(.5,.9,up)*(P[:,0]<jt['medio_1'][0]-.008);c=mist(c,tom(176,142,128),.22*ve);rel+=.00022*ve;c*=(1+.05*r3(P,90,3)+.035*r3(P,420,8))[:,None]*(1-np.clip(esc,0,.5))[:,None]
    c=mist(c,tom(226,172,154),unha*.85);c=mist(c,tom(238,224,210),pont*unha*.8);c=mist(c,tom(160,98,80),bor*.45);rug=rug*(1-unha)+.30*unha;rel=rel*(1-unha)+unha*.00022-bor*.00018
    im=np.zeros((S,S));m=np.zeros((S,S),bool);im[yy,xx]=rel;m[yy,xx]=1;i=nd.distance_transform_edt(~m,return_indices=True)[1];im=im[i[0],i[1]];px=np.sqrt(M.O.area(x,t).sum()/m.sum()) if hasattr(M.O,'area') and np.ndim(M.O.area(x,t)) else np.sqrt(np.linalg.norm(np.cross(x[t[:,1]]-x[t[:,0]],x[t[:,2]]-x[t[:,0]]),axis=1).sum()/2/m.sum());gy,gx=np.gradient(nd.gaussian_filter(im,.6));nn=un(np.stack([-gx/px,gy/px,np.ones_like(gx)],-1));M.grava('oliver_1930_mao',S,yy,xx,np.clip(c,0,1),nn[yy,xx],rug)
def maos(n1=1500):
    import xatlas
    (P,t,uv,w),_,nomes,jt=MA.faz(M.J['mao'],np.array([.806,.018,1.426]));j=dict(zip(nomes,range(len(nomes))));at=np.c_[normais(P,t),w];tr=M.reduz(P,t,at,[.3]*3+[.15]*w.shape[1],n1);
    ax=xatlas.Atlas();ax.add_mesh(P.astype('f4'),tr.astype('u4'));c,p=xatlas.ChartOptions(),xatlas.PackOptions();c.max_cost=10.;p.padding=6;p.resolution=0;p.texels_per_unit=5000.;ax.generate(c,p);vm,ft,nu=ax[0];nu=nu*np.array([ax.width,ax.height])/max(ax.width,ax.height);textura_mao(P,tr,nu[ft],jt,w,nomes);N=normais(P,t)[vm];W=w[vm];return P[vm],N,nu,ft.astype(int),W,nomes,jt
# ---------------------------------------------------------------- glb
class Glb:
    def __init__(s): s.B=bytearray();s.J=dict(asset=dict(version='2.0',generator='tools/oliver_1930.py',copyright='ICT-FaceKit (MIT, USC-ICT); MakeHuman (CC0)'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],materials=[],textures=[],images=[],samplers=[dict(magFilter=9729,minFilter=9987,wrapS=10497,wrapT=10497)],accessors=[],bufferViews=[],skins=[])
    def vista(s,a,alvo=None):
        while len(s.B)%4: s.B.append(0)
        v=dict(buffer=0,byteOffset=len(s.B),byteLength=a.nbytes);s.B+=a.tobytes()
        if alvo: v['target']=alvo
        s.J['bufferViews'].append(v);return len(s.J['bufferViews'])-1
    def ac(s,a,tipo,ct_,alvo=None,mm=False,norm=False):
        d=dict(bufferView=s.vista(a,alvo),componentType=ct_,count=len(a) if tipo!='SCALAR' else a.size,type=tipo)
        if mm: d['min'],d['max']=a.min(0).tolist(),a.max(0).tolist()
        if norm: d['normalized']=True
        s.J['accessors'].append(d);return len(s.J['accessors'])-1
    def espar(s,D,lim=2e-5):
        """deslocamento esparso: so os vertices que mexem"""
        i=np.where(np.abs(D).max(1)>lim)[0];d=dict(componentType=5126,count=len(D),type='VEC3',min=[0,0,0],max=[0,0,0])
        if len(i): v=D[i].astype('<f4');d['min'],d['max']=np.minimum(v.min(0),0).tolist(),np.maximum(v.max(0),0).tolist();d['sparse']=dict(count=len(i),indices=dict(bufferView=s.vista(i.astype('<u2')),componentType=5123),values=dict(bufferView=s.vista(v)))
        else: d['sparse']=dict(count=1,indices=dict(bufferView=s.vista(np.zeros(1,'<u2')),componentType=5123),values=dict(bufferView=s.vista(np.zeros((1,3),'<f4'))))
        s.J['accessors'].append(d);return len(s.J['accessors'])-1
    def tex(s,f): s.J['images'].append(dict(uri=f));s.J['textures'].append(dict(source=len(s.J['images'])-1,sampler=0));return len(s.J['textures'])-1
    def mat(s,nome,c,n=None,r=None,rug=1.,**x):
        m=dict(name='oliver_'+nome,pbrMetallicRoughness=dict(baseColorTexture=dict(index=s.tex(c)),metallicFactor=0,roughnessFactor=rug),**x)
        if r: m['pbrMetallicRoughness']['metallicRoughnessTexture']=dict(index=s.tex(r))
        if n: m['normalTexture']=dict(index=s.tex(n))
        s.J['materials'].append(m);return len(s.J['materials'])-1
    def prim(s,x,n,uv,t,iw,mat,alvos=None,an=None):
        yu=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1).astype('<f4');i,w=iw;w8=np.round(w*255).astype(int);w8[:,0]+=255-w8.sum(1);p=dict(attributes=dict(POSITION=s.ac(yu(x),'VEC3',5126,34962,True),NORMAL=s.ac(yu(un(n)),'VEC3',5126,34962),TEXCOORD_0=s.ac(uv.astype('<f4'),'VEC2',5126,34962),JOINTS_0=s.ac(i.astype('u1'),'VEC4',5121,34962),WEIGHTS_0=s.ac(w8.astype('u1'),'VEC4',5121,34962,norm=True)),indices=s.ac(t.astype('<u2' if len(x)<65536 else '<u4').ravel(),'SCALAR',5123 if len(x)<65536 else 5125,34963),material=mat)
        if alvos is not None: p['targets']=[dict(POSITION=s.espar(yu(a)),**({'NORMAL':s.espar(yu(b),.03)} if an is not None else {})) for a,b in zip(alvos,an or alvos)]
        return p
    def no(s,nome,prims,nomes=None):
        m=dict(name=nome,primitives=prims)
        if nomes: m['weights']=[0]*len(nomes);m['extras']=dict(targetNames=nomes)
        s.J['meshes'].append(m);s.J['nodes'].append(dict(name=nome,mesh=len(s.J['meshes'])-1,skin=0));return len(s.J['nodes'])-1
    def ossos(s,P,R):
        from scipy.spatial.transform import Rotation as Ro
        C=np.array([[1,0,0],[0,0,1],[0,-1,0.]]);P=P@C.T;R=[C@r@C.T for r in R];b=len(s.J['nodes']);IB=[]
        for i,(n,p) in enumerate(zip(M.NO,M.PAI)):
            if p<0: t,r=P[i],R[i]
            else: t=R[p].T@(P[i]-P[p]);r=R[p].T@R[i]
            s.J['nodes'].append(dict(name=n,translation=[round(float(a),6) for a in t],rotation=[float(a) for a in Ro.from_matrix(r).as_quat()]));m=np.eye(4);m[:3,:3]=R[i].T;m[:3,3]=-R[i].T@P[i];IB.append(m.T.ravel())
            if p>=0: s.J['nodes'][b+p].setdefault('children',[]).append(b+i)
        s.J['skins'].append(dict(joints=list(range(b,b+len(M.NO))),skeleton=b,inverseBindMatrices=s.ac(np.array(IB,'<f4'),'MAT4',5126)));return b
    def grava(s,f):
        while len(s.B)%4: s.B.append(0)
        s.J['buffers']=[dict(byteLength=len(s.B))];j=json.dumps(s.J,separators=(',',':')).encode();j+=b' '*(-len(j)%4);open(f,'wb').write(struct.pack('<4sII',b'glTF',2,20+len(j)+8+len(s.B))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(s.B),b'BIN\0')+bytes(s.B));return os.path.getsize(f)
def faz(lod=False):
    q=(lambda a,b:b if lod else a);V=boca_assenta()[0];F,G,UV,MT=ict();FO=formas()
    g=Glb();nm=list(FO);X=dentro_gola(mundo(V))
    tx=lambda n:'oliver_1930_'+n
    m_ro=g.mat('rosto',tx('rosto_c.jpg'),tx('rosto_n.jpg'),tx('rosto_r.jpg'));m_nu=g.mat('nuca',tx('nuca_c.jpg'),rug=.6);m_ol=g.mat('olho',tx('olho_c.jpg'),rug=.12);m_bo=g.mat('boca',tx('boca_c.jpg'),rug=.28);m_ca=g.mat('cabelo',tx('cabelo.png'),rug=.62,alphaMode='MASK',alphaCutoff=.38,doubleSided=True);m_cf=g.mat('fios',tx('cabelo.png'),rug=.95,alphaMode='BLEND',doubleSided=True);m_ci=g.mat('cilio',tx('cilio.png'),rug=.7,alphaMode='BLEND',doubleSided=True);m_ru=g.mat('roupa',tx('roupa_c.jpg'),tx('roupa_n.jpg'),tx('roupa_r.jpg'),doubleSided=True);m_ma=g.mat('mao',tx('mao_c.jpg'),tx('mao_n.jpg'),tx('mao_r.jpg'))
    (hP,hN,hU,hT,hW,hn,jt)=MAOS
    if lod: t=M.reduz(hP,hT,np.c_[hN,hW,hU*2],[.3]*3+[.15]*hW.shape[1]+[.5]*2,430);u,inv=np.unique(t,return_inverse=True);hP,hN,hU,hW,hT=hP[u],hN[u],hU[u],hW[u],inv.reshape(-1,3)
    Jm={k:v for k,v in jt.items() if k not in('mao','antebraco')};Jm['globo']=X[21451:22221].mean(0)*[1,1,1];PJ=M.juntas(Jm);base=g.ossos(PJ,M.rotos());nos=[base];tot={}
    def parte(f,du,n,alvos=True,peso='cabeca',wa=.35,nrm=False,osso='cabeca'):
        fi,uv,t=junta_uv(F[f],G[f],UV);uv=np.c_[uv[:,0]-du,1-uv[:,1]];x=X[fi];N=normais(X,F[f])[fi];at=np.c_[N,dirz(FO['jawOpen'])[fi]*60,dirz(FO['eyeBlinkLeft']+FO['eyeBlinkRight'])[fi]*90,uv*2];t=M.reduz(x,t,at,[wa]*3+[.5]*6+[.5]*2,n);u,inv=np.unique(t,return_inverse=True);fi,uv,t=fi[u],uv[u],inv.reshape(-1,3);Nn=N[u];x=X[fi]
        W=M.topo4(M.peso('cabeca',x) if peso=='cabeca' else M.peso('osso',x,osso));return dict(x=x,n=Nn,uv=uv,t=t,w=W,a=[dirz(FO[k])[fi] for k in nm] if alvos else None,an=[normais(X+dirz(FO[k]),F[f])[fi]-Nn for k in nm] if nrm else None)
    def soma(n,ps): tot[n]=sum(len(p['t']) for p in ps)
    emi=lambda p,m:g.prim(p['x'],p['n'],p['uv'],p['t'],p['w'],m,p['a'],p['an'])
    # o que fica debaixo da camisa nao precisa existir
    fora=X[F].mean(1)[:,2]>1.478
    fr=MT=='Face';nu=(MT=='BackHead')&(F.max(1)<11248);so=(MT=='BackHead')&(F.min(1)>=11248)&(F.max(1)<13294)
    a=parte(fr&fora,0,q(8600,2450),nrm=True);b=parte((nu&fora)|so,1,q(1500,380),wa=.3);c=None;ps=[emi(a,m_ro),emi(b,m_nu)];lis=[a,b]
    c=parte(MT=='EyeLashes',6,q(1000,240),wa=.05);ps.append(emi(c,m_ci));lis.append(c);soma('rosto',lis);nos.append(g.no('rosto',ps,nm))
    for s,l in (('e','Left'),('d','Right')): a=parte(MT=='Sclera'+l,0,q(620,200),False,'osso',osso='globo_'+s);soma('olho_'+s,[a]);nos.append(g.no('olho_'+s,[emi(a,m_ol)]))
    f=MT=='Teeth';up=F.max(1)<19247
    def boca(f,du,n,lado,alv): p=parte(f,du,n,alv,'osso',.15);p['uv']=np.c_[p['uv'][:,0]*.5+.5*lado,p['uv'][:,1]];return p
    fg=MT=='GumsTongue'
    import scipy.sparse as sp;from scipy.sparse.csgraph import connected_components as cc
    gg=G[fg];A=sp.coo_matrix((np.ones(len(gg)*2),(np.r_[gg[:,0],gg[:,1]],np.r_[gg[:,1],gg[:,2]])),(len(UV),)*2);lb=np.unique(cc(A,False)[1][gg[:,0]],return_inverse=True)[1];tip=np.zeros(len(F),int);tip[fg]=np.array([1,2,1,1,2,2,2,2,3,2,3])[lb]   # ilhas de uv: 1 gengiva de cima, 2 de baixo e garganta, 3 lingua
    a=boca(f&up,3,q(760,160),0,False);b=boca(fg&(tip==1),2,q(300,60),1,False);soma('dentes_cima',[a,b]);nos.append(g.no('dentes_cima',[emi(a,m_bo),emi(b,m_bo)]))
    a=boca(f&~up,3,q(760,160),0,True);b=boca(fg&(tip==2),2,q(300,60),1,True);soma('dentes_baixo',[a,b]);nos.append(g.no('dentes_baixo',[emi(a,m_bo),emi(b,m_bo)],nm))
    a=boca(fg&(tip==3),2,q(360,120),1,True);soma('lingua',[a]);nos.append(g.no('lingua',[emi(a,m_bo)],nm))
    d=dict(np.load(RO+'cabelo.npz'));y_=d['V'][:,1];d['V'][:,1]=np.where(y_>6,6+(y_-6)*.90,y_)        # topo um dedo mais baixo: altura da prancha 55
    hx,hn_,hu,ht=mundo(d['V']),np.c_[d['N'][:,0],-d['N'][:,2],d['N'][:,1]],d['U'],d['F']
    if lod:
        C_=d['C'];ini=np.searchsorted(C_,np.arange(C_.max()+2));ht=[]       # menos mechas, com menos passos e um pouco mais largas
        for c in np.where(d['LOD'])[0]:
            a,b=ini[c],ini[c+1];ns=(b-a)//2;r=np.unique(np.linspace(0,ns-1,4).round().astype(int));m=(hx[a:b:2]+hx[a+1:b:2])/2
            for e in (0,1): hx[a+e:b:2]=m+(hx[a+e:b:2]-m)*1.25
            for p,q_ in zip(r[:-1],r[1:]): p,q_=a+2*p,a+2*q_;ht+=[[p,q_+1,p+1],[p,q_,q_+1]]
        ht=np.array(ht);u,inv=np.unique(ht,return_inverse=True);hx,hn_,hu=hx[u],hn_[u],hu[u];ht=inv.reshape(-1,3)
    tot['cabelo']=len(ht);fi=d['FI'][d['C'] if not lod else C_[u]];W=M.topo4(M.peso('osso',hx,'cabeca'));ps=[]
    for m,k in ((m_ca,~fi[ht[:,0]]),(m_cf,fi[ht[:,0]])): i,inv=np.unique(ht[k],return_inverse=True);ps.append(g.prim(hx[i],hn_[i],hu[i],inv.reshape(-1,3),(W[0][i],W[1][i]),m))
    nos.append(g.no('cabelo',ps))
    R=np.load(T+'/roupa_leve.npy',allow_pickle=True)
    for no in ('cardigan','camisa','gravata','calca','sapatos','relogio','broche'):
        xs=[];ns=[];us=[];ts=[];Ws=[];o=0
        for p in R:
            if p['no']!=no: continue
            t=p['t']
            if lod:
                if p['nome'][:5] in('ponte','coroa') or p['nome'][:4]=='palm': continue
                al={'cardigan':1500,'calca':1000,'camisa':150}.get(p['nome'],max(10,int(len(t)*(.55 if p['nome'][:3]=='aba' or p['nome'][:5]=='botao' else .24))));t=M.reduz(p['x'],t[:p['nb']] if p['nome'] in('calca',) else t,np.c_[p['n'],p['uv']*2],[.3]*3+[.6]*2,al)
            u,inv=np.unique(t,return_inverse=True);x=p['x'][u];W=M.topo4(M.peso(p['peso'][0],x,p['peso'][1]));xs.append(x);ns.append(p['n'][u]);us.append(p['uv'][u]);ts.append(inv.reshape(-1,3)+o);Ws.append(W);o+=len(u)
        t=np.concatenate(ts);tot[no]=len(t);nos.append(g.no(no,[g.prim(np.concatenate(xs),np.concatenate(ns),np.concatenate(us),t,(np.concatenate([w[0] for w in Ws]),np.concatenate([w[1] for w in Ws])),m_ru)]))
    xs=[];ns=[];ts=[];Ws=[]
    for k,(s,w) in enumerate((('e',1),('d',-1))): W=M.topo4({f'{n}_{s}':hW[:,i] for i,n in enumerate(hn)});xs.append(hP*[w,1,1]);ns.append(hN*[w,1,1]);ts.append((hT if w>0 else hT[:,::-1])+k*len(hP));Ws.append(W)
    t=np.concatenate(ts);tot['maos']=len(t);nos.append(g.no('maos',[g.prim(np.concatenate(xs),np.concatenate(ns),np.tile(hU,(2,1)),t,(np.concatenate([w[0] for w in Ws]),np.concatenate([w[1] for w in Ws])),m_ma)]))
    g.J['nodes'].append(dict(name='oliver_1930',children=nos));g.J['scenes'][0]['nodes']=[len(g.J['nodes'])-1];f=SAI+('/oliver_1930_lod.glb' if lod else '/oliver_1930.glb');k=g.grava(f);print(os.path.basename(f),sum(tot.values()),'triangulos',k//1024,'KB',tot)
def pele():
    """rosto e nuca: raiz do cabelo pintada no couro e sombra nas cavidades (narina, ouvido, boca)"""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector as RI
    V=np.load(RO+'ajuste2.npz')['V'];F,G,UV,MT=ict();f=(MT=='Face')|(MT=='BackHead');N=normais(V,F[f]);ri=RI(trimesh.Trimesh(V*.01,F[f],process=False));n=14062;oc=np.zeros(n);tg=un(np.cross(N[:n],[.3,.8,.52]));bt=np.cross(N[:n],tg)
    for k in range(64): u=np.sqrt((k+.5)/64);a=k*2.39996;d=N[:n]*np.sqrt(1-u*u)+(tg*np.cos(a)+bt*np.sin(a))*u;oc+=ri.intersects_any(V[:n]*.01+N[:n]*3e-4,d)
    ao=1-oc/64;ol=np.minimum(*[np.linalg.norm(V[:n]-V[a:a+770].mean(0),axis=1) for a in (21451,23021)]);ao=np.maximum(ao,sm(3.0,2.2,ol))
    d=np.load(RO+'cabelo.npz');H=d['V'].reshape(-1,3)[d['F']];H=np.concatenate([H.mean(1),H[:,0],(H[:,0]+H[:,1])/2,(H[:,1]+H[:,2])/2]);kc=cKDTree(H)
    for nome,du,m in (('rosto_c',0,MT=='Face'),('nuca_c',1,(MT=='BackHead')&(F.max(1)<14062))):
        I=np.asarray(Image.open(f'{RO}o/{nome}.png').convert('RGB'),float);S=I.shape[0];u=np.c_[UV[:,0]-du,1-UV[:,1]];TR=np.full((S,S),-1,np.int64);BA=np.zeros((S,S,3));O._pinta(u.astype(float),G[m].astype(np.int64),S,TR,BA);y,x=np.where(TR>=0);b=np.clip(BA[y,x],0,1);b/=b.sum(1,keepdims=True);q=F[m][TR[y,x]];P=(V[q]*b[:,:,None]).sum(1);A=(ao[q]*b).sum(1)
        c=I[y,x]*(.16+.84*sm(.02,.34,A))[:,None]**[.8,1.,1.];dd,_=kc.query(P,workers=4);fio=r3(P*[1.,.22,.5]*.01,700,9);k=sm(1.05,.25,dd+.30*fio)*.86*(P[:,2]<11.5)
        if nome=='rosto_c': bm=nd.gaussian_filter(nd.zoom(np.load(RO+'o/cabelo_uv.npy').astype(float),S/2048,order=1) if S!=2048 else np.load(RO+'o/cabelo_uv.npy').astype(float),12);k=k*sm(.25,.85,bm[y,x]+.50*fio)
        c=c*(1-k[:,None])+np.array([72,49,35])*(1+.22*fio)[:,None]*k[:,None];I=I.copy();I[y,x]=c;mm=np.zeros((S,S),bool);mm[y,x]=1;i=nd.distance_transform_edt(~mm,return_indices=True)[1];Image.fromarray(np.clip(I[i[0],i[1]],0,255).astype('u1')).save(f'{SAI}/oliver_1930_{nome}.jpg',quality=92,subsampling=0)
def texturas():
    o=RO+'o/';j=lambda a,b,q=90:Image.open(o+a).convert('RGB').save(f'{SAI}/oliver_1930_{b}.jpg',quality=q,subsampling=0);pele();j('rosto_n.png','rosto_n',88);Image.open(o+'rosto_r.png').convert('L').save(SAI+'/oliver_1930_rosto_r.jpg',quality=86);Image.open(o+'olho_c.png').resize((512,512),Image.LANCZOS).save(SAI+'/oliver_1930_olho_c.jpg',quality=93,subsampling=0);shutil.copy(o+'cabelo.png',SAI+'/oliver_1930_cabelo.png');Image.open(o+'cilio.png').resize((512,512),Image.LANCZOS).save(SAI+'/oliver_1930_cilio.png')
    # boca: metade dentes, metade gengiva e lingua, cor pela distancia ate a gengiva
    V=np.load(RO+'ajuste2.npz')['V'];F,G,UV,MT=ict();S=512;C=np.zeros((S,2*S,3));M_=np.zeros((S,2*S),bool);gk=cKDTree(V[14062:17039]);rg=np.random.default_rng(4)
    for m,du,lado in (('Teeth',3,0),('GumsTongue',2,1)):
        f=MT==m;u=np.c_[UV[:,0]-du,1-UV[:,1]];TR=np.full((S,S),-1,np.int64);BA=np.zeros((S,S,3));O._pinta(u.astype(float),G[f].astype(np.int64),S,TR,BA);y,x=np.where(TR>=0);b=np.clip(BA[y,x],0,1);P=(V[F[f][TR[y,x]]]*b[:,:,None]).sum(1)
        if lado==0: d,_=gk.query(P);k=np.clip(d/.55,0,1)[:,None];tr=np.clip((-P[:,2]+10.1)/2.2,0,1)[:,None];c=np.array([216,208,193])*(.78+.22*k)*np.array([1,.97+.03*1,.94])*(1-.72*tr)
        else: n=r3(P*.01,120,5)[:,None];c=np.array([136,62,58])*(1+.10*n)*(1-.55*np.clip((-P[:,2]+9.)/5,0,1))[:,None]
        C[y,x+lado*S]=c;M_[y,x+lado*S]=1
    i=nd.distance_transform_edt(~M_,return_indices=True)[1];Image.fromarray(np.clip(C[i[0],i[1]],0,255).astype('u1')).save(SAI+'/oliver_1930_boca_c.jpg',quality=90)
if __name__=='__main__': texturas();MAOS=maos();faz();faz(True)
