"""Fiscal do cenario: acha placa tapada, peca flutuando e peca enterrada. Uso: fiscal.py <sala.blend> ...
 placa: de cada ponto da arte sai um raio para a frente; se bater em algo a menos de 60 cm, tem coisa na frente.
 flutua: cada peca solta precisa encostar (2,5 cm) em outra ate chegar na estrutura da sala."""
import bpy,sys,os,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
W=os.environ['TRAB'];ruim=0
for s in sys.argv[1:]:
    bpy.ops.wm.open_mainfile(filepath=f'{W}/{s}.blend');V=[];F=[];M=[];O=[];k=0
    for o in bpy.data.objects:
        if o.type!='MESH': continue
        me=o.data;v=[o.matrix_world@x.co for x in me.vertices];V+=v;nm=[m.name.split('.')[0] for m in me.materials]
        for p in me.polygons: F.append(tuple(i+k for i in p.vertices));M.append(nm[p.material_index]);O.append(o.name)
        k+=len(v)
    T=BVHTree.FromPolygons(V,F);P=np.array([tuple(v) for v in V]);chave=np.round(P*2000).astype(np.int64);_,u=np.unique(chave,axis=0,return_inverse=True);u=u.ravel()
    a=[u[f[i]] for f in F for i in range(len(f))];b=[u[f[(i+1)%len(f)]] for f in F for i in range(len(f))];n,lab=connected_components(coo_matrix((np.ones(len(a)),(a,b)),shape=(u.max()+1,)*2),directed=False);comp=np.array([lab[u[f[0]]] for f in F])
    # ---- placas
    for i,f in enumerate(F):
        if not M[i].startswith('art_') or 'caixa' in M[i] or 'sol' in M[i] or len(f)!=4: continue
        c=[V[q] for q in f];N=(c[1]-c[0]).cross(c[3]-c[0]).normalized();tot=tap=0;quem={}
        for x in np.linspace(.04,.96,13):
            for y in np.linspace(.08,.92,7):
                p=(c[0]*(1-x)+c[1]*x)*(1-y)+(c[3]*(1-x)+c[2]*x)*y;h=T.ray_cast(p+N*.0025,N,.6);tot+=1
                if h[0] is not None: tap+=1;q=f'{O[h[2]]}/{M[h[2]]}';quem[q]=quem.get(q,0)+1
        if tap/tot>.03:
            m=(c[0]+c[2])/2;print(f'{s} PLACA TAPADA {M[i]} {100*tap//tot}% em ({m.x:.1f},{m.y:.1f},{m.z:.1f}) por',max(quem,key=quem.get));ruim+=1
    # ---- flutuando: liga pecas que se encostam e ve quem nao chega na maior estrutura
    VC=[[] for _ in range(n)]
    for i,f in enumerate(F): VC[comp[i]]+=f
    E=[];tam=np.zeros(n)
    for c in range(n):
        ix=sorted(set(VC[c]));
        if not ix: continue
        q=P[ix];tam[c]=np.linalg.norm(q.max(0)-q.min(0));cs=[V[i] for i in ix[::max(1,len(ix)//60)]]
        for i in VC[c][::max(1,len(VC[c])//40)]: pass
        fc=[V[F[i][0]].lerp(V[F[i][len(F[i])//2]],.5) for i in np.where(comp==c)[0][:80]]
        for p in cs+fc:
            for h in T.find_nearest_range(p,.025):
                if comp[h[2]]!=c: E.append((c,comp[h[2]]))
    E=np.array(E);_,g=connected_components(coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(n,n)),directed=False);raiz=np.argmax(np.bincount(g,weights=tam))
    for h in set(g[c] for c in range(n) if VC[c] and g[c]!=raiz):
        cs=[c for c in range(n) if g[c]==h and VC[c]];q=P[[i for c in cs for i in VC[c]]];lo,hi=q.min(0),q.max(0);i0=next(i for i in range(len(F)) if comp[i]==cs[0])
        # enterrada ou atravessando outra peca nao e flutuar
        nos=BVHTree.FromPolygons(V,[F[i] for i in np.where(np.isin(comp,cs))[0]]);res=BVHTree.FromPolygons(V,[F[i] for i in np.where(~np.isin(comp,cs))[0]])
        if nos.overlap(res): continue
        vao=min((res.find_nearest(Vector(p))[3] or 9) for p in q[::max(1,len(q)//200)])
        if vao<.03: continue
        print(f'{s} FLUTUA {O[i0]}/{M[i0]} x{lo[0]:.2f}..{hi[0]:.2f} y{lo[1]:.2f}..{hi[1]:.2f} z{lo[2]:.2f}..{hi[2]:.2f} vao {vao*100:.0f}cm');ruim+=1
print('FISCAL: problemas =',ruim)
