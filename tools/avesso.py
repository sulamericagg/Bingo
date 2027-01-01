# lista pecas fechadas viradas do avesso (volume negativo)
import sys,bpy,bmesh;from collections import defaultdict
bpy.ops.wm.open_mainfile(filepath=sys.argv[1])
for o in bpy.data.objects:
    if o.type!='MESH': continue
    b=bmesh.new();b.from_mesh(o.data);bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-5);b.faces.ensure_lookup_table();vis=set();R=defaultdict(list);tot=0
    for f in b.faces:
        if f.index in vis: continue
        pi=[f];vis.add(f.index);c=[]
        while pi:
            g=pi.pop();c.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in vis: vis.add(h.index);pi.append(h)
        if len(c)<5 or any(len(e.link_faces)!=2 for g in c for e in g.edges): continue
        tot+=1;ce=sum((g.calc_center_median() for g in c),c[0].verts[0].co*0)/len(c);v=sum((g.calc_center_median()-ce).dot(g.normal)*g.calc_area()/3 for g in c)
        if v<-1e-9: R[o.data.materials[c[0].material_index].name].append(tuple(round(x,2) for x in ce))
    print('FECHADAS',o.name,tot,'avesso',{k:(len(v),v[:6]) for k,v in R.items()})
