import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from nucleo import *;import rend
ALV={'head/head-age-incr':.3,'head/head-fat-decr':.6,'head/head-scale-vert-incr':.5,'nose/nose-scale-vert-incr':.5,'nose/nose-hump-incr':.5,'nose/nose-point-down':.5,'ears/*-ear-scale-incr':.3,'ears/*-ear-wing-incr':.8,'expression/units/caucasian/mouth-open':.22,'eyes/*-eye-bag-incr':.3}
V,T,F=corpo(ALV);np.save(S+'w/V0.npy',V)
if len(sys.argv)<2: sys.exit()   # com um argumento, desenha a base para detectar os pontos de novo
print({k:V[sorted({i for f in F if f[0]==k for i in f[1]})].mean(0).round(3) for k in('helper-l-eye','helper-r-eye','helper-upper-teeth')})
B=[f for f in F if f[0]=='body' and min(V[f[1]][:,1])>5.3]
E=[f for f in F if f[0] in('helper-l-eye','helper-r-eye')]
H=V*.1;cy=(H[sorted({i for f in B for i in f[1]})][:,1]);print(cy.min(),cy.max());c=(0,(.70),0)
rend.limpa();rend.luz()
import bpy
m=rend.mat('p',img=A+'skins/old_caucasian_male/old_lightskinned_male_diffuse.png');
Hh=H-[0,.56,0]
rend.malha('r',Hh,[f[1] for f in B],T,[f[2] for f in B],m);rend.malha('o',Hh,[f[1] for f in E],mat=rend.mat('o',(.75,.72,.7),rug=.2))
# pupilas
for k in('helper-l-eye','helper-r-eye'):
    i=sorted({i for f in E if f[0]==k for i in f[1]});p=Hh[i];c=p.mean(0);r=(p[:,2].max()-c[2]);bpy.ops.mesh.primitive_uv_sphere_add(radius=.0055,location=(c[0],-(c[2]+r-.002),c[1]));o=bpy.context.object;o.scale=(1,.4,1);o.data.materials.append(rend.mat('i',(.05,.02,.01),rug=.2))
for n,a in(('f',0),('p',90)): rend.cam(a,(0,.14,0),.36,900,1000);rend.tira(S+f'w/neutro_{n}.png',16)
