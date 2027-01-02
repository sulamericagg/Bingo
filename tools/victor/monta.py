import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from malha import *;import forma,cv2
from scipy.ndimage import map_coordinates
def normais(V,F):
    N=np.zeros_like(V);n=np.cross(V[F[:,2]]-V[F[:,0]],V[F[:,3]]-V[F[:,1]])
    for a in range(4): np.add.at(N,F[:,a],n)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
def le(H,V,ordem=1): p=foto(V);return map_coordinates(H,[p[:,1],p[:,0]],order=ordem,mode='nearest')
mirV=None
def orelhas():
    from scipy.spatial import cKDTree
    VB=obj(D+'3dobjs/base.obj')[0][:13380];m=cKDTree(VB).query(VB*[-1,1,1])[1];e=set(range(12012,12368));return e|{int(m[i]) for i in e}
ORS=orelhas();orv=np.array([mapa[i] in ORS for i in range(NV)])
bocaI={i for r in J['AB'][1][1:] for i in r};olhoI={i for s in J['AO'] for r in J['AO'][s][1][1:] for i in r};palI={i for s in J['AO'] for r in J['AO'][s][0][:4] for i in r}
inte=np.array([mapa[i] in bocaI or mapa[i] in olhoI for i in range(NV)])
V1=base(np.load(S+'w/V1.npy'))[mapa]
def palpebra(V):
    """borda da palpebra com espessura, encostada no globo, e tecido que fecha os cantos"""
    RO=J['RO'];V=V.copy()
    for s in J['OC']:
        c=np.array(J['OC'][s]);ex,den=J['AO'][s];r3=[int(inv[i]) for i in ex[3]];X=V[r3]-c;aX=np.arctan2(X[:,1]*1.6,X[:,0]);o=np.argsort(aX);aX=aX[o];X=X[o]
        pt=lambda a:np.stack([np.interp(a,np.r_[aX-2*np.pi,aX,aX+2*np.pi],np.tile(X[:,k],3)) for k in range(3)],-1)
        V00=np.load(S+'w/V1.npy')
        # cada ponto dos aneis segue o vizinho do anel 3 pela aresta
        dono={i:i for i in ex[3]}
        for ring in (ex[2],ex[1],ex[0],den[1],den[2]):
            s_=set(ring);ant=dict(dono)
            for f in F1:
                if not set(f)&s_: continue
                for a in range(4):
                    i,j=f[a],f[(a+1)%4]
                    if i in s_ and j in ant and i not in dono: dono[i]=ant[j]
                    if j in s_ and i in ant and j not in dono: dono[j]=ant[i]
        for ring,k in((ex[3],3),(ex[2],2),(ex[1],1),(ex[0],0),(den[1],-1),(den[2],-2)):
            for i in ring:
                if i not in dono or inv[i]<0: continue
                q=np.array(J['LID'][str(dono[i])])-c;r=np.hypot(q[0],q[1]);u=q[:2]/r
                if k>=0: xy=q[:2]+u*(.0003*k/3);z=q[2]+.0010*(k/3)**.7-.0002
                else:
                    rr=max(min(r,RO*.97)-.0016*(-k),.002);xy=u*rr;z=np.sqrt(max(RO**2-rr**2,0))-.0004*(-k)
                V[inv[i]]=c+[xy[0],xy[1],z]
    return V
V1=palpebra(V1)
Hg=forma.grosso()
def esculpe(V1):
    P=M1@V1;N=normais(P,F1q);w=np.clip((N[:,2]-.08)/.45,0,1)*(1-np.clip(M1@orv.astype(float)*2,0,1))*(1-np.clip(M1@inte.astype(float)*2,0,1))
    pl=np.array([mapa[i] in palI for i in range(NV)]).astype(float);w=w*(1-np.clip(M1@pl,0,1))
    d=le(Hg,P)/1000*w
    # direcao: normal, mas sem empurrar para o lado
    return P+N*d[:,None],w
P1,wE=esculpe(V1)
if __name__=='__main__':
    import rend,bpy
    np.save(S+'w/P1.npy',P1)
    rend.limpa();rend.luz();m=rend.mat('p',(.55,.55,.55));o=rend.malha('r',P1,F1q,mat=m);s=o.modifiers.new('s','SUBSURF');s.render_levels=1
    for s,c in J['OC'].items():
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=J['RO'],location=(c[0],-c[2],c[1]));bpy.context.object.data.materials.append(rend.mat('o',(.75,.75,.75),rug=.2));bpy.ops.object.shade_smooth()
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=.0058,location=(c[0],-c[2]-J['RO']+.0012,c[1]));bpy.context.object.scale=(1,.35,1);bpy.context.object.data.materials.append(rend.mat('i',(.08,.04,.02),rug=.2));bpy.ops.object.shade_smooth()
    import math
    for n,a in(('f',-math.degrees(math.atan(SH))),('p',90),('t',-38),('b',180)):
        if n in sys.argv[1]: rend.cam(a,(0,.11,0),.40,800,1000);rend.tira(S+f'w/c_{n}.png',8)
