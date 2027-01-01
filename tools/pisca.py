"""Acha superficies que piscam (duas faces quase no mesmo plano, viradas para o mesmo lado). pisca.py SALA"""
import bpy,sys,os,collections
from mathutils import Vector;from mathutils.bvhtree import BVHTree
S=sys.argv[-1];bpy.ops.wm.open_mainfile(filepath=f"{os.environ['TRAB']}/{S}.blend")
V=[];P=[];M=[];C=[]
for o in bpy.data.objects:
    if o.type!='MESH' or o.hide_render: continue
    b=len(V);V+=[o.matrix_world@v.co for v in o.data.vertices]
    for p in o.data.polygons: P.append([b+i for i in p.vertices]);M.append((o.data.materials[p.material_index].name if o.data.materials else '?')+':'+o.name)
B=BVHTree.FromPolygons(V,P);ac=collections.defaultdict(list)
for i,p in enumerate(P):
    q=[V[k] for k in p];n=(q[1]-q[0]).cross(q[2]-q[0])
    if n.length<4e-4: continue
    n.normalize();m=sum(q,Vector())/len(q)
    for t in [m]+[(m*2+k)/3 for k in q]:
        h=B.ray_cast(t+n*.0016,-n,.0032);k=0;hit=set()
        while h[0] is not None and k<4:
            if h[2]!=i and h[1].dot(n)>.995: hit.add(h[2])
            h=B.ray_cast(h[0]-n*1e-5,-n,.0032-(h[0]-(t+n*.0016)).length);k+=1
        for j in hit:
            if M[i]!=M[j] and i<j or M[i]==M[j] and i<j: ac[(M[i],M[j])].append((round(t[0],1),round(t[1],1),round(t[2],2)))
for k,l in sorted(ac.items(),key=lambda a:-len(a[1])): print(S,k,len(l),sorted(set(l))[:4])
