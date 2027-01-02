"""Pecas da luta final na sala das capsulas. uso: luta.py saida.glb
Cada objeto sai com a origem onde ele gira ou encaixa; o material so leva o nome da textura, quem veste e o jogo."""
import sys,os,math,random;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy
from geo import *
import kit as K
from vapor import volante
bpy.ops.wm.read_factory_settings(use_empty=True);M={};O=[]
def sai(nome,Q,ang=38):
    for m in set(Q.m):
        if m not in M: M[m]=bpy.data.materials.new(m)
    o=malha(nome,Q,M,ang);O.append(o);return o
# quadro de ventilacao: caixa de ferro na parede. y- e a frente; origem no centro do fundo
Q=Peca()
caixa(Q,'ferro',-.20,-.01,-.34,.20,.20,.34,.01);caixa(Q,'petroleo',-.26,-.17,-.36,.26,0,.36,.022,2);caixa(Q,'ferro',-.29,-.03,-.39,.29,.012,.39,.01)
for s in (-1,1):
    for z in (-.30,.30): cil(Q,'latao',.016,0,.014,8,T(s*.225,-.17,z)@R('X',90),b=.004)
torno(Q,'latao',[(.118,0),(.150,0),(.150,.020),(.132,.030),(.118,.022)],36,T(0,-.17,.155)@R('X',90))
cil(Q,'marfim',.120,0,.006,36,T(0,-.17,.155)@R('X',90))
caixa(Q,'ferro',-.045,-.185,-.28,.045,-.165,-.005,.006);caixa(Q,'borracha',-.014,-.188,-.25,.014,-.183,-.035,.002)
for s in (-1,1): cil(Q,'latao',.040,-.018,.018,16,T(s*.062,-.19,-.14)@R('Y',90),b=.005)
tubo(Q,'ferro',[(-.14,-.085,.35),(-.14,-.085,.62),(-.14,.01,.72)],.026,10,.07,4);tubo(Q,'ferro',[(.14,-.085,.35),(.14,-.085,1.3)],.026,10);torno(Q,'ferro',[(.0,0),(.055,0),(.055,.014),(.030,.022),(.026,.022)],14,T(.14,-.085,1.29))
for s in (-.14,.14): cil(Q,'latao',.036,.345,.385,12,T(s,-.085,0),b=.006)
sai('quadrov',Q)
Q=Peca();cil(Q,'latao',.024,-.055,.055,16,R('Y',90),b=.004)
for s in (-1,1): caixa(Q,'aco',s*.040-.007,-.24,-.014,s*.040+.007,.0,.014,.004)
cil(Q,'vermelho',.019,-.075,.075,16,T(0,-.245,0)@R('Y',90),b=.007);sai('alavv',Q)
# registro do frio: cano grosso que sobe do piso, volante na ponta
Q=Peca();tubo(Q,'cobre27',[(0,0,0),(0,0,.98),(0,.30,1.10)],.055,14,.12,5)
flange(Q,'ferro',(0,0,.04),(0,0,1),.12);flange(Q,'ferro',(0,0,.62),(0,0,1),.095);caixa(Q,'ferro',-.085,-.085,.70,.085,.085,.86,.03,2);cil(Q,'latao',.028,.07,.20,14,T(0,0,.78)@R('X',90));torno(Q,'latao',[(.0,0),(.055,0),(.055,.02),(.03,.035)],16,T(0,-.085,.78)@R('X',90))
torno(Q,'ferro',[(.055,-.012),(.19,-.012),(.19,0),(.16,.012),(.055,.018)],20)
for k in range(6): a=k*math.pi/3;cil(Q,'ferro',.014,0,.028,6,T(.155*math.cos(a),.155*math.sin(a),0),b=.003)
torno(Q,'latao',[(.030,0),(.034,.10),(.060,.20),(.105,.27),(.115,.27),(.115,.255),(.068,.19),(.045,.09),(.045,0)],20,T(0,-.04,.42)@R('X',90));flange(Q,'ferro',(0,-.07,.42),(0,-1,0),.075,.03)
sai('registro',Q)
Q=Peca();volante(Q,.15,.019,'azulverde');sai('rodaf',Q)
# duto do teto: anel grande com helice partida, cai no fim
Q=Peca();n=40
torno(Q,'zinco',[(.86,-.34),(.90,-.34),(.90,.34),(.86,.34),(.86,-.34)],n)
for z in (-.34,0,.34): torno(Q,'ferro',[(.895,z-.035),(.965,z-.035),(.965,z+.035),(.895,z+.035)],n)
for k in range(12): a=k*math.pi/6;[cil(Q,'ferro',.018,z-.055,z+.055,6,T(.94*math.cos(a),.94*math.sin(a),0),b=.003) for z in (-.34,.34)]
for k in range(3): a=k*120+20;caixa(Q,'ferro',.06,-.035,-.02,.88,.035,.02,.008,1,R('Z',a))
cil(Q,'ferro',.13,-.16,.16,20,b=.02)
for k in range(5): caixa(Q,'aco',.10,-.15,-.006,.80 if k!=2 else .42,.15,.006,.004,1,R('Z',k*72)@T(0,0,-.08)@R('X',28))
tubo(Q,'ferro',[(.9,0,.3),(1.15,.1,.62),(1.02,.25,.95)],.024,8,.15,4);tubo(Q,'borracha',[(-.88,.1,.3),(-1.2,.0,.55),(-1.1,-.3,.9),(-1.35,-.4,1.05)],.018,8,.2,5)
sai('dutoc',Q)
# entulho que fecha a escada: lajes, vigas e ferros tortos. largura em y, altura para cima
def laje(Q,sx,sy,sz,MM,seed):
    rg=random.Random(seed);bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=3,radius=1);e=ESC.get('concreto27',ESC.get('concreto',2.6))
    for v in bm.verts:
        p=v.co;m=max(abs(c) for c in p);p/=m;k=1+.10*math.sin(p.x*5+seed)*math.sin(p.y*4.3+seed*2)+rg.uniform(-.035,.035);p.x=max(-.93,min(.93,p.x))*k*sx;p.y=max(-.93,min(.93,p.y))*k*sy;p.z=max(-.9,min(.9,p.z))*(1+rg.uniform(-.06,.06))*sz
    bm.verts.ensure_lookup_table();vs=[tuple(v.co) for v in bm.verts];fs=[tuple(v.index for v in f.verts) for f in bm.faces];bm.free();Q.add(vs,fs,[uvcaixa(vs,f,'concreto') for f in fs],'concreto27',MM)
def ferros(Q,MM,rg,n=5,l=.5):
    for k in range(n):
        y=-.4+.8*k/max(1,n-1);p=[(0,y,0),(.22*l,y+rg.uniform(-.04,.04),rg.uniform(-.05,.1)),(.6*l,y+rg.uniform(-.12,.12),rg.uniform(-.1,.28)),(l,y+rg.uniform(-.2,.2),rg.uniform(-.2,.5))];tubo(Q,'ferrugem',[MM@Vector(q) for q in p],.011,6,.1,3)
rg=random.Random(7);Q=Peca()
for i,(x,y,z,rx,ry,rz,a,b,c) in enumerate([(.1,-.55,.42,12,-38,14,.62,.50,.10),(.05,.50,.36,-9,-44,-18,.58,.46,.11),(.35,.0,1.02,4,-62,6,.60,.66,.10),(-.45,-.15,.16,5,8,40,.42,.34,.13),(-.50,.72,.13,-6,5,-25,.30,.26,.12),(.45,-.85,.95,20,-70,20,.45,.35,.09),(.50,.85,.98,-16,-66,-12,.48,.34,.09)]):
    Mx=T(x,y,z)@R('Z',rz)@R('Y',ry)@R('X',rx);laje(Q,a,b,c,Mx,i+3);ferros(Q,Mx@T(a*.85,0,0),rg,4,.42)
for y0,y1,z0,z1 in ((-1.0,.8,1.55,.55),(1.05,-.3,1.72,.9)):
    a,b=Vector((-.10,y0,z0)),Vector((-.28,y1,z1));d=b-a;Mx=T(*((a+b)/2))@d.to_track_quat('X','Z').to_matrix().to_4x4();l=d.length/2+.25
    caixa(Q,'ferrugem',-l,-.075,-.012,l,.075,.012,.003,1,Mx@T(0,0,.08));caixa(Q,'ferrugem',-l,-.075,-.012,l,.075,.012,.003,1,Mx@T(0,0,-.08));caixa(Q,'ferrugem',-l,-.008,-.08,l,.008,.08,.002,1,Mx)
for k in range(26): s=rg.uniform(.03,.10);laje(Q,s,s*.8,s*.6,T(rg.uniform(-1.0,-.1),rg.uniform(-1.1,1.1),s*.5)@R('Z',rg.uniform(0,360)),k+20)
tubo(Q,'cobre27',[(.3,-1.1,1.9),(-.15,-.6,1.45),(-.35,-.2,.75),(-.8,.1,.07)],.045,12,.3,6)
sai('entulhoe',Q,50)
# pedaços que despencam do teto
for i,(a,b,c) in enumerate(((.55,.42,.10),(.40,.34,.12),(.62,.30,.09))):
    Q=Peca();laje(Q,a,b,c,T(0,0,0),60+i);ferros(Q,T(a*.85,0,0),rg,4,.45);ferros(Q,T(-a*.85,0,0)@R('Z',180),rg,3,.30);sai('laje%d'%i,Q,50)
bpy.ops.object.select_all(action='SELECT');bpy.ops.export_scene.gltf(filepath=sys.argv[1],use_selection=True,export_format='GLB',export_yup=True,export_materials='EXPORT',export_image_format='NONE',export_animations=False)
for o in O: print(o.name,sum(len(p.vertices)-2 for p in o.data.polygons),[m.name for m in o.data.materials])
print(os.path.getsize(sys.argv[1])/1e6,'MB')
