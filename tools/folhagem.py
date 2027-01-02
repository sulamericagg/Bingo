"""Atlas de folhagem da entrada (verde.webp, 4x4): cada planta e modelada folha por folha e fotografada de frente. uso: folhagem.py PASTA_TEMP"""
import bpy,sys,os,math,random,numpy as np
from mathutils import Vector
from PIL import Image
W=sys.argv[1];J=os.path.dirname(os.path.abspath(__file__))+'/../jogo/assets/tex/';pi=math.pi;r=random.Random(12)
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=40;sc.cycles.use_denoising=True;sc.render.film_transparent=True;sc.render.resolution_x=sc.render.resolution_y=512;sc.view_settings.view_transform='Standard';sc.render.image_settings.color_mode='RGBA'
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.85,.92,1,1);w.node_tree.nodes['Background'].inputs[1].default_value=.85
l=bpy.data.lights.new('s','SUN');l.energy=2.6;l.angle=.25;lo=bpy.data.objects.new('s',l);sc.collection.objects.link(lo);lo.rotation_euler=(math.radians(42),math.radians(18),0)
c=bpy.data.cameras.new('c');c.type='ORTHO';c.ortho_scale=1;co=bpy.data.objects.new('c',c);sc.collection.objects.link(co);sc.camera=co;co.location=(0,-5,.5);co.rotation_euler=(pi/2,0,0)
m=bpy.data.materials.new('f');m.use_nodes=True;t=m.node_tree;b=t.nodes['Principled BSDF'];a=t.nodes.new('ShaderNodeVertexColor');a.layer_name='c';t.links.new(a.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.55;tr=t.nodes.new('ShaderNodeBsdfTranslucent');t.links.new(a.outputs[0],tr.inputs[0]);mx=t.nodes.new('ShaderNodeMixShader');mx.inputs[0].default_value=.35;t.links.new(b.outputs[0],mx.inputs[1]);t.links.new(tr.outputs[0],mx.inputs[2]);t.links.new(mx.outputs[0],t.nodes['Material Output'].inputs[0])
V=[];F=[];C=[]
def cor(c,k=.18,h=.06): q=r.uniform(1-k,1+k);return tuple(max(0,x*q*(1+r.uniform(-h,h))) for x in c)
def tira(p,d,L,wd,c0,c1,queda=.6,n=7,ponta=True,giro=None):
    """folha comprida que nasce em p e cai com o peso"""
    p=Vector(p);d=Vector(d).normalized();s=d.cross(Vector((r.uniform(-.4,.4),-1,r.uniform(-.2,.2)))).normalized();o=len(V)
    for i in range(n+1):
        k=i/n;wi=wd*(min(1,k*5+.45))*((1-k**2.2) if ponta else 1)+.0004
        V.extend((p-s*wi/2,p+s*wi/2+Vector((0,-wi*.2,0))));q=tuple(c0[j]*(1-k)+c1[j]*k for j in range(3));C.extend((q,q));p=p+d*L/n;d=(d+Vector((0,0,-queda*(.3+k)/n*1.6))).normalized()
    for i in range(n): a=o+2*i;F.append((a,a+1,a+3,a+2))
    return p
def folha(p,d,n,L,wd,c):
    """folha larga com dobra no meio"""
    p=Vector(p);d=Vector(d).normalized();s=d.cross(Vector(n)).normalized();u=s.cross(d);o=len(V);V.extend((p,p+d*L*.30+s*wd*.42+u*L*.05,p+d*L*.68+s*wd*.36+u*L*.02,p+d*L,p+d*L*.68-s*wd*.36+u*L*.02,p+d*L*.30-s*wd*.42+u*L*.05,p+d*L*.35-u*L*.03,p+d*L*.70-u*L*.03));cc=[c]*6+[tuple(x*.75 for x in c)]*2;C.extend(cc);F.extend([(o,o+1,o+6),(o,o+6,o+5),(o+1,o+2,o+7,o+6),(o+6,o+7,o+4,o+5),(o+2,o+3,o+7),(o+7,o+3,o+4)])
def haste(a,b,e,c,f=0,n=5):
    a,b=Vector(a),Vector(b);s=(b-a).cross(Vector((0,1,0))).normalized();o=len(V);pts=[]
    for i in range(n+1): k=i/n;p=a.lerp(b,k)+Vector((0,0,-4*f*k*(1-k)));q=e*(1-.6*k);V.extend((p-s*q,p+s*q));C.extend((c,c));pts.append(p)
    for i in range(n): x=o+2*i;F.append((x,x+1,x+3,x+2))
    return pts
g=lambda *c:c
VE,VC,PA,PT=g(.10,.17,.030),g(.26,.34,.070),g(.50,.42,.17),g(.62,.50,.24)
def grama(n,h0,h1,esp,qued,wd,sec=.25,sem=0):
    for k in range(n):
        x=r.gauss(0,esp);a=x/.5*.55+r.gauss(0,.22);h=r.uniform(h0,h1);s=r.random()<sec;tira((x*.55,r.uniform(-.1,.1),0),(a,r.uniform(-.3,.3),1),h,wd*r.uniform(.6,1.3),cor(g(.20,.19,.08) if s else VE),cor(PA if s else VC),qued*r.uniform(.5,1.6))
    for k in range(sem):
        x=r.gauss(0,esp);a=x/.5*.5+r.gauss(0,.12);p=tira((x*.5,0,0),(a,-.1,1),r.uniform(h1*.85,h1*1.12),.005,cor(VC),cor(PA),.25,8,False)
        for j in range(26): q=p-Vector((a*.10,0,1)).normalized()*(.13*j/26);folha(q,(r.uniform(-.8,.8),-.3,r.uniform(.5,1.3)),(0,-1,0),.024,.008,cor(PT))
def ramagem(pts,L,n,c,esp=.03):   # folhas ao longo de um galho
    for k in range(n): q=pts[0].lerp(pts[-1],r.random()) if len(pts)<3 else pts[r.randrange(len(pts))]+Vector((r.gauss(0,esp),r.uniform(-.06,.06),r.gauss(0,esp)));folha(q,(r.gauss(0,1),r.gauss(0,.5),r.gauss(.1,.8)),(r.gauss(0,.5),-1,r.gauss(.5,.5)),L*r.uniform(.6,1.25),L*.62,cor(c,.35,.12))
def t0(): grama(230,.45,.92,.13,.7,.011,.3,11)
def t1(): grama(330,.28,.66,.17,1.,.011,.22)
def t2():
    for k in range(13):
        x=r.gauss(0,.12);b_=(x*2.+r.gauss(0,.07),0,r.uniform(.45,.9));p=haste((x*.5,0,0),b_,.005,cor(VE));ramagem(p,.085,26,g(.15,.25,.055),.035)
        for j in range(5): q=Vector(b_)+Vector((r.gauss(0,.05),-.1,r.gauss(0,.03)));[folha(q,(math.cos(a),-.3,math.sin(a)),(0,-1,0),.017,.012,cor(g(.85,.66,.10))) for a in [i*1.05 for i in range(6)]]
    grama(70,.15,.4,.16,1.,.010)
def t3(): grama(300,.10,.36,.22,1.1,.010,.2)
def t4():   # hera que pende de cima
    for k in range(15):
        x=r.uniform(-.38,.38);h=r.uniform(.25,.98)*(1-abs(x)*.6);p=haste((x,0,1),(x+r.gauss(0,.07),0,1-h),.004,g(.16,.12,.06),0,9);ramagem(p,.075,int(75*h),g(.13,.23,.05),.03)
    for k in range(160): folha((r.uniform(-.42,.42),r.uniform(-.1,0),1-r.random()**2*.28),(r.gauss(0,1),-.3,r.gauss(-.5,.7)),(0,-1,.5),.075,.05,cor(g(.15,.26,.055),.35))
def t5():
    G=[(r.uniform(-.26,.26),r.uniform(-.28,.26),r.uniform(.09,.19)) for _ in range(9)]
    for k in range(620): a=r.uniform(0,2*pi);gx,gz,gr=r.choice(G);q=r.random()**.55*gr;folha((gx+q*math.cos(a),r.uniform(-.2,.1),.5+gz+q*math.sin(a)),(r.gauss(0,1),-.2,r.gauss(-.3,.8)),(r.gauss(0,.4),-1,.5),.075*r.uniform(.6,1.2),.05,cor(g(.13,.23,.05),.38))
def moita(n,L,c,x0,z0,rx,rz,bol=8):
    B=[(x0+r.uniform(-rx,rx)*.62,z0+r.uniform(-rz,rz)*.62,r.uniform(.30,.48)) for _ in range(bol)]
    for k in range(n):
        x,z,q=r.choice(B);a=r.uniform(0,2*pi);e=r.uniform(-.2,1.);R_=q*min(rx,rz);p=Vector((math.cos(a)*math.cos(e*1.3),-math.sin(abs(e)*1.3)*.8-.1,math.sin(a)*math.cos(e*1.3)))*R_*r.uniform(.75,1.05);l_=.55+.55*max(0,p.normalized().z*.8+.3);folha((x+p.x,p.y,z+p.z),(r.gauss(0,1),r.gauss(0,.4),r.gauss(0,1)),p.normalized()+Vector((0,-.3,.3)),L*r.uniform(.6,1.3),L*.6,cor(tuple(v*l_ for v in c),.3,.10))
def t6():
    for k in range(9): haste((r.gauss(0,.05),0,0),(r.uniform(-.3,.3),0,r.uniform(.4,.7)),.007,g(.12,.085,.05))
    moita(1500,.055,g(.17,.27,.055),0,.47,.44,.42,11)
def t7():   # folhas secas no chao, vistas de cima
    for k in range(85): a=r.uniform(0,2*pi);q=r.random()**.7*.45;folha((q*math.cos(a),r.uniform(-.03,0),.5+q*math.sin(a)),(r.gauss(0,1),0,r.gauss(0,1)),(0,-1,0),.085*r.uniform(.6,1.3),.05,cor(r.choice((g(.36,.17,.05),g(.25,.13,.05),g(.48,.31,.08),g(.20,.20,.06))),.3))
def arauc(s):   # tufo redondo de grimpas na ponta do galho
    for k in range(64):
        a=r.uniform(0,2*pi);e=r.uniform(.0,1.);d=Vector((math.cos(a)*(.5+.5*e),-r.random()*.5,math.sin(a)*(.42+.5*e)+.12)).normalized();L=r.uniform(.26,.44);p0=Vector((0,0,.46));p1=p0+Vector((d.x*L*1.05,d.y*L,d.z*L*.88));haste(p0,p1,.006,g(.05,.05,.02))
        for j in range(44): q=p0.lerp(p1,.18+.86*j/44);l_=.5+.75*max(0,d.z*.6+.4);folha(q,d+Vector((r.gauss(0,.6),r.gauss(0,.4),r.gauss(0,.6))),(0,-1,.3),.055,.011,cor(g(.060*l_,.115*l_,.035*l_),.3))
def t8(): arauc(1)
def t9(): arauc(2)
def t10(): moita(5200,.042,g(.15,.23,.045),0,.5,.46,.45,24)
def t11(): moita(5200,.040,g(.11,.19,.045),0,.5,.46,.45,22)
def t12():
    for k in range(10):
        a=r.uniform(-.2,pi+.2);p=haste((0,0,.08),(math.cos(a)*r.uniform(.2,.42),0,.45+math.sin(a)*r.uniform(.1,.42)),.006,g(.10,.07,.045),.02,6);ramagem(p,.075,60,g(.16,.26,.05),.07)
def t13():
    for k in range(13):
        a=(k-6)/6*1.2+r.gauss(0,.1);p=haste((0,0,0),(math.sin(a)*.44,0,.18+math.cos(a)*.62),.004,g(.12,.16,.04),-.10,16)
        for i,q in enumerate(p[2:]):
            for s in (-1,1): folha(q,(s*math.cos(a*.6)+a*.3,-.2,.35-s*math.sin(a*.6)),(0,-1,0),.13*(1-i/17),.022,cor(g(.15,.26,.05)))
def t14(): grama(210,.30,.80,.16,.9,.010,.85,8)
def t15():
    for k in range(26): x=r.gauss(0,.13);b_=(x*2+r.gauss(0,.08),0,r.uniform(.5,.96));p=haste((x*.5,0,0),b_,.004,cor(g(.30,.20,.10)));ramagem(p,.05,16,r.choice((g(.33,.24,.10),g(.22,.24,.07))),.03)
A=np.zeros((1024,1024,4),np.uint8)
for i in range(16):
    V.clear();F.clear();C.clear();globals()['t%d'%i]();me=bpy.data.meshes.new('f');me.from_pydata(V,[],F);me.materials.append(m);at=me.color_attributes.new('c','FLOAT_COLOR','POINT');at.data.foreach_set('color',[x for q in C for x in (*q,1)]);o=bpy.data.objects.new('f',me);sc.collection.objects.link(o);sc.render.filepath=W+'/f%d.png'%i;bpy.ops.render.render(write_still=True);bpy.data.objects.remove(o)
    a_=np.array(Image.open(W+'/f%d.png'%i)).astype(np.float32);al=a_[...,3:]/255;rgb=a_[...,:3].copy()
    import cv2
    M=(al[...,0]>.5).astype(np.float32);su=rgb*M[...,None];wt=M.copy();fo=rgb.copy();ok=M>0
    for s in (2,5,12,40):   # espalha a cor para fora do recorte: sem borda preta
        q=cv2.GaussianBlur(su,(0,0),s);z=cv2.GaussianBlur(wt,(0,0),s);k=(~ok)&(z>1e-3);fo[k]=(q/np.maximum(z,1e-6)[...,None])[k];ok|=k
    fo[~ok]=rgb[M>0].mean(0);p=np.dstack([fo,np.clip(al*255*1.15,0,255)]);p=cv2.resize(p,(256,256),interpolation=cv2.INTER_AREA);p[:3,:,3]*=i==4;p[-1:,:,3]=0 if i in (4,5,7,8,9,10,11) else p[-2:-1,:,3];p[:,:2,3]=p[:,-2:,3]=0;A[i//4*256:i//4*256+256,i%4*256:i%4*256+256]=np.clip(p,0,255)
Image.fromarray(A,'RGBA').save(J+'verde.webp',quality=86,alpha_quality=90,method=6,exact=True);fu=Image.new('RGB',(1024,1024),(120,140,170));fu.paste(Image.fromarray(A),(0,0),Image.fromarray(A));fu.save(W+'/verde.jpg')
