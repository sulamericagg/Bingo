"""Ossos do Oliver (ChoccoFun). Esqueleto adulto de 1,78 m com a roupa de 1930 rasgada.
Uso: TRAB=/pasta python3 tools/ossos_oliver.py etapa [etapa...]   etapas: ossos roupa pecas cai_pe cai_jogo monta assa exporta leve confere (ou tudo)
Le de $TRAB/fontes: corpo.glb (Skeleton, Diego Lujan Garcia, CC BY 4.0), cranio.glb (Human Male Skull, Ruslan Gadzhiev, CC BY 4.0)
e de $TRAB/ref as texturas pbr-* e a prancha do dono do jogo (particulares: ficam fora do repositorio).
Precisa de: bpy numpy scipy pillow numba scikit-image fast-simplification meshoptimizer xatlas trimesh embreex. Leva cerca de um minuto e meio.
Eixos de trabalho: metros, z para cima, frente = -y, direita dele = -x. O glb sai com y para cima."""
import os,sys,json,time,math,numpy as np
T=os.environ.get('TRAB','/tmp/oliver');REPO=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA=os.environ.get('SAIDA',REPO+'/jogo/assets/modelos')
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Rot
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
rng=np.random.default_rng(1930)
def guarda(n,d): np.save(f'{T}/{n}.npy',np.array(d,dtype=object),allow_pickle=True)
def pega(n): return np.load(f'{T}/{n}.npy',allow_pickle=True).item()
def un(v): return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
def sm(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)

# ---------------------------------------------------------------- malha
def solda(v,t,p=1e5):
    k=np.round(v*p).astype(np.int64);_,i,inv=np.unique(k,axis=0,return_index=True,return_inverse=True);t=inv.ravel()[t]
    return v[i],t[(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,0]!=t[:,2])]
def limpa(v,t,*at):
    u,inv=np.unique(t,return_inverse=True);return (v[u],inv.reshape(-1,3),*[a[u] for a in at])
def ilhas(n,t):
    A=coo_matrix((np.ones(len(t)*2),(np.r_[t[:,0],t[:,1]],np.r_[t[:,1],t[:,2]])),(n,n));return connected_components(A,False)
def solta(v,t,m=8):
    nc,l=ilhas(len(v),t);f=l[t[:,0]];o=np.argsort(f,kind='stable');c=np.bincount(f,minlength=nc);e=np.cumsum(c)
    for i in range(nc):
        if c[i]>=m: yield limpa(v,t[o[e[i]-c[i]:e[i]]])
def normais(v,t):
    n=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]);r=np.zeros_like(v)
    for k in range(3): np.add.at(r,t[:,k],n)
    return un(r)
def area(v,t): return np.linalg.norm(np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]),axis=1)/2
def amostra(v,t,passo):
    a=area(v,t);n=int(a.sum()/passo**2)+20;r=np.random.default_rng(0);f=r.choice(len(t),n,p=a/a.sum());b=r.random((n,2));s=b.sum(1)>1;b[s]=1-b[s]
    p=v[t[f]];return p[:,0]+(p[:,1]-p[:,0])*b[:,:1]+(p[:,2]-p[:,0])*b[:,1:]
def menos(v,t,n):
    import fast_simplification as fs
    if len(t)<=n: return v,t
    a,b=fs.simplify(v.astype('f4'),t.astype('i4'),target_count=int(n),agg=3);a,b=solda(a.astype(float),b);return limpa(a,b)[:2]
def le_glb(f):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=f);V=[];F=[];n=0
    for o in bpy.data.objects:
        if o.type!='MESH': continue
        me=o.data;v=np.empty(len(me.vertices)*3,'f4');me.vertices.foreach_get('co',v);M=np.array(o.matrix_world);v=v.reshape(-1,3)@M[:3,:3].T+M[:3,3]
        me.calc_loop_triangles();t=np.empty(len(me.loop_triangles)*3,'i4');me.loop_triangles.foreach_get('vertices',t);yield o.name,v.astype(float),t.reshape(-1,3)

# ---------------------------------------------------------------- medidas da prancha (1 px = 1,8 mm) e articulacoes em pe
K=1.78/989
QUADRIL=np.array([-.083,.012,.965]);JOELHO=np.array([-.112,.008,.540]);TORN=np.array([-.114,.045,.133])
OMBRO=np.array([-.138,.027,1.434]);COTOV=np.array([-.211,.047,1.155]);PUNHO=np.array([-.266,.006,.905])
esp=lambda p: p*np.array([-1,1,1])
JUNTAS={'bacia':(None,np.array([0,.02,1.0])),'lombar':('bacia',np.array([0,.01,1.10])),'torax':('lombar',np.array([0,.03,1.235])),
 'nuca':('torax',np.array([0,.035,1.535])),'cabeca':('nuca',np.array([0,.02,1.640])),'boca':('cabeca',np.array([0,-.004,1.668]))}
for s,f in (('d',lambda p:p),('e',esp)):
    JUNTAS.update({'escap_'+s:('torax',f(np.array([-.02,-.03,1.47]))),'umero_'+s:('escap_'+s,f(OMBRO)),'ante_'+s:('umero_'+s,f(COTOV)),'mao_'+s:('ante_'+s,f(PUNHO)),
     'femur_'+s:('bacia',f(QUADRIL)),'tibia_'+s:('femur_'+s,f(JOELHO)),'pe_'+s:('tibia_'+s,f(TORN))})
def leva(p0,p1,q0,q1,lat):
    """Afim que leva o osso de eixo p0-p1 para q0-q1, comprimento exato e grossura lat."""
    a=un(p1-p0);b=un(q1-q0);R=Rot.align_vectors([b],[a])[0].as_matrix();c=np.linalg.norm(q1-q0)/np.linalg.norm(p1-p0)
    M=R@(np.eye(3)*lat+np.outer(a,a)*(c-lat));return lambda v:(v-p0)@M.T+q0
tor=lambda v:np.c_[v[:,0]*.205,(v[:,1]-.03)*.187+.016,(v[:,2]-.2)*.245+.965]
LOMBAR=tor(np.array([[0,.04,.50],[0,.02,.715],[0,0,.875],[0,0,1.04],[0,.02,1.20]]))      # eixos entre sacro-L5 ... L2-L1
NUCA=np.c_[np.zeros(7),(.034,.026,.018,.012,.008,.008,.014),1.5356+(np.array([2.50,2.565,2.63,2.695,2.76,2.83,2.90])-2.532)*.285]
def eixo(a,b,giro=0):
    """Rotacao que leva a direcao a para b e depois gira em torno de b (graus)."""
    return Rot.from_rotvec(un(np.array(b,float))*math.radians(giro))*Rot.align_vectors([un(np.array(b,float))],[un(np.array(a,float))])[0]
def graus(x=0,y=0,z=0): return Rot.from_euler('xyz',(x,y,z),degrees=True)
def posa(q):
    """q: rotacoes globais por junta, 'raiz' (deslocamento da bacia) e 'dedos'. Devolve {junta:(R,origem em pe,origem na pose)}."""
    from scipy.spatial.transform import Slerp
    I=Rot.identity();G={};J=JUNTAS
    def po(pai,p): R,o,w=G[pai];return R.apply(p-o)+w
    G['bacia']=(q.get('bacia',I),J['bacia'][1],J['bacia'][1]+np.array(q.get('raiz',(0,0,0)),float))
    def corrente(nome,a,b,cs,fim,lei=None):
        n=len(cs);R=Slerp([0,1],Rot.concatenate([a,b]));u='bacia' if nome=='lombar' else 'torax'
        for k in range(n):
            G[(nome,k)]=(R((lei or (lambda x:x))((k+1)/(n+1))),cs[k],po(u,cs[k]));u=(nome,k)
        return u
    T_=q.get('torax',I);u=corrente('lombar',G['bacia'][0],T_,LOMBAR,None);o=tor(np.array([[0,.05,1.33]]))[0];G['torax']=(T_,o,po(u,o))
    C=q.get('cabeca',I);u=corrente('nuca',T_,C,NUCA,None);o=J['cabeca'][1];G['cabeca']=(C,o,po(u,o))
    o=J['boca'][1]+np.array([0,.018,0]);G['boca']=(C*q.get('boca',I),o,po('cabeca',o))
    for s in 'de':
        for a in ('escap','umero','ante','mao','femur','tibia','pe'):   # sem rotacao propria, segue o osso pai; '+' soma a do pai
            n=a+'_'+s;pai,o=J[n];G[n]=(q[n] if n in q else G[pai][0]*q.get('+'+n,I),o,po(pai,o))
        jo=J['tibia_'+s][1];R1,R2=G['femur_'+s][0],G['tibia_'+s][0];G[('patela',s)]=(Slerp([0,1],Rot.concatenate([R1,R2]))(.55),jo,G['tibia_'+s][2])
        w=1 if s=='d' else -1;dd=q.get('dedos',{}).get(s)
        for k in range(5):
            u='mao_'+s
            for j in range(3):
                o=DEDOS[(s,k,j)];cv=(0 if dd is None else dd[k][j]);ax=np.array([0,w,0]) if k<4 else un(np.array([.35,w*.5,w*.8]))
                R=G[u][0]*Rot.from_rotvec(ax*math.radians(-cv if k<4 else -cv));G[('dedo',s,k,j)]=(R,o,po(u,o));u=('dedo',s,k,j)
    return G
DEDOS={}
def acha_dedos(P):
    """Centro das juntas dos dedos: ponto medio entre o fim de um osso e o comeco do outro."""
    N={p['nome']:p for p in P}
    for s in 'de':
        for k in range(5):
            an=N['meta%d_%s'%(k,s)]['v'] if k<4 else N['mao4_'+s]['v'] if 'mao4_'+s in N else None
            for j in range(3):
                v=N[f'dedo{k}{j}_{s}']['v']
                if an is None: o=v[v[:,2]>np.percentile(v[:,2],92)].mean(0)
                else:
                    c=cKDTree(v);d,_=c.query(an);p1=an[d<np.percentile(d,3)].mean(0);d,_=cKDTree(an).query(v);o=(p1+v[d<np.percentile(d,3)].mean(0))/2
                DEDOS[(s,k,j)]=o;an=v
def aplica(G,j,v): R,o,w=G[j];return R.apply(v-o)+w
CAMARA=dict(piso=.47,teto=2.52,raio=.56,encosto=.36,meia=.28,z0=.65,z1=2.2)
def base(f,p,f0=(0,0,-1),p0=(1,0,0)):
    """Rotacao que leva o eixo f0 para f e a face p0 para o lado de p."""
    def m(a,b): a=un(np.array(a,float));b=np.array(b,float);b=un(b-a*(a@b));return np.c_[a,b,np.cross(a,b)]
    return Rot.from_matrix(m(f,p)@m(f0,p0).T)
def dobra(a,c,l1,l2,para):
    """Joelho ou cotovelo entre a e c, para o lado 'para'."""
    d=c-a;L=np.linalg.norm(d);L=min(L,(l1+l2)*.999);x=(l1*l1-l2*l2+L*L)/(2*L);u=un(d);h=np.array(para,float);h=un(h-u*(u@h));return a+u*x+h*math.sqrt(max(l1*l1-x*x,0))
def pose_pe():
    return dict({'+mao_d':graus(0,8,0),'+mao_e':graus(0,-8,0)},dedos={s:[(14,18,12),(12,20,12),(12,20,12),(14,18,10),(0,8,10)] for s in 'de'})
def pose_jogo():
    """Escorado: bacia e costas no encosto, pes calcados contra a frente do vidro, joelhos dobrados, cabeca caida."""
    q=dict(raiz=(.016,.226,.172),bacia=graus(-22,-5,5),torax=graus(9,10,-9),cabeca=graus(-29,31,20),boca=graus(22))
    q['+escap_d']=graus(0,-4,0);q['+escap_e']=graus(0,8,0)
    G=posa(q)
    for s,w,to,kn,rp in (('d',-1,(-.168,-.278,.603),(-.55,-1,.3),-24),('e',1,(.108,-.215,.603),(.16,-1,.3),15)):
        a=G['femur_'+s][2];J=JUNTAS;l1=np.linalg.norm(J['tibia_'+s][1]-J['femur_'+s][1]);l2=np.linalg.norm(J['pe_'+s][1]-J['tibia_'+s][1]);c=np.array(to);k=dobra(a,c,l1,l2,kn)
        # plano da perna: a frente do joelho olha para fora da dobra
        fr=lambda d:(lambda h:h)(un(np.array(kn,float)))
        q['femur_'+s]=base(k-a,fr(0),J['tibia_'+s][1]-J['femur_'+s][1],(0,-1,0));c=k+un(c-k)*l2;q['tibia_'+s]=base(c-k,fr(0),J['pe_'+s][1]-J['tibia_'+s][1],(0,-1,0));q['pe_'+s]=graus(0,0,rp)
    J=JUNTAS;r=lambda a,b:J[b][1]-J[a][1]
    G=posa(q);tx=lambda p:aplica(G,'torax',np.array(p,float));tr=lambda d:G['torax'][0].apply(np.array(d,float))
    om=G['umero_d'][2];l1,l2=(np.linalg.norm(r(*x)) for x in (('umero_d','ante_d'),('ante_d','mao_d')));pu=tx((-.066,-.1195,1.305));co=dobra(om,pu,l1,l2,(-.75,.35,-.8))
    q['umero_d']=base(co-om,(.5,-.2,-.1),r('umero_d','ante_d'));q['ante_d']=base(pu-co,(.2,1,-.2),r('ante_d','mao_d'));q['mao_d']=base(tr((.90,-.14,.44)),tr((.05,1,-.1)))
    q['umero_e']=base((.13,-.10,-1),(-1,-.25,0),r('umero_e','ante_e'),(-1,0,0));q['ante_e']=base((.03,-.05,-1),(-.9,-.55,0),r('ante_e','mao_e'),(-1,0,0));q['mao_e']=base((-.04,-.06,-1),(-.8,-.75,0),(0,0,-1),(-1,0,0))
    q['dedos']=dict(d=[(6,11,8),(6,12,9),(6,12,9),(8,13,10),(-34,-8,0)],e=[(22,30,20),(26,34,22),(30,36,24),(32,36,24),(8,16,16)])
    return q
def ossos():
    """Separa os ossos, muda as proporcoes para as da prancha, guarda a malha cheia e a enxuta de cada um, em pe."""
    L=[];
    for f in ('corpo','cranio'):
        q=[];n=0;V=[];F=[]
        for nome,v,t in le_glb(f'{T}/fontes/{f}.glb'):
            if f=='corpo': v,t=solda(v,t);q+=list(solta(v,t))
            else: V.append(v);F.append(t+n);n+=len(v)
        if V: v,t=solda(np.concatenate(V),np.concatenate(F),2e3);q=list(solta(v,t,40))
        L.append(q)
    D,C=L;P=[]
    def poe(nome,junta,v,t,f,n): P.append(dict(nome=nome,junta=junta,v=f(v),t=t,alvo=n))
    A=lambda *x:np.array(x,float)
    bac=lambda v:np.c_[v[:,0]*.235,(v[:,1]-.03)*.215+.02,(v[:,2]-.2)*np.where(v[:,2]<.2,.290,.245)+.965]
    def cer(k):
        cy=(.1,.073,.053,.047,.041,.036,.032)[k];ny=(.030,.022,.014,.009,.006,.006,.010)[k]
        def g(v): r=tor(v);r[:,2]=1.5356+(v[:,2]-2.532)*.285;r[:,0]*=1.12;r[:,1]=(v[:,1]-cy)*.165+ny;return r
        return g
    def cla(v):
        r=tor(v);x=np.abs(r[:,0]);g=sm(.01,.13,x);r[:,0]*=1-.19*g;r[:,2]-=.022*g;return r
    cra=lambda v:np.c_[v[:,0]*.0116,(v[:,1]-.87)*.01185-.0126,(v[:,2]+.28)*.0105+1.644]
    poe('bacia','bacia',*D[32],bac,560)
    for k,i in enumerate((115,116,117,120,118)): poe(f'L{5-k}',('lombar',k),*D[i],tor,160)
    for k,i in enumerate((132,133,134,135,136)): poe(f'disco{k}',('lombar',k),*D[i],tor,24)
    for k,i in enumerate((119,121,122,123,124,125,126,127,128,129,130,131)): poe(f'T{12-k}','torax',*D[i],tor,100)
    for k,i in enumerate((35,137,139,140,138,98,36)): poe(f'C{7-k}',('nuca',k),*D[i],cer(k),245)
    poe('esterno','torax',*D[37],tor,120)
    for i in range(99,115): poe(f'costela{i}','torax',*D[i],tor,680 if i in (99,107) else 135 if i not in (105,114,106,108) else 90)
    poe('cranio','cabeca',*C[0],cra,3500);poe('mandibula','boca',*C[1],cra,980)
    for k,(v,t) in enumerate(C[2:]):
        if len(t)<250 and v[:,2].max()>0: continue
        poe(f'dente{k}','cabeca' if v[:,2].max()>-2 else 'boca',v,t,cra,38)
    so,co,pu=A(-.726,.056,2.14),A(-.815,.09,.80),A(-.862,-.026,-.17);qa,jo,to=A(-.353,.01,.20),A(-.29,.10,-1.66),A(-.262,.227,-3.10)
    MA=(38,39,40,41,42,49,55);ME=(50,44,43,45);DE=((52,56,61),(47,53,58),(48,54,60),(46,51,57))
    ME2=(82,87,88,89);DE2=((75,70,67),(79,74,69),(78,73,68),(84,76,71));MA2=(72,77,80,81,83,85,86)
    for s,e in (('d',1),('e',-1)):
        w=A(e,1,1);d=s=='d';mf=lambda f:(lambda v:f(v*w)*w)
        poe('clavicula_'+s,'escap_'+s,*D[92 if d else 93],cla,90);poe('escapula_'+s,'escap_'+s,*D[141 if d else 142],cla,150)
        poe('umero_'+s,'umero_'+s,*D[197 if d else 198],mf(leva(so,co,OMBRO,COTOV,.235)),210)
        f=mf(leva(co,pu,COTOV,PUNHO,.232));poe('ulna_'+s,'ante_'+s,*D[0 if d else 1],f,135);poe('radio_'+s,'ante_'+s,*D[90 if d else 91],f,125)
        m=mf(lambda v:(v-pu)@np.diag([.245,.245,.25]).T+PUNHO)
        for i in (MA if d else MA2): poe(f'carpo{i}','mao_'+s,*D[i],m,30)
        for k,i in enumerate(ME if d else ME2): poe(f'meta{k}_'+s,'mao_'+s,*D[i],m,56)
        for k,c in enumerate(DE if d else DE2):
            for j,i in enumerate(c): poe(f'dedo{k}{j}_'+s,('dedo',s,k,j),*D[i],m,(46,42,40)[j])
        for j,i in enumerate((59,62,63) if d else (66,65,64)): poe(f'dedo4{j}_'+s,('dedo',s,4,j),*D[i],m,(54,46,40)[j])
        poe('femur_'+s,'femur_'+s,*D[33 if d else 34],mf(leva(qa,jo,QUADRIL,JOELHO,.228)),310)
        f=mf(leva(jo,to,JOELHO,TORN,.228));poe('tibia_'+s,'tibia_'+s,*D[143 if d else 144],f,230);poe('fibula_'+s,'tibia_'+s,*D[96 if d else 97],f,90)
        poe('patela_'+s,('patela',s),*D[94 if d else 95],mf(leva(qa,jo,QUADRIL,JOELHO,.215)),120)
        g=mf(lambda v:(v-to)*.235+TORN)
        for i in ((158,162,164,157,167,166) if d else (175,176,173,182,172,178)): poe(f'pe{i}_'+s,'pe_'+s,*D[i],g,56)
    for p in P:
        p['lv'],p['lt']=menos(p['v'],p['t'],p['alvo'])
    guarda('ossos',dict(P=P));print('ossos',len(P),'malha cheia',sum(len(p['t']) for p in P),'enxuta',sum(len(p['lt']) for p in P))

# ---------------------------------------------------------------- ruido e poligonos
def _h(i,j,s): x=np.sin(i*127.1+j*311.7+s*74.7)*43758.5453;return x-np.floor(x)
def ruido(u,v,s=0):
    i,j=np.floor(u),np.floor(v);a,b=u-i,v-j;a=a*a*(3-2*a);b=b*b*(3-2*b)
    return ((_h(i,j,s)*(1-a)+_h(i+1,j,s)*a)*(1-b)+(_h(i,j+1,s)*(1-a)+_h(i+1,j+1,s)*a)*b)*2-1
def fbm(u,v,s=0,n=3): return sum(ruido(u*2**k,v*2**k,s+k*13)*.5**k for k in range(n))/(2-.5**(n-1))
def dpol(x,z,pol):
    """Distancia com sinal ao poligono, negativa por dentro."""
    P=np.array(pol,float);d=np.full(len(x),1e9);dentro=np.zeros(len(x),bool)
    for a,b in zip(P,np.roll(P,-1,0)):
        e=b-a;w0,w1=x-a[0],z-a[1];t=np.clip((w0*e[0]+w1*e[1])/(e@e),0,1);d=np.minimum(d,np.hypot(w0-t*e[0],w1-t*e[1]))
        c=(a[1]>z)!=(b[1]>z)
        with np.errstate(divide='ignore',invalid='ignore'): dentro^=c&(x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])
    return np.where(dentro,-d,d)
# contornos dos rasgos, tracados na prancha; o primeiro numero de cada vista converte recorte -> metros
def fr(L,y0=0,cx=288): return [((110+a/3-cx)*K,(1007-y0-b/3)*K) for a,b in L]
def co(L,y0=0,cx=1240): return [(-(1060+a/3-cx)*K,(1007-y0-b/3)*K) for a,b in L]
def la(L,y0=0): return [(-(640+a/3-735)*K,(1007-y0-b/3)*K) for a,b in L]
CARD_F=[fr(p) for p in (
 [(350,610),(385,600),(400,650),(430,690),(437,760),(470,830),(470,880),(478,930),(440,980),(420,1040),(385,1080),(350,1065),(345,1010),(335,940),(325,850),(325,740),(338,660)],
 [(325,1100),(395,1085),(405,1100),(395,1135),(350,1170),(322,1170),(308,1130)],[(590,915),(620,905),(632,960),(615,982),(588,960)],
 [(650,880),(690,850),(715,870),(730,940),(715,1000),(680,1035),(645,1040),(606,1010),(605,992),(638,985),(643,930)],[(618,1150),(652,1160),(692,1200),(660,1212),(625,1185)],
 [(700,1050),(735,1000),(748,1080),(735,1130),(748,1235),(718,1235),(712,1160),(703,1110)],[(322,565),(355,550),(368,575),(340,592)],[(725,570),(765,562),(795,595),(765,618),(728,602)],
 [(565,1180),(585,1185),(612,1235),(600,1250)],[(458,1180),(472,1185),(462,1235),(445,1245)],
 [(190,930),(213,830),(250,788),(275,860),(275,950),(250,1000),(235,1050),(215,1088),(178,1010),(183,950)],[(122,1088),(165,1083),(215,1110),(205,1142),(160,1157),(128,1132)],
 [(848,898),(872,893),(884,990),(862,1038),(846,985)])]
CARD_C=[co(p) for p in (
 [(470,680),(500,655),(545,680),(552,745),(572,770),(588,715),(625,695),(660,720),(657,800),(652,850),(677,890),(667,950),(632,980),(600,1020),(570,1080),(520,1130),(480,1110),(465,1030),(450,960),(455,860),(445,760)],
 [(280,590),(330,563),(400,548),(410,600),(380,630),(330,637),(288,615)],[(353,700),(385,670),(387,740),(370,792),(353,760)],[(675,565),(720,568),(757,590),(740,607),(690,587)],
 [(713,1030),(740,1013),(772,1040),(772,1110),(793,1200),(770,1228),(730,1200),(698,1170),(703,1080)],[(348,1075),(375,1048),(397,1080),(370,1132),(343,1142)],
 [(353,1220),(380,1208),(443,1250),(443,1330),(415,1388),(388,1370),(385,1290),(358,1260)],[(628,1260),(655,1243),(688,1270),(682,1292),(630,1287)],
 [(200,900),(232,815),(265,810),(292,900),(300,960),(262,1010),(252,1085),(225,1040),(240,960),(213,970)],[(803,788),(850,820),(900,862),(905,930),(880,970),(852,1010),(835,930)],
 [(858,1060),(897,958),(942,1050),(937,1120),(880,1162),(848,1100)],[(830,640),(850,620),(862,660),(842,700)])]
CARD_D=[la(p) for p in ([(335,640),(392,700),(437,800),(442,930),(422,1070),(380,1130),(343,1090),(326,1000),(322,800)],[(278,1130),(330,1098),(397,1130),(390,1172),(330,1192),(288,1160)])]
MANGA_D=[la(p) for p in ([(203,690),(245,650),(247,700),(213,722)],[(185,965),(215,945),(262,930),(300,1000),(292,1125),(232,1140),(178,1128),(165,1060)])]
CAL_F=[fr(p,430,281) for p in (
 [(305,550),(357,510),(362,600),(362,680),(388,730),(374,800),(385,840),(362,900),(375,960),(345,1010),(318,1040),(297,1000),(280,900),(285,760),(300,680)],
 [(300,1055),(345,1005),(372,1080),(387,1190),(372,1300),(385,1375),(340,1368),(303,1358),(298,1250),(304,1120)],[(680,530),(710,473),(737,540),(747,640),(737,700),(745,800),(752,900),(702,940),(650,870),(623,790),(633,760),(665,700),(680,600)],
 [(702,990),(748,930),(752,1010),(737,1130),(752,1262),(725,1252),(690,1170),(673,1080)],[(648,1340),(680,1348),(742,1368),(747,1480),(702,1512),(658,1500),(638,1400)],[(606,300),(637,288),(642,320),(620,352)],[(322,1440),(352,1420),(362,1480),(330,1500)])]
CAL_C=[co(p,430,1244) for p in (
 [(385,438),(417,520),(375,602),(368,540)],[(348,700),(370,653),(432,740),(442,820),(412,900),(392,960),(402,1060),(340,1182),(298,1150),(303,1030),(328,920),(308,840),(318,770)],[(325,1258),(352,1262),(382,1380),(392,1480),(345,1502),(330,1380)],
 [(688,700),(757,618),(767,700),(782,800),(802,870),(777,1072),(735,1032),(693,940),(700,880),(688,800)],[(738,1218),(772,1300),(767,1480),(725,1502),(718,1330)],[(678,408),(695,405),(697,440),(680,442)])]
CAL_D=[la(p,440) for p in ([(310,500),(347,498),(342,680),(322,750),(332,850),(292,1060),(240,1042),(193,960),(203,820),(215,700),(238,640),(290,590)],[(235,1150),(292,1098),(282,1240),(242,1230),(232,1380),(183,1372),(193,1250)])]

# ---------------------------------------------------------------- formas: secoes horizontais medidas na prancha
def tab(y,*c):
    z=(1007-np.array(y,float))*K;o=np.argsort(z)
    from scipy.interpolate import PchipInterpolator
    F=[PchipInterpolator(z[o],np.array(k,float)[o],extrapolate=False) for k in c];a,b=z.min(),z.max()
    return lambda q:[f(np.clip(q,a,b)) for f in F]
TRONCO=tab((160,167,173,180,190,197,205,220,250,300,350,400,430,465,500),(.045,.062,.082,.104,.130,.144,.150,.152,.146,.145,.141,.146,.152,.155,.156),
 (-.020,-.030,-.038,-.046,-.056,-.064,-.074,-.086,-.097,-.108,-.111,-.117,-.119,-.118,-.117),(.054,.060,.068,.078,.090,.098,.101,.105,.108,.106,.104,.110,.113,.113,.112))
BRACO=tab((178,186,197,215,233,255,300,340,357,375,400,420,443,460),(-.135,-.137,-.140,-.147,-.157,-.169,-.186,-.204,-.211,-.217,-.229,-.235,-.240,-.241),(.024,.023,.022,.024,.028,.032,.038,.043,.044,.040,.030,.022,.015,.012),
 (.006,.022,.036,.045,.047,.045,.039,.041,.046,.043,.039,.038,.038,.038),(.010,.032,.050,.060,.061,.059,.054,.051,.051,.048,.044,.042,.041,.041))
PERNA=tab((430,470,500,530,597,663,700,730,797,863,917,950),(-.078,-.080,-.082,-.083,-.088,-.098,-.099,-.099,-.108,-.114,-.115,-.115),(.0,.0,.002,.003,.003,.018,.026,.029,.036,.038,.042,.044),
 (.065,.070,.078,.079,.073,.064,.059,.056,.051,.047,.045,.045),(.086,.091,.095,.091,.084,.076,.070,.067,.064,.057,.050,.048))
def selips(x,y,a,b,n=2.3): r=(np.abs(x/a)**n+np.abs(y/b)**n)**(1/n);return (r-1)*np.minimum(a,b)
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)
def d_tronco(p,f=0):
    a,yf,yb=TRONCO(p[:,2]);return selips(p[:,0],p[:,1]-(yf+yb)/2,a-f,(yb-yf)/2-f,2.5)
def d_braco(p,l,f=0):
    cx,cy,rx,ry=BRACO(p[:,2]);return selips(p[:,0]+l*cx,p[:,1]-cy,np.maximum(rx-f,.003),np.maximum(ry-f,.003),2.15)+4*np.maximum(0,p[:,2]-1.487)
def d_perna(p,l):
    cx,cy,rx,ry=PERNA(p[:,2]);return selips(p[:,0]+l*cx,p[:,1]-cy,rx,ry,2.1)
def casca(F,lo,hi,h):
    """Superficie F=0 em triangulos parelhos (marching cubes + relaxamento)."""
    from skimage.measure import marching_cubes
    ax=[np.arange(a,b,h) for a,b in zip(lo,hi)];g=np.stack(np.meshgrid(*ax,indexing='ij'),-1);d=F(g.reshape(-1,3)).reshape(g.shape[:3])
    v,t,_,_=marching_cubes(d,0,spacing=(h,)*3);v=v+np.array(lo);N=normais(v,t)
    if np.median(F(v+N*.004)-F(v-N*.004))<0: t=t[:,::-1]
    e=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]);n=len(v);A=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)).tocsr();A=((A+A.T)>0).astype(float);g=np.asarray(A.sum(1)).ravel()[:,None]
    for k in range(14):                                                    # alisa no plano da superficie e volta para F=0
        N=normais(v,t);m=A@v/g-v;v=v+.6*(m-N*(m*N).sum(1)[:,None]);N=normais(v,t);z=5e-4
        f=F(v);c=(F(v+N*z)-F(v-N*z))/(2*z);v=v-N*np.clip(f/np.where(np.abs(c)<.3,.3,c),-.002,.002)[:,None]
    return v,t
def corta(v,t,f,*at):
    """Guarda a parte f>0, cortando os triangulos na linha f=0. at: atributos por vertice interpolados."""
    f=np.where(np.abs(f)<2e-4,-2e-4,f);d=f>0;k=d[t].sum(1);F=[t[k==3]];n=len(v);E={};novo=[]
    def meio(a,b):
        q=(a,b) if a<b else (b,a)
        if q not in E: E[q]=n+len(novo);w=f[a]/(f[a]-f[b]);novo.append((a,b,min(max(w,.06),.94)))
        return E[q]
    R=[]
    for c in t[(k==1)|(k==2)]:
        i=0
        while not (d[c[i]]!=d[c[(i+1)%3]] and d[c[i]]!=d[c[(i+2)%3]]): i+=1
        a,b,e=c[i],c[(i+1)%3],c[(i+2)%3]
        if d[a]: R.append((a,meio(a,b),meio(a,e)))
        else: x,y=meio(b,a),meio(e,a);R+=[(x,b,e),(x,e,y)]
    N=np.array([(a,b) for a,b,_ in novo],int).reshape(-1,2);w=np.array([c for *_,c in novo])[:,None];F=np.concatenate(F+[np.array(R,int).reshape(-1,3)])
    # o peso mede da ponta de dentro para a de fora
    junta=lambda A:np.concatenate([A,(A[N[:,0]].reshape(len(N),-1)*(1-w)+A[N[:,1]].reshape(len(N),-1)*w).reshape((len(N),)+A.shape[1:])])
    return limpa(junta(v),F,*[junta(a) for a in at])
def tira_ilhas(v,t,m,*at):
    nc,l=ilhas(len(v),t);c=np.bincount(l[t[:,0]],minlength=nc);return limpa(v,t[c[l[t[:,0]]]>=m],*at)
def bordas(t):
    e=np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1);u,c=np.unique(e,axis=0,return_counts=True);return u[c==1]
def decote(x): return 1.346+.172*np.clip(np.abs(x)/.064,0,1)**1.06
def cardigan():
    def F(p):
        d=d_tronco(p)
        for l in (1,-1):
            b=d_braco(p,l);k=.004+.03*sm(1.34,1.42,p[:,2]);vao=.0062-np.abs(d-b)/2-.1*sm(1.335,1.365,p[:,2]);d=np.maximum(smin(d,b,k),vao)
        return d
    v,t=casca(F,(-.32,-.16,.93),(.32,.17,1.54),.0065)
    x,y,z=v.T;ax=np.abs(x);la_=np.where(x<0,1,-1);cb,cyb,rx,ry=BRACO(z);da=selips(ax+cb,y-cyb,rx,ry,2.15);dt=d_tronco(v)
    costura=.135+(z-1.35)*(.014/.108)                                     # linha da cava
    manga=np.where(z>1.345,ax>costura,da<dt).astype(float);N=normais(v,t)
    a,yf,yb=TRONCO(z);th=np.arctan2(x/a,-(y-(yf+yb)/2)/((yb-yf)/2));tb=np.arctan2((ax+cb)/rx,-(y-cyb)/ry)
    su=np.where(manga>0,tb*.046+np.where(x<0,2.,3.),th*.128);tv=np.where(manga>0,(z-1.4)*1.06+.0,z)
    su=np.where((manga<1)&(z>1.34),su*(1-sm(1.35,1.42,z)*(ax<.15))+.128*np.arcsin(np.clip(x/.162,-1,1))*np.where(y<(yf+yb)/2,1,-1)*sm(1.35,1.42,z)*(ax<.15),su);tv=tv+np.where((manga<1)&(z>1.38),.8*np.maximum(0,.099-(yb-yf)/2),0)
    # recorte
    jag=lambda e=0:.021*fbm(su/.0085,tv/.060,3+e)+.008*fbm(su/.0045,tv/.018,9+e)+.001
    frente=y<(yf+yb)/2;fm=y<cyb;f=np.full(len(v),.05)
    for L,lado,M in ((CARD_F,True,(False,True)),(CARD_C,False,(False,True))):
        for p in L:
            m_=np.mean([q[0] for q in p]);ehm=abs(m_)>.150 and np.mean([q[1] for q in p])<1.40
            ok=(np.where(manga>0,fm,frente)==lado)&((manga>0)==ehm)
            d=dpol(x,z,p)+jag(len(p));f=np.where(ok,np.minimum(f,d),f)
    for p in CARD_D: d=dpol(y,z,p)+jag(40);f=np.where((manga<1)&(x<-.085),np.minimum(f,d),f)
    for k,p in enumerate(MANGA_D): d=dpol(y,z,p)-.006*k+jag(50);f=np.where((manga>0)&(x<cb),np.minimum(f,d),f)
    e=[(y+.013,z+.030) for y,z in MANGA_D[1]];e=[(a*.62+.012,b) for a,b in e];d=dpol(y,z,e)+jag(60);f=np.where((manga>0)&(x>-cb),np.minimum(f,d),f)   # cotovelo esquerdo, por fora
    hd=(1007-470)*K;barra=z-(hd+.016*fbm(su/.013,0*z,21)+.022*np.maximum(0,fbm(su/.035,0*z,5))+.009*fbm(su/.0055,0*z,8))
    punho=z-np.where(x<0,1.008,1.026)-.012*fbm(su/.011,0*z,31)-.006*fbm(su/.005,0*z,8);f=np.minimum(f,np.where(manga>0,punho,barra))
    gola=np.where(frente,(decote(x)-z)*.36,np.minimum(1.508+.16*ax-z,.05));gola=np.where((ax<.075)&(manga<1),gola,.05);liso=gola.copy()
    f=np.minimum(f,gola)
    # abertura em V invertido sob o quarto botao
    ab=dpol(x,z,[(-.0035,1.085),(.0035,1.085),(.021,.985),(.024,.93),(-.020,.93),(-.016,.985)]);f=np.where(frente&(manga<1),np.minimum(f,ab+.0015*fbm(z/.01,x*0,4)),f)
    vista=np.where(frente&(manga<1),np.where(z>1.346,(decote(x)-z)*.36,np.abs(ax-.013)*0+np.where(ax<.0135,.0135-np.abs(ax-.0),.0135-ax)),9.)
    cava=np.where((z>1.335)&(z<1.475),np.abs(ax-costura),.05);atr=np.c_[su,tv,manga,liso,cava,f]
    v,t,atr=corta(v,t,f,atr);return tira_ilhas(v,t,260,atr)
def calca():
    def F(p):
        d=smin(d_perna(p,1),d_perna(p,-1),.004+.11*sm(.858,.935,p[:,2]));return np.maximum(d,.006-np.abs(p[:,0])-.1*sm(.858,.872,p[:,2]))
    v,t=casca(F,(-.2,-.14,.08),(.2,.15,1.06),.0065)
    x,y,z=v.T;ax=np.abs(x);cx,cy,rx,ry=PERNA(z);th=np.arctan2(ax+cx,-(y-cy))*np.sign(x+1e-9);su=th*.072+np.where(x<0,0,1.);tv=z
    jag=lambda e=0:.020*fbm(su/.011,tv/.075,3+e)+.008*fbm(su/.0045,tv/.020,9+e)
    fm=y<cy;f=np.full(len(v),.05)
    for L,lado in ((CAL_F,True),(CAL_C,False)):
        for k,p in enumerate(L):
            m_=np.mean([q[0] for q in p]);d=dpol(x,z,p)+jag(k+len(L)*3);f=np.where((fm==lado)&(x*m_>0),np.minimum(f,d),f)
    for p in CAL_D: d=dpol(y,z,p)+jag(40);f=np.where(x<cx-.012,np.minimum(f,d),f)
    for p in CAL_D: d=dpol(y+.006,z*1.0+.028,[(a,b) for a,b in p])+jag(47);f=np.where((x>-cx+.016),np.minimum(f,d),f)
    fenda=np.abs(fbm(su/.055,tv/.33,81,2))*.085-.0075*sm(.80,.45,z)+.004*fbm(su/.006,tv/.03,82);f=np.where(z<.80,np.minimum(f,fenda),f)     # fendas compridas ao longo do fio
    rasgo=.055*np.maximum(0,fbm(su/.030,0*z,61))+.030*np.maximum(0,fbm(su/.011,0*z,62))+.006*fbm(su/.004,0*z,63)
    f=np.minimum(f,z-.096-rasgo);cos=np.minimum(1.006-z,np.where(ax<.1,(.908+1.25*ax-z)*.62,.05));f=np.minimum(f,cos)
    atr=np.c_[su,tv,(x>0)*1.,cos,f];v,t,atr=corta(v,t,f,atr);return tira_ilhas(v,t,220,atr)
def camisa():
    v,t=casca(lambda p:d_tronco(p,.009-.0028*sm(1.04,1.0,p[:,2])-.0135*sm(.985,.955,p[:,2])),(-.2,-.16,.84),(.2,.17,1.56),.0072)
    x,y,z=v.T;ax=np.abs(x);a,yf,yb=TRONCO(z);frente=y<(yf+yb)/2;th=np.arctan2(x/a,-(y-(yf+yb)/2)/((yb-yf)/2));su=th*.14;tv=z
    jag=lambda e=0:.016*fbm(su/.018,tv/.05,3+e)+.006*fbm(su/.006,tv/.015,9+e)
    f=np.full(len(v),.05);gordo=((0,.020),(2,.010),(3,.012),(5,.004))
    for k,g in gordo: d=dpol(x,z,CARD_F[k])-g+jag(k);f=np.where(frente,np.minimum(f,d),f)
    for k,g in ((0,.022),(4,-.004),(1,.0)): d=dpol(x,z,CARD_C[k])-g+jag(20+k);f=np.where(~frente,np.minimum(f,d),f)
    d=dpol(y,z,CARD_D[0])-.014+jag(40);f=np.where(x<-.085,np.minimum(f,d),f)
    # fralda em farrapos abaixo da barra; some na frente da bacia
    fim=1.000-.085*sm(-.05,.40,fbm(su/.034,0*z,71))-.070*np.maximum(0,fbm(su/.011,0*z,72));f=np.minimum(f,z-fim-.006*fbm(su/.005,z/.02,73))
    v_=dpol(x,z,[(-.016,1.10),(.016,1.10),(.045,.85),(-.045,.85)])-.004*fbm(z/.02,x*0,5);f=np.where(ax<.08,np.minimum(f,v_),f)
    f=np.minimum(f,np.minimum(1.508-z+.0*x,.05));f=np.minimum(f,np.where(z>1.05,.150,.19)-ax)
    atr=np.c_[su,tv,0*x,0*x+1,f];v,t,atr=corta(v,t,f,atr);return tira_ilhas(v,t,90,atr)
def roupa():
    R={}
    for n,g in (('cardigan',cardigan),('calca',calca),('camisa',camisa)):
        v,t,a=g();R[n]=dict(v=v,t=t,a=a);print(n,len(v),len(t),'area',area(v,t).sum().round(3))
    guarda('roupa',R)

# ---------------------------------------------------------------- pecas duras: sapatos, colarinho, gravata, botoes, broche, relogio
def grade(n,m,fecha=False):
    """Triangulos de uma grade n x m; fecha liga a ultima coluna na primeira."""
    i,j=np.meshgrid(np.arange(n-1),np.arange(m if fecha else m-1),indexing='ij');a=i*m+j;b=i*m+(j+1)%m;c=a+m;d=b+m
    return np.concatenate([np.stack([a,b,d],-1).reshape(-1,3),np.stack([a,d,c],-1).reshape(-1,3)])
def grossa(v,t,e,N=None,fora=0.):
    """Casca com espessura: lado de fora em v+N*fora, lado de dentro e a fora, e a beirada fechada."""
    N=normais(v,t) if N is None else N;n=len(v);b=beira(t);e=np.broadcast_to(e,(n,))[:,None]
    return np.concatenate([v+N*fora,v+N*(fora-e)]),np.concatenate([t,t[:,::-1]+n,np.c_[b[:,1],b[:,0],b[:,0]+n],np.c_[b[:,1],b[:,0]+n,b[:,1]+n]])
def beira(t):
    """Arestas de borda no sentido dos triangulos."""
    e=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]);k=e[:,0].astype(np.int64)*(t.max()+1)+e[:,1];r=e[:,1].astype(np.int64)*(t.max()+1)+e[:,0];return e[~np.isin(k,r)]
def vira_fora(v,t): c=v.mean(0);return t if ((normais(v,t)*(v-c)).sum(1)).mean()>0 else t[:,::-1]
def caixote(x,y,z):
    v=np.array([(a,b,c) for c in z for b in y for a in x],float);return v,np.array([(0,3,1),(0,2,3),(4,5,7),(4,7,6),(0,1,5),(0,5,4),(2,7,3),(2,6,7),(0,4,6),(0,6,2),(1,3,7),(1,7,5)])
def torno(perfil,n=40):
    """Solido de revolucao em torno de z; perfil (raio,z)."""
    p=np.array(perfil,float);a=np.arange(n)*2*np.pi/n;v=np.stack([p[:,0:1]*np.cos(a),p[:,0:1]*np.sin(a),np.repeat(p[:,1:2],n,1)],-1).reshape(-1,3);t=grade(len(p),n,True);v,t=solda(v,t,1e7);return v,vira_fora(v,t)
def sapato():
    """Mocassim direito, bico em -y, tornozelo em (0,0), sola em z=0. Devolve partes (nome,v,t,cor,alvo)."""
    from scipy.interpolate import PchipInterpolator as PC
    U=[0,.02,.06,.15,.30,.45,.60,.75,.87,.95,.985,1];c=lambda *q:PC(U,np.array(q)/1000)
    wo_=c(1,13,23,32,33.5,36,43,47.5,43,30,17,1);wi_=c(1,13,22,31,30,30,37,43,37,24,13,1);H=c(64,66,67,66,64,70,62,47,39,33,28,20);L=.284;y=lambda u:.060-u*L;ponta=lambda f,a,b:(lambda q:np.where(q>.985,a*np.sqrt(np.clip((1-q)/.015,0,1)),np.where(q<.02,b*np.sqrt(np.clip(q/.02,0,1)),f(q))));wo,wi=ponta(wo_,.017,.013),ponta(wi_,.013,.013)
    desv=lambda u:-.006*np.sin(np.clip((u-.25)/.75,0,1)*np.pi)+.003*u                                    # curva para dentro
    n,m=170,110;u=np.linspace(0,1,n)**1.0;u=.5-.5*np.cos(np.pi*u)*(.985)-.0*u;u=(u-u.min())/(u.max()-u.min());ph=np.linspace(0,np.pi,m);Ug,Pg=np.meshgrid(u,ph,indexing='ij')
    ex=.62+.16*sm(.5,.9,Ug);co_,si=np.cos(Pg),np.sin(Pg);X=np.sign(co_)*np.abs(co_)**ex;w=np.where(X<0,wo(Ug),wi(Ug));z0=.015-.004*sm(.25,.45,Ug);Z=z0+(H(Ug)+.007)*np.abs(si)**(.80-.10*sm(.4,.8,Ug))
    # boca: o cano fecha um pouco em cima
    x=X*w*(1-.16*sm(.45,1,si)*(1-sm(.46,.6,Ug)))+desv(Ug);Y=y(Ug)-.0*Ug
    # bico com avental: cordao saliente e franzido, vincos do uso
    av=np.abs(x-desv(Ug))/(.5*(wo(Ug)+wi(Ug))+1e-6);q=np.where(Ug>.40,np.hypot(av/.72,np.maximum(0,Ug-.60)/.300),0);vis_=(si>.3)*sm(.50,.56,Ug)*sm(1.,.985,Ug);cord=np.exp(-((q-1)/.040)**2)*vis_;vala=(np.exp(-((q-1.10)/.028)**2)+np.exp(-((q-.90)/.028)**2))*vis_
    r=.0021*cord*(1+.35*np.sin(Ug*300+av*36))-.0013*vala+.0011*(q<.9)*vis_;vinco=np.exp(-((Ug-.655-.01*np.sin(av*5))/.0045)**2)+np.exp(-((Ug-.692+.006*np.sin(av*4))/.004)**2)*.8;r-=.0016*vinco*sm(.75,.3,av)
    r+=.0008*fbm(Ug*16,Pg*4,3);cost=np.exp(-((Ug-.17)/.0035)**2)*(si<.80);r-=.0009*cost
    v=np.stack([x,Y,Z],-1).reshape(-1,3);t=grade(n,m);t=vira_fora(v,t);N=normais(v,t);v0=v.copy();v=v+N*(r*sm(.992,.965,Ug)).reshape(-1,1)
    e=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]);e=np.r_[e,e[:,::-1]];A_l=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(v),)*2).tocsr();gl=np.asarray(A_l.sum(1)).ravel()[:,None];fl=(sm(.945,.985,Ug)*(si>.04)).reshape(-1,1)*.8
    ul=(n-1)*m+np.arange(m);par=ul[::-1]
    for _ in range(60): v=v+fl*(A_l@v/gl-v);v[ul]=(v[ul]+v[par])/2                                                                  # fecha o bico sem quina
    # alca: faixa que vem da vira de um lado ao outro, mais larga embaixo, com fenda em losango no meio
    ka=np.linspace(-1,1,27);pa=np.linspace(.10,np.pi-.10,90);K2,P2=np.meshgrid(ka,pa,indexing='ij');me=1-np.abs(np.sin(P2));uc=.560+K2*(.040+.022*me**1.5);from scipy.interpolate import RegularGridInterpolator as RG
    gu=u;alt=[RG((gu,ph),v0.reshape(n,m,3)[...,c_],bounds_error=False,fill_value=None) for c_ in range(3)];nn=[RG((gu,ph),N.reshape(n,m,3)[...,c_],bounds_error=False,fill_value=None) for c_ in range(3)];pp=np.stack([uc.ravel(),P2.ravel()],1);av_=np.stack([f_(pp) for f_ in alt],1);an_=un(np.stack([f_(pp) for f_ in nn],1))
    bar=np.minimum(1-np.abs(K2),1.)*.045;ele=.0012+.0022*np.sqrt(np.clip(bar.ravel()/.010,0,1));cen=(P2.ravel()-np.pi/2);fen=np.abs(K2.ravel())/.42+np.abs(cen)/.36-1+.35*np.exp(-(cen/.07)**2)*(K2.ravel()<0)
    at_=grade(27,90);al=av_+an_*ele[:,None];at_=at_ if (normais(al,at_)*an_).sum(1).mean()>0 else at_[:,::-1];lin_=np.exp(-((np.abs(K2.ravel())-.80)/.05)**2);al,at_,ac=corta(al,at_,fen*.02,np.c_[1-.35*lin_,0*lin_,0*lin_]);al,at_=grossa(al,at_,.0030);ac=np.r_[ac,ac]
    boca=PC([0,.05,.15,.28,.40,.47,.485,.50,1],np.array([72,71,62,54,62,88,93,200,300])/1000);zb=boca(Ug).reshape(-1)+.020;f=np.where(Ug.reshape(-1)<.497,zb-v[:,2],.05)
    cor=np.stack([1-.55*np.clip(vala+vinco*sm(.75,.3,av)*.8+cost,0,1),cord,0*cord],-1).reshape(-1,3);f=np.minimum(f,np.where(Ug.reshape(-1)<.497,.1,.1));v,t,cor=corta(v,t,f,cor);v,t,cor=tira_ilhas(v,t,500,cor)
    b=len(v);vv,tt=grossa(v,t,.0022);cc=np.r_[cor,cor*[.8,1,1]]
    # lingua por baixo da alca
    a=np.linspace(-1,1,25);k=np.linspace(0,1,16);K_,A_=np.meshgrid(k,a,indexing='ij');uu=.535-.085*K_;lv=np.stack([A_*.0235*(1-.12*K_**3-.25*(K_>.93)*np.abs(A_)**3)+desv(uu),y(uu),.079+.029*np.sin(K_*1.45)-.015*A_**2*(1-.25*K_)],-1).reshape(-1,3);lt=grade(16,25);lt=lt if normais(lv,lt)[:,2].mean()>0 else lt[:,::-1];lv,lt=grossa(lv,lt,.0026)
    # sola, vira e salto
    def placa(folga,z0f,z1f,u0=0,u1=1,n=64):
        s_=np.linspace(u0,u1,n);o=np.c_[-(wo(s_)+folga)+desv(s_),y(s_)];i=np.c_[(wi(s_)+folga)+desv(s_),y(s_)][::-1];P=np.r_[o,i];P[:,1]=np.where(P[:,1]<y(.5),P[:,1]-folga*sm(.8,1,(y(0)-P[:,1])/L),P[:,1]+folga*sm(.2,0,(y(0)-P[:,1])/L));S_=(y(0)-P[:,1])/L;m_=len(P);c0=P.mean(0)
        an=[];
        for e,zf,dz in ((.985,z0f,0),(1,z0f,.0008),(1,z1f,-.0008),(.985,z1f,0)): an.append(np.c_[c0+(P-c0)*e,zf(S_)+dz])
        v=np.concatenate(an+[np.c_[c0[None]+(P-c0)*.0+np.c_[0*P[:,0],(P-c0)[:,1]],z0f(S_)],np.c_[c0[None]+np.c_[0*P[:,0],(P-c0)[:,1]],z1f(S_)]]);f=[]
        for a_,b_ in ((0,1),(1,2),(2,3),(3,5),(4,0)):
            for j in range(m_): q=(j+1)%m_;f+=[(a_*m_+j,a_*m_+q,b_*m_+q),(a_*m_+j,b_*m_+q,b_*m_+j)]
        t=np.array(f);v,t=solda(v,t,1e6);return v,vira_fora(v,t)
    bico=lambda s_:.010*sm(.72,1.0,s_)**1.5
    S1=placa(.0045,lambda s_:.011+bico(s_)*.8-.011*sm(.30,.42,s_),lambda s_:.0225-.004*sm(.28,.45,s_)+bico(s_)*.45);S2=placa(.0040,lambda s_:0*s_,lambda s_:.0125+0*s_,0,.285,40)
    pal=placa(-.004,lambda s_:.0235-.004*sm(.28,.45,s_),lambda s_:.0255-.004*sm(.28,.45,s_),0,.9,24)
    um=lambda v,c:np.repeat([c],len(v),0).astype(float)
    return [('cabedal',vv,tt,cc,820),('alca',al,at_,ac,190),('lingua',lv,lt,um(lv,(.92,0,0)),60),('vira',*S1,um(S1[0],(1,0,0)),300),('salto',*S2,um(S2[0],(.9,0,0)),110),('palmilha',*pal,um(pal[0],(.5,0,0)),40)]
def pecas():
    """Tudo em pe; cada peca diz a junta que segue, ou o ponto do cardigan onde esta costurada."""
    Q=[]
    def poe(nome,mat,v,t,alvo,junta=None,cor=None,pano=None): Q.append(dict(nome=nome,mat=mat,v=v,t=t,alvo=alvo,junta=junta,cor=cor,pano=pano))
    for s,w in (('d',-1),('e',1)):
        for n,v,t,c,al in sapato():
            v=v*[1,1,1] if s=='d' else v*[-1,1,1];t=t if s=='d' else t[:,::-1];g=math.radians(7*w);R=np.array([[math.cos(g),-math.sin(g),0],[math.sin(g),math.cos(g),0],[0,0,1]]);poe(n+'_'+s,'couro' if n not in('vira','salto') else 'sola',v@R.T+[TORN[0]*-w+w*.004,TORN[1],0],t,al,'pe_'+s,c)
    # colarinho: pe e aba dobrada, pontas na frente, beirada roida
    nu,nv=221,34;ph=np.linspace(-np.pi+.085,np.pi-.085,nu);vv=np.linspace(0,1,nv);P_,V_=np.meshgrid(ph,vv,indexing='ij');fr_=np.abs(P_)/np.pi       # 0 atras, 1 na frente
    topo=1.546-.040*sm(.45,1,fr_);rx,ry=.0560,.0540;bx=np.sin(P_)*rx;by=.002+np.cos(P_)*ry
    comp=.046+.017*sm(.55,.97,fr_);cai=V_*comp;ab=.0045*np.sin(np.minimum(V_*9,np.pi/2))+.24*cai+.20*cai*sm(.6,1,fr_);ox,oy=np.sin(P_),np.cos(P_)*.9
    aba=np.stack([bx+ox*ab+np.sign(bx)*.020*V_*sm(.84,1,fr_),by+oy*ab-.004*sm(.8,1,fr_)*V_,topo+.0022*np.sin(np.minimum(V_*9,np.pi))-cai*.93],-1);aba[...,0]+=.0012*fbm(P_*3,V_*3,2);aba[...,2]+=.0016*fbm(P_*4,V_*2,5)
    at=np.stack([P_*.062,cai],-1).reshape(-1,2);f=(comp*(1-V_)).reshape(-1)-.0035-.0045*fbm(at[:,0]/.008,at[:,1]/.02,7)-.0085*np.maximum(0,fbm(at[:,0]/.021,0*at[:,0],9))-.0025*fbm(at[:,0]/.0028,at[:,1]/.01,8)
    v=aba.reshape(-1,3);t=grade(nu,nv);t=t if (normais(v,t)*np.c_[v[:,0],v[:,1],0*v[:,0]]).sum(1).mean()>0 else t[:,::-1]
    for bu in ((.045,.030,.0045),(-.058,.026,.0038),(-.010,.022,.003),(.082,.040,.0035)): f=np.minimum(f,np.hypot(at[:,0]-bu[0]*1.0,(at[:,1]-bu[1])*.6)-bu[2]-.002*fbm(at[:,0]/.003,at[:,1]/.003,3))
    v,t,at2=corta(v,t,f,np.c_[at,f]);v,t,at2=tira_ilhas(v,t,300,at2);v,t=grossa(v,t,.0016);poe('aba','camisa',v,t,620,'torax',np.r_[at2,at2])
    V2=np.linspace(0,1,10);P2,W2=np.meshgrid(ph,V2,indexing='ij');f2=np.abs(P2)/np.pi;pe_=np.stack([np.sin(P2)*(rx-.0025),.002+np.cos(P2)*(ry-.0025),1.5455-.040*sm(.45,1,f2)-W2*.036],-1).reshape(-1,3);t=grade(nu,10);t=t if (normais(pe_,t)*np.c_[pe_[:,0],pe_[:,1],0*pe_[:,0]]).sum(1).mean()>0 else t[:,::-1];a2=np.stack([P2*.062,W2*.036,.01+0*P2],-1).reshape(-1,3);v,t=grossa(pe_,t,.0014);poe('pe_gola','camisa',v,t,190,'torax',np.r_[a2,a2])
    # gravata: no e pala
    zz=np.linspace(1.470,1.318,60);aa=np.linspace(-1,1,31);Z_,A_=np.meshgrid(zz,aa,indexing='ij');lg=np.interp(Z_,[1.26,1.35,1.42,1.455,1.47],[.0235,.0215,.0165,.0118,.0108]);yf=TRONCO(Z_.ravel())[1].reshape(Z_.shape)
    g=np.stack([A_*lg+.0015*np.sin((1.47-Z_)*22),yf+.0070-.0042*np.sqrt(np.maximum(0,1-A_**2))*sm(1.33,1.37,Z_)-.0042*sm(1.34,1.40,Z_)+.010*(A_*lg/.03)**2*.6-.0022*np.exp(-(A_/.22)**2)*-np.exp(-((Z_-1.452)/.018)**2)+.0009*fbm(A_*1.5,Z_*28,4),Z_],-1).reshape(-1,3);t=grade(60,31);t=t if normais(g,t)[:,1].mean()<0 else t[:,::-1];v,t=grossa(g,t,.0022);poe('pala','gravata',v,t,210,'torax',np.zeros((len(v),3)))
    th=np.linspace(0,2*np.pi,49)[:-1];hz=np.linspace(-1,1,26);H_,T_=np.meshgrid(hz,th,indexing='ij');la_=np.interp(H_,[-1,-.9,0,.85,1],[.0095,.0108,.0135,.0168,.0150]);pr=np.interp(H_,[-1,-.85,0,.85,1],[.0052,.0072,.0086,.0078,.0055])
    ce=lambda q:np.sign(q)*np.abs(q)**.75
    k=np.stack([ce(np.cos(T_))*la_+.0012*H_,ce(np.sin(T_))*pr+.0006*np.sin(T_*3+H_*5)-.0008*np.exp(-((np.cos(T_)-.35-.3*H_)/.08)**2)*(np.sin(T_)<0),H_*.0155],-1).reshape(-1,3);t=grade(26,48,True);n0=len(k);k=np.r_[k,[[0,0,-.0155],[0,0,.0155]]];t=np.r_[t,[(j,(j+1)%48,n0) for j in range(48)],[(25*48+(j+1)%48,25*48+j,n0+1) for j in range(48)]];t=vira_fora(k,t);k=k@Rot.from_euler('x',14,degrees=True).as_matrix().T+[0,-.0645,1.4685];poe('no','gravata',k,t,170,'torax',np.zeros((len(k),3)))
    # botoes: quatro na vista e o quinto na barra da aba esquerda
    v,t=torno([(0,.0012),(.0045,.0012),(.0058,.0016),(.0068,.0030),(.0080,.0030),(.0088,.0018),(.0088,.0),(.0080,-.0010),(0,-.0010)],48)
    for i,(x,z) in enumerate([fr([p])[0] for p in ((535,812),(530,935),(525,1037),(523,1143),(546,1322))]): poe(f'botao{i}','botao',v@np.diag([1,1,1.25]),t,58,None,np.c_[v[:,:2],0*v[:,0]],(x if i==4 else 0.0012*(-1)**i,z))
    # broche em leque: nove varetas esmaltadas com filete dourado
    V=[];F=[];C=[];n=0
    for i,a in enumerate(np.radians(np.linspace(-74,74,9))):
        L=.0188+.0032*math.cos(a);q=np.linspace(0,1,14);e=np.linspace(-1,1,13);Q_,E_=np.meshgrid(q,e,indexing='ij');w=.0005+.0027*Q_**.9*np.sqrt(np.maximum(0,1-np.maximum(0,(Q_-.84)/.165)**2));h=.0010+.0022*np.sqrt(np.maximum(0,1-E_**2))*(.5+.5*Q_)-.0006*(np.abs(E_)<.62)*(Q_>.15)*(Q_<.93)
        x=E_*w;y=.002+Q_*L;v=np.stack([x*math.cos(a)+y*math.sin(a),-x*math.sin(a)+y*math.cos(a),h],-1).reshape(-1,3);t=grade(14,13);t=t if normais(v,t)[:,2].mean()>0 else t[:,::-1];v,t=grossa(v,t,.0016,np.repeat([[0,0,1.]],len(v),0));V.append(v);F.append(t+n);n+=len(v);es=((np.abs(E_)<.62)&(Q_>.15)&(Q_<.93)).astype(float).ravel();C.append(np.r_[es,0*es])
    for z_,r1,yc in ((.0030,.0034,.0005),(.0024,.0021,-.0038)): v,t=torno([(0,z_),(r1*.6,z_*.9),(r1,z_*.4),(r1,-.0005),(0,-.0005)],20);V.append(v+[0,yc,0]);F.append(t+n);n+=len(v);C.append(np.zeros(len(v)))
    v=np.concatenate(V);poe('broche','broche',v*[1.02,1.02,1]-[0,.010,0],np.concatenate(F),230,None,np.c_[np.concatenate(C),v[:,:2]],fr([(692,722)])[0])
    # relogio no punho esquerdo
    P={p['nome']:p for p in pega('ossos')['P']};zc=.957;pts=np.concatenate([P[k]['v'] for k in ('ulna_e','radio_e')]);pts=pts[np.abs(pts[:,2]-zc)<.014];ei=un(-(esp(PUNHO)-esp(COTOV)));c=pts.mean(0);c[2]=zc
    d=un(np.array([.80,-.60,0]));d=un(d-ei*(d@ei));l_=np.cross(ei,d);q=pts-c;rd=np.abs(q@d).max()+.0022;rl=np.abs(q@l_).max()+.0022;a=np.linspace(0,2*np.pi,97)[:-1];B=[];lar=.0088
    for lado in (0,1):
        for hh in np.linspace(-1,1,9): o=lado*.0019+(.0003*(1-hh**8) if lado else 0);B.append(c+np.outer(np.cos(a)*(rd+o),d)+np.outer(np.sin(a)*(rl+o),l_)+ei*hh*lar)
    B=np.array(B);B[9:]=B[9:][::-1];v=np.r_[B.reshape(-1,3),B[0]];t=grade(19,96,True);v,t=solda(v,t,1e6);t=t if (normais(v,t)*(v-c-np.outer((v-c)@ei,ei))).sum(1).mean()>0 else t[:,::-1];poe('pulseira','couro',v,t,190,'ante_e',np.repeat([[1.,0,0]],len(v),0))
    M=np.c_[np.cross(ei,d),ei,d];cx=c+d*(rd+.0008)
    v,t=torno([(0,-.0005),(.0150,-.0005),(.0172,.0012),(.0176,.0040),(.0172,.0062),(.0158,.0074),(.0149,.0070),(.0146,.0060),(0,.0060)],64);poe('caixa','relogio',v@M.T+cx,t,230,'ante_e',np.c_[v[:,:2],(np.hypot(v[:,0],v[:,1])<.0147)*(v[:,2]>.005)*1.])
    v,t=torno([(0,.0206),(.0017,.0206),(.0021,.0198),(.0021,.0172),(0,.0172)],14);v=v[:,[2,1,0]]*[1,1,1]+[0,0,.0034];t=vira_fora(v,t);poe('coroa','latao',v@M.T+cx,t,40,'ante_e',0*v)
    for i,sy in enumerate((1,-1)): v,t=caixote((-.0095,.0095),sorted((sy*.0125,sy*.0195)),(-.0006,.0030));
    for g in (-.45,.65):                                                   # ponteiros
        v,t=caixote((-.00055,.00055),(-.002,.0112 if g>0 else .0078),(.0060,.0066));R=Rot.from_euler('z',g*2).as_matrix();poe(f'ponteiro{g}','ponteiro',(v@R.T)@M.T+cx,t,12,'ante_e',0*v)
    for p in Q: p['lv'],p['lt']=menos(p['v'],p['t'],p['alvo'])
    guarda('pecas',dict(Q=Q));print('pecas',len(Q),'triangulos',sum(len(p['lt']) for p in Q),{p['nome']:len(p['lt']) for p in Q})
def quadro(v,t,xn,p):
    """Base ortonormal do pano no ponto p (x,z de pe, lado da frente): origem, direita, cima, fora; em pe e na pose."""
    N0=normais(v,t);c=np.where(N0[:,1]<-.2)[0];i=c[np.argsort(np.hypot(v[c,0]-p[0],v[c,2]-p[1]))[:14]]
    def b(x):
        o=x[i].mean(0);n=un(normais(x,t)[i].mean(0));r=v[i]-v[i].mean(0);q=x[i]-o;H=r.T@q;S_,_,Vt=np.linalg.svd(H);A=Vt.T@np.diag([1,1,np.sign(np.linalg.det(Vt.T@S_.T))])@S_.T;up=A@np.array([0,0,1.]);up=un(up-n*(up@n));return o,np.c_[np.cross(up,n),up,n]
    return b(xn)
def poe_pecas(G,R,D,k='v'):
    """Pecas duras na pose: as de osso seguem a junta, as costuradas seguem o pano."""
    r=[]
    for p in pega('pecas')['Q']:
        v=p[k]
        if p['pano'] is None: v=aplica(G,p['junta'],v)
        else: o,M=quadro(R['cardigan']['v'],R['cardigan']['t'],D['cardigan'],p['pano']);v=v@M.T+o+M[:,2]*.0042
        r.append((p,v))
    return r

# ---------------------------------------------------------------- pano (XPBD): gravidade, estica pouco, dobra, bate nos ossos, na camara e nas outras camadas
import numba as nb
@nb.njit(cache=True,fastmath=True)
def _amostra(G,o,h,p):
    a=(p-o)/h;i=int(a[0]);j=int(a[1]);k=int(a[2])
    if a[0]<1 or a[1]<1 or a[2]<1 or i>=G.shape[0]-2 or j>=G.shape[1]-2 or k>=G.shape[2]-2: return 1.,0.,0.,0.
    u=a[0]-i;v=a[1]-j;w=a[2]-k;c=G[i:i+2,j:j+2,k:k+2];d=0.;gx=0.;gy=0.;gz=0.
    for x in range(2):
        for y in range(2):
            for z in range(2):
                q=c[x,y,z];X=u if x else 1-u;Y=v if y else 1-v;Z=w if z else 1-w;d+=q*X*Y*Z
                gx+=(1 if x else -1)*q*Y*Z;gy+=(1 if y else -1)*q*X*Z;gz+=(1 if z else -1)*q*X*Y
    n=(gx*gx+gy*gy+gz*gz)**.5+1e-9;return d,gx/n,gy/n,gz/n
@nb.njit(cache=True,fastmath=True)
def _passo(x,v,w,E,L,ce,B,Lb,cb,alvo,ka,G,o,h,esp,dt,n,atrito,cam,am,par,Lp):
    N=len(x);ant=x.copy();g=-9.8*dt
    for s in range(n):
        for i in range(N):
            if w[i]==0: continue
            v[i,2]+=g
            for c in range(3): v[i,c]*=am;ant[i,c]=x[i,c];x[i,c]+=v[i,c]*dt
        for q in range(len(E)):
            a,b=E[q];d=x[a]-x[b];l=(d[0]*d[0]+d[1]*d[1]+d[2]*d[2])**.5+1e-12;t=(l-L[q])/(w[a]+w[b]+ce/dt/dt)/l
            for c in range(3): x[a,c]-=w[a]*t*d[c];x[b,c]+=w[b]*t*d[c]
        for q in range(len(B)):
            a,b=B[q];d=x[a]-x[b];l=(d[0]*d[0]+d[1]*d[1]+d[2]*d[2])**.5+1e-12;t=(l-Lb[q])/(w[a]+w[b]+cb/dt/dt)/l
            for c in range(3): x[a,c]-=w[a]*t*d[c];x[b,c]+=w[b]*t*d[c]
        for q in range(len(par)):                                         # pano com pano
            a,b=par[q];d=x[a]-x[b];l=(d[0]*d[0]+d[1]*d[1]+d[2]*d[2])**.5+1e-12
            if l<Lp:
                t=(l-Lp)*.5/l
                for c in range(3): x[a,c]-=t*d[c]*(w[a]>0);x[b,c]+=t*d[c]*(w[b]>0)
        for i in range(N):
            if w[i]==0: continue
            if ka[i]>0:
                k=ka[i]
                for c in range(3): x[i,c]+=k*(alvo[i,c]-x[i,c])
            toca=False;d,a,b,c_=_amostra(G,o,h,x[i])
            if d<esp:
                m=min(esp-d,.004);x[i,0]+=m*a;x[i,1]+=m*b;x[i,2]+=m*c_;toca=True
            if cam[0]>0:
                if x[i,1]>cam[1]-esp and abs(x[i,0])<cam[2]+.01 and x[i,2]>cam[3]: x[i,1]=cam[1]-esp;toca=True
                r=(x[i,0]**2+x[i,1]**2)**.5
                if r>cam[4]-esp: x[i,0]*=(cam[4]-esp)/r;x[i,1]*=(cam[4]-esp)/r;toca=True
                if x[i,2]<cam[5]+esp: x[i,2]=cam[5]+esp;toca=True
            f=1-atrito if toca else 1.
            for c in range(3): v[i,c]=(x[i,c]-ant[i,c])/dt*f
            if toca:
                for c in range(3): x[i,c]=ant[i,c]+(x[i,c]-ant[i,c])*(1-atrito*.5)
def campo(pecas,lo,hi,h=.004,faixa=.028):
    """Distancia com sinal aos ossos (v,t) ja na pose, numa grade."""
    pts=[];nor=[]
    for v,t in pecas:
        a=area(v,t);n=int(a.sum()/.0016**2)+30;r=np.random.default_rng(1);f=r.choice(len(t),n,p=a/a.sum());b=r.random((n,2));q=b.sum(1)>1;b[q]=1-b[q];N=normais(v,t);c=np.c_[1-b.sum(1),b]
        pts.append((v[t[f]]*c[:,:,None]).sum(1));nor.append(un((N[t[f]]*c[:,:,None]).sum(1)))
    pts=np.concatenate(pts);nor=np.concatenate(nor);lo=np.array(lo);n=[int((b-a)/h)+1 for a,b in zip(lo,hi)];G=np.full(n,faixa,'f4')
    k=np.round((pts-lo)/h).astype(int);ok=((k>=0)&(k<np.array(n))).all(1);M=np.zeros(n,bool);M[tuple(k[ok].T)]=True
    from scipy.ndimage import binary_dilation
    M=binary_dilation(M,iterations=int(faixa/h));I=np.argwhere(M);g=I*h+lo;d,j=cKDTree(pts).query(g,workers=4);s=((g-pts[j])*nor[j]).sum(1);G[M]=np.where(s<0,-d,d);return G,lo,h
def arestas(v0,t,pula=True):
    e=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]);op=t[:,[2,0,1]].T.ravel();s=np.sort(e,1);o=np.lexsort((s[:,1],s[:,0]));s,op=s[o],op[o];ig=(s[1:]==s[:-1]).all(1);B=np.c_[op[:-1][ig],op[1:][ig]];E=np.unique(s,axis=0)
    r=np.random.default_rng(3);E=E[r.permutation(len(E))];B=B[r.permutation(len(B))];B=B[B[:,0]!=B[:,1]];c=lambda A:np.linalg.norm(v0[A[:,0]]-v0[A[:,1]],axis=1);return E.astype(np.int64),c(E),B.astype(np.int64),c(B)
def pesos(nome,v,a):
    """Peso de cada junta para levar a roupa junto com o corpo antes de ela cair."""
    x,y,z=v.T;W={}
    def soma(j,w): W[j]=W.get(j,0)+w
    if nome in('calca',):
        d=sm(-.03,.03,-x) ;c=sm(.99,.86,z);soma('bacia',1-c)
        for s,l in (('d',d),('e',1-d)): k=sm(.60,.48,z);p=sm(.17,.09,z)*0;soma('femur_'+s,c*l*(1-k));soma('tibia_'+s,c*l*k)
        return W
    man=a[:,2] if nome=='cardigan' else 0*x
    for s,l in (('d',-1),('e',1)):
        b=np.clip(sm(.105,.175,l*x)*sm(1.30,1.40,z)+man*sm(1.42,1.33,z)*(l*x>0)+man*.0,0,1)*(l*x>0);b=np.maximum(b,man*(l*x>0)*sm(.125,.165,l*x));c=sm(1.195,1.115,z)*man
        soma('umero_'+s,b*(1-c));soma('ante_'+s,b*c);W['_r']=W.get('_r',1)-b
    R=W.pop('_r');t=sm(1.10,1.27,z);b=sm(1.12,1.0,z);soma('torax',R*t);soma('bacia',R*(1-t)*b);soma(('lombar',2),R*(1-t)*(1-b));return W
def veste(nome,v,a,G):
    W=pesos(nome,v,a);r=0;tot=0
    for j,w in W.items(): w=np.broadcast_to(w,len(v));r=r+w[:,None]*aplica(G,j,v);tot=tot+w
    return r/tot[:,None]
def fio_em_queda(nome,R,Gm,jogo,ossos_,extra,quadros,cfg):
    d=R[nome];v0,t,a=d['v'],d['t'],d['a'];E,L,B,Lb=arestas(v0,t);N=len(v0);x=veste(nome,v0,a,Gm);alvo=x.copy();v=np.zeros_like(x);w=np.ones(N)
    if nome=='cardigan':
        for A_,M_ in ((E,L),(B,Lb)): d_=un(v0[A_[:,0]]-v0[A_[:,1]]);M_*=1+.085*np.abs(d_[:,2])**2*(a[A_[:,0],2]>.5)*sm(1.36,1.26,v0[A_[:,0],2])
    G,o,h=campo(ossos_,x.min(0)-.06,x.max(0)+.06)
    if not jogo: cfg=dict(cfg,forma_fim=cfg['forma_fim']*12,folga=1.0)
    if extra is not None:                                                  # camada de baixo: espessura sem sinal
        from scipy.ndimage import binary_dilation
        M=np.zeros(G.shape,bool);k=np.round((extra-o)/h).astype(int);ok=((k>=0)&(k<np.array(G.shape))).all(1);M[tuple(k[ok].T)]=True;I=np.argwhere(binary_dilation(M,iterations=4));dd,_=cKDTree(extra).query(I*h+o,workers=4);G[tuple(I.T)]=np.minimum(G[tuple(I.T)],dd-.0005)
    C=CAMARA;cam=np.array([1.*jogo,C['encosto'],C['meia'],C['z0'],C['raio'],C['piso']]);ka0=cfg['preso'](v0,a);esp_=cfg['esp'];sub=12;dt=1/60/sub*1.
    for q in range(quadros):
        if q%3==0:
            p=cKDTree(x).query_pairs(.0045,output_type='ndarray');
            if len(p): p=p[np.linalg.norm(v0[p[:,0]]-v0[p[:,1]],axis=1)>.011]
            p=p.reshape(-1,2).astype(np.int64)
        solto=sm(0,cfg.get('solta',25),q);ka=np.maximum(ka0,cfg['forma']*(1-solto)+cfg['forma_fim']*solto)
        _passo(x,v,w,E,L*cfg['folga'],cfg['ce'],B,Lb*cfg['folga'],cfg['cb'],alvo,ka,G,o,h,esp_,dt,sub,cfg['atrito'],cam,.9985 if q<quadros*.7 else .985,p,.0042)
    es=np.linalg.norm(x[E[:,0]]-x[E[:,1]],axis=1)/L;dd=np.array([_amostra(G,o,h,p)[0] for p in x]);print(nome,'estica p50/p95/max',np.percentile(es,[50,95,100]).round(3),'dentro do osso',int((dd<0).sum()),'de',N,'veloc',np.abs(v).mean().round(4));return x
CFG=dict(camisa=dict(esp=.0035,ce=2e-8,cb=4e-6,folga=1.02,forma=.02,forma_fim=.0006,atrito=.5,preso=lambda v,a:.05*sm(1.36,1.48,v[:,2])+.05*sm(1.30,1.36,v[:,2])*sm(.085,.06,np.abs(v[:,0]))*(v[:,1]<0)),
 calca=dict(esp=.0045,ce=1e-8,cb=1.2e-6,folga=1.015,forma=.02,forma_fim=.0004,atrito=.45,preso=lambda v,a:.05*sm(.93,.985,v[:,2])),
 cardigan=dict(esp=.0055,ce=3e-8,cb=1.5e-6,folga=1.006,forma=.02,forma_fim=.0004,atrito=.5,preso=lambda v,a:.03*sm(1.44,1.49,v[:,2])+.02*(a[:,2]>.5)*sm(1.085,1.045,v[:,2])))
def posados(P,G,k='v'): return [(aplica(G,p['junta'],p[k]),p['lt'] if k=='lv' else p['t']) for p in P]
def cai(quais=('pe','jogo')):
    P=pega('ossos')['P'];acha_dedos(P);R=pega('roupa');D={}
    for q in quais:
        G=posa(pose_jogo() if q=='jogo' else pose_pe());jogo=q=='jogo';O_=posados([p for p in P if p['nome'][:5]!='dente'],G);n=90 if jogo else 40;r={}
        mao=[o for o,p in zip(O_,[p for p in P if p['nome'][:5]!='dente']) if not (p['nome'][-1]=='d' and p['nome'][:4] in('dedo','meta') or p['nome'][:5]=='carpo' and jogo)]
        dur=[(aplica(G,p['junta'],p['v']),p['t']) for p in pega('pecas')['Q'] if p['pano'] is None and p['nome'][:4] in('cabe','alca','vira','salt','puls','caix')];mao+=dur
        r['calca']=fio_em_queda('calca',R,G,jogo,mao,None,n,CFG['calca'])
        r['camisa']=fio_em_queda('camisa',R,G,jogo,mao,r['calca'],n,CFG['camisa'])
        baixo=np.concatenate([r['camisa'],r['calca']]+[aplica(G,p['junta'],p['v']) for p in pega('pecas')['Q'] if p['mat'] in('gravata','camisa')]);r['cardigan']=fio_em_queda('cardigan',R,G,jogo,mao,baixo,n,CFG['cardigan'])
        guarda('queda_'+q,r);guarda('pecas_'+q,{p['nome']:(v,p['t'],COR_CINZA[p['mat']]) for p,v in poe_pecas(G,R,r)})
COR_CINZA=dict(couro=(.10,.035,.025),sola=(.05,.035,.03),camisa=(.6,.55,.42),gravata=(.03,.035,.06),botao=(.12,.05,.03),broche=(.75,.65,.4),relogio=(.8,.6,.25),latao=(.8,.6,.25),ponteiro=(.02,.02,.02))
def cai_pe(): cai(('pe',))
def cai_jogo(): cai(('jogo',))

# ---------------------------------------------------------------- montagem: fiapos, malha enxuta, espessura, o que aparece, UV
ESPES=dict(cardigan=.0034,calca=.0016,camisa=.0011);ALVO=dict(cardigan=5850,calca=4050,camisa=1300)
def no_alto(v,t,q,nq=None):
    """Ponto mais perto da malha cheia: triangulo e pesos."""
    c=v[t].mean(1);_,k=cKDTree(c).query(q,k=14,workers=4);k=k.reshape(len(q),-1);T_=v[t[k]];a,b,d=T_[:,:,0],T_[:,:,1],T_[:,:,2];e0,e1=b-a,d-a;r=q[:,None]-a;D=lambda x,y:(x*y).sum(-1)
    A,B,C_=D(e0,e0),D(e0,e1),D(e1,e1);E_,F_=D(r,e0),D(r,e1);de=np.maximum(A*C_-B*B,1e-20);u=np.clip((C_*E_-B*F_)/de,0,1);w=np.clip((A*F_-B*E_)/de,0,1);z=u+w;m=z>1;zz=np.maximum(z,1e-9);u=np.where(m,u/zz,u);w=np.where(m,w/zz,w)
    dd=((a+e0*u[...,None]+e1*w[...,None]-q[:,None])**2).sum(-1);ds=dd if nq is None else dd+1e-4*(1-(un(np.cross(e0,e1))*nq[:,None]).sum(-1));j=ds.argmin(1);i=np.arange(len(q));u,w=u[i,j],w[i,j];return t[k[i,j]],np.c_[1-u-w,u,w],np.sqrt(dd[i,j])
def enxuga(x,t,n,h=.008):
    """Menos triangulos no pano. Muros provisorios na beirada seguram o desenho dos rasgos; depois os muros saem."""
    import fast_simplification as fs
    N=normais(x,t);e=beira(t);m=len(x);A=np.concatenate([x,x+N*h,x-N*h]);W=np.concatenate([np.c_[e[:,1],e[:,0],e[:,0]+m],np.c_[e[:,1],e[:,0]+m,e[:,1]+m],np.c_[e[:,0],e[:,1],e[:,1]+2*m],np.c_[e[:,0],e[:,1]+2*m,e[:,0]+2*m]]);A,F=limpa(A,np.concatenate([t,W]));al=int(n*2.2)
    for k in range(5):
        a,b=fs.simplify(A.astype('f4'),F.astype('i4'),target_count=al,agg=3);a,b=solda(a.astype(float),b);g=un(np.cross(a[b[:,1]]-a[b[:,0]],a[b[:,2]]-a[b[:,0]]));ti,w,d=no_alto(x,t,a[b].mean(1));g=(g*un((N[ti]*w[:,:,None]).sum(1))).sum(1)
        da=no_alto(x,t,a)[2];dv=da[b].max(1);s=((dv<.0034)&(g>.30))|((d<.0014)&(dv<.0045)&(g>.1));
        if abs(s.sum()-n)<n*.03: break
        al=int(al*n/max(s.sum(),1))
    return tira_ilhas(*limpa(a,b[s])[:2],3)
def fiapos(nome,x,t,a,v0,n,cmin,cmax,raio,r,G=None):
    """Fios soltos que saem da beirada e pendem. Devolve tubos de tres lados e, para cada vertice, o fio e a posicao nele."""
    e=beira(t);f=a[:,-1];c=(x[e[:,0]]+x[e[:,1]])/2;L=np.linalg.norm(x[e[:,0]]-x[e[:,1]],axis=1);N=normais(x,t);viz=np.zeros_like(x);np.add.at(viz,t.ravel(),np.repeat(x[t].mean(1),3,0));q=np.bincount(t.ravel(),minlength=len(x))[:,None];para_fora=un(x-viz/np.maximum(q,1))
    liso=(a[e[:,0],3]<.004) if nome!='camisa' else a[e[:,0],1]>1.49;baixo=np.clip(.25-para_fora[e[:,0],2],.05,1.2);p=L*baixo*~liso;i=r.choice(len(e),n,p=p/p.sum(),replace=False);V=[];F=[];U=[];base=[];m=0;S=3
    for k,j in enumerate(i):
        d=un(.55*para_fora[e[j,0]]+.12*N[e[j,0]]+np.array([0,0,-.55])+r.normal(0,.26,3));C_=cmin+(cmax-cmin)*r.random()**1.9;P=[c[j]-d*.003];h=C_/S;lado=r.normal(0,1,3);lado[2]*=.2;lado=un(lado)
        for s_ in range(S): d=un(d*.50+np.array([0,0,-1.])*.58+lado*r.normal(0,.30));P.append(P[-1]+d*h)
        P=np.array(P);T_=un(np.gradient(P,axis=0));A=un(np.cross(T_,[.31,.92,.11]));B=np.cross(T_,A);ra=raio*(.75+.6*r.random())*np.array([1.7,1.0,.75,.12]);an=np.arange(3)*2*np.pi/3
        W=P[:,None]+(A[:,None]*np.cos(an)[None,:,None]+B[:,None]*np.sin(an)[None,:,None])*ra[:,None,None];V.append(W.reshape(-1,3));F.append(grade(S+1,3,True)[:, [0,2,1]]+m);m+=3*(S+1)
        cc=r.random();U.append(np.stack(np.meshgrid(np.linspace(0,1,S+1),(np.arange(3)/3),indexing='ij'),-1).reshape(-1,2)*[1,.06]+[0,cc*.92]);base+=[e[j,0]]*(3*(S+1))
    V,F=np.concatenate(V),np.concatenate(F);return V,F,np.concatenate(U),np.array(base)
def visivel(V,F,nd=56):
    """Triangulos que algum raio de fora alcanca."""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector as RI
    r=RI(trimesh.Trimesh(V,F,process=False));g=np.arange(nd)+.5;ph=np.arccos(1-2*g/nd);th=np.pi*(1+5**.5)*g;D=np.c_[np.cos(th)*np.sin(ph),np.sin(th)*np.sin(ph),np.cos(ph)];T_=V[F];n=un(np.cross(T_[:,1]-T_[:,0],T_[:,2]-T_[:,0]));ok=np.zeros(len(F),bool)
    for b in ((1/3,1/3,1/3),(.8,.1,.1),(.1,.8,.1),(.1,.1,.8)):
        o=(T_*np.array(b)[None,:,None]).sum(1)+n*3e-4
        for d in D:
            i=np.where(~ok&(n@d>.02))[0]
            if len(i): ok[i[~r.intersects_any(o[i],np.repeat(d[None],len(i),0))]]=True
    return ok
def monta():
    import xatlas
    P=pega('ossos')['P'];acha_dedos(P);R=pega('roupa');D=pega('queda_jogo');Dp=pega('queda_pe');G=posa(pose_jogo());Gp=posa(pose_pe());A=[]                      # partes: posicao na pose, em pe solto (sem pose), em pe posado
    def junta(nome,mat,x,xp,x0,t,dens,hi,extra=None): A.append(dict(nome=nome,mat=mat,x=x,xp=xp,x0=x0,t=t,dens=dens,hi=hi,extra=extra))
    for p in P:
        n=p['nome'];d=1.45 if n in('cranio','mandibula') or n[:5]=='dente' else 1.15 if n[:4] in('dedo','meta') or n[:5]=='carpo' or (n[0]=='C') else .74
        junta(n,'dente' if n[:5]=='dente' else 'osso',aplica(G,p['junta'],p['lv']),aplica(Gp,p['junta'],p['lv']),p['lv'],p['lt'],d,('osso',n))
    dens=dict(couro=1.1,sola=.8,camisa=1.15,gravata=1.1,botao=2.,broche=2.6,relogio=2.4,latao=2.,ponteiro=1.5)
    for (p,x),(_,xp) in zip(poe_pecas(G,R,D,'lv'),poe_pecas(Gp,R,Dp,'lv')): junta(p['nome'],p['mat'],x,xp,p['lv'],p['lt'],dens[p['mat']],('peca',p['nome']))
    for nome in ('cardigan','calca','camisa'):
        v0,t,a=R[nome]['v'],R[nome]['t'],R[nome]['a'];x,xp=D[nome],Dp[nome];lv,lt=enxuga(x,t,ALVO[nome]);ti,w,dd=no_alto(x,t,lv,normais(lv,lt));q=lambda X:(X[ti]*w[:,:,None]).sum(1);N=normais(lv,lt);Np=normais(q(xp),lt);e=ESPES[nome]
        x_,xp_=lv,q(xp);d=dict(cardigan=1.2,calca=.92,camisa=.9)[nome]
        junta(nome,nome,x_+N*e*.5,xp_+Np*e*.5,q(v0),lt,d,('pano',nome),dict(lado='fora'))
        if nome!='cardigan':
            bo=np.zeros(len(lv),bool);bo[beira(lt).ravel()]=True;af=np.where(bo,0,1.)[:,None];A[-1]['x']=x_+N*e*.5*af;A[-1]['xp']=xp_+Np*e*.5*af;junta(nome+'_dentro',nome,x_-N*e*.5*af,xp_-Np*e*.5*af,q(v0),lt[:,::-1],d*.42,('pano',nome),dict(lado='dentro'));continue
        lv,lt=enxuga(x,t,ALVO[nome]*.45);ti,w,dd=no_alto(x,t,lv,normais(lv,lt));N=normais(lv,lt);Np=normais(q(xp),lt);junta(nome+'_dentro',nome,lv-N*e*.5,q(xp)-Np*e*.5,q(v0),lt[:,::-1],d*.42,('pano',nome),dict(lado='dentro'))
    V=np.concatenate([a['x'] for a in A]);o=np.cumsum([0]+[len(a['x']) for a in A]);F=np.concatenate([a['t']+k for a,k in zip(A,o)]);Vp=np.concatenate([a['xp'] for a in A]);t0=time.time()
    vj,vp=visivel(V,F),visivel(Vp,F);f=np.cumsum([0]+[len(a['t']) for a in A]);print('visiveis',vj.sum(),'na pose;',vp.sum(),'em pe; de',len(F),round(time.time()-t0,1),'s')
    at=xatlas.Atlas();lista=[]
    for a,i,j in zip(A,f[:-1],f[1:]):
        a['vis']=vj[i:j];k=vj[i:j]|vp[i:j]
        # tira serrilhado da selecao: quem tem dois vizinhos visiveis fica
        if a['mat'] in('cardigan','calca') and a['extra'] is not None and a['extra']['lado']=='fora': k[:]=True
        a['t']=a['t'][k];a['vis']=a['vis'][k]
        if not len(a['t']): continue
        u,inv=np.unique(a['t'],return_inverse=True);a['x'],a['xp'],a['x0']=a['x'][u],a['xp'][u],a['x0'][u];a['t']=inv.reshape(-1,3);lista.append(a)
    for a in lista: at.add_mesh((a['x0']*a['dens']).astype('f4'),a['t'].astype('u4'))
    for k in range(3): at.add_mesh(np.array([[0,0,k],[.085,0,k],[.085,.040,k],[0,.040,k]],'f4'),np.array([[0,1,2],[0,2,3]],'u4'))          # faixa dos fiapos
    co_,po=xatlas.ChartOptions(),xatlas.PackOptions();co_.max_cost=6.;co_.normal_deviation_weight=1.2;co_.max_iterations=1;po.padding=4;po.texels_per_unit=1150.;po.resolution=0;at.generate(co_,po);W_=max(at.width,at.height);print('atlas',at.width,at.height,'ocupacao',round(at.utilization,3),'ilhas',at.chart_count,'texel mm',round(1000*W_/1150/2048,3))
    for i,a in enumerate(lista):
        vm,ft,uv=at[i];uv=uv*[at.width/W_,at.height/W_];a['uv']=uv;a['t']=ft.astype(int);
        for k in ('x','xp','x0'): a[k]=a[k][vm]
        a['vm']=vm
    fx=[];
    for k in range(3): vm,ft,uv=at[len(lista)+k];uv=uv*[at.width/W_,at.height/W_];q=np.empty((4,2));q[vm]=uv;fx.append(q)
    # beiradas do pano: face entre fora e dentro, com a cor do texel vizinho
    for nome in ('cardigan',):
        a=next(b for b in lista if b['nome']==nome);e=ESPES[nome];x,t,uv,vm=a['x'],a['t'],a['uv'],a['vm'];tt=vm[t];n=tt.max()+1;k=np.concatenate([tt[:,0]*n+tt[:,1],tt[:,1]*n+tt[:,2],tt[:,2]*n+tt[:,0]]);r=np.concatenate([tt[:,1]*n+tt[:,0],tt[:,2]*n+tt[:,1],tt[:,0]*n+tt[:,2]]);b=np.where(~np.isin(k,r))[0];fi=b%len(t);c=b//len(t)
        i0,i1,i2=t[fi,c],t[fi,(c+1)%3],t[fi,(c+2)%3];pp=[]
        for X in ('x','xp'):
            xx=a[X];nn=np.zeros((n,3));g=np.cross(xx[t[:,1]]-xx[t[:,0]],xx[t[:,2]]-xx[t[:,0]])
            for j in range(3): np.add.at(nn,tt[:,j],g)
            nn=un(nn)[vm];pp.append(np.concatenate([xx[i0],xx[i1],xx[i0]-nn[i0]*e,xx[i1]-nn[i1]*e]))
        w=lambda i:uv[i]+un(uv[i2]-uv[i])*2.2/2048;m=len(b);z=np.arange(m);T_=np.concatenate([np.c_[z+m,z,z+2*m],np.c_[z+m,z+2*m,z+3*m]])
        lista.append(dict(nome=nome+'_beira',mat=nome,x=pp[0],xp=pp[1],x0=np.concatenate([a['x0'][i0],a['x0'][i1]]*2),t=T_,uv=np.concatenate([uv[i0],uv[i1],w(i0),w(i1)]),vis=np.r_[a['vis'][fi]|True,a['vis'][fi]|True],hi=None,extra=dict(lado='beira'),dens=1,vm=np.arange(4*m)))
    r=np.random.default_rng(77)
    for k,(nome,n,c0,c1,ra) in enumerate((('cardigan',134,.010,.085,.00150),('calca',80,.010,.075,.00105),('camisa',20,.010,.06,.0009))):
        x,t,a_=D[nome],R[nome]['t'],R[nome]['a'];V_,F_,U_,bs=fiapos(nome,x,t,a_,R[nome]['v'],n,c0,c1,ra,r);r2=np.random.default_rng(78+k);Vq,Fq,Uq,bq=fiapos(nome,Dp[nome],t,a_,R[nome]['v'],n,c0,c1,ra,r2)
        C=CAMARA;V_[:,1]=np.where(np.abs(V_[:,0])<C['meia'],np.minimum(V_[:,1],C['encosto']-.0015),V_[:,1]);h=np.hypot(V_[:,0],V_[:,1]);V_[:,:2]*=np.minimum(1,(C['raio']-.004)/h)[:,None];V_[:,2]=np.maximum(V_[:,2],C['piso']+.001)
        q=fx[k];uv=q[0]+(q[1]-q[0])*(.03+.94*U_[:,:1])+(q[3]-q[0])*(.03+.94*U_[:,1:]);lista.append(dict(nome=nome+'_fios',mat=nome,x=V_,xp=Vq,x0=V_,t=F_,uv=uv,vis=np.ones(len(F_),bool),hi=None,extra=dict(lado='fio'),dens=1,vm=np.arange(len(V_))))
    c={}
    for a in lista: g='osso' if a['mat'] in('osso','dente') else a['nome'] if a['mat'] in('cardigan','calca','camisa') and a['hi'] is None or a['mat'] in ('cardigan','calca') else 'pecas';c[g]=c.get(g,0)+int(a['vis'].sum())
    print('triangulos na pose:',sum(c.values()),c);guarda('montado',dict(L=lista,fx=fx))

# ---------------------------------------------------------------- texturas: cada texel acha o ponto da malha cheia e recebe cor, relevo e brilho
TAM=int(os.environ.get('TAM','2048'))
@nb.njit(cache=True)
def _pinta(uv,t,S,TR,BA):
    for q in range(len(t)):
        a,b,c=uv[t[q,0]]*S,uv[t[q,1]]*S,uv[t[q,2]]*S;de=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(de)<1e-9: continue
        for y in range(max(0,int(min(a[1],b[1],c[1])-1.2)),min(S,int(max(a[1],b[1],c[1])+2.2))):
            for x in range(max(0,int(min(a[0],b[0],c[0])-1.2)),min(S,int(max(a[0],b[0],c[0])+2.2))):
                px,py=x+.5,y+.5;w1=((px-a[0])*(c[1]-a[1])-(py-a[1])*(c[0]-a[0]))/de;w2=((b[0]-a[0])*(py-a[1])-(b[1]-a[1])*(px-a[0]))/de;w0=1-w1-w2;m=min(w0,w1,w2)
                if m>-1e-6 or (m>-.35 and TR[y,x]<0 and m*abs(de)**.5>-1.3):
                    TR[y,x]=q if m>-1e-6 else (q if TR[y,x]<0 else TR[y,x]);BA[y,x,0]=w0;BA[y,x,1]=w1;BA[y,x,2]=w2
def imagem(n): from PIL import Image;return np.asarray(Image.open(f'{T}/ref/{n}.jpg').convert('RGB'),float)/255
lin=lambda c:np.where(np.array(c)<=.04045,np.array(c)/12.92,((np.array(c)+.055)/1.055)**2.4)
srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-9)**(1/2.4)-.055)
def tom(r,g,b): return lin(np.array([r,g,b])/255.)
def busca(I,u,v): h,w=I.shape[:2];return I[(np.floor(v*h).astype(int))%h,(np.floor(u*w).astype(int))%w]
def tri(I,p,n,esc):
    """Textura do dono projetada nos tres eixos, dividida pela propria media: so a variacao."""
    w=np.abs(n)**4;w/=w.sum(1,keepdims=True);M=I.reshape(-1,3).mean(0);return sum(busca(I,p[:,a]/esc,p[:,b]/esc)*w[:,c:c+1] for a,b,c in ((1,2,0),(0,2,1),(0,1,2)))/M
def r3(p,f,s=0,n=3): return (fbm(p[:,0]*f+p[:,2]*f*.37,p[:,1]*f-p[:,2]*f*.61,s,n)+fbm(p[:,2]*f+p[:,1]*f*.29,p[:,0]*f+p[:,1]*f*.53,s+50,n))*.72
def grad_pano(x,t,a):
    """Gradiente, na pose, das coordenadas do tecido (s ao longo da carreira, t ao longo da coluna)."""
    o,e1,e2=x[t[:,0]],x[t[:,1]]-x[t[:,0]],x[t[:,2]]-x[t[:,0]];n=np.cross(e1,e2);A2=(n*n).sum(1)[:,None]+1e-20;r=[]
    for k in (0,1):
        f=a[t,k];d1,d2=f[:,1]-f[:,0],f[:,2]-f[:,0];g=(np.cross(e2,n)*d1[:,None]+np.cross(n,e1)*d2[:,None])/A2;ruim=(np.abs(d1)>.05)|(np.abs(d2)>.05);w=np.sqrt(A2[:,0])*~ruim;G=np.zeros_like(x);W=np.zeros(len(x))
        for j in range(3): np.add.at(G,t[:,j],g*w[:,None]);np.add.at(W,t[:,j],w)
        r.append(G/np.maximum(W,1e-15)[:,None])
    return r
def trico(s_,t_,sulco):
    """Altura do ponto jersey, mm. sulco 0..1 mistura canelado 1x1."""
    w,h=.0046,.0037;c=s_/w;a=c-np.floor(c)-.5;k=np.abs(a);perna=np.exp(-((k-.25)/.135)**2);f=t_/h-k*1.5+ruido(np.floor(c),t_/.02,3)*.25;laco=.60+.40*np.cos(2*np.pi*f);y=perna*laco
    c2=s_/(w*1.9);a2=np.abs(c2-np.floor(c2)-.5)*2;can=sm(1.,.30,a2)*(.78+.22*np.cos(2*np.pi*(t_/h)));return .62*y*(1-sulco)+1.15*can*sulco
def sulcos(v,t,raio=.0030):
    """Quanto cada ponto fica abaixo da vizinhanca, em metros: mostra as suturas esculpidas."""
    q=amostra(v,t,.0009);n=normais(v,t);N=normais(v,t);kd=cKDTree(q);d,k=kd.query(v,k=40,workers=4);w=(d<raio)*1.;h=((q[k]-v[:,None])*n[:,None]).sum(-1);ok=np.abs(h)<.0025;w*=ok;return (h*w).sum(1)/np.maximum(w.sum(1),1)
def assa():
    from PIL import Image
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector as RI
    from scipy.ndimage import distance_transform_edt,gaussian_filter
    t0=time.time();M=pega('montado');L=M['L'];S=TAM;TR=np.full((S,S),-1,np.int64);BA=np.zeros((S,S,3));o=0;X=[];F=[];U=[];N0=[];dono=[];X0=[]
    for i,a in enumerate(L):
        vm=a['vm'];n=len(a['x']);w=np.unique(vm,return_index=True,return_inverse=True);N=normais(a['x'][w[1]],w[2].ravel()[a['t']])[w[2].ravel()] if a['extra'] is None or a['extra']['lado']!='beira' else None
        if N is None:
            fn=np.cross(a['x'][a['t'][:,1]]-a['x'][a['t'][:,0]],a['x'][a['t'][:,2]]-a['x'][a['t'][:,0]]);N=np.zeros((n,3));[np.add.at(N,a['t'][:,j],fn) for j in range(3)];N=un(N)
        a['n']=N;X.append(a['x']);X0.append(a['x0']);F.append(a['t']+o);U.append(a['uv']);N0.append(N);dono+=[i]*len(a['t']);o+=n
    X,X0,F,U,N0,dono=map(np.concatenate,(X,X0,F,U,N0,[dono]));pinta=np.array([a['hi'] is not None for a in L])[dono];Fp=F[pinta];dp=dono[pinta];_pinta(U.astype(float),Fp.astype(np.int64),S,TR,BA)
    yy,xx=np.where(TR>=0);q=TR[yy,xx];b=np.clip(BA[yy,xx],0,1);b/=b.sum(1,keepdims=True);tr=Fp[q];P=(X[tr]*b[:,:,None]).sum(1);P0=(X0[tr]*b[:,:,None]).sum(1);N=un((N0[tr]*b[:,:,None]).sum(1));quem=dp[q];nT=len(q);print('texels',nT,round(nT/S/S,3),round(time.time()-t0,1))
    # malha cheia
    ossos_={p['nome']:p for p in pega('ossos')['P']};acha_dedos(list(ossos_.values()));G=posa(pose_jogo());R=pega('roupa');D=pega('queda_jogo');pc={p['nome']:(p,x) for p,x in poe_pecas(G,R,D,'v')}
    Nh=N.copy();H=np.zeros(nT);gs=np.zeros((nT,3));gt=np.zeros((nT,3));cor=np.zeros((nT,3));rug=np.full(nT,.8);at=np.zeros((nT,6));extra=np.zeros((nT,3));ord_=np.argsort(quem,kind='stable');ini=np.searchsorted(quem[ord_],np.arange(len(L)+1))
    pano={}
    for k in ('cardigan','calca','camisa'): x,t,a=D[k],R[k]['t'],R[k]['a'];pano[k]=(x,normais(x,t),a,*grad_pano(x,t,a),R[k]['v'],cKDTree(x))
    for i,a in enumerate(L):
        z=ord_[ini[i]:ini[i+1]]
        if not len(z): continue
        tp,nm=a['hi'] if a['hi'] else (None,None)
        if tp=='pano':
            x,nh,atr,Gs,Gt,v0,kd=pano[nm];sg=1 if a['extra']['lado']=='fora' else -1;d,k=kd.query(P[z],k=6,workers=4);ac=(nh[k]*N[z][:,None]).sum(-1)*sg;w=np.maximum(ac,.02)/(d+.0006)**2;w/=w.sum(1,keepdims=True);Nh[z]=un((nh[k]*w[:,:,None]).sum(1))*sg
            j=k[np.arange(len(z)),(d+.02*(ac<.2)).argmin(1)];dl=P[z]-x[j];m_=atr.shape[1];at[z,:4]=atr[j,:4];at[z,5]=(atr[k,-1]*w).sum(1);at[z,4]=(atr[k,-2]*w).sum(1);at[z,0]+=(Gs[j]*dl).sum(1);at[z,1]+=(Gt[j]*dl).sum(1);at[z,3]=(atr[k,3]*w).sum(1);gs[z]=(Gs[k]*w[:,:,None]).sum(1);gt[z]=(Gt[k]*w[:,:,None]).sum(1);P0[z]=(v0[k]*w[:,:,None]).sum(1)
        else:
            if tp=='osso': p=ossos_[nm];x=aplica(G,p['junta'],p['v']);c=None;v0=p['v']
            else: p,x=pc[nm];c=p['cor'];v0=p['v']
            t=p['t'];nh=normais(x,t);tc=x[t].mean(1);tn=un(nh[t].sum(1));x=np.r_[x,tc];nh=np.r_[nh,tn];v0=np.r_[v0,v0[t].mean(1)]
            if c is not None: c=np.asarray(c,float).reshape(len(p['v']),-1);c=np.r_[c,c[t].mean(1)]
            d,k=cKDTree(x).query(P[z],k=5,workers=4);ac=(nh[k]*N[z][:,None]).sum(-1);w=np.maximum(ac,.01)/(d+.0004)**2;w/=w.sum(1,keepdims=True);Nh[z]=un((nh[k]*w[:,:,None]).sum(1));P0[z]=(v0[k]*w[:,:,None]).sum(1)
            if c is not None: m=min(3,c.shape[1]);extra[z,:m]=(c[k][...,:m]*w[:,:,None]).sum(1)
    print('pontos',round(time.time()-t0,1))
    # sombra de contato
    ri=RI(trimesh.Trimesh(X,F,process=False));met=np.arange(nT)[(yy%2==0)&(xx%2==0)];nd=40;g=np.arange(nd)+.5;r=np.random.default_rng(5);O_=np.zeros(len(met));c=np.zeros(len(met));tg=un(np.cross(Nh[met],[.3,.8,.52]));bt=np.cross(Nh[met],tg);o_=P[met]+N[met]*5e-4;perto=np.zeros(len(met))
    for j in range(nd):
        u=np.sqrt(g[j]/nd);f=j*2.39996+r.random(len(met))*.8;d=Nh[met]*np.sqrt(1-u*u)+(tg*np.cos(f)[:,None]+bt*np.sin(f)[:,None])*u;li=(d*N[met]).sum(1)>.02;h=ri.intersects_any(o_,d);O_+=h|~li
    O_=1-O_/nd;im=np.zeros((S//2,S//2));ms=np.zeros_like(im);im[yy[met]//2,xx[met]//2]=O_;ms[yy[met]//2,xx[met]//2]=1;im=gaussian_filter(im,.7)/np.maximum(gaussian_filter(ms,.7),1e-3);ao=np.clip(im[np.minimum(yy//2,S//2-1),np.minimum(xx//2,S//2-1)],0,1);print('sombra',round(time.time()-t0,1))
    osso_t,couro_t,lat_t=imagem('pbr-osso-envelhecido-basecolor'),imagem('pbr-couro-marrom-basecolor'),imagem('pbr-latao-dourado-basecolor');car_t,cal_t,gol_t=imagem('pbr-cardigan-deteriorado-basecolor'),imagem('pbr-calca-azul-deteriorada-basecolor'),imagem('pbr-gola-deteriorada-basecolor');osso_r=imagem('pbr-osso-envelhecido-roughness')
    mat=np.array([a['mat'] for a in L])[quem];lado=np.array([(a['extra'] or {}).get('lado','') for a in L])[quem];nomes=np.array([a['nome'] for a in L])[quem]
    def mist(a,b,k): return a*(1-k[:,None])+np.asarray(b)*k[:,None]
    relevo=np.zeros((nT,3))                                                # gradiente 3D de relevo fino, sem unidade (altura/comprimento)
    def granula(z,p,f,am,s=0):
        e=.00035;g=np.stack([r3(p+np.eye(3)[c]*e,f,s,2)-r3(p-np.eye(3)[c]*e,f,s,2) for c in range(3)],1)/(2*e);relevo[z]+=g*am
    # osso
    z=np.where((mat=='osso')|(mat=='dente'))[0];p=P0[z];de=mat[z]=='dente';v=tri(osso_t,p,Nh[z],.16);A_=ao[z]
    c=np.repeat([tom(181,157,121)],len(z),0)*np.clip(v,.4,1.7)**1.15;m=r3(p,16,1);c=mist(c,tom(122,88,55),.68*sm(-.12,.58,m));c=mist(c,tom(214,194,156),.42*sm(.1,.7,-m));mn=sm(.38,.62,r3(p,55,4,2))*sm(-.2,.4,r3(p,11,6));c=mist(c,tom(92,56,30),.66*mn);fer=sm(.15,.6,r3(p,24,14));c=mist(c,tom(146,98,56),.34*fer)
    c=mist(c,tom(88,60,36),.62*sm(.55,.05,A_));po=sm(.50,.72,r3(p,300,8,2));c=mist(c,tom(96,70,44),.45*po)
    # suturas: dobra funda e estreita do cranio
    cr=nomes[z]=='cranio'
    if cr.any():
        p_=ossos_['cranio'];vv,tt=p_['v'],p_['t'];cv=sulcos(vv,tt);kd=cKDTree(vv);d,k=kd.query(p[cr],k=4);cava=(cv[k]/(d+2e-4)).sum(1)/(1/(d+2e-4)).sum(1);alto=p[cr][:,2]>1.664;rs=sm(.00011,.00034,cava)*np.where(alto,1,.45)*(.72+.28*sm(-.4,.3,r3(p[cr],70,12)));cc=c[cr];halo=sm(.00003,.00022,cava);cc=mist(cc,tom(118,84,52),.34*halo*alto);cc=mist(cc,tom(48,31,20),.92*rs);c[cr]=cc
    c[de]=np.clip(mist(np.repeat([tom(214,199,163)],de.sum(),0)*np.clip(v[de],.6,1.4)**.7,tom(120,82,44),.75*sm(.75,.25,A_[de])),0,1)
    cor[z]=c;ru=busca(osso_r,p[:,0]/.16,p[:,2]/.16)[:,0];rug[z]=np.where(de,.38,np.clip(.46+.30*ru+.12*mn-.06*m,.3,.95));granula(z[~de],p[~de],190,.00022,2);granula(z[~de],p[~de],620,.00005,7)
    # cardigan
    z=np.where(mat=='cardigan')[0];su,tv,mg,li,cava_d,bo=at[z].T;dentro=lado[z]=='dentro';barra=sm(1.088,1.083,tv)*(mg<.5);pu=sm(-.318,-.324,tv)*(mg>.5);fren=(P0[z,1]<0.02)
    zc=P0[z,2];ax=np.abs(P0[z,0]);tira=np.where((mg<.5),np.where(fren&(zc<1.346),np.where(ax<.0145,1.,0),sm(.0250,.0238,li*np.where(fren,2.6,1.35))*(zc>1.33)),0.);can=np.clip(np.maximum(barra,pu),0,1)
    sl,tl=su.copy(),tv.copy();k=tira>.5;sl=np.where(k&(zc<1.346),tv,sl);tl=np.where(k&(zc<1.346),su,tl);sl=np.where(k&(zc>=1.346)&fren,zc*1.06,sl);tl=np.where(k&(zc>=1.346)&fren,li,tl);sulco=np.maximum(can,k*1.)
    h0=trico(sl,tl,sulco);e=.0005;dhs=(trico(sl+e,tl,sulco)-trico(sl-e,tl,sulco))/(2*e);dht=(trico(sl,tl+e,sulco)-trico(sl,tl-e,sulco))/(2*e);troca=k&(zc<1.346);a_=np.where(troca,dht,dhs);b_=np.where(troca,dhs,dht);tr2=k&(zc>=1.346)&fren;a_=np.where(tr2,0,a_);b_=np.where(tr2,dhs*1.06,b_)
    relevo[z]+=(gs[z]*a_[:,None]+gt[z]*b_[:,None])*.00105*.75                                # mm -> m, um pouco amaciado
    v=busca(car_t,su/.33,tv/.33)/car_t.reshape(-1,3).mean(0);c=np.repeat([tom(172,120,42)],len(z),0)*np.clip(v,.45,1.6)**.55
    listra=lambda t_,a,b:sm(a-.0012,a+.0012,t_)*sm(b+.0012,b-.0012,t_);on=.0011*fbm(su/.012,tv/.05,91)
    zt=tv+on;Lb_=np.maximum(listra(zt,1.0455,1.0665),listra(zt,1.0140,1.0355))*(mg<.5)*(1-(ax<.0145)*fren*.0);tp=tv/1.06+1.4+on;esq=P0[z,0]>0;Lp=np.where(esq,np.maximum(listra(tp,1.0800,1.0960),listra(tp,1.0545,1.0715)),np.maximum(listra(tp,1.0575,1.0745),listra(tp,1.0300,1.0480)))*(mg>.5)
    lis=np.maximum(Lb_*(~(fren&(ax<.0145))),Lp);vl=np.clip(v,.6,1.5)**.5;c=c*(1-lis[:,None])+np.repeat([tom(66,38,27)],len(z),0)*vl*lis[:,None]
    m=fbm(su/.07,tv/.09,21);m2=fbm(su/.022,tv/.030,23);c=mist(c,tom(84,55,26),.62*sm(.0,.62,m)*(1-lis*.5));c=mist(c,tom(200,150,66),.28*sm(.15,.75,-m)*(1-lis));c=mist(c,tom(98,68,36),.48*sm(.18,.68,m2)*(1-lis*.5))
    fio=.72+.40*np.clip(h0/.62,0,1)*(1-sulco)+sulco*(.40*np.clip(h0/1.15,0,1));c=c*fio[:,None]*(1+.16*ruido(su/.0011,tv/.0019,5))[:,None]
    bo2=bo;c=mist(c,tom(118,82,40),.62*sm(.0095,.0005,bo2)*(li>.006));c=mist(c,tom(104,74,44),.30*dentro);c=c*(.16+.84*ao[z]**.95)[:,None]
    cor[z]=c;rug[z]=.93
    # costuras da cava, da vista e da gola
    cs=np.exp(-(cava_d/.0016)**2);cor[z]*=(1-.50*cs)[:,None]
    lv=np.where(fren&(mg<.5)&(zc<1.346),np.abs(ax-.0145),9);cor[z]*=(1-.5*np.exp(-(lv/.0011)**2))[:,None]
    # calca
    z=np.where(mat=='calca')[0];su,tv,la_,co_,_,bo=at[z].T;v=busca(cal_t,su/.33,tv/.33)/cal_t.reshape(-1,3).mean(0);c=np.repeat([tom(35,35,43)],len(z),0)*np.clip(v,.5,1.7)**.8;m=fbm(su/.06,tv/.11,31);m2=fbm(su/.015,tv/.03,33);poeira=fbm(su/.0035,tv/.02,35)
    c=mist(c,tom(68,60,56),.34*sm(.05,.75,m));c=mist(c,tom(20,20,27),.5*sm(.05,.7,-m));c=mist(c,tom(104,80,56),.38*sm(.38,.75,m2));c=mist(c,tom(96,88,80),.22*sm(.15,.7,poeira))
    sg=(su/.0021+tv/.0021);c*=(1+.20*ruido(su/.0012,tv/.0030,6)+.14*ruido(su/.0035,tv/.0011,16))[:,None];c=mist(c,tom(108,82,58),.62*sm(.0030,.0002,bo)*(co_>.008)*sm(-.35,.35,ruido(su/.006,tv/.009,36)));c=c*(.20+.80*ao[z]**.95)[:,None]
    th=np.where(la_>.5,su-1,su)/.072;vinco=np.exp(-((np.abs(th)-.02)/.030)**2)*sm(.35,.8,tv)*(tv<.97);c=mist(c,tom(88,86,94),.26*vinco);lat=np.exp(-((np.abs(th)-np.pi/2)*.072/.0011)**2);c*=(1-.5*lat)[:,None];c*=(1-.6*np.exp(-((co_-.0065)/.0009)**2))[:,None];cor[z]=c;rug[z]=.90
    dv=-vinco*(np.abs(th)-.02)*2/.030**2/.072*np.sign(th)*.0011;df=0*sg;relevo[z]+=gs[z]*(dv+df-np.sign(th)*lat*0)[:,None]+gt[z]*df[:,None];e=.0006;rr=lambda a,b:fbm(a/.006,b/.009,41)*.00032+fbm(a/.035,b/.05,43)*.0016
    relevo[z]+=gs[z]*((rr(su+e,tv)-rr(su-e,tv))/(2*e))[:,None]+gt[z]*((rr(su,tv+e)-rr(su,tv-e))/(2*e))[:,None]
    # camisa e colarinho
    z=np.where(mat=='camisa')[0];eh=np.array([a['hi'][0]=='pano' if a['hi'] else False for a in L])[quem[z]];su=np.where(eh,at[z,0],extra[z,0]);tv=np.where(eh,at[z,1],extra[z,1]);bo=np.where(eh,at[z,5],extra[z,2]);v=busca(gol_t,su/.30,tv/.30)/gol_t.reshape(-1,3).mean(0)
    c=np.repeat([tom(196,178,148)],len(z),0)*np.clip(v,.5,1.5)**.55;m=fbm(su/.03,tv/.04,51);m2=fbm(su/.008,tv/.011,53);c=mist(c,tom(134,106,74),.58*sm(-.05,.6,m));c=mist(c,tom(100,72,46),.60*sm(.28,.66,m2));c=mist(c,tom(132,100,64),.65*sm(.0045,.0002,bo));c*=(1+.10*ruido(su/.0010,tv/.0010,7))[:,None]
    pes=np.exp(-((bo-.0062)/.0006)**2)*~eh;c*=(1-.28*pes*(np.sin(su/.0011*np.pi)>-.2))[:,None];cor[z]=c*(.10+.90*ao[z])[:,None];rug[z]=.9;granula(z,P0[z],120,.0006,11);granula(z,P0[z],520,.00008,12)
    # gravata
    z=np.where(mat=='gravata')[0];p=P0[z];sg=(p[:,0]+p[:,2])/.0024;c=np.repeat([tom(27,29,42)],len(z),0)*(1+.16*np.sin(2*np.pi*sg)+.22*ruido(p[:,0]/.0013,p[:,2]/.0013,2))[:,None];c=mist(c,tom(92,80,70),.35*sm(.2,.7,r3(p,45,61)));cor[z]=c*(.35+.65*ao[z]**.85)[:,None];rug[z]=.72;granula(z,p,150,.0004,14)
    # couro, sola
    z=np.where((mat=='couro')|(mat=='sola'))[0];p=P0[z];v=tri(couro_t,p,Nh[z],.10);so=mat[z]=='sola';ex=extra[z];pulse=nomes[z]=='pulseira';c=np.where(so[:,None],tom(62,46,38),np.where(pulse[:,None],tom(72,34,23),tom(66,32,24)))*np.clip(v,.5,1.7)
    m=r3(p,28,71);c=mist(c,tom(44,20,17),.55*sm(.05,.7,m));ras=sm(.40,.60,r3(p*np.array([1,.45,1]),95,73,2))*sm(-.1,.45,r3(p,16,75));c=mist(c,tom(128,80,52),.48*ras*(~so));po=sm(.1,.65,r3(p,34,77))*np.clip(Nh[z,2],0,1);c=mist(c,tom(128,108,88),.38*po);c*=np.where(so,1,np.clip(ex[:,0],.25,1))[:,None];c=mist(c,tom(112,64,42),.22*ex[:,1]*~so);cor[z]=c*(.35+.65*ao[z]**.9)[:,None];rug[z]=np.where(so,.82,np.clip(.40+.30*ras+.32*po+.10*m,.26,.9));granula(z,p,75,.00045,21);granula(z,p,420,.00009,22)
    # botoes, broche, relogio, latao
    z=np.where(mat=='botao')[0];e_=extra[z];r_=np.hypot(e_[:,0],e_[:,1]);fu=np.min([np.hypot(e_[:,0]-a*.0019,e_[:,1]-b_*.0019) for a in (1,-1) for b_ in (1,-1)],0);linha=(np.minimum(np.abs(e_[:,0]-.0019),np.abs(e_[:,0]+.0019))<.00045)&(np.abs(e_[:,1])<.0019);c=np.repeat([tom(92,50,34)],len(z),0)*(1+.25*r3(P0[z]+quem[z][:,None]*.1,260,81,2))[:,None];c=mist(c,tom(22,12,10),1.*sm(.00105,.0006,fu));c=mist(c,tom(196,150,80),1.*linha);c=mist(c,tom(140,92,62),.5*np.exp(-((r_-.0080)/.0006)**2));cor[z]=c*(.45+.55*ao[z])[:,None];rug[z]=.42
    z=np.where(mat=='broche')[0];es=extra[z,0];c=mist(np.repeat([tom(184,140,68)],len(z),0),tom(228,216,188),sm(.35,.65,es));c=mist(c,tom(96,70,38),.55*sm(.75,.25,ao[z]));cor[z]=c;rug[z]=np.where(es>.5,.34,.40)
    z=np.where((mat=='relogio')|(mat=='latao')|(mat=='ponteiro'))[0];e_=extra[z];r_=np.hypot(e_[:,0],e_[:,1]);an=np.arctan2(e_[:,0],e_[:,1]);mo=(e_[:,2]>.5)&(mat[z]=='relogio');c=np.repeat([tom(196,150,76)],len(z),0)*np.clip(tri(lat_t,P0[z],Nh[z],.05),.6,1.5);c=mist(c,tom(92,66,34),.6*sm(.8,.3,ao[z]));tic=(np.abs((an/(2*np.pi)*12+.5)%1-.5)*r_*2*np.pi/12<.00050)&(r_>.0108)&(r_<.0136);mt=np.repeat([tom(222,208,176)],len(z),0)*(1+.12*r3(P0[z],120,91))[:,None];mt=mist(mt,tom(40,30,24),tic*1.);mt=mist(mt,tom(60,46,32),.5*(np.abs(r_-.0141)<.0003));c=np.where(mo[:,None],mt,c);c=np.where((mat[z]=='ponteiro')[:,None],tom(30,24,22),c);cor[z]=c;rug[z]=np.where(mo,.30,.34)
    z=np.where((mat=='osso')|(mat=='dente'))[0];cor[z]*=(.17+.83*ao[z]**.95)[:,None]
    # normal: fina sobre a malha cheia, escrita na base de tangentes da malha enxuta (GL, verde para cima)
    rl=relevo-Nh*(relevo*Nh).sum(1)[:,None];m=np.linalg.norm(rl,axis=1,keepdims=True);rl*=np.minimum(1,1.1/np.maximum(m,1e-9));Nf=un(Nh-rl)
    e1,e2=X[tr[:,1]]-X[tr[:,0]],X[tr[:,2]]-X[tr[:,0]];u=U.copy();u[:,1]*=-1;s1,s2=u[tr[:,1]]-u[tr[:,0]],u[tr[:,2]]-u[tr[:,0]];q1,q0=np.cross(e2,N),np.cross(N,e1);Tg=q1*s1[:,:1]+q0*s2[:,:1];Bt=q1*s1[:,1:]+q0*s2[:,1:];esc=1/np.sqrt(np.maximum(np.maximum((Tg**2).sum(1),(Bt**2).sum(1)),1e-30))[:,None];Tg*=esc;Bt*=esc;flip=((np.cross(e1,e2)*N).sum(1)<0)
    tt_,bb_,tb_=(Tg*Tg).sum(1),(Bt*Bt).sum(1),(Tg*Bt).sum(1);de=tt_*bb_-tb_**2+1e-9;nt,nb_,nz=(Nf*Tg).sum(1),(Nf*Bt).sum(1),np.maximum((Nf*N).sum(1),.08);nx_,ny_=(nt*bb_-nb_*tb_)/de,(nb_*tt_-nt*tb_)/de;ntx=un(np.c_[nx_,ny_,nz]);ntx[~np.isfinite(ntx).all(1)]=[0,0,1]
    C_=np.zeros((S,S,3));N_=np.zeros((S,S,3));N_[...,2]=1;R_=np.full((S,S),.85);C_[yy,xx]=np.clip(cor,0,1);N_[yy,xx]=ntx;R_[yy,xx]=rug;MA=np.zeros((S,S),bool);MA[yy,xx]=True
    # faixa dos fios soltos
    for k,cc in enumerate(((196,136,46),(74,62,56),(196,178,146))):
        q=M['fx'][k]*S;a,b2=np.floor(q.min(0)).astype(int),np.ceil(q.max(0)).astype(int);ys,xs=np.mgrid[a[1]:min(b2[1],S),a[0]:min(b2[0],S)];w=np.abs(q[1]-q[0]);comp=(xs-a[0])/max(1,b2[0]-a[0]) if w[0]>w[1] else (ys-a[1])/max(1,b2[1]-a[1]);tr_=(ys-a[1]) if w[0]>w[1] else (xs-a[0]);to=np.sin((comp*90+tr_*.9)*2);c=tom(*cc)*(.78+.24*to+.25*ruido(comp*14,tr_*.35,4))[...,None];c=c*(1-.35*comp[...,None]);C_[ys,xs]=np.clip(c,0,1);MA[ys,xs]=True;R_[ys,xs]=.93
    _,I=distance_transform_edt(~MA,return_indices=True);C_,N_,R_=C_[I[0],I[1]],N_[I[0],I[1]],R_[I[0],I[1]]
    os.makedirs(SAIDA,exist_ok=True);g8=lambda a:np.clip(np.round(a*255),0,255).astype('u1');base=f'{SAIDA}/oliver_ossos'
    Image.fromarray(g8(srgb(C_))).save(base+'_c.jpg',quality=90,subsampling=0);Image.fromarray(g8(N_*.5+.5)).save(base+'_n.jpg',quality=88,subsampling=0);Image.fromarray(g8(R_)).save(base+'_r.jpg',quality=86)
    guarda('montado',M);print({k:os.path.getsize(base+k)//1024 for k in('_c.jpg','_n.jpg','_r.jpg')},'KB',round(time.time()-t0,1))
def escreve_glb(f,x,n,uv,t,dupla=False):
    """Um no, uma malha, um material sem textura. z para cima vira y para cima."""
    import struct
    G=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1).astype('<f4');x,n=G(x),G(un(n));uv=uv.astype('<f4');i=t.astype('<u4' if len(x)>65535 else '<u2').ravel();B=b'';V=[]
    for a,alvo in ((x,34962),(n,34962),(uv,34962),(i,34963)):
        b=a.tobytes();V.append(dict(buffer=0,byteOffset=len(B),byteLength=len(b),target=alvo));B+=b+b'\0'*(-len(b)%4)
    J=dict(asset=dict(version='2.0',generator='tools/ossos_oliver.py',copyright='Skeleton, Diego Lujan Garcia (CC BY 4.0); Human Male Skull, Ruslan Gadzhiev (CC BY 4.0); modificados'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(name='oliver_ossos',mesh=0)],meshes=[dict(name='oliver_ossos',primitives=[dict(attributes=dict(POSITION=0,NORMAL=1,TEXCOORD_0=2),indices=3,material=0)])],materials=[dict(name='oliver_ossos',doubleSided=dupla,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=1))],
     accessors=[dict(bufferView=0,componentType=5126,count=len(x),type='VEC3',min=x.min(0).tolist(),max=x.max(0).tolist()),dict(bufferView=1,componentType=5126,count=len(n),type='VEC3'),dict(bufferView=2,componentType=5126,count=len(uv),type='VEC2'),dict(bufferView=3,componentType=5125 if len(x)>65535 else 5123,count=len(i),type='SCALAR')],bufferViews=V,buffers=[dict(byteLength=len(B))])
    j=json.dumps(J,separators=(',',':')).encode();j+=b' '*(-len(j)%4);open(f,'wb').write(struct.pack('<4sII',b'glTF',2,20+len(j)+8+len(B))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(B),b'BIN\0')+B)
def junto(k='x',todos=False):
    """Junta as partes num so bloco de vertices, normais, uv e triangulos."""
    X=[];N=[];U=[];F=[];o=0;Q=[]
    for i,a in enumerate(pega('montado')['L']):
        t=a['t'] if todos else a['t'][a['vis']]
        if not len(t): continue
        if k=='x': n=a['n']
        else:
            w=np.unique(a['vm'],return_index=True,return_inverse=True);n=normais(a[k][w[1]],w[2].ravel()[a['t']])[w[2].ravel()]
        u,inv=np.unique(t,return_inverse=True);X.append(a[k][u]);N.append(n[u]);U.append(a['uv'][u]);F.append(inv.reshape(-1,3)+o);o+=len(u);Q+=[a['nome']]*len(t)
    return np.concatenate(X),np.concatenate(N),np.concatenate(U),np.concatenate(F),np.array(Q)
def exporta():
    x,n,u,t,_=junto();escreve_glb(SAIDA+'/oliver_ossos.glb',x,n,u,t);print('oliver_ossos.glb',len(t),'triangulos',len(x),'vertices',os.path.getsize(SAIDA+'/oliver_ossos.glb')//1024,'KB')
    x,n,u,t,_=junto('xp',True);escreve_glb(T+'/em_pe.glb',x,n,u,t)

# ---------------------------------------------------------------- versao leve e conferencia
LEVE=dict(cardigan=2350,calca=1750,camisa=300)
def leve():
    """Ate 12 mil triangulos com as mesmas UVs: so reaproveita vertices do modelo cheio. Pano em uma face so (material dos dois lados)."""
    import meshoptimizer as mo
    import ctypes as ct
    from meshoptimizer import simplifier as ms
    p=ct.POINTER;ms.lib.meshopt_simplifyWithAttributes.argtypes=[p(ct.c_uint),p(ct.c_uint),ct.c_size_t,p(ct.c_float),ct.c_size_t,ct.c_size_t,p(ct.c_float),ct.c_size_t,p(ct.c_float),ct.c_size_t,p(ct.c_ubyte),ct.c_size_t,ct.c_float,ct.c_uint,p(ct.c_float)];ms.lib.meshopt_simplifyWithAttributes.restype=ct.c_size_t   # o pacote nao declara os tipos
    L=pega('montado')['L'];X=[];N=[];U=[];F=[];o=0;tot={};C=CAMARA;ev,ef=caixote((-C['meia'],C['meia']),(C['encosto']+.002,C['encosto']+.06),(C['z0'],C['z1']));oo=np.cumsum([0]+[len(a['x']) for a in L]);ff=np.cumsum([0]+[len(a['t']) for a in L])
    av=visivel(np.concatenate([a['x'] for a in L]+[ev]),np.concatenate([a['t']+k for a,k in zip(L,oo)]+[ef+oo[-1]]),40)                       # com o encosto tapando as costas
    for a,i0,i1 in zip(L,ff[:-1],ff[1:]):
        l=(a['extra'] or {}).get('lado','');m=a['mat'];a['vis']=a['vis']&(av[i0:i1]|(m in('cardigan','calca')))
        if l in('dentro','beira') or a['nome'][:3] in('pon','cor','pal') and a['nome'][:4]!='pala': continue
        t=a['t'][a['vis']] if l!='fio' else a['t']
        if l=='fio':                                                       # um fio em cada cinco, achatado em duas faces por trecho
            k=np.arange(len(t))//18;t=t[(k%5==0)];t=t[(np.arange(len(t))%6)<2]
        else:
            n=len(t);alvo=LEVE.get(a['nome']) or (int(n*.9) if a['nome'] in('aba','pe_gola') else 0) or max(8,int(n*(.34 if a['nome'] in('cranio','mandibula') else (.10 if n>60 else .28) if m in('osso','dente') else .30)))
            if n>alvo:
                x=a['x'].astype('f4').copy();at=np.c_[a['n']*.25,a['uv']*1.5].astype('f4').copy();so=np.zeros(t.size,'u4');e=np.zeros(1,'f4')
                k=mo.simplify_with_attributes(so,t.ravel().astype('u4'),x,at,np.array([.5,.5,.5,1,1],'f4'),target_index_count=alvo*3,target_error=1.,result_error=e)
                t=so[:k].reshape(-1,3).astype(int)
        if not len(t): continue
        u,inv=np.unique(t,return_inverse=True);X.append(a['x'][u]);N.append(a['n'][u]);U.append(a['uv'][u]);F.append(inv.reshape(-1,3)+o);o+=len(u);g=a['nome'] if a['nome'] in LEVE else 'fios' if l=='fio' else m;tot[g]=tot.get(g,0)+len(t)
    X,N,U,F=map(np.concatenate,(X,N,U,F));escreve_glb(SAIDA+'/oliver_ossos_lod.glb',X,N,U,F,True);print('oliver_ossos_lod.glb',len(F),'triangulos',len(X),'vertices',os.path.getsize(SAIDA+'/oliver_ossos_lod.glb')//1024,'KB',tot)
def confere():
    """Mede: nada atravessa encosto, vidro, piso; mao no peito; ossos que furam o pano; pecas soltas."""
    C=CAMARA
    import trimesh
    for f in ('oliver_ossos','oliver_ossos_lod'):
        m=trimesh.load(f'{SAIDA}/{f}.glb',force='mesh',process=False);v=np.asarray(m.vertices);v=np.c_[v[:,0],-v[:,2],v[:,1]];uv=np.asarray(m.visual.uv);d=np.abs(v[:,0])<C['meia'];fz=(v[:,2]>C['z0'])&(v[:,2]<C['z1'])
        print(f,'tri',len(m.faces),'caixa',v.min(0).round(3),v.max(0).round(3),'| passa do encosto mm',round(1000*float((v[d&fz,1]-C['encosto']).max()),2),'| folga no vidro mm',round(1000*float(C['raio']-np.hypot(v[:,0],v[:,1]).max()),1),'| folga no piso mm',round(1000*float(v[:,2].min()-C['piso']),2),'| uv',uv.min().round(3),uv.max().round(3),'| nan',int(np.isnan(v).sum()))
    L={a['nome']:a for a in pega('montado')['L']};c=L['cardigan'];kd=cKDTree(amostra(c['x'],c['t'],.003))
    for n in ('meta1_d','dedo01_d','dedo11_d','dedo12_d','dedo21_d','dedo31_d'):
        if n in L: d,_=kd.query(L[n]['x']);print(n,'distancia ao tecido mm',(1000*d.min()).round(1))
    print('encosta no acolchoado (mm ate o encosto):',{n:round(1000*float(C['encosto']-L[n]['x'][:,1].max()),1) for n in ('cranio','cardigan','calca','bacia','T8') if n in L});s=[a for a in L if a[:4] in('vira','salt')];print('bico ate o vidro mm',[round(1000*float((C['raio']-np.hypot(L[n]['x'][:,0],L[n]['x'][:,1])).min()),1) for n in s],'joelho ate o vidro mm',[round(1000*float((C['raio']-np.hypot(L[n]['x'][:,0],L[n]['x'][:,1])).min())) for n in L if n[:6]=='patela'])
def tudo():
    for e in ('ossos','roupa','pecas','cai_pe','cai_jogo','monta','assa','exporta','leve','confere'): ETAPAS[e]()

ETAPAS=dict(ossos=ossos,roupa=roupa,pecas=pecas,cai_pe=cai_pe,cai_jogo=cai_jogo,monta=monta,assa=assa,exporta=exporta,leve=leve,confere=confere,tudo=tudo)
if __name__=='__main__':
    for e in sys.argv[1:]:
        t=time.time();ETAPAS[e]();print(e,round(time.time()-t,1),'s',flush=True)
