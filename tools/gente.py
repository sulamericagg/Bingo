"""Pessoas do jogo. Corpo, pele, cabelo e roupa de base: MakeHuman (CC0), lidos como dados de $TRAB/mh (a = pacote de modelos, m = alvos).
monta(receita) devolve os objetos do Blender, com a malha ja no formato da pessoa."""
import bpy,gzip,os,glob,math,random,numpy as np
MH=os.environ['TRAB']+'/mh';A=MH+'/a';TG=MH+'/m/data/targets/'
def obj(p):
    v=[];vt=[];g='';F=[]
    for l in open(p,encoding='utf8',errors='ignore'):
        s=l.split()
        if not s: continue
        if s[0]=='v': v.append([float(x) for x in s[1:4]])
        elif s[0]=='vt': vt.append([float(x) for x in s[1:3]])
        elif s[0]=='g': g=s[1] if len(s)>1 else ''
        elif s[0]=='f': q=[c.split('/') for c in s[1:]];F.append((g,[int(c[0])-1 for c in q],[int(c[1])-1 if len(c)>1 and c[1] else 0 for c in q]))
    return np.array(v),np.array(vt or [[0,0]]),F
BV,BT,BF=obj(MH+'/m/data/3dobjs/base.obj')
def alvo(V,n,w):
    if abs(w)<1e-4: return
    p=TG+n+'.target.gz'
    for l in gzip.open(p,'rt'):
        s=l.split()
        if len(s)==4 and s[0][0]!='#': V[int(s[0])]+=w*np.array([float(x) for x in s[1:]])
def alvo2(V,n,w,r):
    Z=np.zeros_like(V)
    for q in ((n.replace('*','left'),n.replace('*','right')) if '*' in n else (n,)): alvo(Z,'expression/units/caucasian/'+q,w)
    V+=Z*r['_e']
def corpo(r):
    V=BV.copy();h=r['sexo']=='m';s='male' if h else 'female';id_=r['idade'];vel=max(0,min(1,(id_-25)/65));mu,pe=r.get('musculo',.5),r.get('peso',.5)
    def tri(x,a,b,c): return [(a,max(0,1-2*x)),(b,1-abs(2*x-1)),(c,max(0,2*x-1))]
    for ag,wa in (('young',1-vel),('old',vel)):
        alvo(V,f'macrodetails/caucasian-{s}-{ag}',wa)
        for m,wm in tri(mu,'minmuscle','averagemuscle','maxmuscle'):
            for p,wp in tri(pe,'minweight','averageweight','maxweight'): alvo(V,f'macrodetails/universal-{s}-{ag}-{m}-{p}',wa*wm*wp)
    for n,w in r.get('alvos',{}).items():
        for q in ((n.replace('*','l'),n.replace('*','r')) if '*' in n else (n,)): alvo(V,q,w)
    a=r.get('altura',1.75);c=V[:13380];r['_e']=a/(c[:,1].max()-c[:,1].min());V*=r['_e'];V[:,1]-=V[:13380][:,1].min();return V
P3=lambda V:np.stack([V[:,0],-V[:,2],V[:,1]],1)
def mhmat(p):
    d={}
    for l in open(p,errors='ignore'):
        s=l.split(None,1)
        if len(s)==2 and s[0][0] not in '#/': d[s[0]]=s[1].strip()
    return d
def material(nome,cor,alfa=False,normal=None,rug=.6,sss=0,tinta=None,veia=None,boca=None):
    m=bpy.data.materials.new(nome);m.use_nodes=True;t=m.node_tree;b=t.nodes['Principled BSDF'];i=t.nodes.new('ShaderNodeTexImage');i.image=bpy.data.images.load(cor,check_existing=True);o=i.outputs[0]
    if tinta:
        h=t.nodes.new('ShaderNodeHueSaturation');h.inputs['Hue'].default_value,h.inputs['Saturation'].default_value,h.inputs['Value'].default_value=tinta[:3];t.links.new(o,h.inputs['Color']);o=h.outputs[0]
        if len(tinta)>3:
            x=t.nodes.new('ShaderNodeMixRGB');x.blend_type='MULTIPLY';x.inputs[0].default_value=1;x.inputs[2].default_value=(*tinta[3],1);t.links.new(o,x.inputs[1]);o=x.outputs[0]
    t.links.new(o,b.inputs['Base Color']);b.inputs['Roughness'].default_value=rug
    if alfa: t.links.new(i.outputs[1],b.inputs['Alpha'])
    if normal: n=t.nodes.new('ShaderNodeTexImage');n.image=bpy.data.images.load(normal,check_existing=True);n.image.colorspace_settings.name='Non-Color';k=t.nodes.new('ShaderNodeNormalMap');t.links.new(n.outputs[0],k.inputs[1]);t.links.new(k.outputs[0],b.inputs['Normal'])
    if veia is not None:
        L=t.links;N_=t.nodes.new;g=N_('ShaderNodeTexCoord');P_=b.inputs['Base Color'].links[0].from_socket
        def R_(f,a,c,u,v):
            r=N_('ShaderNodeMapRange');r.inputs[1].default_value=a;r.inputs[2].default_value=c;r.inputs[3].default_value=u;r.inputs[4].default_value=v;L.new(f,r.inputs[0]);return r.outputs[0]
        def T_(k,e,d=2,w=0): n=N_(k);n.inputs['Scale'].default_value=e;L.new(g.outputs['Object'],n.inputs['Vector']);(k=='ShaderNodeTexNoise') and setattr(n.inputs['Detail'],'default_value',d);return n
        n=T_('ShaderNodeTexNoise',7,5);poro=T_('ShaderNodeTexVoronoi',900);ruga=T_('ShaderNodeTexNoise',130,4);h=N_('ShaderNodeMath');h.operation='ADD';L.new(poro.outputs[0],h.inputs[0]);L.new(ruga.outputs[0],h.inputs[1]);bp=N_('ShaderNodeBump');bp.inputs['Strength'].default_value=.35;bp.inputs['Distance'].default_value=.0009;L.new(h.outputs[0],bp.inputs['Height']);L.new(bp.outputs[0],b.inputs['Normal']);L.new(R_(ruga.outputs[0],.3,.7,rug-.12,rug+.12),b.inputs['Roughness'])
        if boca:
            lb=N_('ShaderNodeTexImage');lb.image=bpy.data.images.load(MH+'/m/data/textures/mpfb_lips.jpg',check_existing=True);lb.image.colorspace_settings.name='Non-Color';x=N_('ShaderNodeMixRGB');q=N_('ShaderNodeMath');q.operation='MULTIPLY';q.inputs[1].default_value=.72;L.new(lb.outputs[0],q.inputs[0]);L.new(q.outputs[0],x.inputs[0]);L.new(P_,x.inputs[1]);x.inputs[2].default_value=(*boca,1);P_=x.outputs[0]
        mc=N_('ShaderNodeMixRGB');mc.blend_type='MULTIPLY';L.new(R_(n.outputs[0],.35,.7,0,.35),mc.inputs[0]);L.new(P_,mc.inputs[1]);mc.inputs[2].default_value=(.80,.50,.42,1);o=mc.outputs[0]
        if veia:
            d=N_('ShaderNodeTexNoise');d.inputs['Scale'].default_value=22;L.new(g.outputs['Object'],d.inputs['Vector']);mx=N_('ShaderNodeVectorMath');mx.operation='MULTIPLY_ADD';L.new(d.outputs[1],mx.inputs[0]);mx.inputs[1].default_value=(.035,)*3;L.new(g.outputs['Object'],mx.inputs[2]);v=N_('ShaderNodeTexVoronoi');v.feature='DISTANCE_TO_EDGE';v.inputs['Scale'].default_value=24;L.new(mx.outputs[0],v.inputs['Vector']);ln=R_(v.outputs[0],.0,.07,1,0);ms=R_(n.outputs[0],.42,.62,0,1);k=N_('ShaderNodeMath');k.operation='MULTIPLY';L.new(ln,k.inputs[0]);L.new(ms,k.inputs[1]);a=N_('ShaderNodeMixRGB');k2=N_('ShaderNodeMath');k2.operation='MULTIPLY';k2.inputs[1].default_value=veia;L.new(k.outputs[0],k2.inputs[0]);L.new(k2.outputs[0],a.inputs[0]);L.new(o,a.inputs[1]);a.inputs[2].default_value=(.035,.020,.022,1);o=a.outputs[0]
            s=T_('ShaderNodeTexNoise',3.1,8);a=N_('ShaderNodeMixRGB');L.new(R_(s.outputs[0],.50,.60,0,.93),a.inputs[0]);L.new(o,a.inputs[1]);a.inputs[2].default_value=(.030,.012,.006,1);o=a.outputs[0]
        L.new(o,b.inputs['Base Color'])
    if sss: b.inputs['Subsurface Weight'].default_value=sss;b.inputs['Subsurface Radius'].default_value=(1,.35,.2);b.inputs['Subsurface Scale'].default_value=.006
    return m
import sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import rosto
REST=[None];FORA=set()
def malha(nome,V,T,F,mat,sub=1,R=None,at=None):
    me=bpy.data.meshes.new(nome);us=sorted({i for f in F for i in f[1]});ix={a:b for b,a in enumerate(us)};me.from_pydata([tuple(x) for x in P3(V[us])],[],[[ix[i] for i in f[1]] for f in F]);u=me.uv_layers.new(name='UVMap');k=0
    for f in F:
        for t in f[2]: u.data[k].uv=T[t];k+=1
    R=R if R is not None else REST[0] if REST[0] is not None and len(REST[0])==len(V) else V;a=me.attributes.new('rest','FLOAT_VECTOR','POINT');a.data.foreach_set('vector',P3(R[us]).astype('f').ravel())
    for k,v in (at or {}).items(): a=me.attributes.new(k,'FLOAT','POINT');a.data.foreach_set('value',np.asarray(v)[us].astype('f'))
    me.polygons.foreach_set('use_smooth',[True]*len(F));o=bpy.data.objects.new(nome,me);bpy.context.scene.collection.objects.link(o);me.materials.append(mat);o['orig']=us
    if sub: s=o.modifiers.new('s','SUBSURF');s.levels=s.render_levels=sub
    return o
def mhclo(p,V):
    """veste a peca no corpo: cada ponto dela segue tres pontos do corpo"""
    L=[l.split() for l in open(p,encoding='utf8',errors='ignore')];d={};i=0;esc=[1,1,1];lin=[];ap=set();md=''
    for s in L:
        if not s or s[0][0]=='#': continue
        if s[0]=='verts': md='v';continue
        if s[0]=='delete_verts': md='d';continue
        if md=='v' and (s[0].lstrip('-').isdigit()): lin.append(s);continue
        if md=='d' and (s[0].isdigit() or s[0]=='-'):
            k=0
            while k<len(s):
                if k+2<len(s) and s[k+1]=='-': ap|=set(range(int(s[k]),int(s[k+2])+1));k+=3
                else:
                    if s[k].isdigit(): ap.add(int(s[k]))
                    k+=1
            continue
        if s[0] in('x_scale','y_scale','z_scale'): a=int(s[1]);b=int(s[2]);e='xyz'.index(s[0][0]);esc[e]=abs(V[a][e]-V[b][e])/float(s[3])
        elif len(s)>1: d[s[0]]=s[1]
    R=[]
    for s in lin:
        if len(s)==1: R.append(V[int(s[0])]);continue
        w=[float(x) for x in s[3:9]];R.append(sum(V[int(s[k])]*w[k] for k in range(3))+np.array(w[3:6])*esc)
    return np.array(R),d,ap
def peca(pasta,V,sub=1,**o):
    c=sorted(glob.glob(f'{A}/{pasta}/*.mhclo'))[0];R,d,ap=mhclo(c,V);dr=os.path.dirname(c);_,T,F=obj(dr+'/'+d.get('obj_file',os.path.basename(c)[:-6]+'.obj'));mm=mhmat(o.pop('mat',None) or dr+'/'+d['material']);dm=o.pop('dir',dr);n=mm.get('normalmapTexture');n=dm+'/'+n if n and os.path.exists(dm+'/'+n) else None;cor=dm+'/'+mm['diffuseTexture']
    return malha(pasta.split('/')[-1],R,T,F,material(pasta.split('/')[-1],cor,normal=n,**o),sub,mhclo(c,REST[0])[0] if REST[0] is not None else None),ap
RIG=MH+'/m/data/rigs/standard/'
import json
def ossos(V):
    R=json.load(open(RIG+'rig.game_engine.json'));J={}
    for g,f,_ in BF:
        if g.startswith('joint'): J.setdefault(g,set()).update(f)
    J={g:V[sorted(s)].mean(0) for g,s in J.items()};f=lambda q:J[q['cube_name']] if q['strategy']=='CUBE' and q['cube_name'] in J else V[q['vertex_indices']].mean(0) if q['strategy']=='MEAN' else V[q['vertex_index']]
    return {n:(b['parent'],f(b['head']),f(b['tail']),b['roll']) for n,b in R.items()}
def pesos():
    d=json.load(open(RIG+'weights.game_engine.json'))['weights'];n=list(d);M=np.zeros((len(BV),len(n)))
    for k,b in enumerate(n):
        for i,w in d[b]: M[i,k]=w
    return n,M
def eixo(a,ang):
    a=np.array(a)/np.linalg.norm(a);c,s=math.cos(ang),math.sin(ang);x,y,z=a;return np.array([[c+x*x*(1-c),x*y*(1-c)-z*s,x*z*(1-c)+y*s],[y*x*(1-c)+z*s,c+y*y*(1-c),y*z*(1-c)-x*s],[z*x*(1-c)-y*s,z*y*(1-c)+x*s,c+z*z*(1-c)]])
def posa(V,pose):
    """pose: osso -> [(eixo, graus)...] em volta da cabeca do osso (eixos do MakeHuman: x lado, y cima, z frente)"""
    O=ossos(V);n,M=pesos();T={}
    def tr(b):
        if b in T: return T[b]
        p,h,_,_=O[b];G=tr(p) if p in O else np.eye(4);L=np.eye(4)
        if b in pose:
            R=np.eye(3)
            for e,g in pose[b]: R=R*g if e=='s' else eixo(e,math.radians(g))@R
            L[:3,:3]=R;L[:3,3]=h-R@h
        T[b]=G@L;return T[b]
    Ms=np.stack([tr(b) for b in n]);s=M.sum(1);ok=s>1e-6;W_=M[ok]/s[ok,None];H_=np.einsum('vb,bij->vij',W_,Ms);V2=V.copy();V2[ok]=np.einsum('vij,vj->vi',H_,np.hstack([V[ok],np.ones((ok.sum(),1))]))[:,:3];return V2
ZP=os.environ['TRAB']+'/'
def no(m): return m.node_tree.nodes.new,m.node_tree.links.new,m.node_tree.nodes['Principled BSDF']
def fios(nome,v,f,cs,cor,rug):
    m=bpy.data.materials.new(nome);m.use_nodes=True;N,L,b=no(m);a=N('ShaderNodeAttribute');a.attribute_name='tom';c=N('ShaderNodeValToRGB');c.color_ramp.elements[0].color=(*cor[0],1);c.color_ramp.elements[1].color=(*cor[1],1);L(a.outputs[2],c.inputs[0]);L(c.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=rug;b.inputs['Specular IOR Level'].default_value=.3
    me=bpy.data.meshes.new(nome);me.from_pydata([tuple(x) for x in P3(v)],[],f);o=bpy.data.objects.new(nome,me);bpy.context.scene.collection.objects.link(o);me.materials.append(m);x=me.attributes.new('tom','FLOAT','POINT');x.data.foreach_set('value',np.array(cs,'f'));me.polygons.foreach_set('use_smooth',[True]*len(f));return o
ANAT=lambda k,q:f'{ZP}anat{k}/{q}/'
def pele_pbr(m,q,esc=17.,nariz=None):
    """poros, rugas finas, oleosidade e manchas do pacote de anatomia, por cima da cor ja assada"""
    N,L,b=no(m);d=ANAT(1,q);a=N('ShaderNodeAttribute');a.attribute_name='rest';mp=N('ShaderNodeMapping');mp.inputs['Scale'].default_value=(esc,)*3;L(a.outputs[1],mp.inputs[0])
    def tx(n,cor=False):
        i=N('ShaderNodeTexImage');i.image=bpy.data.images.load(d+n+'.png',check_existing=True);i.projection='BOX';i.projection_blend=.3;L(mp.outputs[0],i.inputs[0])
        if not cor: i.image.colorspace_settings.name='Non-Color'
        return i.outputs[0]
    bp=N('ShaderNodeBump');bp.inputs['Strength'].default_value=.6;bp.inputs['Distance'].default_value=.0011;L(tx('Height'),bp.inputs['Height']);old=b.inputs['Normal'].links
    if old: L(old[0].from_socket,bp.inputs['Normal'])
    L(bp.outputs[0],b.inputs['Normal']);im=bpy.data.images.load(d+'BaseColor.png',check_existing=True);px=np.empty(len(im.pixels),'f');im.pixels.foreach_get(px);md=px.reshape(-1,4)[:,:3].mean(0);md=np.where(md<.04045,md/12.92,((md+.055)/1.055)**2.4)
    dv=N('ShaderNodeMixRGB');dv.blend_type='DIVIDE';dv.inputs[0].default_value=1;L(tx('BaseColor',True),dv.inputs[1]);dv.inputs[2].default_value=(*md,1);ml=N('ShaderNodeMixRGB');ml.blend_type='MULTIPLY';ml.inputs[0].default_value=.55;L(b.inputs['Base Color'].links[0].from_socket,ml.inputs[1]);L(dv.outputs[0],ml.inputs[2]);L(ml.outputs[0],b.inputs['Base Color'])
    L(faz_mapa(N,L,tx('Roughness'),.3,.8,.34,.62),b.inputs['Roughness']);b.inputs['Specular IOR Level'].default_value=.42;return m
def molhado(q,uv=8.):
    """dente, gengiva e lingua do pacote: brilho so do material"""
    m=pbr('boca_'+q,f'anat2/{q}',uv,rel=.5);b=m.node_tree.nodes['Principled BSDF'];b.inputs['Coat Weight'].default_value=.9;b.inputs['Coat Roughness'].default_value=.07;b.inputs['Coat IOR'].default_value=1.33;b.inputs['Subsurface Weight'].default_value=.15;b.inputs['Subsurface Scale'].default_value=.002;return m
def conta(N,L,op,*q):
    n=N('ShaderNodeMath');n.operation=op
    for i,x in enumerate(q):
        if isinstance(x,(int,float)): n.inputs[i].default_value=x
        else: L(x,n.inputs[i])
    return n.outputs[0]
def faz_mapa(N,L,f,a,c,u=0.,v=1.):
    q=N('ShaderNodeMapRange')
    for i,x in ((1,a),(2,c),(3,u),(4,v)): q.inputs[i].default_value=x
    L(f,q.inputs[0]);return q.outputs[0]
def pbr(nome,dir_,esc=3.,uv=None,tinta=None,rel=1.,recorta=False,faixas=None,barra=None,rasgo=0.,sujeira=0.):
    """material do pacote do autor, projetado pelas coordenadas de repouso. uv = atlas de cor ja pintado. recorta = usa o atributo 'borda' como tesoura"""
    m=bpy.data.materials.new(nome);m.use_nodes=True;N,L,b=no(m);a=N('ShaderNodeAttribute');a.attribute_name='rest';mp=N('ShaderNodeMapping');mp.inputs['Scale'].default_value=(esc,)*3;L(a.outputs[1],mp.inputs[0])
    def tx(n,cor=False):
        p=next(q for q in glob.glob(f'{ZP}{dir_}/{n}.*'));i=N('ShaderNodeTexImage');i.image=bpy.data.images.load(p,check_existing=True);i.projection='BOX';i.projection_blend=.25;L(mp.outputs[0],i.inputs[0])
        if not cor: i.image.colorspace_settings.name='Non-Color'
        return i.outputs[0]
    if uv: i=N('ShaderNodeTexImage');i.image=bpy.data.images.load(uv,check_existing=True);c=i.outputs[0]
    else: c=tx('BaseColor',True)
    def mix(f,x,cor,modo='MIX'):
        q=N('ShaderNodeMixRGB');q.blend_type=modo;q.inputs[2].default_value=(*cor,1);L(x,q.inputs[1])
        if isinstance(f,(int,float)): q.inputs[0].default_value=f
        else: L(f,q.inputs[0])
        return q.outputs[0]
    if tinta: c=mix(1.,c,tinta,'MULTIPLY')
    if faixas:
        d=N('ShaderNodeAttribute');d.attribute_name='faixa'
        for x0,x1 in faixas: c=mix(conta(N,L,'MULTIPLY',conta(N,L,'GREATER_THAN',d.outputs[2],x0),conta(N,L,'LESS_THAN',d.outputs[2],x1)),c,(.045,.014,.008))
    g=N('ShaderNodeTexNoise');g.inputs['Scale'].default_value=11;g.inputs['Detail'].default_value=7;L(a.outputs[1],g.inputs[0])
    if sujeira: c=mix(faz_mapa(N,L,g.outputs[0],.38,.66,0,sujeira),c,(.035,.022,.012))
    h=tx('Height');bp=N('ShaderNodeBump');bp.inputs['Strength'].default_value=.55*rel;bp.inputs['Distance'].default_value=.0016;L(h,bp.inputs['Height']);rn=N('ShaderNodeTexNoise');rn.inputs['Scale'].default_value=13;rn.inputs['Detail'].default_value=2;L(a.outputs[1],rn.inputs[0]);b2=N('ShaderNodeBump');b2.inputs['Strength'].default_value=.45;b2.inputs['Distance'].default_value=.007;L(rn.outputs[0],b2.inputs['Height']);L(bp.outputs[0],b2.inputs['Normal']);L(b2.outputs[0],b.inputs['Normal'])
    L(c,b.inputs['Base Color']);L(tx('Roughness'),b.inputs['Roughness']);L(tx('Metallic'),b.inputs['Metallic'])
    if recorta:
        d=N('ShaderNodeAttribute');d.attribute_name='borda';x=d.outputs[2]
        if rasgo:
            x=conta(N,L,'SUBTRACT',x,faz_mapa(N,L,g.outputs[0],.42,.72,0,rasgo));g2=N('ShaderNodeTexNoise');g2.inputs['Scale'].default_value=6.5;g2.inputs['Detail'].default_value=9;g2.inputs['Roughness'].default_value=.62;L(a.outputs[1],g2.inputs[0]);x=conta(N,L,'MINIMUM',x,conta(N,L,'SUBTRACT',.62,g2.outputs[0]))
        L(conta(N,L,'GREATER_THAN',x,0.),b.inputs['Alpha'])
    return m
def liso(nome,cor,rug=.4,metal=0.):
    m=bpy.data.materials.new(nome);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*cor,1);b.inputs['Roughness'].default_value=rug;b.inputs['Metallic'].default_value=metal;return m
def atlas_terno(nome,pano,camisa,gravata):
    """repinta o terno com os panos do autor, guardando as dobras e costuras do original"""
    import cv2;q=MH+f'/gen/{nome}.png';os.makedirs(MH+'/gen',exist_ok=True)
    o=cv2.imread(A+'/clothes/male_elegantsuit01/male_elegantsuit01_diffuse.png')[...,:3].astype('f');h,w=o.shape[:2];l=o.mean(2)
    def tl(d,k): i=cv2.imread(next(x for x in glob.glob(f'{ZP}{d}/BaseColor.*')));i=cv2.resize(i,(k,k),interpolation=cv2.INTER_AREA);return np.tile(i,(h//k+1,w//k+1,1))[:h,:w].astype('f')
    cl=cv2.dilate(((l>105)).astype('uint8'),np.ones((5,5)));g=np.zeros((h,w),'uint8');cv2.fillPoly(g,[(np.array([[233,44],[252,46],[243,78],[222,112],[212,102],[230,66]])/600*[w,h]).astype('int32')],1)
    R=tl(pano,h//5)*np.clip(l/40,.45,1.6)[...,None];R=np.where(cl[...,None]>0,(tl(camisa,h//6)*.15+np.array([205,220,226.])*.85)*np.clip(l/205,.35,1.05)[...,None],R);R=np.where(g[...,None]>0,tl(gravata,h//9)*np.clip(cv2.GaussianBlur(l,(0,0),5)/95,.5,1.3)[...,None],R);cv2.imwrite(q,np.clip(R,0,255).astype('uint8'));return q
def suaviza(V,F,n,t=.5):
    E={}
    for _,q,_ in F:
        for a,b in zip(q,q[1:]+q[:1]): E.setdefault(a,set()).add(b);E.setdefault(b,set()).add(a)
    ix=np.array(sorted(E));I=np.concatenate([[i]*len(E[i]) for i in ix]);J_=np.concatenate([list(E[i]) for i in ix]).astype(int);k=np.bincount(I,minlength=len(V))[ix][:,None]
    for _ in range(n):
        S=np.stack([np.bincount(I,V[J_][:,c],minlength=len(V)) for c in range(3)],1)[ix]/k;V[ix]=V[ix]*(1-t)+S*t
def leque3(c,n_,cima,r,mat,nome='leque',nv=9):
    """o leque de latao da familia: broche e pente"""
    c,n_,cima=[np.array(x,float) for x in (c,n_,cima)];n_/=np.linalg.norm(n_);cima-=n_*cima.dot(n_);cima/=np.linalg.norm(cima);l=np.cross(cima,n_);v=[];f=[]
    for k in range(nv*2+1):
        a=math.radians(12+156*k/(nv*2));e=.0016*r/.02*(1 if k%2 else -.2)
        for q,z in ((.16,0),(1.,0),(1.06 if k%2 else .97,0)): v.append(c+(l*math.cos(a)+cima*math.sin(a))*r*q+n_*(.0022*r/.02+e))
    for k in range(nv*2):
        for j in (0,1): f.append((k*3+j,k*3+j+1,k*3+j+4,k*3+j+3))
    me=bpy.data.meshes.new(nome);me.from_pydata([tuple(x) for x in P3(np.array(v))],[],f);o=bpy.data.objects.new(nome,me);bpy.context.scene.collection.objects.link(o);me.materials.append(mat);s=o.modifiers.new('e','SOLIDIFY');s.thickness=.0018*r/.02;return o
def esfera(nome,c,r,mat,esc=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28,ring_count=16,radius=r,location=tuple(P3(np.array(c,float)[None])[0]));o=bpy.context.object;o.name=nome;o.scale=esc;o.data.materials.append(mat);o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons));return o
def frente(V,x,y,c=None):
    """ponto da frente do corpo nessa altura"""
    q=V[:13380] if c is None else c;d=np.hypot(q[:,0]-x,q[:,1]-y);k=np.where(d<.022)[0];k=k if len(k) else [np.argmin(d)];return q[k[np.argmax(q[k][:,2])]]
LATAO=lambda:liso('latao_joia',(.72,.44,.13),.22,1.)
def tecido(nome,cor,cor2=None,esc=900,rug=.9,risca=None):
    """pano com trama; risca = (distancia m, largura m)"""
    m=bpy.data.materials.new(nome);m.use_nodes=True;t=m.node_tree;b=t.nodes['Principled BSDF'];g=t.nodes.new('ShaderNodeTexCoord');o=None
    r=t.nodes.new('ShaderNodeRGB');r.outputs[0].default_value=(*cor,1);o=r.outputs[0];n=t.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=9;t.links.new(g.outputs['Object'],n.inputs[0]);x=t.nodes.new('ShaderNodeMixRGB');x.blend_type='MULTIPLY';x.inputs[0].default_value=.35;t.links.new(o,x.inputs[1]);t.links.new(n.outputs[0],x.inputs[2]);o=x.outputs[0]
    if risca:
        s=t.nodes.new('ShaderNodeSeparateXYZ');t.links.new(g.outputs['Object'],s.inputs[0]);p=t.nodes.new('ShaderNodeMath');p.operation='PINGPONG';p.inputs[1].default_value=risca[0]/2;t.links.new(s.outputs[0],p.inputs[0]);l=t.nodes.new('ShaderNodeMath');l.operation='LESS_THAN';l.inputs[1].default_value=risca[1]/2;t.links.new(p.outputs[0],l.inputs[0]);y=t.nodes.new('ShaderNodeMixRGB');t.links.new(l.outputs[0],y.inputs[0]);t.links.new(o,y.inputs[1]);y.inputs[2].default_value=(*(cor2 or cor),1);o=y.outputs[0]
    t.links.new(o,b.inputs['Base Color']);b.inputs['Roughness'].default_value=rug;b.inputs['Sheen Weight'].default_value=.25
    w=t.nodes.new('ShaderNodeTexNoise');w.inputs['Scale'].default_value=esc;t.links.new(g.outputs['Object'],w.inputs[0]);w2=t.nodes.new('ShaderNodeTexNoise');w2.inputs['Scale'].default_value=14;w2.inputs['Detail'].default_value=3;t.links.new(g.outputs['Object'],w2.inputs[0]);a=t.nodes.new('ShaderNodeBump');a.inputs['Strength'].default_value=.25;a.inputs['Distance'].default_value=.0006;t.links.new(w.outputs[0],a.inputs['Height']);a2=t.nodes.new('ShaderNodeBump');a2.inputs['Strength'].default_value=.5;a2.inputs['Distance'].default_value=.006;t.links.new(w2.outputs[0],a2.inputs['Height']);t.links.new(a.outputs[0],a2.inputs['Normal']);t.links.new(a2.outputs[0],b.inputs['Normal']);return m
def casca(nome,V,sel,d,mat,sub=1,borda=None,faixa=None,suav=0,esp=.0025):
    """roupa feita do proprio corpo: escolhe as faces no corpo em repouso, afasta da pele, alisa; 'borda' (metros, >0 fica) e a tesoura"""
    R=REST[0];F=[f for f in BF if f[0]=='body' and sel(R[f[1]].mean(0))]
    def infla(V):
        N=np.zeros_like(V)
        for _,q,_ in F: m=np.cross(V[q[2]]-V[q[0]],V[q[3]]-V[q[1]]);N[q]+=m
        N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9);return V+N*(d(R)[:,None] if callable(d) else d)
    V2=V.copy();suaviza(V2,F,suav) if suav else 0;V2=infla(V2);at={}
    if borda is not None: at['borda']=borda(R)
    if faixa is not None: at['faixa']=faixa(R)
    if borda is not None and d(R).max() if callable(d) else borda is not None and d>.005: FORA.update(i for q in F for i in q[1] if at['borda'][i]>.03)
    o=malha(nome,V2,BT,F,mat,sub,None,at);o.modifiers[0].subdivision_type='CATMULL_CLARK' if sub else None;s=o.modifiers.new('e','SOLIDIFY');s.thickness=esp;s.offset=-1;return o
def pelos(nome,V,pts,cor,comp,larg=.0011,seed=1,solta=.16):
    """bigode/barba: fitas finas de pelo. pts = [(ponto, direcao, normal)]"""
    rg=random.Random(seed);v=[];f=[]
    for p,d,n in pts:
        l=comp*rg.uniform(.6,1.1);d=d+np.array([rg.gauss(0,solta) for _ in range(3)]);d/=np.linalg.norm(d);s=np.cross(d,n);s/=np.linalg.norm(s)+1e-9;k=len(v)
        for j in range(4):
            u=j/3;c=p+d*l*u+n*(.0035*math.sin(u*2.4))+np.array([0,-1,0])*l*.22*u*u;w=larg*(1-u*.85)/2;v+=[c-s*w,c+s*w]
        f+=[(k+2*j,k+2*j+1,k+2*j+3,k+2*j+2) for j in range(3)]
    me=bpy.data.meshes.new(nome);me.from_pydata([tuple(x) for x in P3(np.array(v))],[],f);o=bpy.data.objects.new(nome,me);bpy.context.scene.collection.objects.link(o);m=bpy.data.materials.new(nome);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*cor,1);b.inputs['Roughness'].default_value=.42;me.materials.append(m);return o
def semeia(V,sel,n,seed=3):
    rg=random.Random(seed);F=[f[1] for f in BF if f[0]=='body' and sel(V[f[1]].mean(0))];ar=[np.linalg.norm(np.cross(V[f[2]]-V[f[0]],V[f[3]]-V[f[1]])) for f in F];R=[]
    for f in rg.choices(F,ar,k=n):
        a,b=rg.random(),rg.random();q=V[f];p=(q[0]*(1-a)+q[1]*a)*(1-b)+(q[3]*(1-a)+q[2]*a)*b;m=np.cross(q[2]-q[0],q[3]-q[1]);R.append((p,m/np.linalg.norm(m)))
    return R
OLHO_=lambda q:ZP+'zip_olho/'+q+'/'
def img(N,i,cor=False):
    n=N('ShaderNodeTexImage');n.image=bpy.data.images.load(i,check_existing=True);n.extension='EXTEND'
    if not cor: n.image.colorspace_settings.name='Non-Color'
    return n.outputs[0]
def olhos(V,r):
    """olho em tres pecas: esclera (globo), iris concava la dentro e cornea transparente na frente. Nenhum brilho e pintado: quem reflete e a cornea"""
    d=A+'/eyes/high-poly';V0,_,_=obj(d+'/high-poly.obj');Q,*_=mhclo(d+'/high-poly.mhclo',V);qual=r.get('iris','Victor-Cinza');pup=r.get('pupila',.36);ob=[]
    def mat(nome):
        m=bpy.data.materials.get(nome)
        if m: return m,None
        m=bpy.data.materials.new(nome);m.use_nodes=True;return m,no(m)
    def relevo(N,L,b,p,f): n=N('ShaderNodeNormalMap');n.inputs[0].default_value=f;L(img(N,p),n.inputs[1]);L(n.outputs[0],b.inputs['Normal'])
    S,k=mat('esclera')
    if k:
        N,L,b=k;c=OLHO_('Compartilhado');q=N('ShaderNodeMixRGB');at=N('ShaderNodeAttribute');at.attribute_name='limbo';L(at.outputs[2],q.inputs[0]);ve=N('ShaderNodeMixRGB');v=r.get('veia_olho',.35);L(conta(N,L,'MULTIPLY',img(N,c+'Esclera_VeinMask.png'),v),ve.inputs[0]);L(img(N,c+'Esclera_BaseColor_RGBA.png',True),ve.inputs[1]);ve.inputs[2].default_value=(.35,.03,.02,1);som=N('ShaderNodeMixRGB');som.blend_type='MULTIPLY';som.inputs[0].default_value=1;som.inputs[2].default_value=(*r.get('branco',(.80,.76,.72)),1);L(ve.outputs[0],som.inputs[1]);L(som.outputs[0],q.inputs[1]);q.inputs[2].default_value=(.05,.045,.045,1);L(q.outputs[0],b.inputs['Base Color'])
        b.inputs['Roughness'].default_value=.36;b.inputs['Coat Weight'].default_value=.8;b.inputs['Coat Roughness'].default_value=.06;b.inputs['Subsurface Weight'].default_value=.08;b.inputs['Subsurface Scale'].default_value=.003;relevo(N,L,b,c+'Esclera_Normal_GL.png',.4)
    I,k=mat('iris_'+qual)
    if k: N,L,b=k;c=OLHO_(qual);ic=N('ShaderNodeMixRGB');ic.blend_type='MULTIPLY';ic.inputs[0].default_value=1;ic.inputs[2].default_value=(*r.get('iris_cor',(.42,.42,.42)),1);L(img(N,c+'Iris_BaseColor_RGBA.png',True),ic.inputs[1]);L(ic.outputs[0],b.inputs['Base Color']);L(img(N,c+'Iris_Roughness.png'),b.inputs['Roughness']);b.inputs['Specular IOR Level'].default_value=.15;relevo(N,L,b,c+'Iris_Normal_GL.png',.9)
    K,k=mat('cornea')
    if k:
        N,L,b=k;b.inputs['Base Color'].default_value=(1,1,1,1);b.inputs['Roughness'].default_value=.035;b.inputs['IOR'].default_value=1.376;b.inputs['Transmission Weight'].default_value=1;lp=N('ShaderNodeLightPath');tr=N('ShaderNodeBsdfTransparent');mx=N('ShaderNodeMixShader');L(lp.outputs['Is Shadow Ray'],mx.inputs[0]);L(b.outputs[0],mx.inputs[1]);L(tr.outputs[0],mx.inputs[2]);L(mx.outputs[0],K.node_tree.nodes['Material Output'].inputs[0])
    for a0,a1 in ((0,256),(532,788)):
        P,P0=Q[a0:a1],V0[a0:a1];g=P0[:,2]<np.percentile(P0[:,2],70)
        def cen(X): s=np.linalg.lstsq(np.c_[2*X,np.ones(len(X))],(X**2).sum(1),rcond=None)[0];return s[:3],math.sqrt(s[3]+s[:3]@s[:3])
        c,R=cen(P[g]);c0,R0=cen(P0[g]);X,Y=P0[g]-c0,P[g]-c;U,_,W_=np.linalg.svd(X.T@Y);M=U@np.diag([1,1,np.sign(np.linalg.det(U@W_))])@W_
        ri=.485;th=math.asin(ri);zi=math.cos(th);NS=40
        def roda(nome,pf,mt,at=None):
            v=[];uv=[];f=[];lb=[]
            for z,ro,u,l in pf:
                for s in range(NS): w=2*math.pi*s/NS;v.append((ro*math.cos(w),ro*math.sin(w),z));uv.append((.5+u*math.cos(w),.5+u*math.sin(w)));lb.append(l)
            for j in range(len(pf)-1):
                for s in range(NS): e=(s+1)%NS;q=[j*NS+s,j*NS+e,(j+1)*NS+e,(j+1)*NS+s];f.append(('o',q[::-1],q[::-1]))
            o=malha(nome,np.array(v)@M*R+c,np.array(uv),f,mt,0,None,{'limbo':np.array(lb)});ob.append(o)
        roda('esclera',[(math.cos(a),math.sin(a),.5*min(.97,a/(math.pi*.5)),max(0,1-(a-th)/.16)**2*.85) for a in np.linspace(th-.02,math.pi-.01,34)],S)
        roda('iris',[(zi-.015-.055*(1-x),max(.0005,ri*1.03*x),(.135*x/pup if x<pup else .135+(.468-.135)*(x-pup)/(1-pup)),0) for x in np.linspace(0,1,16)][::1],I)
        rc=.62;h0=math.sqrt(rc*rc-(ri*1.05)**2);roda('cornea',[(math.cos(th)+.004+math.sqrt(max(0,rc*rc-x*x))-h0-.012*(x/(ri*1.05))**8,max(.0005,x),.5*x/(ri*1.05),0) for x in np.linspace(0,ri*1.05,14)],K)
    return ob
def monta(r):
    V=corpo(r);ob=[];fora=set()
    for n,w in r.get('cara',{}).items(): alvo2(V,n,w,r)
    if r.get('foto'): V=rosto.puxa(V,r['foto'],ossos(V)['head'][1][2])
    REST[0]=V
    if r.get('pose'): V=posa(V,r['pose']);V[:,1]-=V[:13380][:,1].min() if r.get('salto') else 0
    for p,o in r.get('roupa',[]):
        o=dict(o);tc=o.pop('pano',None);co=o.pop('corta',None);a,ap=peca('clothes/'+p,V,**o);ob.append(a);fora|=ap if 'corta' not in o and not(co and 'shoes' in p) else set()
        if tc: a.data.materials[0]=tc()
        if co: co(a)
    FORA.clear()
    for g in r.get('extra',[]): ob+=g(V,r)
    fora|={i for f in BF if f[0]=='body' and all(k in FORA for k in f[1]) for i in f[1]} if 0 else set();so=lambda q:all(i in fora for i in q) or all(i in FORA for i in q)
    sk=sorted(glob.glob(f"{A}/skins/{r['pele']}/*.mhmat"))[0];cor=os.path.dirname(sk)+'/'+mhmat(sk)['diffuseTexture']
    cor=rosto.textura(REST[0],r['foto'],BF,BT,cor) if r.get('foto') else cor;ob+=rosto.cabelo(__import__('sys').modules[__name__],V,r['foto'],r['fios'])+rosto.sobrancelha(__import__('sys').modules[__name__],V,r['foto'],r['fios']) if r.get('fios') else []
    F=[f for f in BF if f[0]=='body' and not so(f[1])];c=malha('pele',V,BT,F,material('pele',cor,rug=r.get('rug',.5),sss=r.get('sss',.12),tinta=r.get('tinta'),veia=r.get('veia',0),boca=r.get('boca')),1);ob.append(c);pele_pbr(c.data.materials[0],{'eleanor':'Eleanor-Pele-Madura','oliver':'Oliver-Pele-Jovem'}.get(r.get('foto'),'Victor-Pele-Madura'))
    ob+=olhos(V,r);ob.append(peca('teeth/teeth_base',V,0,rug=.25)[0]);ob.append(peca('tongue/tongue01',V,0,rug=.35)[0])
    if r.get('sobran') and not r.get('fios'): ob.append(peca('eyebrows/'+r['sobran'],V,0,alfa=True,tinta=r.get('pelo'))[0])
    if r.get('cilio'): ob.append(peca('eyelashes/'+r['cilio'],V,0,alfa=True)[0])
    if r.get('cabelo'): ob.append(peca('hair/'+r['cabelo'],V,0,alfa=True,rug=r.get('brilho',.45),tinta=r.get('pelo'))[0])
    return ob,V
H='head/head-';N='nose/nose-'
X,Y,Z=(1,0,0),(0,1,0),(0,0,1)
def bracos(a=52,cot=14,maos=12):
    p={}
    for l,s in (('l',1),('r',-1)):
        p['upperarm_'+l]=[(Z,-s*a*.72),(X,-5)];p['clavicle_'+l]=[(Z,-s*6)];p['lowerarm_'+l]=[(X,-cot),(Z,-s*6)];p['thigh_'+l]=[(Z,-s*5)];p['foot_'+l]=[(Z,s*3)]
        for d,k in (('index',1),('middle',1.15),('ring',1.3),('pinky',1.45)):
            for j in (1,2,3): p[f'{d}_0{j}_{l}']=[(Z,-s*maos*k*(1 if j<3 else .7))]
    return p
def bigode(cor,comp=.017,n=900):
    def f(V,r):
        # entre o nariz e a boca
        b=[q for g,q,_ in BF if g=='body'];h=V[:13380][:,1].max();J=ossos(V)['head'];c=V[:13380];fr=c[(abs(c[:,0]-J[1][0])<.004)&(c[:,1]>h-.24)];np_=fr[np.argmax(fr[:,2])];y=np_[1]-.0215;cx=np_[0]
        S=semeia(V,lambda q:abs(q[0]-cx)<.034 and abs(q[1]-(y-.010*(abs(q[0]-cx)/.034)**1.5))<.0085 and q[2]>np_[2]-.055,n);return [pelos('bigode',V,[(p,np.array([math.copysign(.95,p[0]-cx)*min(1,abs(p[0]-cx)/.008),-.75,.25]),m) for p,m in S],cor,comp)]
    return f
def vestido(cor,barra=.40):
    def f(V,r):
        m=tecido('vestido',cor,esc=700,rug=.85);h=V[:13380][:,1].max();J=ossos(V);cin=J['spine_01'][1][1];s=[q for q in BF if q[0]=='helper-skirt'];ys=V[[i for q in s for i in q[1]]][:,1]
        ix=sorted({i for q in s for i in q[1]});cx=V[ix].mean(0);Vs=V.copy();d=Vs[ix]-cx;d[:,1]=0;yy=(V[ix][:,1]-h*.17)/(cin-h*.17);f_=np.clip(1-yy,0,1)
        an=np.arctan2(d[:,2],d[:,0]);Vs[ix]+=d/np.maximum(np.linalg.norm(d,axis=1,keepdims=True),1e-6)*(.014+.035*f_+.012*f_*np.sin(an*11))[:,None];a=malha('saia',Vs,BT,[q for q in s if V[q[1]].mean(0)[1]>h*.17],m,2);e=a.modifiers.new('e','SOLIDIFY');e.thickness=.004;return [a]
    return f
def tira(z): # some com o que fica abaixo da altura z
    def f(o):
        import bmesh;b=bmesh.new();b.from_mesh(o.data);bmesh.ops.delete(b,geom=[q for q in b.faces if q.calc_center_median().z<z],context='FACES');b.to_mesh(o.data)
    return f
def tira_cima(z):
    def f(o):
        import bmesh;b=bmesh.new();b.from_mesh(o.data);bmesh.ops.delete(b,geom=[q for q in b.faces if q.calc_center_median().z>z],context='FACES');b.to_mesh(o.data)
    return f
def meia(cor,z=.085):
    def f(o):
        m=bpy.data.materials.new('meia');m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*cor,1);b.inputs['Roughness'].default_value=.45;o.data.materials.append(m)
        for q in o.data.polygons: q.material_index=int(q.center.z>z)
    return f
def coque(cor,n=2600):
    def f(V,r):
        J=ossos(V)['head'];h=V[:13380][:,1].max();c=V[:13380];cab=c[c[:,1]>h-.16];tz=cab[:,2].min();ce=np.array([J[1][0],h-.135,tz-.012]);rg=random.Random(4);R=[]
        for k in range(n):
            u=rg.uniform(0,2*math.pi);w=rg.uniform(-1,1);nn=np.array([math.cos(u)*.95*math.sqrt(1-w*w),math.sin(u)*.8*math.sqrt(1-w*w),w*.62]);p=ce+nn*.040;t_=np.cross(nn,[0,0,1]);t_=t_/(np.linalg.norm(t_)+1e-6)+np.array([0,0,.25*math.sin(u*3)]);R.append((p,t_,nn/np.linalg.norm(nn)))
        o=pelos('coque',V,[(p+np.array([0,.006,0]),d,m) for p,d,m in R],cor,.034,.0034);s=bpy.ops.mesh.primitive_uv_sphere_add(radius=.038,location=tuple(P3(ce[None])[0]));q=bpy.context.object;q.scale=(.95,.62,.8);q.data.materials.append(o.data.materials[0]);return [o,q]
    return f
def ondas(cor,cor2,n=26000):
    """cabelo preso de 1930: topete com volume, lados penteados para tras e o pente de leque atras"""
    def f(V,r):
        c=V[:13380];R=REST[0];J=ossos(V)['head'];h=c[:,1].max();cab=c[c[:,1]>h-.19];cx=J[1][0];z0,z1=cab[:,2].min(),c[(c[:,1]>h-.07)][:,2].max();cz=(z0+z1)/2;cen=np.array([cx,h-.075,z0-.016])
        def lim(p): a=abs(math.atan2(p[0]-cx,p[2]-cz));return np.interp(a,[0,.35,.75,1.1,1.45,1.8,2.3,3.15],[.040,.043,.060,.098,.110,.160,.190,.200])
        sel=lambda p:p[1]>h-lim(p)-.004 and p[1]>h-.21 and abs(p[0]-cx)<.088
        N=np.zeros_like(V);F=[f for f in BF if f[0]=='body' and sel(V[f[1]].mean(0))];ix=sorted({i for q in F for i in q[1]})
        def nor(Q):
            N=np.zeros_like(V)
            for _,q,_ in F: m=np.cross(Q[q[2]]-Q[q[0]],Q[q[3]]-Q[q[1]]);N[q]+=m
            return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
        V2=V.copy();suaviza(V2,F,2);Nn=nor(V2);P=V[ix];y=h-P[:,1];b=np.clip((np.array([lim(q) for q in P])-y)/.022,0,1)**.6;fr=np.clip((P[:,2]-cz)/(z1-cz),0,1);tp=np.clip(1-y/.07,0,1);at_=np.clip((cz-P[:,2])/(cz-z0),0,1);lado=np.clip(1-abs(abs(np.arctan2(P[:,0]-cx,P[:,2]-cz))-1.2)/.6,0,1)
        a=np.arctan2(P[:,0]-cx,P[:,2]-cz);V2[ix]+=Nn[ix]*(.002+b*(.014+.020*tp*(.35+.65*fr)+.014*lado+.020*at_*np.clip(1-abs(y-.085)/.09,0,1)+.0030*np.sin(a*9+y*60)))[:,None];suaviza(V2,[q for q in F],1,.25)
        o=malha('cabelo',V2,BT,F,liso('cab',[k*.5 for k in cor],.5),2);rg=random.Random(6);T_=[[],[]];ar=[np.linalg.norm(np.cross(V2[q[2]]-V2[q[0]],V2[q[3]]-V2[q[1]])) for _,q,_ in F]
        for _,q,_ in rg.choices(F,ar,k=n):
            u,w=rg.random(),rg.random();Q=V2[q];p=(Q[0]*(1-u)+Q[1]*u)*(1-w)+(Q[3]*(1-u)+Q[2]*u)*w;nn=np.cross(Q[2]-Q[0],Q[3]-Q[1]);nn/=np.linalg.norm(nn)+1e-9
            d=cen-p;d/=np.linalg.norm(d)+1e-9;fz=max(0,(p[2]-cz)/(z1-cz));d+=np.array([-.0*fz,.55*fz,0]);la=np.cross(nn,d);d+=la*.42*math.sin(np.linalg.norm(p-cen)*62);d-=nn*d.dot(nn);d/=np.linalg.norm(d)+1e-9;k=math.sin(la.dot(p)*900+5*math.sin(p[1]*70))+rg.uniform(-.7,.7);T_[k>.55].append((p-nn*.0012,d,nn))
        i=max(ix,key=lambda i:-V2[i][2]-3*abs(V2[i][1]-(h-.072))-3*abs(V2[i][0]-cx));pt=leque3(V2[i]+np.array([0,-.006,-.008]),(0,.25,-1),(0,1,0),.034,LATAO(),'pente',11)
        return [o,pelos('fios',V,T_[0],cor,.021,.0019,2,.03),pelos('fios2',V,T_[1],cor2,.021,.0015,5,.03),pt]
    return f
def barba(cor,n=5200,comp=.022):
    def f(V,r):
        c=V[:13380];h=c[:,1].max();J=ossos(V)['head'];fr=c[(abs(c[:,0]-J[1][0])<.004)&(c[:,1]>h-.24)];q=fr[np.argmax(fr[:,2])];y=q[1];cx=q[0]
        def s(p): dx=abs(p[0]-cx);return y-.125<p[1]<y-.018-.0*dx and p[2]>q[2]-.135 and not(dx<.027 and y-.050<p[1]<y-.026) and not(dx>.03 and p[1]>y-.018+(dx-.03)*.9) and p[1]>y-.10
        return [pelos('barba',V,[(p,np.array([.35*(p[0]-cx)/.05,-1,.25]),m) for p,m in semeia(V,s,n,8)],cor,comp,.0011,9)]
    return f
LA=lambda:tecido('la_risca',(.018,.018,.024),(.16,.15,.15),risca=(.016,.0011))
E_='zip_e/PBR-novos-1024/';V_='zip_v/PBR-novos-1024/';O_='zip_o/PBR-novos-1024/';C_='zip_o/PBR-reutilizados-512/Camisa-Algodao-Creme'
def J0(): return ossos(REST[0])
def braco(R,J):  # quanto andou no braco: 0 ombro, 1 cotovelo, 2 pulso
    s=np.zeros(len(R));m=np.zeros(len(R),bool)
    for l in 'lr':
        a,b=J['upperarm_'+l][1],J['lowerarm_'+l][1];c=J['hand_'+l][1];sg=1 if l=='l' else -1;f=R[:,0]*sg>a[0]*sg
        u1=((R-a)@(b-a))/((b-a)@(b-a));u2=((R-b)@(c-b))/((c-b)@(c-b));u=np.where(u2>0,1+u2,np.minimum(u1,1));s=np.where(f,u,s);m|=f
    return s,m
def joias_victor(V,r):
    J=ossos(V);n,M=pesos();P=LATAO();y=J['spine_03'][2][1];R=REST[0];J_=J0();h=R[:13380][:,1].max()
    ix=np.argmin(np.linalg.norm(R[:13380]-frente(R,.083,h*.765),axis=1));p=V[ix];ob=[leque3(p+np.array([0,0,.024]),(.25,.15,1),(0,1,0),.016,P,'broche')]
    c=np.array(J['middle_01_r'][1])*.5+np.array(J['hand_r'][1])*.5+np.array([0,-.030,.024]);l=c[1]-.012
    lx=pbr('lenco','zip_v/PBR-reutilizados-512/Camisa-Algodao-Creme',8.,recorta=True);ix=np.argmin(np.linalg.norm(R[:13380]-frente(R,.083,h*.715),axis=1));pl=V[ix]+np.array([0,0,.019]);v=[];f=[]
    for j,(dx,dy) in enumerate(((-.014,.020),(0,.030),(.013,.017))): v+=[pl+[dx-.011,-.014,.001*j],pl+[dx+.011,-.014,.001*j],pl+[dx+.008,.004,.004+.001*j],pl+[dx,dy,.003+.001*j],pl+[dx-.008,.004,.002+.001*j]];f.append([j*5+k for k in range(5)])
    me=bpy.data.meshes.new('lenco');me.from_pydata([tuple(x) for x in P3(np.array(v))],[],f);o=bpy.data.objects.new('lenco',me);bpy.context.scene.collection.objects.link(o);me.materials.append(lx);a=me.attributes.new('borda','FLOAT','POINT');a.data.foreach_set('value',[1.]*len(v));s=o.modifiers.new('e','SOLIDIFY');s.thickness=.0015;ob.append(o)
    bpy.ops.mesh.primitive_cylinder_add(vertices=20,radius=.0095,depth=l-.05,location=tuple(P3(np.array([[c[0],l/2+.01,c[2]]]))[0]));b=bpy.context.object;b.name='bengala';b.data.materials.append(P);ob+=[b,esfera('castao',c,.030,P),esfera('castao2',c-np.array([0,.045,0]),.017,P,(1,1,.7))]
    bpy.ops.mesh.primitive_cone_add(vertices=20,radius1=.017,radius2=.011,depth=.05,location=tuple(P3(np.array([[c[0],.025,c[2]]]))[0]));b=bpy.context.object;b.data.materials.append(liso('ponteira',(.012,.012,.012),.5));ob.append(b);return ob
def eleanor(V,r):
    J=J0();R=REST[0];h=R[:13380][:,1].max();pe=J['neck_01'][1];cin=(J['spine_01'][1][1]+J['spine_02'][1][1])/2+.01;s,mb=braco(R,J);pz=pe+np.array([0,.0,.012]);rn=np.hypot(R[:,0]-pz[0],(R[:,2]-pz[2])*.9);yb=pe[1]
    DY=ossos(V)['neck_01'][1][1]-J['neck_01'][1][1];rs=r.get('rasgo',0);D_=dict(rasgo=rs,sujeira=.8 if rs else 0);ve=pbr('vestido',r.get('pano_v',E_+'Vestido-Azul-Petroleo'),3.2,recorta=True,**D_);go=pbr('gola',r.get('pano_g',E_+'Luvas-Gola-Marfim'),5.,recorta=True,**D_)
    bd=lambda R:np.minimum(np.minimum(np.where(mb,(1.38-s)*.25,9),(R[:,1]-cin+.05)),np.maximum(rn-.066,np.where(abs(R[:,0])<.07,1.418+(R[:,2]<.05)*.03-R[:,1],9)))
    ob=[casca('corpete',V,lambda p:p[1]>cin-.10 and p[1]<yb+.02 and p[2]<pe[2]+.16,.011,ve,2,bd,suav=9)]
    ob.append(colarinho(V,1.428+DY,1.474+DY,lambda s:.046+.012*math.sin(min(1,s*3.2)*math.pi*.5)-.040*max(0,1-s*11)**2,go,.03,.16,.0125,'gola')[0])
    sk=[q for q in BF if q[0]=='helper-skirt'];ix=sorted({i for q in sk for i in q[1]});Vs=V.copy();cx=V[ix].mean(0);ba=h*.235
    d=Vs[ix]-cx;d[:,1]=0;f_=np.clip(1-(R[ix][:,1]-ba)/(cin-ba),0,1.2);an2=np.arctan2(d[:,2],d[:,0]);u=d/np.maximum(np.linalg.norm(d,axis=1,keepdims=True),1e-6);Vs[ix]+=u*(.008+.135*f_**1.15+.017*f_*np.sin(an2*13))[:,None]
    at={'borda':np.minimum(R[:,1]-ba,cin+.02-R[:,1])+(0 if not rs else -.02+.05*np.sin(R[:,0]*37)*np.cos(R[:,2]*29))};ob.append(malha('saia',Vs,BT,sk,ve,2,None,at));x=ob[-1].modifiers.new('e','SOLIDIFY');x.thickness=.004
    co=pbr('cinto',E_+'Couro-Azul-Petroleo',6.,recorta=True);ob.append(casca('cinto',V,lambda p:abs(p[1]-cin)<.07 and abs(p[0])<.22,.0215,co,2,lambda R:np.where(mb,-1,.0165-abs(R[:,1]-cin)),suav=9))
    P=LATAO();i=np.argmin(np.linalg.norm(R[:13380]-frente(R,0,cin),axis=1));p=V[i]+np.array([0,0,.030]);bpy.ops.mesh.primitive_torus_add(major_radius=.020,minor_radius=.0028,major_segments=4,minor_segments=8,location=tuple(P3(p[None])[0]),rotation=(math.radians(90),math.radians(45),0));q=bpy.context.object;q.name='fivela';q.scale=(1.25,1,1);q.data.materials.append(P);ob.append(q)
    i=np.argmin(np.linalg.norm(R[:13380]-frente(R,.085,yb-.115),axis=1));ob.append(leque3(V[i]+np.array([0,0,.024]),(.35,.25,1),(0,1,0),.021,P,'broche'))
    if not rs:
        lu=pbr('luva',E_+'Luvas-Gola-Marfim',7.,recorta=True);ob.append(casca('luvas',V,lambda p:abs(p[0])>J['lowerarm_l'][1][0],.0022,lu,2,lambda R:np.where(mb,(s-1.84)*.25,-1),suav=1))
    return ob
def scarpin(V,r):
    """sapato de salto baixo: gaspea da forma do pe, sola e salto"""
    R=REST[0];m=pbr('scarpin',r.get('pano_s',E_+'Couro-Azul-Petroleo'),9.,recorta=True);ob=[];B=R[:13380]
    for sg in (-1,1):
        q=(B[:,0]*sg>0)&(B[:,1]<.10);z0,z1=B[q][:,2].min(),B[q][:,2].max();c=B[q][:,0].mean();L=z1-z0
        def bd(R,sg=sg): u=(R[:,2]-z0)/L;return np.interp(u,[0,.12,.35,.62,.72,1],[.066,.060,.036,.034,.10,.2])-R[:,1]
        o=casca('scarpin',V,lambda p:p[0]*sg>0 and p[1]<.11,.0042,m,2,bd,suav=3,esp=.002);ob.append(o)
        k=np.where((R[:13380,0]*sg>0)&(R[:13380,1]<.035))[0];K=V[k];h=k[R[k][:,2]<z0+L*.22];H=V[h];ce=H.mean(0);base=H[:,1].min();rx,rz=np.ptp(H[:,0])/2*.80,np.ptp(H[:,2])/2*.95;v=[];f=[]
        for j,(y,s) in enumerate(((base+.006,1.),(base*.6,.72),(base*.25,.60),(0.,.62))):
            for u in range(20): a=2*math.pi*u/20;v.append((ce[0]+math.cos(a)*rx*s,y,ce[2]+math.sin(a)*rz*s-.004*j))
            if j: f+=[[(j-1)*20+u,(j-1)*20+(u+1)%20,j*20+(u+1)%20,j*20+u] for u in range(20)]
        f.append(list(range(60,80)));me=bpy.data.meshes.new('salto');me.from_pydata([tuple(x) for x in P3(np.array(v))],[],f);o=bpy.data.objects.new('salto',me);bpy.context.scene.collection.objects.link(o);me.materials.append(liso('salto',(.010,.045,.055),.3));me.polygons.foreach_set('use_smooth',[True]*len(f));ob.append(o)
    return ob
def orelha(V,r):
    R=REST[0];J=J0();hd=J['head'][1];h=R[:13380][:,1].max();ob=[];P=liso('perola',(.82,.76,.66),.16)
    for sg in (-1,1):
        q=R[:13380];k=np.where((q[:,0]*sg>.055)&(q[:,1]>hd[1]-.01)&(q[:,1]<h-.10)&(abs(q[:,2]-hd[2])<.06))[0];e=q[k];i=k[np.argmax(e[:,0]*sg-1.2*np.maximum(0,e[:,1]-e[:,1].min()-.03))];ob.append(esfera('brinco',V[i]+np.array([sg*.001,-.008,.004]),.0062,P))
    return ob
def oliver(V,r):
    J=J0();R=REST[0];s,mb=braco(R,J);yb=J['neck_01'][1][1];qy=J['pelvis'][1][1]-.01;vy=J['spine_03'][1][1]+.035;rs=r.get('rasgo',0);m=pbr('cardigan',r.get('pano_c',O_+'Cardigan-Mostarda'),4.,recorta=True,faixas=((.016,.027),(.040,.051)),rasgo=rs,sujeira=.8 if rs else 0,rel=1.6)
    fx=lambda R:np.where(mb&(s>.2),(1.86-s)*.26,R[:,1]-qy)
    def bd(R): f=np.where(R[:,2]>J['neck_01'][1][2]-.01,abs(R[:,0])-(R[:,1]-vy)*.27,9);f=np.where(R[:,1]<vy,9,f)*.9;return np.minimum(np.minimum(fx(R),f),yb+.03-R[:,1])
    ob=[casca('cardigan',V,lambda p:p[1]>qy-.08 and p[1]<yb+.07,lambda R:.019+.006*np.clip(1-abs(fx(R)-.05)/.05,0,1),m,2,bd,fx,10,.004)]
    P=LATAO();bt=liso('botao',(.10,.035,.016),.35);h=R[:13380][:,1].max()
    def sup(x,y,k): i=np.argmin(np.linalg.norm(R[:13380]-frente(R,x,y),axis=1));return V[i]+np.array([0,0,k])
    for k in range(5): p=sup(0,qy+.035+(vy-qy-.05)*k/4,.0235);ob.append(esfera('botao',p,.0085,bt,(1,.45,1)))
    ob.append(leque3(sup(.085,vy+.045,.030),(.25,.2,1),(0,1,0),.016,P,'broche'));return ob
def colarinho(V,yf,yb,L,mat,t0=.10,abre=.45,folga=.0045,nome='colarinho'):
    """colarinho dobrado de verdade: gira em volta do pescoco e deita no ombro. L(s) = comprimento da aba, s 0 na frente e 1 atras"""
    from mathutils.bvhtree import BVHTree;from mathutils import Vector
    F=[f[1] for f in BF if f[0]=='body' and abs(V[f[1][0]][0])<.22 and yf-.20<V[f[1][0]][1]<yb+.03];ix=sorted({k for f in F for k in f});mp={k:j for j,k in enumerate(ix)};T=BVHTree.FromPolygons([tuple(V[k]) for k in ix],[[mp[k] for k in f] for f in F]);c=ossos(V)['neck_01'][1]
    def r(a,y):
        o=Vector((0,y,c[2]+.005));h=T.ray_cast(o+Vector((math.sin(a)*.5,0,math.cos(a)*.5)),Vector((-math.sin(a),0,-math.cos(a))));return (h[0]-o).length if h[0] else .06
    P=lambda a,y,q:np.array([math.sin(a)*q,y,c[2]+.005+math.cos(a)*q]);v=[];n=34;cols=[]
    for sg in (-1,1):
        for k in range(n+1):
            s=k/n;co=[];a=t0+(math.pi-t0)*s;yt=yf+(yb-yf)*((1-math.cos(a))/2)**.62;q=r(a*sg,yt)
            co+=[P(a*sg,yt-.016,r(a*sg,yt-.016)+.002),P(a*sg,yt,q+folga-.001),P(a*sg,yt+.0012,q+folga+.0018)];y=yt;ac=0;li=[];lp=co[-1]
            while ac<L(s) and y>yt-.14:
                y-=.0015;u=min(1,ac/L(s));aa=t0+abre*u*(1-s)**2+(math.pi-t0-abre*u*(1-s)**2)*s;qq=max(r(aa*sg,y)+folga+.0095+.003*math.sin(min(1,ac/.02)*math.pi),q+folga+.0035 if y>yt-.02 else 0);x=P(aa*sg,y,qq);ac+=np.linalg.norm(x-lp);lp=x;li.append(x)
            li=np.array(li);co+=[li[int(w)] for w in np.linspace(0,len(li)-1,11)];cols.append(co)
    m=len(cols[0]);f=[]
    for j in range(2):
        for k in range(n):
            for u in range(m-1): b=(j*(n+1)+k)*m+u;f.append([b,b+1,b+m+1,b+m])
    me=bpy.data.meshes.new(nome);me.from_pydata([tuple(x) for x in P3(np.array([x for c_ in cols for x in c_]))],[],f);o=bpy.data.objects.new(nome,me);bpy.context.scene.collection.objects.link(o);me.materials.append(mat);a=me.attributes.new('rest','FLOAT_VECTOR','POINT');a.data.foreach_set('vector',np.array([x for c_ in cols for x in c_],'f').ravel());a=me.attributes.new('borda','FLOAT','POINT');a.data.foreach_set('value',np.ones(len(me.vertices),'f'));me.polygons.foreach_set('use_smooth',[True]*len(f));s=o.modifiers.new('e','SOLIDIFY');s.thickness=.0016;s=o.modifiers.new('s','SUBSURF');s.render_levels=s.levels=1;return o,r,c
def camisa(pano,gra,yf,yb,tip=.062,atras=.040,larg=1.):
    """frente da camisa, colarinho e gravata com no"""
    def f(V,r):
        mc=pbr('camisa',pano,6.,recorta=True,rel=.5,tinta=(1,1,1));b=mc.node_tree.nodes['Principled BSDF'];k=b.inputs['Base Color'].links[0].from_socket;N,L_,_=no(mc);x=N('ShaderNodeMixRGB');x.inputs[0].default_value=.75;L_(k,x.inputs[1]);x.inputs[2].default_value=(.66,.63,.57,1);L_(x.outputs[0],b.inputs['Base Color'])
        ob=[casca('frente_camisa',V,lambda p:abs(p[0])<.13 and yf-.34<p[1]<yf+.05,.0065,mc,1,lambda R:np.where(R[:,2]>-.5,np.minimum(.030+np.clip((R[:,1]-(yf-.30))/.24,0,1)*.075-abs(R[:,0]),(yf-.014+(yb-yf)*.8*(1-R[:,2]/.06).clip(0,1.4))-R[:,1]),1),suav=5)];FORA.clear()
        o,rr,c=colarinho(V,yf,yb,lambda s:atras+(tip-atras)*max(0,1-s*2.6)**1.5,mc);ob.append(o);mg=pbr('gravata',gra,9.,rel=.8);z=lambda y:c[2]+.005+rr(0,y);v=[];fa=[]
        def tira(P):  # lista de (y, meia largura, frente, tras)
            b=len(v)
            for y,w,zf,zt in P:
                for u in range(12): a=2*math.pi*u/12;v.append((w*math.copysign(abs(math.cos(a))**.7,math.cos(a)),y,(zf+zt)/2+(zf-zt)/2*math.sin(a)))
            for j in range(len(P)-1):
                for u in range(12): e=(u+1)%12;fa.append([b+j*12+u,b+j*12+e,b+j*12+12+e,b+j*12+12+u])
            fa.append(list(range(b,b+12)));fa.append(list(range(b+(len(P)-1)*12,b+len(P)*12)))
        z0=z(yf-.004);tira([(yf+.004-.034*t,(.0165-.0065*t**1.3)*larg,max(z0,z(yf-.034*t))+.0125+.004*math.sin(t*3),z0+.001) for t in np.linspace(0,1,8)]);tira([(yf-.024-.33*t,(.0085+.0235*min(1,t*1.5)**.8)*larg,z(yf-.024-.33*t)+.0195+.002*(1-t),z(yf-.024-.33*t)+.0135) for t in np.linspace(0,1,26)])
        v=np.array(v);me=bpy.data.meshes.new('gravata');me.from_pydata([tuple(x) for x in P3(v)],[],fa);o=bpy.data.objects.new('gravata',me);bpy.context.scene.collection.objects.link(o);me.materials.append(mg);a=me.attributes.new('rest','FLOAT_VECTOR','POINT');a.data.foreach_set('vector',v.astype('f').ravel());me.polygons.foreach_set('use_smooth',[True]*len(fa));s=o.modifiers.new('s','SUBSURF');s.render_levels=s.levels=2;ob.append(o);return ob
    return f
def so_uv(f):
    """guarda so as faces que passam no teste de uv/posicao"""
    def g(o):
        import bmesh;b=bmesh.new();b.from_mesh(o.data);u=b.loops.layers.uv[0];ra=b.verts.layers.float_vector.get('rest');D=[]
        for q in b.faces:
            x=sum((l[u].uv for l in q.loops),0*q.loops[0][u].uv)/len(q.loops);y=sum(v[ra].z for v in q.verts)/len(q.verts);ax=abs(sum(v[ra].x for v in q.verts)/len(q.verts))
            if not f(x[0],1-x[1],y,ax): D.append(q)
        bmesh.ops.delete(b,geom=D,context='FACES');b.to_mesh(o.data)
    return g
T_V=lambda:pbr('terno',V_+'Terno-Grafite-Detalhe',4.,uv=atlas_terno('terno_victor',V_+'Terno-Grafite-Detalhe','zip_v/PBR-reutilizados-512/Camisa-Algodao-Creme','zip_v/PBR-reutilizados-512/Gravata-Seda-Vinho'))
T_O=lambda:pbr('calca_o',O_+'Calca-Gravata-Azul-Marinho',4.,uv=atlas_terno('terno_oliver',O_+'Calca-Gravata-Azul-Marinho',C_,O_+'Calca-Gravata-Azul-Marinho'))
COLA=lambda u,v:.335<u<.49 and v<.19 and u*600<293-max(0,v*600-44)*.72
PUNHO=lambda u,v:(.31<u<.40 and .10<v<.46) or (.88<u<.93 and .38<v<.47)
VICTOR=dict(sexo='m',idade=58,musculo=.36,peso=.12,altura=1.90,pele='old_caucasian_male',olho='brown',sobran='eyebrow009',cilio='eyelashes02',foto='victor',iris_cor=(.36,.26,.19),fios=dict(cor=((.010,.009,.009),(.060,.054,.050)),brilho=.36),pelo=(.5,.30,.45),sss=.10,pose={**bracos(50,16,14),'upperarm_r':[(Z,34),(X,-9)],'lowerarm_r':[(X,-20)],'hand_r':[(X,16)]},
 alvos={H+'age-incr':.5,H+'fat-decr':.6,'cheek/*-cheek-volume-decr':.8,'cheek/*-cheek-inner-decr':.7,'cheek/*-cheek-bones-incr':.7,'ears/*-ear-scale-incr':.5,'nose/nose-hump-incr':.3,'eyes/*-eye-bag-incr':.5,'mouth/mouth-laugh-lines-in':.8},roupa=[('male_elegantsuit01',{'pano':T_V,'corta':so_uv(lambda u,v,y,ax:not COLA(u,v))}),('shoes04',{'rug':.18})],extra=[camisa('zip_v/PBR-reutilizados-512/Camisa-Algodao-Creme','zip_v/PBR-reutilizados-512/Gravata-Seda-Vinho',1.640,1.692),joias_victor])
ELEANOR=dict(sexo='f',idade=47,musculo=.42,peso=.48,altura=1.70,pele='middleage_caucasian_female',iris='Eleanor-Castanho',iris_cor=(.30,.42,.62),sobran='eyebrow002',cilio='eyelashes01',pelo=(.5,1.1,.7),boca=(.24,.016,.020),foto='eleanor',fios=dict(cor=((.018,.006,.0035),(.110,.042,.020)),brilho=.38),salto=True,pose={**bracos(56,5,8),**{k+s:v for s in 'lr' for k,v in (('foot_',[(X,30)]),('ball_',[(X,-32)]))}},alvos={H+'oval':.5,H+'scale-vert-incr':.15,'cheek/*-cheek-bones-incr':.55,'chin/chin-width-decr':.1,'chin/chin-prominent-incr':.2,N+'scale-vert-incr':.25,'eyes/*-eye-bag-incr':.25,'mouth/mouth-laugh-lines-in':.3},roupa=[],extra=[eleanor,scarpin,orelha])
OLIVER=dict(sexo='m',idade=25,musculo=.38,peso=.32,altura=1.80,pele='young_caucasian_male',iris='Oliver-Castanho',iris_cor=(.22,.26,.34),sobran='eyebrow003',cilio='eyelashes02',foto='oliver',fios=dict(cor=((.014,.0065,.0035),(.085,.042,.020)),brilho=.45),pelo=(.5,1.1,.55),pose=bracos(54,5,9),alvos={H+'oval':.5,H+'scale-horiz-decr':.3,H+'age-decr':.3,'ears/*-ear-wing-incr':.5,'chin/chin-height-incr':.15,'cheek/*-cheek-bones-incr':.3,'cheek/*-cheek-volume-decr':.3,N+'scale-vert-incr':.3},roupa=[('male_elegantsuit01',{'pano':T_O,'corta':so_uv(lambda u,v,y,ax:PUNHO(u,v) and ax>.36 or v>.46 and y<1.02 and ax<.3)}),('shoes04',{'tinta':(.5,0,1.6,(1,.30,.26)),'rug':.22})],extra=[camisa(C_,O_+'Calca-Gravata-Azul-Marinho',1.545,1.603,.058,.040,.85),oliver])
def sujo(cor):  # pano molhado e manchado
    def f(o):
        m=o.data.materials[0];t=m.node_tree;b=t.nodes['Principled BSDF'];P_=b.inputs['Base Color'].links[0].from_socket;g=t.nodes.new('ShaderNodeTexCoord');n=t.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=4;n.inputs['Detail'].default_value=9;t.links.new(g.outputs['Object'],n.inputs[0]);r=t.nodes.new('ShaderNodeMapRange');r.inputs[1].default_value=.44;r.inputs[2].default_value=.6;t.links.new(n.outputs[0],r.inputs[0]);x=t.nodes.new('ShaderNodeMixRGB');t.links.new(r.outputs[0],x.inputs[0]);t.links.new(P_,x.inputs[1]);x.inputs[2].default_value=(*cor,1);r.inputs[4].default_value=.8;t.links.new(x.outputs[0],b.inputs['Base Color']);q=t.nodes.new('ShaderNodeMapRange');q.inputs[1].default_value=.44;q.inputs[2].default_value=.6;q.inputs[3].default_value=.85;q.inputs[4].default_value=.42;t.links.new(n.outputs[0],q.inputs[0]);t.links.new(q.outputs[0],b.inputs['Roughness'])
    return f
import copy
CAPSULA=copy.copy(VICTOR);CAPSULA.update(idade=66,musculo=.28,peso=.10,tinta=(.5,.42,.92,(.86,1,.92)),veia=.30,rug=.32,pupila=.24,veia_olho=1.,branco=(.74,.66,.50),sss=.16,pelo=(.5,.15,1.5),brilho=.12,pose={**bracos(46,34,26),'spine_02':[(X,9)],'spine_03':[(X,8)],'neck_01':[(X,8)],'head':[(X,-14),(Z,5)],'thigh_l':[(X,-10),(Z,-4)],'calf_l':[(X,16)],'calf_r':[(X,8)]},cara={'eye-*-opened-up':.5,'mouth-open':.28,'eyebrows-*-inner-up':.7,'mouth-depression':.4},
 alvos={**VICTOR['alvos'],'cheek/*-cheek-volume-decr':1.,'cheek/*-cheek-inner-decr':.8,'eyes/*-eye-bag-incr':.8,H+'age-incr':.8,'forehead/forehead-temple-decr':.8},roupa=[('male_elegantsuit01',{'pano':T_V,'corta':lambda o:(so_uv(lambda u,v,y,ax:not COLA(u,v))(o),sujo((.022,.010,.006))(o))}),('shoes04',{'rug':.25})],extra=[camisa('zip_v/PBR-reutilizados-512/Camisa-Algodao-Creme','zip_v/PBR-reutilizados-512/Gravata-Seda-Vinho',1.640,1.692),bigode((.16,.155,.15),.007,1100),barba((.16,.155,.15),6500,.0065)],fios=dict(cor=((.05,.05,.05),(.3,.3,.3)),brilho=.3,gris=.75))
def massa(V,r):
    """o boss: a massa de chocolate cresce em volta do corpo e toma um lado inteiro"""
    from mathutils import noise as NO,Vector
    n,M=pesos();ps={k:M[:,i] for i,k in enumerate(n)};S=lambda *q:sum(ps[k] for k in q)
    dr=[k for k in n if k.endswith('_r') and any(k.startswith(z) for z in('index','middle','ring','pinky','thumb'))];g=.115*S('upperarm_r')+.15*S('lowerarm_r')+.085*S('hand_r')+.045*S(*dr)+.13*S('clavicle_r')+.06*S('upperarm_l')+.018*S('lowerarm_l')+.07*S('thigh_r')+.085*S('calf_r')+.05*S('foot_r','ball_r')+.03*S('thigh_l')+.045*S('calf_l')+.03*S('foot_l')+.12*S('spine_03')+.06*S('spine_02')+.03*S('spine_01','pelvis')+.05*S('neck_01')
    c=V[:13380];J=ossos(V);hd=J['head'][1];F=[f for f in BF if f[0]=='body'];N=np.zeros_like(V)
    for _,q,_ in F: m=np.cross(V[q[2]]-V[q[0]],V[q[3]]-V[q[1]]);N[q]+=m
    N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9);V2=V.copy();nr=max(c[:,2])
    for i in range(13380):
        p=Vector(V[i]);q=NO.fractal(p*3.1,1.,2.,4)+.35;k=g[i]*(1.+.9*q)
        if ps['head'][i]>.5:   # o rosto sobra de um lado so
            a=(V[i][0]-hd[0]);f=np.clip((-a+.012+.03*NO.noise(p*16))/.03,0,1);t_=np.clip((V[i][1]-hd[1]-.10)/.05,0,1)*.0;k=max(f,t_)*.030*(1+q)-.004*(1-max(f,t_))
        if ps['spine_03'][i]+ps['spine_02'][i]>.4 and N[i][2]<-.2: k*=2.1
        V2[i]+=N[i]*k
    o=malha('massa',V2,BT,F,None,0);o.data.materials.clear()
    import bmesh
    b=bmesh.new();b.from_mesh(o.data);rg=random.Random(11);vs=[v for v in b.verts if g[o['orig'][v.index]]>.05 and v.normal.z<-.15];b.free()
    G=[]
    P=[(tuple(o.data.vertices[v].co)) for v in range(len(o.data.vertices))];al=[i for i in range(len(P)) if g[o['orig'][i]]>.055 and o.data.vertices[i].normal.z<.1 and P[i][2]>.5]
    bm=bmesh.new();bm.from_mesh(o.data);from mathutils import Matrix
    for k in range(46):   # escorridos
        x,y,z=P[rg.choice(al)];l=rg.uniform(.10,.42);r0=rg.uniform(.014,.034);bmesh.ops.create_cone(bm,cap_ends=True,segments=10,radius1=r0*.25,radius2=r0,depth=l,matrix=Matrix.Translation((x,y,z-l/2+.03)));bmesh.ops.create_uvsphere(bm,u_segments=10,v_segments=8,radius=r0*.55,matrix=Matrix.Translation((x,y,z-l+.03)))
    bm.to_mesh(o.data);bm.free();m=o.modifiers.new('r','REMESH');m.mode='VOXEL';m.voxel_size=.016;m.use_smooth_shade=True;s=o.modifiers.new('a','SMOOTH');s.factor=.6;s.iterations=3
    for e,f,ty in ((.22,.075,'CLOUDS'),(.055,.020,'CLOUDS')): x=bpy.data.textures.new('t',ty);x.noise_scale=e;x.noise_depth=3;d=o.modifiers.new('d','DISPLACE');d.texture=x;d.strength=f;d.mid_level=.5;d.texture_coords='GLOBAL'
    m=bpy.data.materials.new('massa');m.use_nodes=True;t=m.node_tree;b=t.nodes['Principled BSDF'];L=t.links;Nn=t.nodes.new;gc=Nn('ShaderNodeTexCoord')
    def R_(f,a,c,u,v):
        q=Nn('ShaderNodeMapRange');q.inputs[1].default_value=a;q.inputs[2].default_value=c;q.inputs[3].default_value=u;q.inputs[4].default_value=v;L.new(f,q.inputs[0]);return q.outputs[0]
    n1=Nn('ShaderNodeTexNoise');n1.inputs['Scale'].default_value=5;n1.inputs['Detail'].default_value=9;L.new(gc.outputs['Object'],n1.inputs[0]);cr=Nn('ShaderNodeValToRGB');cr.color_ramp.elements[0].color=(.012,.0045,.002,1);cr.color_ramp.elements[1].color=(.13,.045,.018,1);cr.color_ramp.elements[0].position=.35;cr.color_ramp.elements[1].position=.72;L.new(n1.outputs[0],cr.inputs[0]);L.new(cr.outputs[0],b.inputs['Base Color']);L.new(R_(n1.outputs[0],.4,.62,.16,.62),b.inputs['Roughness']);b.inputs['Coat Weight'].default_value=.35;b.inputs['Coat Roughness'].default_value=.12
    w=Nn('ShaderNodeVectorMath');w.operation='MULTIPLY_ADD';n2=Nn('ShaderNodeTexNoise');n2.inputs['Scale'].default_value=6;L.new(gc.outputs['Object'],n2.inputs[0]);L.new(n2.outputs[1],w.inputs[0]);w.inputs[1].default_value=(.16,)*3;L.new(gc.outputs['Object'],w.inputs[2]);v=Nn('ShaderNodeTexVoronoi');v.feature='DISTANCE_TO_EDGE';v.inputs['Scale'].default_value=5.5;L.new(w.outputs[0],v.inputs[0]);a=R_(v.outputs[0],.004,.030,1,0);ms=R_(n2.outputs[0],.50,.66,0,1);k=Nn('ShaderNodeMath');k.operation='MULTIPLY';L.new(a,k.inputs[0]);L.new(ms,k.inputs[1]);b.inputs['Emission Color'].default_value=(.42,1,.10,1);k2=Nn('ShaderNodeMath');k2.operation='MULTIPLY';k2.inputs[1].default_value=5;L.new(k.outputs[0],k2.inputs[0]);L.new(k2.outputs[0],b.inputs['Emission Strength'])
    n3=Nn('ShaderNodeTexNoise');n3.inputs['Scale'].default_value=34;n3.inputs['Detail'].default_value=6;L.new(gc.outputs['Object'],n3.inputs[0]);h=Nn('ShaderNodeMath');h.operation='MULTIPLY_ADD';L.new(a,h.inputs[0]);h.inputs[1].default_value=-.8;L.new(n3.outputs[0],h.inputs[2]);bp=Nn('ShaderNodeBump');bp.inputs['Strength'].default_value=.7;bp.inputs['Distance'].default_value=.014;L.new(h.outputs[0],bp.inputs['Height']);L.new(bp.outputs[0],b.inputs['Normal']);o.data.materials.append(m);return [o]
BOSS=copy.copy(CAPSULA);BOSS.update(musculo=1.,peso=.62,altura=2.45,veia=.8,extra=[camisa('zip_v/PBR-reutilizados-512/Camisa-Algodao-Creme','zip_v/PBR-reutilizados-512/Gravata-Seda-Vinho',1.640,1.692),massa],cara={'mouth-open':.9,'eye-*-opened-up':.8,'eyebrows-*-down':.9,'nose-*-elevation':.8,'mouth-retraction':.5},
 pose={**bracos(40,30,34),'spine_01':[(X,12)],'spine_02':[(X,16)],'spine_03':[(X,16)],'neck_01':[(X,4)],'head':[(X,-36),(Z,8)],'upperarm_r':[('s',1.32),(Z,26),(X,-14)],'lowerarm_r':[('s',1.18),(X,-26)],'hand_r':[('s',1.25)],'upperarm_l':[(Z,-20),(X,-30)],'lowerarm_l':[(X,-48)],'thigh_l':[(X,-26),(Z,7)],'calf_l':[(X,34)],'thigh_r':[(X,-8),(Z,-7)],'calf_r':[(X,24)]})
QUEM=dict(boss=BOSS,capsula=CAPSULA,victor=VICTOR,eleanor=ELEANOR,oliver=OLIVER)
