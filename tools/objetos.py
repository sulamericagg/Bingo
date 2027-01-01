import sys,os,bpy,math
from mathutils import Matrix,Vector
D,O=sys.argv[1:3]
def faz(nome,saida,alt,tris,tex,eixo='z'):
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=f'{D}/{nome}.glb');ms=[o for o in bpy.data.objects if o.type=='MESH'];bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active=ms[0];bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    if len(ms)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    for x in list(bpy.data.objects):
        if x!=o: bpy.data.objects.remove(x)
    n=sum(len(p.vertices)-2 for p in o.data.polygons)
    if n>tris: m=o.modifiers.new('d','DECIMATE');m.ratio=tris/n;bpy.ops.object.modifier_apply(modifier='d')
    v=[x.co for x in o.data.vertices];lo=[min(c[i] for c in v) for i in range(3)];hi=[max(c[i] for c in v) for i in range(3)];s=alt/(hi[2]-lo[2]);o.data.transform(Matrix.Scale(s,4)@Matrix.Translation((-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,-lo[2])))
    for i in bpy.data.images:
        if i.size[0]>tex: i.scale(tex,int(i.size[1]*tex/i.size[0]))
    bpy.ops.export_scene.gltf(filepath=f'{O}/{saida}.glb',export_format='GLB',export_image_format='JPEG',export_jpeg_quality=85,export_animations=False);print(saida,n,[round((hi[i]-lo[i])*s,2) for i in range(3)],os.path.getsize(f'{O}/{saida}.glb')//1024,'KB')
faz('mic','microfone',.34,3500,512);faz('phone','telefone',.17,6000,512);faz('car','carro',1.48,99999,1024)
