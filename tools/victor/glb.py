"""Pesos e escrita do glb (malha com pele, esqueleto, animacoes). As texturas ficam ao lado, em jpg, e a malha de longe usa as mesmas."""
from comum import *
import json,struct,pickle
from assa import solda,uv_de,chave
from scipy.spatial import cKDTree
B=len(NO);ix=NO.index
def so(*n):
    w=np.zeros(B)
    for a,x in zip(n[::2],n[1::2]): w[ix(a)]+=x
    return w
def corpo_pesos(P,tipo,lado):
    """pesos do corpo na vizinhanca, sem osso que nao e da peca"""
    z=np.load(SAI+'corpo.npz');V,M=z['V'],z['M'].copy();ok=np.zeros(B,bool);s='_e' if lado>0 else '_d'
    for n in {'tronco':['quadril','coluna1','coluna2','peito','clavicula_e','clavicula_d','braco_e','braco_d'],'faixa':['quadril','coluna1','coluna2','peito','clavicula_e','clavicula_d'],'manga':['peito','clavicula'+s,'braco'+s,'antebraco'+s],'calca':['quadril','coluna1','coxa_e','coxa_d','canela_e','canela_d']}[tipo]: ok[ix(n)]=True
    if tipo=='manga': M[:,ix('antebraco'+s)]+=M[:,ix('mao'+s)];M[:,ix('peito')]+=M[:,ix('coluna2')]
    elif tipo=='calca':
        for a in 'ed': M[:,ix('canela_'+a)]+=M[:,ix('pe_'+a)]+M[:,ix('dedos_'+a)]
        M[:,ix('coluna1')]+=M[:,ix('coluna2')]
    else: M[:,ix('peito')]+=M[:,ix('pescoco')]
    M[:,~ok]=0;k=M.sum(1)>.55;V,M=V[k],M[k]/M[k].sum(1,keepdims=True);d,i=cKDTree(V).query(P.reshape(-1,3),14);w=1/(d+.012)**2;W=(M[i]*w[...,None]).sum(1);return (W/W.sum(1,keepdims=True)).reshape(*P.shape[:-1],B)
CINT=so('quadril',.55,'coluna1',.45)
def cintura(P,W):
    h=P[...,1];k=suave(1.02,1.095,h)*(1-suave(1.16,1.25,h));return W*(1-k[...,None])+CINT*k[...,None]
def pesos(PC,q):
    R=[];st={'leve':'k','longe':'k2'}[q]
    for p in PC:
        k=p[st];G=p['G'][::k[0],::k[1]];nm=p['nome'];pe=p['peso'];W=None
        if nm[:3] in('fre','cos'):   # cava: o braco leva pouco da lateral, para a axila nao abrir em asa
            W=corpo_pesos(G,'tronco',0);a,b=ix('braco_e'),ix('braco_d');s_=W[...,a]+W[...,b];x=np.abs(G[...,0]);n=cava_(G[...,1])*suave(.075,.155,x);W[...,[a,b]]=0;r=W.sum(-1);W*=((1-n)/np.maximum(r,1e-6))[...,None];e=G[...,0].mean()>0;W[...,a if e else b]=n;W=cintura(G,W)
        elif nm.startswith('manga'):
            lado=np.sign(G[-1,0,0]);W=corpo_pesos(G,'manga',lado);t=np.linspace(0,1,G.shape[0])[:,None,None];s='_e' if lado>0 else '_d'
            # cotovelo: dobra repartida ao longo do braco, igual em toda a volta
            c,_=__import__('moldes').manga_eixo(t[:,0,0]);e=suave(-.060,.060,1.1919-c[:,1])[:,None,None];a=W[...,[ix('antebraco'+s)]]+W[...,[ix('braco'+s)]];f=suave(.20,.34,t);br=ix('braco'+s);an=ix('antebraco'+s);x=W.copy();x[...,br]=(a*(1-e))[...,0];x[...,an]=(a*e)[...,0];W=x;f=suave(.16,.34,t);y=np.zeros_like(W);y[...,br]=(1-e)[...,0];y[...,an]=e[...,0];n=cava_(G[0,:,1])[None,:];n=n+(1-n)*suave(-.01,.20,t[...,0]);x=W.copy();x[...,[br,an]]=0;x/=np.maximum(x.sum(-1,keepdims=True),1e-6);W=x*(1-n[...,None])+y*n[...,None]
        elif nm=='vista': W=cintura(G,corpo_pesos(G[:,[G.shape[1]//2]],'faixa',0).repeat(G.shape[1],1))
        elif nm.startswith('c_'): W=corpo_pesos(G,'calca',0);W=joelho(G,W);W=cintura(G,W)
        elif pe=='fita': W=corpo_pesos(G[:,[G.shape[1]//2]],'faixa',0);W=cintura(G[:,[G.shape[1]//2]],W);from scipy.ndimage import gaussian_filter1d as g1;W=g1(W,2.5/p[st][0]*2,axis=0,mode='nearest').repeat(G.shape[1],1)
        elif pe=='gola': r=np.linspace(0,1,G.shape[0])*8;x=np.interp(r,[0,1,2,3,4,5,6,7,8],[0,.18,.40,.40,.38,.12,0,0,.12]);tr=so('peito',1.);W=np.zeros((*G.shape[:2],B))+tr*(1-x[:,None,None])+so('pescoco',1.)*x[:,None,None]
        elif pe=='gravata':
            h=G[...,1].mean(1);a=suave(1.495,1.455,-h*-1) if 0 else 1-suave(1.445,1.495,h);b=1-suave(1.24,1.36,h);W=np.zeros((*G.shape[:2],B));W[...,ix('peito')]=(1-a)[:,None];W[...,ix('gravata1')]=(a*(1-b))[:,None];W[...,ix('gravata2')]=(a*b)[:,None]
        elif pe=='pe':
            s='_e' if p['pe']>0 else '_d';f=un((junta('dedos'+s)-junta('pe'+s))*[1,0,1]);d=(G-junta('pe'+s))@f;x=suave(.085,.160,d);W=np.zeros((*G.shape[:2],B));W[...,ix('pe'+s)]=1-x;W[...,ix('dedos'+s)]=x
        elif pe=='meia': s='_e' if p['pe']>0 else '_d';x=suave(.095,.17,G[...,1]);W=np.zeros((*G.shape[:2],B));W[...,ix('pe'+s)]=1-x;W[...,ix('canela'+s)]=x
        elif pe=='copia': W=cintura(G,joelho(G,corpo_pesos(G,'calca',0)))
        elif pe[0]=='osso': W=np.zeros((*G.shape[:2],B))+so(pe[1],1.)
        elif pe[0]=='osso2': W=np.zeros((*G.shape[:2],B))+CINT
        elif pe[0]=='ponto': w=cintura(pe[1][None],corpo_pesos(pe[1][None],'faixa',0))[0];W=np.zeros((*G.shape[:2],B))+w
        R.append((p,G,W))
    return R
def cava_(h): return .38*suave(1.275,1.395,h)+.20*suave(1.40,1.525,h)
def joelho(G,W):
    """coxa e canela: reparte o joelho por altura e separa os lados no gancho"""
    h=G[...,1];x=G[...,0]
    for s,a in ((1,'_e'),(-1,'_d')):
        c,k=ix('coxa'+a),ix('canela'+a);t=W[...,c]+W[...,k];e=1-suave(.505-.075,.505+.075,h);W[...,c]=t*(1-e);W[...,k]=t*e
    lado=suave(-.035,.035,x);f=1-suave(.80,.90,h);ce,cd=ix('coxa_e'),ix('coxa_d')
    t=W[...,ce]+W[...,cd];W[...,ce]=W[...,ce]*(1-f)+t*lado*f;W[...,cd]=W[...,cd]*(1-f)+t*(1-lado)*f
    # quadril sobe suave: a frente da coxa nao afunda quando dobra
    k=suave(.80,1.0,h)
    for a in (ce,cd): W[...,ix('quadril')]+=W[...,a]*k*.55;W[...,a]*=1-.55*k
    return W
SEPARA=dict(camisa=dict(manga_e=lambda c,d,T:(c[:,0]>0)&(d['M'][T].min(1)>0),ombro_e=lambda c,d,T:(c[:,0]>.098)&(c[:,1]>1.395)),calca=dict(perna_e=lambda c,d,T:(c[:,0]>0)&(c[:,1]<.80)))
def malha(PC,uvs,q):
    """por no: posicao, normal, uv, pesos, triangulos, ja soldados"""
    R=pesos(PC,q);S={}
    for no in ('camisa','calca','suspensorio','gravata','sapatos','cinto','broche'):
        I=[r for r in R if r[0]['no']==no and not(q=='longe' and r[0].get('lod',True) is False)];V,F,inv,N=solda([r[0] for r in I],q);W=np.concatenate([r[2].reshape(-1,B) for r in I]);U=[]
        MA=np.concatenate([np.full(G.shape[0]*G.shape[1],1 if p['nome'] in('manga_e','punho_e','botao_punho_e') else 0) for p,G,_ in I])
        for (p,G,_) in I:
            k=p[{'leve':'k','longe':'k2'}[q]];b=uvs[chave(p)];r_,c_=np.meshgrid(np.arange(0,p['G'].shape[0],k[0]),np.arange(0,p['G'].shape[1],k[1]),indexing='ij');U.append(uv_de(p,b,r_,c_,p.get('vira',False)).reshape(-1,2))
        U=np.concatenate(U);N=np.concatenate([n.reshape(-1,3) for n in N]);
        # pesos iguais em vertices que se tocam
        m=inv.max()+1;ct=np.bincount(inv,minlength=m)[:,None];Wm=np.stack([np.bincount(inv,W[:,k],m) for k in range(B)],1)/ct
        if no in('camisa','calca'):
            E=np.concatenate([inv[F[:,[k,(k+1)%4]]] for k in range(4)]);E=np.unique(np.sort(E,1),axis=0);E=E[E[:,0]!=E[:,1]];g=np.maximum(np.bincount(E.ravel(),minlength=m),1)[:,None]
            fixo=np.zeros(m,bool);n=0
            for (p,G,_) in I:
                k_=G.shape[0]*G.shape[1]
                if p['peso'][0] in('osso','osso2','ponto') if isinstance(p['peso'],tuple) else p['peso']=='gola': fixo[inv[n:n+k_]]=True
                n+=k_
            for _ in range(5 if q=='leve' else 2):
                Sm=np.stack([np.bincount(E[:,0],Wm[E[:,1],k],m)+np.bincount(E[:,1],Wm[E[:,0],k],m) for k in range(B)],1)/g;Wm=np.where(fixo[:,None],Wm,.5*Wm+.5*Sm)
        W=Wm[inv];T=np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]]);a=np.linalg.norm(np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]),axis=1);T=T[a>1e-11]
        # junta repetidos (mesma posicao e mesma uv)
        ky=np.round(np.concatenate([V/2e-5,U*16384],1)).astype(np.int64);_,pr,iv=np.unique(np.concatenate([ky,MA[:,None]],1),axis=0,return_index=True,return_inverse=True);T=iv.ravel()[T];V,U,W,N,MA=V[pr],U[pr],W[pr],N[pr],MA[pr]
        o=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,o,1);w[w<.004]=0;w/=w.sum(1,keepdims=True);o=np.where(w>0,o,0);w8=np.rint(w*255).astype(int);w8[:,0]+=255-w8.sum(1)
        S[no]=dict(V=V,N=N,U=U,J=o,W=w8,T=T,M=MA)
        for peca in SEPARA.get(no,()):   # lado esquerdo dele em nos proprios, com a mesma normal na emenda
            f,d=SEPARA[no][peca],S[no];c=d['V'][d['T']].mean(1);m=f(c,d,d['T'])
            for nome,qt in ((peca,m),(no,~m)):
                u,iv=np.unique(d['T'][qt],return_inverse=True);S[nome]={k:d[k][u] for k in'VNUJWM'}|dict(T=iv.reshape(-1,3))
    return S
class Glb:
    def __init__(s): s.b=b'';s.j=dict(asset=dict(version='2.0',generator='tools/victor_corpo.py'),bufferViews=[],accessors=[],scene=0)
    def acc(s,A,ct,tp,alvo=None,mm=False):
        A=np.ascontiguousarray(A);d=A.tobytes();s.b+=b'\0'*(-len(s.b)%4);v=dict(buffer=0,byteOffset=len(s.b),byteLength=len(d));v|=dict(target=alvo) if alvo else {};s.b+=d;s.j['bufferViews'].append(v);a=dict(bufferView=len(s.j['bufferViews'])-1,componentType=ct,count=len(A),type=tp)
        if mm: a|=dict(min=np.atleast_1d(A.min(0)).tolist(),max=np.atleast_1d(A.max(0)).tolist())
        s.j['accessors'].append(a);return len(s.j['accessors'])-1
    def grava(s,arq):
        s.b+=b'\0'*(-len(s.b)%4);s.j['buffers']=[dict(byteLength=len(s.b))];j=json.dumps(s.j,separators=(',',':'),ensure_ascii=False).encode();j+=b' '*(-len(j)%4);open(arq,'wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(s.b))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(s.b),0x004E4942)+s.b)
def quat(R):
    """matrizes [n,3,3] -> quaternios xyzw"""
    from scipy.spatial.transform import Rotation;return Rotation.from_matrix(R).as_quat()
def escreve(arq,S,anim=None):
    GT=pose_t();g=Glb();j=g.j;j['nodes']=[];loc=[POS[i]-(POS[p] if p>=0 else 0) for i,p in enumerate(PAI)]
    for i,n in enumerate(NO):
        d=dict(name=n,translation=[round(float(x),6) for x in loc[i]],rotation=[round(float(x),6) for x in quat((GT[i] if PAI[i]<0 else GT[PAI[i]].T@GT[i])[None])[0]]);c=[k for k,p in enumerate(PAI) if p==i];d|=dict(children=c) if c else {};j['nodes'].append(d)
    M=np.tile(np.eye(4,dtype='f'),(B,1,1));M[:,3,:3]=-POS
    j['skins']=[dict(name='victor',joints=list(range(B)),skeleton=0,inverseBindMatrices=g.acc(M.reshape(B,16).astype('<f4'),5126,'MAT4'))]
    im=['camisa_molhada_cor','camisa_normal','camisa_molhada_rugosidade','pecas_cor','pecas_normal','pecas_rugosidade'];j['images']=[dict(uri=f'victor_corpo_{n}.jpg') for n in im];j['samplers']=[dict(magFilter=9729,minFilter=9987,wrapS=10497,wrapT=10497)];j['textures']=[dict(source=i,sampler=0) for i in range(6)]
    mt=lambda n,a:dict(name=n,pbrMetallicRoughness=dict(baseColorTexture=dict(index=a),metallicRoughnessTexture=dict(index=a+2),metallicFactor=1,roughnessFactor=1),normalTexture=dict(index=a+1),occlusionTexture=dict(index=a+2));j['materials']=[mt('victor_camisa',0)|dict(doubleSided=True),mt('victor_pecas',3)|dict(doubleSided=True)]
    j['meshes']=[];ms=[]
    for n,d in S.items():
        a=dict(POSITION=g.acc(d['V'].astype('<f4'),5126,'VEC3',34962,True),NORMAL=g.acc(d['N'].astype('<f4'),5126,'VEC3',34962),TEXCOORD_0=g.acc(d['U'].astype('<f4'),5126,'VEC2',34962),JOINTS_0=g.acc(d['J'].astype('u1'),5121,'VEC4',34962),WEIGHTS_0=g.acc(d['W'].astype('u1'),5121,'VEC4',34962));j['accessors'][a['WEIGHTS_0']]['normalized']=True
        j['meshes'].append(dict(name=n,primitives=[dict(attributes=a,indices=g.acc(d['T'].reshape(-1).astype('<u2'),5123,'SCALAR',34963),material=0 if n in('camisa','manga_e','ombro_e') else 1)]));j['nodes'].append(dict(name=n,mesh=len(j['meshes'])-1,skin=0));ms.append(len(j['nodes'])-1)
    j['nodes'].append(dict(name='victor_corpo',children=[0]+ms));j['scenes']=[dict(nodes=[len(j['nodes'])-1])]
    if anim:
        j['animations']=[]
        for nome,(Q,T0) in anim.items():   # Q [quadros,ossos,4], T0 [quadros,3] do quadril
            n=len(Q);t=g.acc((np.arange(n)/30).astype('<f4'),5126,'SCALAR',None,True);sa=[];ch=[]
            for i in range(B):
                q=Q[:,i].copy()
                for k in range(1,n):
                    if q[k]@q[k-1]<0: q[k]=-q[k]
                if np.abs(q-q[0]).max()<1e-5: ti=g.acc(np.array([0.],'<f4'),5126,'SCALAR',None,True) if 'z' not in sa.__class__.__dict__ else None;q=q[:1];tt=ti
                else: tt=t
                sa.append(dict(input=tt,output=g.acc((np.rint(q*32767)).astype('<i2'),5122,'VEC4'),interpolation='LINEAR'));j['accessors'][-1]['normalized']=True;ch.append(dict(sampler=len(sa)-1,target=dict(node=i,path='rotation')))
            sa.append(dict(input=t,output=g.acc(T0.astype('<f4'),5126,'VEC3'),interpolation='LINEAR'));ch.append(dict(sampler=len(sa)-1,target=dict(node=0,path='translation')));j['animations'].append(dict(name=nome,samplers=sa,channels=ch))
    g.grava(arq)
def faz(destino,anim=None):
    import shutil,glob
    PC=pickle.load(open(SAI+'pecas.pkl','rb'));uv=pickle.load(open(SAI+'uv.pkl','rb'));os.makedirs(destino,exist_ok=True)
    for q,a in (('leve','victor_corpo.glb'),('longe','victor_corpo_lod.glb')):
        S=malha(PC,uv,q);pickle.dump(S,open(SAI+f'malha_{q}.pkl','wb'));escreve(os.path.join(destino,a),S,anim);print(a,sum(len(d['T']) for d in S.values()),'triangulos',{n:len(d['T']) for n,d in S.items()},os.path.getsize(os.path.join(destino,a)))
    for f in glob.glob(SAI+'tex/*.jpg'): shutil.copy(f,destino)
    if anim and os.path.exists(SAI+'anim.json'): shutil.copy(SAI+'anim.json',os.path.join(destino,'victor_corpo_anim.json'))
if __name__=='__main__':
    an=pickle.load(open(SAI+'anim.pkl','rb')) if os.path.exists(SAI+'anim.pkl') else None;faz(sys.argv[1] if len(sys.argv)>1 else SAI+'glb',an)
