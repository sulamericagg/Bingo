import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from textura import *;import json,struct,pickle,olho
DEST=os.environ.get('VICTOR_SAIDA',S+'out')+'/'
class GLB:
    def __init__(s): s.b=bytearray();s.j=dict(asset=dict(version='2.0',generator='tools/victor_cabeca.py'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],materials=[],textures=[],images=[],samplers=[dict(magFilter=9729,minFilter=9987,wrapS=33071,wrapT=33071)],accessors=[],bufferViews=[])
    def bv(s,a,alvo=None):
        while len(s.b)%4: s.b+=b'\0'
        d=dict(buffer=0,byteOffset=len(s.b),byteLength=a.nbytes);alvo and d.update(target=alvo);s.b+=a.tobytes();s.j['bufferViews'].append(d);return len(s.j['bufferViews'])-1
    def ac(s,A,tipo,alvo=34962,mm=False):
        A=np.ascontiguousarray(A);ct={'float32':5126,'uint16':5123,'uint8':5121,'uint32':5125}[str(A.dtype)];d=dict(bufferView=s.bv(A,alvo),componentType=ct,count=len(A),type=tipo)
        if mm: d['min']=np.atleast_1d(A.min(0)).tolist();d['max']=np.atleast_1d(A.max(0)).tolist()
        s.j['accessors'].append(d);return len(s.j['accessors'])-1
    def esparso(s,A,tol,mm=False):
        A=A.astype('f4');k=np.where(abs(A).max(1)>tol)[0];d=dict(componentType=5126,count=len(A),type='VEC3');Z=np.zeros_like(A);Z[k]=A[k]
        if not len(k): k=np.array([0])
        if len(k)*14>len(A)*12: return s.ac(Z,'VEC3',34962,mm)
        d['sparse']=dict(count=len(k),indices=dict(bufferView=s.bv(k.astype('u2')),componentType=5123),values=dict(bufferView=s.bv(A[k])))
        if mm: d['min']=Z.min(0).tolist();d['max']=Z.max(0).tolist()
        s.j['accessors'].append(d);return len(s.j['accessors'])-1
    def tex(s,u):
        for i,t in enumerate(s.j['images']):
            if t['uri']==u: return dict(index=i)
        s.j['images'].append(dict(uri=u,mimeType='image/png' if u.endswith('png') else 'image/jpeg'));s.j['textures'].append(dict(source=len(s.j['images'])-1,sampler=0));return dict(index=len(s.j['images'])-1)
    def mat(s,nome,cor=None,normal=None,rug=None,fr=1.,nf=1.,base=(1,1,1,1),alfa=None,corte=.4,dupla=False,ext=None):
        m=dict(name=nome,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=fr,baseColorFactor=list(base)))
        if cor: m['pbrMetallicRoughness']['baseColorTexture']=s.tex(cor)
        if rug: m['pbrMetallicRoughness']['metallicRoughnessTexture']=s.tex(rug)
        if normal: m['normalTexture']=dict(s.tex(normal),scale=nf)
        if alfa: m['alphaMode']=alfa
        if alfa=='MASK': m['alphaCutoff']=corte
        if dupla: m['doubleSided']=True
        if ext: m['extensions']=ext;s.j['extensionsUsed']=sorted(set(s.j.get('extensionsUsed',[]))|set(ext))
        s.j['materials'].append(m);return len(s.j['materials'])-1
    def prim(s,V,N,UV,F,mat,morf=None,mn=None,extra=None):
        p=dict(attributes=dict(POSITION=s.ac(V.astype('f4'),'VEC3',mm=True),NORMAL=s.ac(N.astype('f4'),'VEC3')),indices=s.ac(F.astype('u2' if len(V)<65536 else 'u4').ravel(),'SCALAR',34963),material=mat)
        if UV is not None: u=UV.astype('f4').copy();u[:,1]=1-u[:,1];p['attributes']['TEXCOORD_0']=s.ac(u,'VEC2')
        for k,(a,t) in (extra or {}).items(): p['attributes'][k]=s.ac(a,t)
        if morf: p['targets']=[dict(POSITION=s.esparso(d,2e-5,True),**({'NORMAL':s.esparso(mn[i],.012)} if mn else {})) for i,d in enumerate(morf)]
        return p
    def no(s,nome,prims,nomes=None,pos=None,pai=True,**kw):
        m=dict(name=nome,primitives=prims)
        if nomes: m['extras']=dict(targetNames=nomes);m['weights']=[0]*len(nomes)
        s.j['meshes'].append(m);n=dict(name=nome,mesh=len(s.j['meshes'])-1,**kw)
        if pos is not None: n['translation']=[float(x) for x in pos]
        s.j['nodes'].append(n);pai and s.j['scenes'][0]['nodes'].append(len(s.j['nodes'])-1);return len(s.j['nodes'])-1
    def grava(s,p):
        while len(s.b)%4: s.b+=b'\0'
        s.j['buffers']=[dict(byteLength=len(s.b))];s.j={k:v for k,v in s.j.items() if v!=[]};j=json.dumps(s.j,separators=(',',':')).encode();j+=b' '*(-len(j)%4);open(p,'wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(s.b))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(s.b),0x004E4942)+bytes(s.b));return 28+len(j)+len(s.b)
def solda(C_uv,C_v):
    """cantos (tri,3) -> vertices unicos por (vertice, uv)"""
    k=np.c_[C_v.ravel(),np.round(C_uv.reshape(-1,2)*16384)].astype(int);u,i,iv=np.unique(k,axis=0,return_index=True,return_inverse=True);return C_v.ravel()[i],C_uv.reshape(-1,2)[i],iv.reshape(-1,3)
def rosto_tris(marca):
    """faces marcadas entram subdivididas; as vizinhas ganham leque para nao abrir fenda"""
    ed={}
    for k,f in enumerate(FB):
        for a in range(4): ed.setdefault(tuple(sorted((int(f[a]),int(f[(a+1)%4])))),[]).append(k)
    CV=[];CU=[]
    for k,f in enumerate(FB):
        sub=F1q[4*k:4*k+4];su=U1[4*k:4*k+4]
        if marca[k]:
            for q,u in zip(sub,su):
                # diagonal que respeita melhor a curvatura
                d1=np.linalg.norm(P1[q[0]]-P1[q[2]]);d2=np.linalg.norm(P1[q[1]]-P1[q[3]])
                for t in(((0,1,2),(0,2,3)) if d1<=d2 else ((0,1,3),(1,2,3))): CV.append(q[list(t)]);CU.append(u[list(t)])
            continue
        pv=[];pu=[];mid=False
        for a in range(4):
            pv.append(f[a]);pu.append(su[a][0]);e=ed[tuple(sorted((int(f[a]),int(f[(a+1)%4]))))]
            if any(marca[x] for x in e): pv.append(sub[a][1]);pu.append(su[a][1]);mid=True
        if not mid:
            d1=np.linalg.norm(P1[f[0]]-P1[f[2]]);d2=np.linalg.norm(P1[f[1]]-P1[f[3]])
            for t in(((0,1,2),(0,2,3)) if d1<=d2 else ((0,1,3),(1,2,3))): CV.append(f[list(t)]);CU.append(np.array(pu)[list(t)])
        else:
            c=sub[0][2];cu=su[0][2];n=len(pv)
            for i in range(n): CV.append([c,pv[i],pv[(i+1)%n]]);CU.append([cu,pu[i],pu[(i+1)%n]])
    return np.array(CV),np.array(CU)
def normP(V):
    return normais(V,F1q)
def gera(lod=False):
    pcs,R=pickle.load(open(S+'w/pecas.pkl','rb'));from expr import ORD
    c=V1[FB].mean(1);f2=foto(c);cl=Z['cl'];dcb=cabeludo(c,normais(V1,FB)[FB].mean(1))
    den=(cl==0)&(c[:,2]>.045)&(c[:,1]>.045)&(c[:,1]<.215)&(dcb<2);den|=(cl==3)&(np.array([max(np.linalg.norm(V1[f[a]]-V1[f[(a+1)%4]]) for a in range(4)) for f in FB])>.0035)
    tam=np.array([max(np.linalg.norm(V1[f[a]]-V1[f[(a+1)%4]]) for a in range(4)) for f in FB]);mr=(tam>.0056)&den
    # quadros ja miudos nao precisam de subdivisao
    if lod: mr[:]=False
    CV,CU=rosto_tris(mr);print('rosto tris',len(CV))
    N0=normP(P1);g=GLB();pre='victor_'
    M=[];MN=[]
    for n in ORD: d=M1@R[n];M.append(d);MN.append(normP(P1+d)-N0)
    H=np.load(S+'w/cabelo.npz')
    if lod:
        import bpy,rend;rend.limpa()
        o=rend.malha('d',P1[:NV],FB,uv=UB.reshape(-1,2),T=np.arange(len(FB)*4).reshape(-1,4));vg=o.vertex_groups.new(name='g');fz=np.zeros(NV);fz[FB[cl==3].ravel()]=.9;fz[FB[(cl==0)&(c[:,2]>.06)&(c[:,1]>.07)&(c[:,1]<.2)].ravel()]=1
        la=np.array([int(inv[i]) for r in J['AB'][0][:8]+J['AB'][1][:3] for i in r if inv[i]>=0]);fz[la]=1.17;dcv=cabeludo(P1[:NV],normP(P1)[:NV]);fz=np.where((dcv>-7)&(dcv<13)&(P1[:NV,2]>-.02),np.maximum(fz,1.1),fz)
        for i in range(NV): vg.add([i],float(1-.85*fz[i]),'REPLACE')
        m=o.modifiers.new('d','DECIMATE');m.ratio=.44;m.vertex_group='g';m.vertex_group_factor=1.0;me=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();me.calc_loop_triangles();p=np.array([v.co for v in me.vertices])[:,[0,2,1]]*[1,1,-1]
        from scipy.spatial import cKDTree
        w=cKDTree(P1).query(p)[1];uvl=me.uv_layers[0].data;CV=np.array([[w[me.loops[l].vertex_index] for l in t.loops] for t in me.loop_triangles]);CU=np.array([[uvl[l].uv[:] for l in t.loops] for t in me.loop_triangles]);print('rosto lod',len(CV))
    pele=g.mat('pele',pre+'rosto_cor_molhado.jpg',pre+'rosto_normal.jpg',pre+'rosto_rug_molhado.jpg');fio=g.mat('fios',pre+'cabelo_cor.png',pre+'cabelo_normal.jpg',None,.34,1.,alfa='MASK',corte=.30,dupla=True,ext=dict(KHR_materials_specular=dict(specularFactor=.55)))
    pel=g.mat('pelos',pre+'cabelo_cor.png',None,None,.7,base=(.6,.6,.6,1),alfa='MASK',corte=.30,dupla=True,ext=dict(KHR_materials_specular=dict(specularFactor=.1)))
    iv,uu,ff=solda(CU,CV);ids=[ORD.index(n) for n in ORD]
    prims=[g.prim(P1[iv],N0[iv],uu,ff,pele,[M[i][iv] for i in ids],[MN[i][iv] for i in ids])]
    # pelos: cada ponto anda com a pele mais perto
    from scipy.spatial import cKDTree
    pV=H['pelo_V'];dd,ii=cKDTree(P1).query(pV,k=4);w=1/(dd+2e-4)**2;w/=w.sum(1)[:,None];pm=[(M[i][ii]*w[...,None]).sum(1) for i in ids]
    for s,nm in(('1','eyeBlinkLeft'),('-1','eyeBlinkRight')): pass
    prims.append(g.prim(pV,H['pelo_N'],H['pelo_U'],H['pelo_F'],pel,pm));g.no('rosto',prims,ORD);tot=len(ff)+len(H['pelo_F'])
    mo=g.mat('olho',pre+'olho_cor.jpg',None,None,.3,ext=dict(KHR_materials_specular=dict(specularFactor=.15),KHR_materials_clearcoat=dict(clearcoatFactor=1.,clearcoatRoughnessFactor=.03)))
    Vo,Uo,Fo=olho.malha_olho(*((16,(0,8,16,24,27.5,34,50,75,110,180)) if lod else ()));n=np.zeros_like(Vo);fn=np.cross(Vo[Fo[:,1]]-Vo[Fo[:,0]],Vo[Fo[:,2]]-Vo[Fo[:,0]]);[np.add.at(n,Fo[:,a],fn) for a in range(3)];q=np.round(Vo,7);_,ix=np.unique(q,axis=0,return_inverse=True);s_=np.zeros((ix.max()+1,3));np.add.at(s_,ix.ravel(),n);n=s_[ix.ravel()];n/=np.linalg.norm(n,axis=1)[:,None]
    for nm,s in(('olho_e','1'),('olho_d','-1')): g.no(nm,[g.prim(Vo,n,Uo,Fo,mo)],pos=J['OC'][s]);tot+=len(Fo)
    md=g.mat('dentes',pre+'dentes_cor.jpg',None,None,.28);ml=g.mat('lingua',pre+'lingua_cor.jpg',None,None,.35)
    for nm in('dentes_cima','dentes_baixo','lingua'):
        p,tr,uv,D_=pcs[nm]
        if lod: 
            from dentes import dec
            U_=uv.reshape(-1,2);pp,tt,uuv=dec(p,tr,U_,np.arange(len(U_)).reshape(-1,3),.22 if nm!='lingua' else .45);w=cKDTree(p).query(pp)[1];p,tr,uv,D_=pp,tt,uuv,{k:v[w] for k,v in D_.items()}
        iv,uu,ff=solda(uv,tr)
        nn=lambda P:(lambda n:n/np.maximum(np.linalg.norm(n,axis=1)[:,None],1e-12))(sum(np.stack([np.bincount(tr[:,a],np.cross(P[tr[:,1]]-P[tr[:,0]],P[tr[:,2]]-P[tr[:,0]])[:,c_],len(P)) for c_ in range(3)],1) for a in range(3)))
        nm_=list(D_);g.no(nm,[g.prim(p[iv],nn(p)[iv],uu,ff,md if 'dentes' in nm else ml,[D_[k][iv] for k in nm_] or None,[(nn(p+D_[k])-nn(p))[iv] for k in nm_] or None)],nm_ or None);tot+=len(ff)
    F=H['cab_F']
    if lod: F=F[H['lod']]
    us,ix=np.unique(F,return_inverse=True);bV,bF,bU,bN=[H['base_'+k] for k in 'VFUN']
    if lod:
        from dentes import dec
        uc=bU[bF].reshape(-1,2);bV2,tt,uuv=dec(bV,bF,uc,np.arange(len(uc)).reshape(-1,3),.46,np.where(cabeludo(P1,normP(P1))[cKDTree(P1).query(bV)[1]]<9,.02,1.));w=cKDTree(bV).query(bV2)[1];iv,bU,bF=solda(uuv,tt);bV,bN=bV2[iv],bN[w][iv]
    print('cabelo: volume',len(bF),'mechas',len(F));g.no('cabelo',[g.prim(bV,bN,bU,bF,pele),g.prim(H['cab_V'][us],H['cab_N'][us],H['cab_U'][us],ix.reshape(-1,3),fio)]);tot+=len(F)+len(bF)
    L=np.load(S+'w/gel.npz');F=L['F'];F=F[:L['nfio']] if lod else F;us,ix=np.unique(F,return_inverse=True)
    gm=None
    if not lod: # as contas acompanham a pele; os fios pendurados nao
        gV=L['V'][us];i=cKDTree(P1).query(gV)[1];solto=((us<L['F'][:L['nfio']].max()+1)&(abs(gV[:,0])>.052))[:,None];gm=[np.where(solto,0,d[i]) for d in M]
    mg=g.mat('gel',None,None,None,.06,base=(.72,.78,.34,.30),alfa='BLEND',dupla=False,ext=dict(KHR_materials_clearcoat=dict(clearcoatFactor=1.,clearcoatRoughnessFactor=.02)));g.no('gel',[g.prim(L['V'][us],L['N'][us],None,ix.reshape(-1,3),mg,extra=dict(COLOR_0=(L['C'][us].astype('f4'),'VEC4')),morf=gm)],ORD if gm else None);tot+=len(F)
    nome='victor_cabeca_lod.glb' if lod else 'victor_cabeca.glb';print(nome,'triangulos',tot,'bytes',g.grava(DEST+nome))
if __name__=='__main__':
    os.makedirs(DEST,exist_ok=True);import shutil
    d=cv2.imread(A+'teeth/teeth_base/teeth.png')[...,:3];d=cv2.resize(d,(1024,1024),interpolation=cv2.INTER_AREA).astype('f');cv2.imwrite(DEST+'victor_dentes_cor.jpg',(d*np.array([.86,.97,1.03])).clip(0,255).astype('u1'),[1,90])
    d=cv2.resize(cv2.imread(A+'tongue/tongue01/tongue01_diffuse.png')[...,:3],(512,512),interpolation=cv2.INTER_AREA).astype('f');cv2.imwrite(DEST+'victor_lingua_cor.jpg',(d*.72).astype('u1'),[1,90])
    for f in('rosto_cor_molhado.jpg','rosto_cor_seco.jpg','rosto_normal.jpg','rosto_rug_molhado.jpg','rosto_rug_seco.jpg','olho_cor.jpg','cabelo_cor.png','cabelo_normal.jpg'): shutil.copy(S+'w/victor_'+f,DEST)
    gera();gera(True)
