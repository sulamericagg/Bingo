"""Mao do protagonista a partir de escaneamento real: "Hand", Diana Liu (Thunk3D), CC BY 4.0 (sketchfab 145bf7391dab43f28914215f8adf6e32).
maoscan.py ALTA_p.npz PASTA_PBR_PELE SAIDA_MODELOS SAIDA_TEX [TAM]. Espaco: punho na origem, dedos -z, costas +y, polegar -x (mao direita)."""
import sys,json,math,numpy as np,bpy,bmesh,cv2,time
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf
ALTA,PBR,OM,OT=sys.argv[1:5];S=int(sys.argv[5]) if len(sys.argv)>5 else 2048;ESC=.352;PX=.00106;T0=time.time();fala=lambda *a:print(f'{time.time()-T0:.0f}s',*a,flush=True)
A=np.load(ALTA);P=A['P'].astype('f8');F=A['F'].astype('i8')
cc=connected_components(coo_matrix((np.ones(len(F)*2),(np.r_[F[:,0],F[:,1]],np.r_[F[:,1],F[:,2]])),shape=(len(P),)*2),directed=False)[1];m=cc==np.bincount(cc).argmax();r=np.cumsum(m)-1;F=r[F[m[F[:,0]]]];P=P[m]
O=(335,365);px=lambda x,y:np.array([-(O[1]-y)*PX*ESC,0,-(x-O[0])*PX*ESC])
P=np.stack([-P[:,1],-P[:,2],P[:,0]],1)*ESC;orig=np.array([-(350-O[1])*PX*ESC,0,-(O[0]-500)*PX*ESC]);P-=orig;c=P[np.abs(P[:,2])<.004];P[:,1]-=(c[:,1].max()+c[:,1].min())/2
if np.einsum('ij,ij->i',P[F[:,0]],np.cross(P[F[:,1]],P[F[:,2]])).sum()<0: F=F[:,::-1]
fala('alta',len(P),len(F),P.min(0).round(3),P.max(0).round(3))
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
def malha(n,P,F):
    me=bpy.data.meshes.new(n);me.vertices.add(len(P));me.vertices.foreach_set('co',P.astype('f4').ravel());me.loops.add(len(F)*3);me.loops.foreach_set('vertex_index',F.astype('i4').ravel());me.polygons.add(len(F));me.polygons.foreach_set('loop_start',np.arange(0,len(F)*3,3,dtype='i4'));me.polygons.foreach_set('use_smooth',[True]*len(F));me.update();me.validate();o=bpy.data.objects.new(n,me);sc.collection.objects.link(o);return o
alta=malha('alta',P,F);mo=alta.modifiers.new('d','DECIMATE');mo.ratio=10800/len(F);b=alta.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();bm=bmesh.new();bm.from_mesh(b);alta.modifiers.clear();fala('reduzida',len(bm.faces))
ZC=.040;bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,ZC),plane_no=(0,0,1),clear_outer=True);bmesh.ops.triangulate(bm,faces=bm.faces[:])
bo=[e for e in bm.edges if e.is_boundary and min(v.co.z for v in e.verts)>ZC-.002]
for z in (.055,.075,.10,.14):
    r=bmesh.ops.extrude_edge_only(bm,edges=bo);k=1+(z-.04)*2.4
    for v in [x for x in r['geom'] if isinstance(x,bmesh.types.BMVert)]: v.co=(v.co.x*(1+.045*k*.5),v.co.y*(1+.05*k*.5),z)
    bo=[x for x in r['geom'] if isinstance(x,bmesh.types.BMEdge) and x.is_boundary and min(v.co.z for v in x.verts)>z-.001]
bmesh.ops.triangulate(bm,faces=bm.faces[:]);bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]);me=bpy.data.meshes.new('mao');bm.to_mesh(me);bm.free();ob=bpy.data.objects.new('mao',me);sc.collection.objects.link(ob)
for p in me.polygons: p.use_smooth=True
# ---- juntas: marcadas na foto do escaneamento (pixels) e centradas na carne
JP={'thumb':[('metacarpal',(378,312)),('phalanx-proximal',(458,226)),('phalanx-distal',(530,177)),('tip',(592,134))],'index-finger':[('metacarpal',(385,335)),('phalanx-proximal',(545,298)),('phalanx-intermediate',(660,280)),('phalanx-distal',(728,269)),('tip',(783,266))],'middle-finger':[('metacarpal',(385,355)),('phalanx-proximal',(553,352)),('phalanx-intermediate',(677,353)),('phalanx-distal',(754,353)),('tip',(813,354))],'ring-finger':[('metacarpal',(385,377)),('phalanx-proximal',(540,401)),('phalanx-intermediate',(652,423)),('phalanx-distal',(728,428)),('tip',(784,430))],'pinky-finger':[('metacarpal',(385,397)),('phalanx-proximal',(520,453)),('phalanx-intermediate',(607,489)),('phalanx-distal',(665,503)),('tip',(711,510))]}
bv=BVHTree.FromPolygons([v.co[:] for v in me.vertices],[p.vertices[:] for p in me.polygons])
def meio(p):
    a=bv.ray_cast(Vector((p[0],.3,p[2])),Vector((0,-1,0)))[0];b=bv.ray_cast(Vector((p[0],-.3,p[2])),Vector((0,1,0)))[0];return np.array([p[0],b.y+(a.y-b.y)*.56,p[2]]) if a and b else None
nomes=['wrist'];MJ=[np.eye(4)];pai=[-1];J={}
for d,l in JP.items():
    q=[meio(px(*c)) for _,c in l];assert all(x is not None for x in q),d
    for k,(n,_) in enumerate(l):
        a=q[k+1]-q[k] if k+1<len(q) else q[k]-q[k-1];z=-a/np.linalg.norm(a);y=np.array([-.62,.78,.0]) if d=='thumb' else np.array([0,1.,0]);y=y-z*(y@z);y/=np.linalg.norm(y);M=np.eye(4);M[:3,0]=np.cross(y,z);M[:3,1]=y;M[:3,2]=z;M[:3,3]=q[k];J[d+'-'+n]=len(nomes);pai.append(0 if k==0 else len(nomes)-1);nomes.append(d+'-'+n);MJ.append(M)
pai[0]=len(nomes);nomes.append('braco');MJ.append(np.eye(4));pai.append(-1);NB=len(nomes);print({k:MJ[i][:3,3].round(3).tolist() for k,i in J.items() if 'proximal' in k or 'tip' in k})
# ---- pesos: distancia ate cada osso (a pose aberta separa bem os dedos), alisada pela malha
V=np.array([v.co[:] for v in me.vertices]);FB=np.array([p.vertices[:] for p in me.polygons]);WE=np.zeros((len(V),NB))
for i,n_ in enumerate(nomes):
    if n_.endswith('-tip'): continue
    a=MJ[i][:3,3] if i!=NB-1 else np.array([0,0,.016]);f=MJ[i+1][:3,3] if 0<i<NB-1 else np.array([0,0,-.018]) if i==0 else np.array([0,0,.14]);d=f-a;t=np.clip((V-a)@d/(d@d),0,1);di=np.linalg.norm(V-a-t[:,None]*d,axis=1);WE[:,i]=(1/np.maximum(di*(1.25 if 'metacarpal' in n_ else 1),.0015))**7
WE/=WE.sum(1,keepdims=True);E=np.unique(np.sort(np.r_[FB[:,:2],FB[:,1:],FB[:,::2]],1),axis=0);AD=coo_matrix((np.ones(len(E)*2),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),shape=(len(V),)*2).tocsr();gr=np.maximum(np.asarray(AD.sum(1)).reshape(-1,1),1)
for _ in range(5): WE=.5*WE+.5*(AD@WE)/gr
# ---- UV e transferencia do detalhe
bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob;bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(70),island_margin=.004);bpy.ops.object.mode_set(mode='OBJECT')
ob.parent=None;ob.modifiers.clear();mt=bpy.data.materials.new('m');mt.use_nodes=True;me.materials.append(mt);nt=mt.node_tree;no=nt.nodes.new('ShaderNodeTexImage');nt.nodes.active=no
sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.render.bake.use_selected_to_active=True;sc.render.bake.cage_extrusion=.0025;sc.render.bake.max_ray_distance=.006;sc.render.bake.margin=8;alta.select_set(True);bpy.context.view_layer.objects.active=ob;w=bpy.data.worlds.new('w');sc.world=w;R={}
ob.hide_render=False
for t,sm in (('NORMAL',1),('AO',48)):
    im=bpy.data.images.new(t,S,S,float_buffer=True,is_data=True);no.image=im;sc.cycles.samples=sm;w.light_settings.distance=.014;bpy.ops.object.bake(type=t);x=np.empty(S*S*4,'f4');im.pixels.foreach_get(x);R[t]=x.reshape(S,S,4)[::-1,:,:3];fala('assou',t)
ul=me.uv_layers.active.data;uv=np.array([u.uv[:] for u in ul]);li=np.array([l.vertex_index for l in me.loops]);chv,idx0,inv=np.unique(np.c_[li,np.round(uv*65536)],axis=0,return_index=True,return_inverse=True);VI=li[idx0];UV=uv[idx0].copy();UV[:,1]=1-UV[:,1];IDX=inv.reshape(-1).reshape(-1,3)
N=np.zeros_like(V);q=np.cross(V[FB[:,1]]-V[FB[:,0]],V[FB[:,2]]-V[FB[:,0]])
for i in range(3): np.add.at(N,FB[:,i],q)
N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
# ---- cor: pele do pacote em 3 eixos + sangue nas juntas + unhas
TP=np.zeros((S,S,3));TN=np.zeros((S,S,3));TW=np.zeros((S,S,NB),'f4');cob=np.zeros((S,S),bool);U=UV*S;VP,VN,VW=V[VI],N[VI],WE[VI]
for t in IDX:
    a,b_,c_=U[t];lo=np.maximum(np.floor(np.minimum(np.minimum(a,b_),c_)).astype(int),0);hi=np.minimum(np.ceil(np.maximum(np.maximum(a,b_),c_)).astype(int),S-1);xs,ys=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1));d=(b_[1]-c_[1])*(a[0]-c_[0])+(c_[0]-b_[0])*(a[1]-c_[1])
    if abs(d)<1e-9 or xs.size==0: continue
    w0=((b_[1]-c_[1])*(xs+.5-c_[0])+(c_[0]-b_[0])*(ys+.5-c_[1]))/d;w1=((c_[1]-a[1])*(xs+.5-c_[0])+(a[0]-c_[0])*(ys+.5-c_[1]))/d;k=(w0>-.05)&(w1>-.05)&(1-w0-w1>-.05);w=np.stack([w0[k],w1[k],1-w0[k]-w1[k]],1);TP[ys[k],xs[k]]=w@VP[t];TN[ys[k],xs[k]]=w@VN[t];TW[ys[k],xs[k]]=w@VW[t];cob[ys[k],xs[k]]=True
p=TP[cob];n=TN[cob];n/=np.linalg.norm(n,axis=1,keepdims=True);w=TW[cob];fala('texels',cob.mean().round(2))
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1));w3=np.abs(n)**5;w3/=w3.sum(1,keepdims=True)
def tri(f,e):
    im=np.asarray(Image.open(f).convert('RGB')).astype('f4');H=im.shape[0];s=lambda a,b:im[((b/e)%1*H).astype(int)%H,((a/e)%1*H).astype(int)%H];return s(p[:,2],p[:,1])*w3[:,:1]+s(p[:,2],p[:,0])*w3[:,1:2]+s(p[:,0],p[:,1])*w3[:,2:]
pel=tri(PBR+'/Pele-Bracos/BaseColor.jpg',.085);pel=pel/pel.mean(0);man=tri(PBR+'/Pele-Trabalhador/BaseColor.jpg',.12);man=man/man.mean(0)
dorso=ss(-.25,.45,n[:,1])[:,None];C=np.array([186,135,109.])*dorso+np.array([204,146,124.])*(1-dorso);C=C*(1+(pel-1)*(.35+.65*dorso))*(1+(man-1)*.55)
loc=lambda i:(p-MJ[i][:3,3])@MJ[i][:3,:3];ver=np.zeros(len(p));RO=np.full(len(p),.58);NU=np.zeros(len(p))
for d in JP:
    for nn,r,f in (('phalanx-proximal',.013,.55),('phalanx-intermediate',.010,.8),('phalanx-distal',.008,.6),('tip',.012,.55)):
        if d+'-'+nn in J: ver+=f*np.exp(-(np.linalg.norm(loc(J[d+'-'+nn]),axis=1)/r)**2)
    i=J[d+'-tip'];k=J[d+'-phalanx-distal'];q=loc(i);wd=ss(.25,.6,w[:,k]);lw={'thumb':.0080,'index-finger':.0062,'middle-finger':.0065,'ring-finger':.0062,'pinky-finger':.0050}[d];ln=lw*1.12;zc=.0035+ln*.35;dx=np.abs(q[:,0])/lw;dz=(q[:,2]-zc)/ln;rr=(dx**3+np.abs(dz)**3)**(1/3);up=n@MJ[i][:3,1];un=ss(1.04,.94,rr)*ss(.25,.45,up)*wd;bor=np.exp(-((rr-1.05)/.06)**2)*ss(.2,.4,up)*wd;pon=ss(-.72,-.84,dz);cu=np.array([214,158,142.])*(1-pon[:,None])+np.array([222,206,182.])*pon[:,None]
    C=C*(1-un[:,None])+cu*un[:,None];C*=(1-.22*bor)[:,None];RO=RO*(1-un)+.24*un;NU=np.maximum(NU,un)
C+=np.array([16,-9,-9.])*np.clip(ver,0,1.1)[:,None]*(1-NU[:,None])
IT=np.zeros((S,S,3),'f4');RR=np.zeros((S,S),'f4');IT[cob]=C;RR[cob]=RO;q=edt(~cob,return_distances=False,return_indices=True);IT=IT[q[0],q[1]];RR=RR[q[0],q[1]];ao_=np.clip(R['AO'][...,0],0,1)[q[0],q[1]];nz=R['NORMAL'][q[0],q[1]]
cur=gf(ao_,1)-gf(ao_,14);IT*=(.58+.42*ao_**.8)[...,None];IT*=(1+np.clip(cur*1.1,-.22,.10))[...,None];IT[...,0]+=np.clip(1-ao_,0,1)*14
Image.fromarray(np.clip(IT,0,255).astype('u1')).save(OT+'/pele_c.jpg',quality=91)
Image.fromarray(np.clip(np.stack([nz[...,0]*255,nz[...,1]*255,RR*255],2),0,255).astype('u1')).save(OT+'/pele_n.jpg',quality=92,subsampling=0)
top=np.argsort(-WE,1)[:,:4];tw=np.take_along_axis(WE,top,1);tw/=tw.sum(1,keepdims=True)
# ---- manga: punho com costura e botao, dobras de tecido
rg=np.random.default_rng(3);M=56;sv=[];su=[];cor=[];sf=[];per=[(.064,-.0015),(.048,.0005),(.0455,.0028),(.047,.0048),(.055,.0052),(.070,.0054),(.084,.0052),(.0875,.0046),(.0885,.0026),(.092,.0042),(.105,.0066),(.120,.0078),(.138,.0088),(.158,.0100),(.180,.0115),(.205,.0130),(.235,.0150),(.27,.017),(.31,.020),(.36,.023),(.42,.027),(.55,.034),(.72,.040)];ang=np.linspace(0,2*np.pi,M+1);vv=0
bw=V[(V[:,2]>.036)&(V[:,2]<.0405)];RX,RY=np.ptp(bw[:,0])/2,np.ptp(bw[:,1])/2;CX,CY=(bw[:,0].max()+bw[:,0].min())/2,(bw[:,1].max()+bw[:,1].min())/2;print('punho raio',RX,RY,CX,CY)
def raio(a,z,dr):
    f=max(0,(z-.04)/.15);am=ss(.088,.13,np.array(z))*1.;d=am*(.0032*np.sin(2*a+z*60+1)+.0030*np.sin(z*165+2.4*np.sin(a+.6)+a)+.0019*np.sin(3*a-z*110+2)+.0012*np.sin(5*a+z*230));d=d+.0007*np.sin(3*a+1);rx,ry=RX+.0025+dr+.010*min(f,2)+d,RY+.0025+dr+.012*min(f,2)+d;return np.array([CX+rx*np.cos(a),CY+ry*np.sin(a)-.03*max(0,z-.16),z+.0010*np.sin(a*3+1)+am*.002*np.sin(2*a+z*80)])
for i,(z,dr) in enumerate(per):
    if i: vv+=math.hypot(z-per[i-1][0],dr-per[i-1][1])
    for k in range(M+1): sv.append(raio(ang[k%M],z,dr));su.append((k/M*2.2,vv/.10));cor.append((1,1,1) if i!=8 else (.55,.55,.55))
for i in range(len(per)-1):
    for k in range(M): a=i*(M+1)+k;sf+=[(a,a+M+2,a+1),(a,a+M+1,a+M+2)]
sv=np.array(sv);sf=np.array(sf);sn=np.zeros_like(sv);q=np.cross(sv[sf[:,1]]-sv[sf[:,0]],sv[sf[:,2]]-sv[sf[:,0]])
for i in range(3): np.add.at(sn,sf[:,i],q)
e=np.arange(0,len(sv),M+1);s_=sn[e]+sn[e+M];sn[e]=s_;sn[e+M]=s_;sn/=np.linalg.norm(sn,axis=1,keepdims=True)+1e-12
k0=10*(M+1)
if (sn[k0:,:2]*(sv[k0:,:2]-[CX,CY])).sum(1).mean()<0: sf=sf[:,::-1];sn=-sn
def ponto(a0,z0,a1,z1,r=.00042,c=(7.5,3.6,1.25)):  # pontinho de linha grossa
    global sv,sn,su,sf,cor
    dr=.0057 if z0<.0875 else .0068;p0,p1=raio(a0,z0,dr),raio(a1,z1,dr);o=np.array([math.cos((a0+a1)/2)*RY,math.sin((a0+a1)/2)*RX,0]);o/=np.linalg.norm(o);t=p1-p0;t/=np.linalg.norm(t);s=np.cross(o,t);vs=[];ns=[]
    for q,h in ((p0,-.0006),(p0*.7+p1*.3,.0002),(p0*.3+p1*.7,.0002),(p1,-.0006)):
        for v,nn in ((s*r*1.3,s),(o*r,o),(-s*r*1.3,-s)): vs.append(q+o*h+v);ns.append(nn)
    b=len(sv);ff=[(b+i*3+j,b+i*3+j+1,b+i*3+j+4) for i in range(3) for j in range(2)]+[(b+i*3+j,b+i*3+j+4,b+i*3+j+3) for i in range(3) for j in range(2)];x=np.array(ff);vv_=np.array(vs)
    if np.cross(vv_[x[0][1]-b]-vv_[x[0][0]-b],vv_[x[0][2]-b]-vv_[x[0][0]-b])@ns[1]<0: x=x[:,::-1]
    sv=np.r_[sv,vv_];sn=np.r_[sn,np.array(ns)];su+=[(0.1,.1)]*12;sf=np.r_[sf,x];cor+=[c]*12
for z in (.0525,.0815,.0950,.0990):
    K=52
    for k in range(K): ponto(2*np.pi*(k+.14)/K,z,2*np.pi*(k+.80)/K,z)
hd=json.dumps(dict(nv=len(VI),ni=int(IDX.size),mv=len(sv),mi=int(sf.size),ossos=[dict(n=k,pai=pai[i],m=MJ[i].T.reshape(-1).round(6).tolist()) for i,k in enumerate(nomes)],punho=[RX,RY,CX,CY])).encode();hd+=b' '*(-len(hd)%4);f4=lambda a:np.asarray(a).astype('<f4').tobytes()
open(OM+'/mao.bin','wb').write(np.uint32(len(hd)).tobytes()+hd+f4(VP)+f4(VN)+f4(UV)+f4(tw[VI])+top[VI].astype('u1').tobytes()+IDX.astype('<u4').tobytes()+f4(sv)+f4(sn)+f4(su)+f4(cor)+sf.astype('<u4').tobytes());fala('pronto',len(VI),len(IDX),'manga',len(sv),len(sf))
