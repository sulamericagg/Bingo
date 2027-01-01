"""Simulacao de pano no Blender. O molde tem sobra de tecido; as costuras (gola, cintura, punho, barra) ficam presas e voltam ao lugar, e a sobra vira dobra."""
from comum import *
import moldes,bpy,pickle,time
from scipy import ndimage as nd
K=4     # cada quadrado do molde vira K x K
def ruido(V,esc,sem):
    r=np.random.default_rng(sem);S=np.zeros(len(V))
    for _ in range(14): k=r.normal(size=3)*2*np.pi/esc;S+=np.sin(V@k+r.uniform(0,6.28))
    return S/3.7
def refina(V,F,P,niv=2):
    """subdivide e devolve tambem o indice fino de cada painel [lin,col]"""
    me=bpy.data.meshes.new('b');me.from_pydata([tuple(p) for p in V],[],[tuple(map(int,f)) for f in F]);u=me.uv_layers.new(name='p');k=0;pos={}
    of=0
    for a,p in enumerate(P):
        I=p['I'];r,c=I.shape;f=p['f0']
        for i in range(r-1):
            for j in range(c-1): pos[f]=(a,i,j);f+=1
    for f in me.polygons:
        a,i,j=pos[f.index];I=P[a]['I'];loc={int(I[i,j]):(i,j),int(I[i,j+1]):(i,j+1),int(I[i+1,j+1]):(i+1,j+1),int(I[i+1,j]):(i+1,j)}
        q=[[i,j],[i,j+1],[i+1,j+1],[i+1,j]];q=q if P[a]['inv'] else q[::-1]
        for l,(x,y) in zip(f.loop_indices,q): u.data[l].uv=(x+200*a,y)
    o=bpy.data.objects.new('b',me);bpy.context.scene.collection.objects.link(o);m=o.modifiers.new('s','SUBSURF');m.levels=niv;m.uv_smooth='NONE';m.boundary_smooth='PRESERVE_CORNERS'
    dg=bpy.context.evaluated_depsgraph_get();e=bpy.data.meshes.new_from_object(o.evaluated_get(dg));n=len(e.vertices);W=np.empty(n*3);e.vertices.foreach_get('co',W);W=W.reshape(-1,3);G=np.empty(len(e.polygons)*4,int);e.polygons.foreach_get('vertices',G);uv=np.empty(len(e.loops)*2);e.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(-1,2);k=2**niv;H=[]
    a=(uv[:,0]+.01)//200;x=np.rint((uv[:,0]-200*a)*k).astype(int);y=np.rint(uv[:,1]*k).astype(int)
    for q,p in enumerate(P):
        r,c=p['I'].shape;I=np.full(((r-1)*k+1,(c-1)*k+1),-1);s=a==q;I[x[s],y[s]]=G[s];assert I.min()>=0;H.append(dict(nome=p['nome'],I=I,inv=p['inv']))
    bpy.data.objects.remove(o);return W,G.reshape(-1,4),H
def parametros(nome,V,P,k=4):
    """altura relativa na manga / perna por vertice"""
    t=np.full(len(V),-1.)
    for p in P:
        if p['nome'].startswith('manga'): r=p['I'].shape[0];t[p['I']]=np.linspace(0,1,r)[:,None]
    return t
def simula(nome,quadros=64,fios=2,**o):
    from mostra import obj,cena
    s=cena();s.render.threads=int(fios)
    _,cV,cF,cM=moldes.bvh_corpo();V,F,P=pickle.load(open(SAI+nome+'_molde.pkl','rb'));W,G,H=refina(V,F,P,int(o.get('niv',2)));kk=2**int(o.get('niv',2));t=parametros(nome,W,H)
    pickle.dump(H,open(SAI+nome+o.get('suf','')+'_paineis.pkl','wb'))
    R=W.copy();pino=np.zeros(len(W));B=W.copy()
    if nome=='camisa':
        sx=np.sign(W[:,0]);ma=t>=0;c,ln=moldes.manga_eixo(np.clip(t,0,1));c2,_=moldes.manga_eixo(np.clip(t+.02,0,1.02));c1,_=moldes.manga_eixo(np.clip(t-.02,0,1));ax=un(c2-c1);ax[:,0]*=sx
        ext=.050*suave(.12,1,t)*ma;R+=ax*ext[:,None]
        # giro do punho em relacao ao ombro: da as dobras em diagonal
        cc=c.copy();cc[:,0]*=sx;ang=np.where(ma,suave(.3,1,t)*.30*sx,0);r=W-cc;ca,sa=np.cos(ang)[:,None],np.sin(ang)[:,None];rr=r*ca+np.cross(ax,r)*sa+ax*(ax*r).sum(1,keepdims=True)*(1-ca);R+=np.where(ma[:,None],rr-r,0)
        # folga na cintura
        h=W[:,1];R[:,1]-=np.where(~ma,.020*(1-suave(1.10,1.30,h)),0)
        q=(~ma)&(h<1.25);R[:,[0,2]]*=1+.05*(1-suave(1.10,1.23,h))[:,None]*q[:,None]
        pino[ma&(t>.945)]=1
        for p in H:
            I=p['I']
            if not p['nome'].startswith('manga'):
                pino[I[0:kk+2]]=1;n=I.shape[1]//2;pino[I[-1,:n+2]]=1;pino[I[-1-kk//2:,:n-1]]=1
                if p['nome'][:3]=='fre': pino[I[:,0]]=np.maximum(pino[I[:,0]],.25)
            else: pino[I[0]]=np.maximum(pino[I[0]],.18)
        pr=dict(massa=.25,tens=25,comp=25,cis=8,dobra=.35,pres=.8,atr=8)
    else:
        h=moldes.barra(W);R[:,1]-=o.get('sobra',.009)*(1-suave(.12,.42,h))+.004*(1-suave(.45,.62,h));pino[h>1.075]=1;pino[h<.125]=.08;pino[h<.101]=.8;pino[(h>1.0)&(h<=1.075)]=.15
        R[:,1]-=0;ang=.12*np.sign(W[:,0])*(1-suave(.11,.7,h));cx=np.sign(W[:,0])*.13;x=R[:,0]-cx;z=R[:,2].copy();R[:,0]=cx+x*np.cos(ang)+z*np.sin(ang);R[:,2]=z*np.cos(ang)-x*np.sin(ang)
        pr=dict(massa=.45,tens=40,comp=40,cis=15,dobra=2.5,pres=.9,atr=10)
    pr.update(o);N=normais(W,G);R+=N*(ruido(W,.17 if nome=='camisa' else .30,3)*(.0012 if nome=='camisa' else .0025))[:,None]*(pino[:,None]<1)
    ob=obj(nome,R,G);ob.shape_key_add(name='solto');kb=ob.shape_key_add(name='lugar');kb.data.foreach_set('co',P3(B).astype('f').ravel())
    kb.value=0;kb.keyframe_insert('value',frame=1);kb.value=1;kb.keyframe_insert('value',frame=int(quadros*.55))
    g=ob.vertex_groups.new(name='pino')
    for w in np.unique(pino[pino>0]): g.add(np.where(pino==w)[0].tolist(),float(w),'REPLACE')
    # corpo: sem maos e sem cabeca
    bom=cM[:,[NO.index(x) for x in('mao_e','mao_d','cabeca','dedos_e','dedos_d','pe_e','pe_d')]].sum(1)<.5;cF=cF[bom[cF].all(1)];co=obj('corpo',cV,cF);c=co.modifiers.new('c','COLLISION');co.collision.thickness_outer=.003;co.collision.cloth_friction=o.get('atrito',12);co.collision.damping=.5
    m=ob.modifiers.new('pano','CLOTH');S=m.settings;S.quality=o.get('passos',7);S.mass=pr['massa'];S.air_damping=1.5;S.tension_stiffness=pr['tens'];S.compression_stiffness=pr['comp'];S.shear_stiffness=pr['cis'];S.bending_stiffness=pr['dobra'];S.tension_damping=S.compression_damping=S.shear_damping=5;S.bending_damping=.5;S.vertex_group_mass='pino';S.pin_stiffness=1.
    S.use_pressure=True;S.uniform_pressure_force=pr['pres'];S.rest_shape_key=ob.data.shape_keys.key_blocks['solto']
    C=m.collision_settings;C.collision_quality=2;C.distance_min=.003;C.use_self_collision=True;C.self_distance_min=.0022;C.self_friction=5
    s.frame_start=1;s.frame_end=quadros;m.point_cache.frame_start=1;m.point_cache.frame_end=quadros;s.gravity=(0,0,-9.8*o.get('grav',1));t0=time.time()
    for f in range(1,quadros+1):
        s.frame_set(f)
        if f%8==0 or f==quadros:
            e=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();X=np.empty(len(W)*3,'f');e.vertices.foreach_get('co',X);X=D3(X.reshape(-1,3)).astype(float);print(nome,f,round(time.time()-t0,1),'max',np.abs(X-W).max().round(3),flush=True);np.savez(SAI+nome+o.get('suf','')+'_pano.npz',V=X,W=W,G=G)
    return X
if __name__=='__main__':
    n=sys.argv[1];o={a.split('=')[0]:(a.split('=')[1] if a.startswith('suf') else float(a.split('=')[1])) for a in sys.argv[2:]};
    o['niv']=int(o.get('niv',2))
    for k in('quadros','passos'): o[k]=int(o[k]) if k in o else {'quadros':64,'passos':7}[k]
    simula(n,**o)
