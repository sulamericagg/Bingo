import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from expr import *;import bpy,rend
def mhclo(p,V):
    d={};lin=[];md='';esc=[1,1,1]
    for l in open(p,encoding='utf8',errors='ignore'):
        s=l.split()
        if not s or s[0][0]=='#': continue
        if s[0]=='verts': md='v';continue
        if s[0]=='delete_verts': md='d';continue
        if md=='v' and s[0].lstrip('-').isdigit(): lin.append(s);continue
        if s[0] in('x_scale','y_scale','z_scale'): e='xyz'.index(s[0][0]);esc[e]=abs(V[int(s[1])][e]-V[int(s[2])][e])/float(s[3])
    R=[]
    for s in lin:
        if len(s)==1: R.append(V[int(s[0])]);continue
        w=[float(x) for x in s[3:9]];R.append(sum(V[int(s[k])]*w[k] for k in range(3))+np.array(w[3:6])*esc)
    return np.array(R)
def dec(V,F,U,T,razao,solto=None):
    """reduz triangulos no Blender e devolve cantos com uv, e de qual vertice original cada um veio"""
    rend.limpa();o=rend.malha('d',V,F,uv=U,T=T);m=o.modifiers.new('d','DECIMATE');m.ratio=razao
    if solto is not None:
        g_=o.vertex_groups.new(name='g');[g_.add([i],float(w),'REPLACE') for i,w in enumerate(solto)];m.vertex_group='g'
    g=bpy.context.evaluated_depsgraph_get();me=o.evaluated_get(g).to_mesh();me.calc_loop_triangles()
    P=np.array([v.co for v in me.vertices])[:,[0,2,1]]*[1,1,-1];L=me.loops;uv=me.uv_layers[0].data;tr=[[l for l in t.loops] for t in me.loop_triangles];return P,np.array([[L[l].vertex_index for l in t] for t in tr]),np.array([[uv[l].uv[:] for l in t] for t in tr])
def rot(P,D_):
    Q=P+D_;a,b=P.mean(0),Q.mean(0);U_,_,Vt=np.linalg.svd((P-a).T@(Q-b));R=Vt.T@np.diag([1,1,np.sign(np.linalg.det(Vt.T@U_.T))])@U_.T;return lambda X:(X-a)@R.T+b-X
MOV={}
def rig(P,D_): f=rot(P,D_);MOV[len(MOV)]=f;return f(P)
def pecas():
    from scipy.spatial import cKDTree
    R,cheio=expressoes();B=R0;out={}
    cam=A+'teeth/teeth_base/teeth_base';_,T,F=obj(cam+'.obj');V=mhclo(cam+'.mhclo',B);P=list(range(len(V)))
    def fd(x):
        while P[x]!=x: P[x]=P[P[x]];x=P[x]
        return x
    for g,f,t in F:
        for i in f[1:]: P[fd(i)]=fd(f[0])
    r=np.array([fd(i) for i in range(len(V))]);un,ct=np.unique(r,return_counts=True);gum=un[np.argmax(ct)]
    V0_=mhclo(cam+'.mhclo',V0h);tc={u:V0_[r==u].mean(0) for u in un if u!=gum};ym=sorted(tc.items(),key=lambda a:a[1][1]);# separa arcos: 16 mais baixos depois de tirar a inclinacao
    X=np.array([c for _,c in tc.items()]);ks=list(tc);up={}
    for i,k in enumerate(ks): dd=np.hypot(X[:,0]-X[i,0],X[:,2]-X[i,2])+(abs(X[:,1]-X[i,1])<.003)*9;j=np.argmin(dd);up[k]=bool(X[i,1]>X[j,1])
    print('dentes cima',sum(up.values()))
    tv=np.where(r!=gum)[0];tu=np.array([up[r[i]] for i in tv]);kd=cKDTree(V0_[tv]);gu=np.zeros(len(V),bool);gu[tv]=tu;gi=np.where(r==gum)[0];gu[gi]=tu[kd.query(V0_[gi])[1]]
    def rec(V):  # recua um pouco: na prancha o dente mal aparece
        V=V*[.84,1,1]+np.array([0,0,-.0070]);V[:,2]-=.0065*np.clip(abs(V[:,0])/.022,0,1.2)**2;return V
    quais=['jawOpen','mouthClose','grito','choro','mouthPucker']
    Dd={n:mhclo(cam+'.mhclo',B+cheio[n])-V for n in quais}
    for nome,lado in(('dentes_cima',True),('dentes_baixo',False)):
        pt=[]
        for gg,rz in((False,.32),(True,.18)):
            fs=[(f,t) for g,f,t in F if (r[f[0]]==gum)==gg and (gu[f].mean()>.5)==lado];ix=np.unique([f for f,_ in fs]);iv={a:b for b,a in enumerate(ix)}
            p,tr,uv=dec(V[ix],[[iv[i] for i in f] for f,_ in fs],T,[t for _,t in fs],rz);w=cKDTree(V[ix]).query(p)[1];pt.append((rec(p)+[0,-.0042 if lado else -.0015,-.001 if lado else -.003],tr,uv,{n:Dd[n][ix][w] for n in quais}))
        a,b=pt;nA=len(a[0]);d={n:np.r_[a[3][n],b[3][n]] for n in quais}
        if lado: d={}
        else: # mandibula: o queixo de cima nao anda; tira o deslize dos dentes para a frente no bico
            d.pop('mouthPucker')
        if d: d={n:rig(np.r_[a[0],b[0]],v) for n,v in d.items()}
        if not lado:
            for q_ in(a,b): q_[0][:,2]-=.013*np.clip((.100-q_[0][:,1])/.026,0,1)   # gengiva de baixo nao atravessa o queixo
        out[nome]=(np.r_[a[0],b[0]],np.r_[a[1],b[1]+nA],np.r_[a[2],b[2]],d)
    cam=A+'tongue/tongue01/tongue01';_,T,F=obj(cam+'.obj');V=mhclo(cam+'.mhclo',B);p,tr,uv=dec(V,[f for _,f,_ in F],T,[t for _,_,t in F],.8);w=cKDTree(V).query(p)[1]
    pl=rec(p)+[0,-.0055,-.006];nq=[n for n in quais if n!='mouthPucker'];k=(.35+.65*ss(pl[:,2],.03,.08))[:,None];out['lingua']=(pl,tr,uv,{n:MOV[i](pl)*k for i,n in enumerate(nq)})
    return out,R
if __name__=='__main__':
    o,R=pecas()
    import pickle;pickle.dump((o,R),open(S+'w/pecas.pkl','wb'))
    for k,v in o.items(): print(k,len(v[1]),v[0].min(0).round(3),v[0].max(0).round(3),{n:float(abs(d).max().round(3)) for n,d in v[3].items()})
    print('boca y',fy(1204),fy(1229),'z',pz(1353))
