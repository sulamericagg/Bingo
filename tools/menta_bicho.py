"""Corpo do bicho de menta: miolo fino de hortela escura (metabolas) e lascas de gelo espetadas nele, cada lasca presa em um osso so. Frente = +y (norte).
Sai em modelos/menta.bin: uint32 tam, json {nv,ni,ossos:[nome,pai,[x,y,z]]}, pos f32, normal f32, pesos f32x4, ossos u16x4, gelo f32 (0 miolo, 1 ponta da lasca), indices u32 (eixos do three)"""
import bpy,bmesh,math,random,json,struct,sys,os,numpy as np
from mathutils import Vector
S=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(os.path.abspath(__file__))+'/../jogo/assets/modelos/menta.bin'
bpy.ops.wm.read_factory_settings(use_empty=True);mb=bpy.data.metaballs.new('b');mb.resolution=.030;mb.threshold=.55;o=bpy.data.objects.new('b',mb);bpy.context.scene.collection.objects.link(o);rg=random.Random(12)
J={'quadril':(0,0,1.20),'tronco':(0,.01,1.38),'peito':(0,-.01,1.60),'pescoco':(0,.02,1.90),'cabeca':(0,.09,2.04)}
for s,c in ((-1,'E'),(1,'D')): J['braco'+c]=(s*.235,-.01,1.82);J['ante'+c]=(s*.33,-.04,1.33);J['mao'+c]=(s*.37,.07,.86);l=c.lower();J['coxa_'+l]=(s*.095,0,1.17);J['canela_'+l]=(s*.115,.035,.63);J['pe_'+l]=(s*.12,-.02,.09)
PAI={'raiz':-1,'quadril':'raiz','tronco':'quadril','peito':'tronco','pescoco':'peito','cabeca':'pescoco'}
for c in 'ED': PAI.update({'braco'+c:'peito','ante'+c:'braco'+c,'mao'+c:'ante'+c,'coxa_'+c.lower():'quadril','canela_'+c.lower():'coxa_'+c.lower(),'pe_'+c.lower():'canela_'+c.lower()})
NO=['raiz','quadril','tronco','peito','pescoco','cabeca','bracoE','anteE','maoE','bracoD','anteD','maoD','coxa_e','canela_e','pe_e','coxa_d','canela_d','pe_d'];J['raiz']=(0,0,0);P={k:Vector(v) for k,v in J.items()}
def bola(p,r): e=mb.elements.new();e.co=p;e.radius=r*1.75;e.stiffness=2.
def linha(a,b,ra,rb,n,f=.008):
    for k in range(n+1): t=k/n;p=Vector(a).lerp(Vector(b),t);bola(p+Vector((rg.uniform(-f,f),rg.uniform(-f,f),0)),ra+(rb-ra)*t)
# miolo: bacia estreita, cintura seca, costelas abertas em volta da lampada, cabeca comprida com um corte no lugar do rosto
linha((-.08,0,1.19),(.08,0,1.19),.070,.070,3);linha((0,0,1.20),(0,0,1.40),.062,.055,4);linha((0,-.03,1.40),(0,-.09,1.62),.055,.060,4);linha((0,-.09,1.62),(0,-.04,1.86),.062,.060,4);[linha((0,-.03,1.88),(s*.225,-.02,1.80),.058,.050,5) for s in (-1,1)]
for z,a in ((1.50,.13),(1.60,.155),(1.70,.16)):
    for s in (-1,1): N=[(s*a*math.sin(t),-.07+a*.95*(1-math.cos(t))*.9,z-.05*math.sin(t)) for t in (.5,1.0,1.5,2.0,2.45)];[linha(u,v,.026,.022,2,.003) for u,v in zip(N,N[1:])]
linha((0,-.03,1.88),(0,.05,2.04),.045,.050,3)
for s in (-1,1): linha((s*.028,.06,2.03),(s*.045,.14,2.13),.045,.060,3);linha((s*.045,.13,2.13),(s*.030,.07,2.34),.060,.035,4);linha((s*.040,.15,2.10),(s*.022,.20,1.99),.038,.020,3)
bola((0,.05,2.20),.07)
for c in 'ED':
    s=-1 if c=='E' else 1;linha(P['braco'+c],P['ante'+c],.052,.038,6);linha(P['ante'+c],P['mao'+c],.042,.032,6);bola(P['mao'+c],.045);l=c.lower()
    linha(P['coxa_'+l],P['canela_'+l],.070,.045,7);linha(P['canela_'+l],P['pe_'+l],.050,.034,7);linha(P['pe_'+l],P['pe_'+l]+Vector((s*.01,.17,-.045)),.042,.030,4);linha(P['pe_'+l],P['pe_'+l]+Vector((0,-.05,-.05)),.036,.030,2)
    for a,d in ((-.045,.22),(0,.27),(.045,.21)): b=P['mao'+c]+Vector((a,.02,-.02));linha(b,b+Vector((a*.5,.05,-d*.55)),.022,.016,4,.002)
bpy.context.view_layer.update();me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()));bm=bmesh.new();bm.from_mesh(me);bmesh.ops.triangulate(bm,faces=bm.faces[:])
for v in bm.verts: v.co.z=max(0,v.co.z)
bm.to_mesh(me);bm.free();q=bpy.data.objects.new('m',me);bpy.context.scene.collection.objects.link(q);d=q.modifiers.new('d','DECIMATE');d.ratio=min(1,5200/len(me.polygons));ev=q.evaluated_get(bpy.context.evaluated_depsgraph_get());me=ev.to_mesh();me.calc_loop_triangles()
V=np.array([v.co[:] for v in me.vertices]);N=np.array([v.normal[:] for v in me.vertices]);I=np.array([t.vertices[:] for t in me.loop_triangles]);print('miolo',len(V),len(I))
F_={'raiz':None,'quadril':((-.07,0,1.19),(.07,0,1.19)),'tronco':(P['tronco'],P['peito']),'peito':((-.14,-.03,1.72),(.14,-.03,1.72)),'pescoco':(P['pescoco'],P['cabeca']),'cabeca':(P['cabeca'],Vector((0,.10,2.34)))}
for c in 'ED': l=c.lower();F_['braco'+c]=(P['braco'+c],P['ante'+c]);F_['ante'+c]=(P['ante'+c],P['mao'+c]);F_['mao'+c]=(P['mao'+c],P['mao'+c]+Vector((0,.04,-.2)));F_['coxa_'+l]=(P['coxa_'+l],P['canela_'+l]);F_['canela_'+l]=(P['canela_'+l],P['pe_'+l]);F_['pe_'+l]=(P['pe_'+l],P['pe_'+l]+Vector((0,.15,-.04)))
D=[]
for n in NO:
    if F_[n] is None: D.append(np.full(len(V),9.));continue
    a,b=map(np.array,F_[n]);ab=b-a;t=np.clip(((V-a)@ab)/max(1e-9,ab@ab),0,1)[:,None];D.append(np.linalg.norm(V-(a+t*ab),axis=1))
D=np.array(D).T;w=np.exp(-((D-D.min(1,keepdims=True))/.040)**1.3)+1e-9
for i,n in enumerate(NO):   # um lado nunca puxa o outro
    s=-1 if n[-1] in 'Ee' and n not in('raiz',) and ('_e' in n or n.endswith('E')) else 1 if ('_d' in n or n.endswith('D')) else 0
    if s: w[:,i]*=1/(1+np.exp(-(V[:,0]*s-.0)*60))
ix=np.argsort(-w,1)[:,:4];ww=np.take_along_axis(w,ix,1);ww/=ww.sum(1,keepdims=True);K=np.zeros(len(V))
# lascas: prisma de cinco lados com ponta, face dura
LV,LN,LI,LK,LO=[],[],[],[],[]
def lasca(p,d,l,r,osso):
    z=Vector(d).normalized();x=z.orthogonal().normalized();y=z.cross(x);n=5;a0=rg.uniform(0,6.28);A=[];e=rg.uniform(.45,.8);c=lambda q,h:Vector(p)+z*h+x*q[0]+y*q[1]
    f=[1+rg.uniform(-.28,.28) for _ in range(n)];B=[c((r*.55*math.cos(a0+2*math.pi*k/n),r*.55*math.sin(a0+2*math.pi*k/n)),-.25*r-.01) for k in range(n)];M_=[c((r*f[k]*math.cos(a0+2*math.pi*k/n),r*f[k]*math.sin(a0+2*math.pi*k/n)),l*(e+rg.uniform(-.1,.1))) for k in range(n)];T_=c((r*rg.uniform(-.3,.3),r*rg.uniform(-.3,.3)),l)
    for k in range(n):
        j=(k+1)%n
        for tri,ks in (((B[k],B[j],M_[j]),(0,0,e)),((B[k],M_[j],M_[k]),(0,e,e)),((M_[k],M_[j],T_),(e,e,1))):
            nn=(tri[1]-tri[0]).cross(tri[2]-tri[0]).normalized();b=len(LV);LV.extend(tri);LN.extend([nn]*3);LK.extend(.25+.75*v for v in ks);LO.extend([NO.index(osso)]*3);LI.append((b,b+1,b+2))
def ao_longo(osso,a,b,n,r0,l0,l1,rr,baixo=0.,tras=0.,fo=.9):
    a,b=Vector(a),Vector(b);t=(b-a).normalized();u=t.orthogonal().normalized();v=t.cross(u)
    for k in range(n): h=(k+rg.random())/n;g=rg.uniform(0,6.28);o_=u*math.cos(g)+v*math.sin(g);pl=rg.random()<.72;d=(t*rg.choice((1,1,-1))+o_*rg.uniform(.10,.34) if pl else o_*fo+t*rg.uniform(-.2,.7)+Vector((0,-tras,-baixo)));lasca(a.lerp(b,h*(.72 if pl else 1))+o_*r0*(.75 if pl else .6),d,rg.uniform(l0,l1)*(1.75 if pl else 1),rr*rg.uniform(.8,1.3)*(1.35 if pl else 1),osso)
for c in 'ED':
    l=c.lower();s=-1 if c=='E' else 1
    ao_longo('braco'+c,P['braco'+c],P['ante'+c],26,.045,.07,.17,.024,-.1,.3);ao_longo('ante'+c,P['ante'+c],P['mao'+c],25,.036,.06,.15,.021,.1,.35)
    for k in range(5): lasca(P['braco'+c]+Vector((s*rg.uniform(-.02,.05),rg.uniform(-.05,.03),.03)),(s*rg.uniform(.3,.9),rg.uniform(-.7,.1),rg.uniform(.6,1.2)),rg.uniform(.12,.34),.034,'braco'+c)   # ombreira
    for a,dd in ((-.045,.24),(0,.31),(.045,.23)): b=P['mao'+c]+Vector((a*1.3,.055,-.15));lasca(b,(a*1.5,.28,-1),dd,.016,'mao'+c)   # dedos em ponta
    ao_longo('mao'+c,P['mao'+c]+Vector((0,0,.03)),P['mao'+c]+Vector((0,.02,-.1)),7,.03,.04,.09,.016)
    ao_longo('coxa_'+l,P['coxa_'+l],P['canela_'+l],32,.058,.08,.18,.029,-.05,.25);ao_longo('canela_'+l,P['canela_'+l],P['pe_'+l],30,.042,.07,.17,.024,-.1,.35);lasca(P['canela_'+l]+Vector((0,.03,.02)),(0,1,.55),.13,.032,'canela_'+l)
    for a in (-.05,0,.05): lasca(P['pe_'+l]+Vector((a,.13,-.05)),(a*5,1,-.12),.11,.020,'pe_'+l)
ao_longo('quadril',(-.10,0,1.19),(.10,0,1.19),26,.065,.06,.14,.032,.5);ao_longo('tronco',P['tronco'],P['peito'],28,.055,.06,.12,.026,-.1,.3)
for k in range(15): z=1.44+.42*k/14;lasca((rg.uniform(-.02,.02),-.10,z),(rg.uniform(-.35,.35),-1,rg.uniform(.3,.9)),.12+.20*math.sin(math.pi*k/14)*rg.uniform(.7,1.2),.030,'peito' if z>1.56 else 'tronco')   # espinhaco
for z in (1.50,1.60,1.70):
    for s in (-1,1):
        for t in (.7,1.1,1.5,1.9,2.3,2.6): a=.16;lasca((s*a*math.sin(t),-.07+a*.95*(1-math.cos(t))*.9,z-.05*math.sin(t)),(s*math.sin(t),-math.cos(t)*.8,rg.uniform(-1.6,1.)),rg.uniform(.08,.17),.024,'peito')
for s in (-1,1): ao_longo('peito',(s*.02,-.03,1.86),(s*.21,-.02,1.80),15,.055,.06,.13,.026,-.2,.1)
ao_longo('peito',(0,-.03,1.84),(0,-.06,1.58),16,.06,.06,.14,.024,0,.0)
ao_longo('pescoco',P['pescoco'],P['cabeca'],14,.04,.05,.10,.020,-.2,.3)
for k in range(20): a=rg.uniform(-1.5,1.5);h=math.cos(a*.9);lasca((.055*math.sin(a),.07-.10*rg.random(),2.16+.14*h*rg.random()),(math.sin(a)*.55+rg.uniform(-.12,.12),-.95+rg.uniform(-.25,.35),.25+.55*h),(.12+.24*h)*rg.uniform(.45,1.25),.030,'cabeca')   # crina de gelo jogada para tras
for s in (-1,1):   # placas que formam o cranio comprido, abertas no meio
    for k in range(9): h=rg.random();lasca((s*(.060+.020*math.sin(3*h)),.12-.10*rg.random(),2.02+.20*h),(s*rg.uniform(-.05,.22),rg.uniform(-.15,.25),rg.choice((1,1,-.8))),rg.uniform(.14,.27),.032,'cabeca')
    lasca((s*.050,.13,2.08),(s*-.02,.10,1),.30,.030,'cabeca')
    for k in range(7): lasca((s*(.040+.016*(k%3)),.185-.012*(k%3)-.016*max(0,k-4),1.985+.046*k),(s*rg.uniform(.0,.22),rg.uniform(-.05,.16),1),rg.uniform(.10,.17),.026,'cabeca')   # mascara de gelo partida ao meio
for s in (-1,1):
    for k in range(6): lasca((s*(.030+.003*k),.19-.006*k,2.00+.035*k),(s*.32,1,-.25+.12*k),rg.uniform(.035,.07),.012,'cabeca')                 # beirada do corte
    for k in range(5): lasca((s*.07,.06+.02*k,2.08+.03*k),(s*1,rg.uniform(-.5,.2),rg.uniform(-.3,.4)),rg.uniform(.05,.10),.018,'cabeca')
    lasca((s*.03,.19,2.00),(s*.10,.5,-1),.13,.016,'cabeca')
LV=np.array([v[:] for v in LV]);LN=np.array([v[:] for v in LN]);print('lascas',len(LI),'tri')
b=len(V);V=np.vstack([V,LV]);N=np.vstack([N,LN]);I=np.vstack([I,np.array(LI)+b]);o4=np.zeros((len(LV),4),int);o4[:,0]=LO;w4=np.zeros((len(LV),4));w4[:,0]=1;ix=np.vstack([ix,o4]);ww=np.vstack([ww,w4]);K=np.concatenate([K,LK])
th=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1).astype('<f4');h=json.dumps(dict(nv=len(V),ni=int(I.size),ossos=[[n,-1 if PAI[n]==-1 else NO.index(PAI[n]),[round(J[n][0],4),round(J[n][2],4),round(-J[n][1],4)]] for n in NO])).encode();h+=b' '*(-len(h)%4)
open(S,'wb').write(struct.pack('<I',len(h))+h+th(V).tobytes()+th(N).tobytes()+ww.astype('<f4').tobytes()+ix.astype('<u2').tobytes()+K.astype('<f4').tobytes()+I.astype('<u4').tobytes());print('verts',len(V),'tri',len(I),os.path.getsize(S)//1024,'KB',V.min(0).round(2),V.max(0).round(2))
if len(sys.argv)>2:
    sc=bpy.context.scene;m2=bpy.data.meshes.new('p');m2.from_pydata(V.tolist(),[],I.tolist());q2=bpy.data.objects.new('p',m2);sc.collection.objects.link(q2);q.hide_render=True;o.hide_render=True
    for p in m2.polygons: p.use_smooth=p.vertices[0]<b
    for n,c,r,t in (('a',(.02,.10,.065,1),.25,0),('b',(.55,.78,.76,1),.10,.55)): m=bpy.data.materials.new(n);m.use_nodes=True;e=m.node_tree.nodes['Principled BSDF'];e.inputs['Base Color'].default_value=c;e.inputs['Roughness'].default_value=r;e.inputs['Transmission Weight'].default_value=t;m2.materials.append(m)
    for p in m2.polygons: p.material_index=int(p.vertices[0]>=b)
    sc.render.engine='CYCLES';sc.cycles.samples=20;sc.cycles.use_denoising=True;w_=bpy.data.worlds.new('w');sc.world=w_;w_.use_nodes=True;w_.node_tree.nodes['Background'].inputs[0].default_value=(.05,.07,.07,1)
    for p,e in (((2,3,3),260),((-3,1,2),120),((0,-3,3),300)): l=bpy.data.lights.new('l','AREA');l.size=.8;l.energy=e;lo=bpy.data.objects.new('l',l);sc.collection.objects.link(lo);lo.location=p;lo.rotation_euler=(Vector((0,0,1.2))-Vector(p)).to_track_quat('-Z','Y').to_euler()
    c=bpy.data.cameras.new('c');co_=bpy.data.objects.new('c',c);sc.collection.objects.link(co_);sc.camera=co_;c.angle=.72;sc.render.resolution_x=380;sc.render.resolution_y=560;from PIL import Image;L_=[]
    for i,(p,a) in enumerate((((0,4.,1.5),1.25),((2.9,2.6,1.4),1.25),((-1.6,-3.4,1.6),1.25),((.35,1.3,2.1),2.0))): co_.location=p;co_.rotation_euler=(Vector((0,0,a))-Vector(p)).to_track_quat('-Z','Y').to_euler();sc.render.filepath=sys.argv[2]+f'{i}.png';bpy.ops.render.render(write_still=True);L_.append(np.asarray(Image.open(sys.argv[2]+f'{i}.png').convert('RGB')))
    Image.fromarray(np.hstack(L_)).save(sys.argv[2]+'.jpg')
