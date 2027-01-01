"""Recorta os vaos das salas D e E nas paredes do corredor, direto no A.blend ja assado (os UVs sao interpolados, o mapa de luz continua valendo)."""
import bpy,bmesh,os,shutil
W=os.environ['TRAB'];bl=W+'/A.blend'
if not os.path.exists(W+'/A_semvao.blend'): shutil.copy(bl,W+'/A_semvao.blend')
bpy.ops.wm.open_mainfile(filepath=W+'/A_semvao.blend');me=bpy.data.objects['A'].data;bm=bmesh.new();bm.from_mesh(me);n0=len(bm.faces)
for y,x0,x1,h in ((9.5,22.45,23.6,2.3),(6.5,19.4,20.6,2.3)):
    alvo=lambda:[f for f in bm.faces if all(abs(v.co.y-y)<.004 for v in f.verts) and abs(f.normal.y)>.99 and max(v.co.x for v in f.verts)>18.25]
    for co,no in (((x0,0,0),(1,0,0)),((x1,0,0),(1,0,0)),((0,0,h),(0,0,1))):
        f=alvo();g=list({e for q in f for e in q.edges}|{v for q in f for v in q.verts}|set(f));bmesh.ops.bisect_plane(bm,geom=g,dist=1e-5,plane_co=co,plane_no=no)
    k=[f for f in alvo() if x0<f.calc_center_median().x<x1 and f.calc_center_median().z<h];print(y,'faces fora',len(k));bmesh.ops.delete(bm,geom=k,context='FACES')
bm.to_mesh(me);bm.free();bpy.ops.wm.save_as_mainfile(filepath=bl);print(n0,len(me.polygons))
