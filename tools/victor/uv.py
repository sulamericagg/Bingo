import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from monta import *;import bpy,rend
VB=obj(D+'3dobjs/base.obj')[0];Vb=base(np.load(S+'w/V1.npy'))[mapa]
rend.limpa();o=rend.malha('u',Vb,FB);me=o.data;me.uv_layers.new(name='UVMap')
bo=np.array([mapa[i] in {j for r in J['AB'][1] for j in r} for i in range(NV)]);ol=np.array([mapa[i] in {j for s in J['AO'] for r in J['AO'][s][1] for j in r} for i in range(NV)])
cl=np.where(bo[FB].all(1),1,np.where(ol[FB].all(1),2,np.where(orv[FB].all(1),3,0)))
# nao deixa a pele de fora cair na classe da boca/olho: so quem e interior
cl[(cl==1)&~inte[FB].any(1)]=0;cl[(cl==2)&~inte[FB].any(1)]=0
for _ in range(3):
    cntv=np.zeros(NV);[cntv.__setitem__(f,cntv[f]+1) for f in FB[cl==3]]
    cl[(cl==0)&((cntv[FB]>0).sum(1)>=3)&(abs(Vb[FB].mean(1)[:,0])>.066)]=3
mid=np.array([ (mapa[i]<len(VB) and abs(VB[mapa[i]][0])<1e-6) for i in range(NV)])
nk=int(inv[min(laco,key=lambda i:np.load(S+'w/V0.npy')[i][2])]);kk=laco.index(mapa[nk]);mid2=mid.copy()
for r in range(AN): mid2[inv[n0+r*NL+kk]]=True
ef={}
for k,f in enumerate(FB):
    for a in range(4): ef.setdefault(tuple(sorted((f[a],f[(a+1)%4]))),[]).append(k)
for e in me.edges:
    a,b=sorted(e.vertices);fs=ef[(a,b)];sm=len(fs)==2 and cl[fs[0]]!=cl[fs[1]]
    if mid2[a] and mid2[b] and Vb[[a,b]][:,2].max()<.035 : sm=True
    e.use_seam=bool(sm)
g=o.vertex_groups.new(name='peso')
bpy.context.view_layer.objects.active=o;o.select_set(True);N=normais(Vb,FB)
for i in range(NV): g.add([i],float(np.clip(.25+.9*np.clip(N[i,2],0,1)*(Vb[i,2]>.03),.1,1)),'REPLACE')
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
try: bpy.ops.uv.unwrap(method='MINIMUM_STRETCH',margin=.004,iterations=40,use_weights=True,weight_group='peso',weight_factor=1.0)
except Exception as e: print('ERRO',e);bpy.ops.uv.unwrap(method='ANGLE_BASED',margin=.004)
bpy.ops.object.mode_set(mode='OBJECT')
u=np.zeros(len(me.loops)*2,'f');me.uv_layers[0].data.foreach_get('uv',u);U=u.reshape(-1,4,2)
# ilhas: junta por face/uv
par=list(range(len(FB)))
def fd(x):
    while par[x]!=x: par[x]=par[par[x]];x=par[x]
    return x
for e,fs in ef.items():
    if len(fs)==2:
        a,b=fs;ia=[list(FB[a]).index(v) for v in e];ib=[list(FB[b]).index(v) for v in e]
        if abs(U[a][ia]-U[b][ib]).max()<1e-5: par[fd(a)]=fd(b)
rt=np.array([fd(k) for k in range(len(FB))]);R=[]
for r in np.unique(rt): k=rt==r;q=U[k].reshape(-1,2);R.append((k.sum(),int(np.median(cl[k])),q.min(0).round(3),q.max(0).round(3),Vb[FB[k]].mean((0,1)).round(3)));print(*R[-1])
# empacota: rosto grande, coluna da direita com orelhas e boca
def poe(k,x,y,w,h,gira=False):
    q=U[k].copy()
    if gira: q=q[...,::-1]*[1,-1]
    a,b=q.reshape(-1,2).min(0),q.reshape(-1,2).max(0);e=min(w/(b[0]-a[0]),h/(b[1]-a[1]));U[k]=(q-a)*e+[x,y]
g=sorted(((rt==r).sum(),r) for r in np.unique(rt))[::-1];pr=[r for _,r in g]
poe(rt==pr[0],.004,.004,.785,.992);U[rt==pr[0]]*=1
import itertools
res=[r for r in pr[1:]];ear=[r for r in res if np.median(cl[rt==r])==3 and (rt==r).sum()>100]
for i,r in enumerate(ear): poe(rt==r,.795,.004+i*.235,.2,.228)
res=[r for r in res if r not in ear];x,y=.795,.49
for r in res:
    w=.2 if (rt==r).sum()>200 else .095
    if x+w>1: x=.795;y+=.1
    poe(rt==r,x,y,w-.004,w-.004);x+=w
    if w==.2: x=.795;y+=.2
print('ocupa',U.min((0,1)),U.max((0,1)))
np.savez(S+'w/uv.npz',U=U,rt=rt,cl=cl)
im=np.full((1400,1400,3),255,'u1');cor={0:(0,0,0),1:(0,0,220),2:(220,0,0),3:(0,140,0)}
for k in range(len(FB)): cv2.polylines(im,[np.int32(U[k]*[1400,-1400]+[0,1400])],True,cor[cl[k]],1,cv2.LINE_AA)
cv2.imwrite(S+'w/uv.png',im)
