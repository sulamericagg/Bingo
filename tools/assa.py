"""Prepara o .blend (UV de luz) e assa os mapas de luz.
  assa.py uv <sala>                 -> W/<sala>.blend
  assa.py luz <sala> <ceu|lamp> tam amostras
  assa.py glb <sala>"""
import sys,os,math,time;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy,numpy as np,bmesh
W=os.environ['TRAB'];cmd,sala=sys.argv[1:3];BL=f'{W}/{sala}.blend';t0=time.time()
GR={'A':['A','alavanca','catraca1','catraca2','fone','garfo','disco','pino'],'B':['B','volante1','volante2','botao','sino','porta3'],'C':['C','porta4','grade1','grade2','batedor','braco','esteira','rolo1','rolo2','manivela','botao2','botao3','fusivel','guilhotina','alav2','canos'],'D':['D','valv1','valv2','valv3','agu1','agu2','agu3'],'E':['E','tambor','rodat','chav1','chav2','chav3','chav4','cabo','botaop'],'F':['F','portaF','portaG','aguF','vgas','acend','disco1','disco2','disco3','formaF','prato','haste','engre1','engre2','sineta','pedal','alavP','botsin','apito'],**({'G':__import__('caramelo').PECAS} if sala=='G' else {}),**({'M':__import__('menta').PECAS} if sala=='M' else {}),'H':['H','quadro','painels','num1','num2','num3','gaveta','cadeira','corrente','globo','globot','chaveg','arm1','arm2','arm3','bot1','bot2','botc','fone','garfo','disco'],'I':['I','botl','cofre','helice','cano','volante','maleta','maletat','tampa0','tampa1','tampa2'],'J':['J']}[sala]
if cmd=='uv':
    import cena
    O,L=cena.prepara(sala);vl=bpy.context.view_layer
    for g in ([sala] if sala not in 'AB' else ['A','B']):  # separa o que emite luz
        o=O[g];bpy.ops.object.select_all(action='DESELECT');o.select_set(True);vl.objects.active=o
        ix=[i for i,m in enumerate(o.data.materials) if m.name in('lampada','vidro')];sel=np.isin(np.array([p.material_index for p in o.data.polygons]),ix)
        bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='DESELECT');bpy.ops.object.mode_set(mode='OBJECT');o.data.polygons.foreach_set('select',sel)
        bpy.ops.object.mode_set(mode='EDIT');bpy.context.tool_settings.mesh_select_mode=(False,False,True);bpy.ops.mesh.separate(type='SELECTED');bpy.ops.object.mode_set(mode='OBJECT')
        n=[x for x in bpy.data.objects if x.name.startswith(g+'.')][0];n.name=g+'_emis'
    bpy.ops.object.select_all(action='DESELECT')
    for n in GR:
        o=O[n];o.data.uv_layers.new(name='luz');o.data.uv_layers.active=o.data.uv_layers['luz'];o.select_set(True)
    vl.objects.active=O[GR[0]];bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60),island_margin=0,area_weight=0,correct_aspect=True,scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT');bpy.ops.uv.average_islands_scale();print('smart',round(time.time()-t0,1))
    bpy.ops.object.mode_set(mode='OBJECT');import ilhas;ilhas.arruma([O[n] for n in GR],1024 if sala in 'DEJ' else 2048);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True,rotate_method='CARDINAL',margin_method='FRACTION',margin=.0016 if sala in 'DEJ' else .0009,shape_method='AABB');bpy.ops.object.mode_set(mode='OBJECT')
    for n in GR: print(n,'tri',sum(len(p.vertices)-2 for p in O[n].data.polygons))
    import json;json.dump(L,open(f'{W}/luzes{sala if sala not in "AB" else ""}.json','w'));bpy.ops.wm.save_as_mainfile(filepath=BL)
elif cmd=='luz':
    import json,cena
    cam,tam,am=sys.argv[3],int(sys.argv[4]),int(sys.argv[5]);bpy.ops.wm.open_mainfile(filepath=BL);sc=bpy.context.scene;L=json.load(open(f'{W}/luzes{sala if sala not in "AB" else ""}.json'));cena.luzes(L,sala,int(cam=='lamp'),int(cam=='ceu'))
    im=bpy.data.images.new('luz',tam,tam,float_buffer=True,alpha=True);im.colorspace_settings.name='Non-Color'
    bpy.ops.object.select_all(action='DESELECT');ms=set()
    for n in GR: o=bpy.data.objects[n];o.select_set(True);o.data.uv_layers.active=o.data.uv_layers['luz'];ms|=set(o.data.materials)
    bpy.context.view_layer.objects.active=bpy.data.objects[GR[0]]
    for m in ms:
        t=m.node_tree;u=t.nodes.new('ShaderNodeUVMap');u.uv_map='UVMap'
        for n in t.nodes:
            if n.type=='TEX_IMAGE': t.links.new(u.outputs[0],n.inputs[0])
        k=t.nodes.new('ShaderNodeTexImage');k.image=im;t.nodes.active=k
        # normal map fora do assado: o relevo entra ao vivo no jogo
        b=t.nodes['Principled BSDF']
        for l in list(b.inputs['Normal'].links): t.links.remove(l)
        b.inputs['Metallic'].default_value=0
    sc.cycles.samples=am;sc.render.bake.margin=0;sc.render.bake.use_pass_color=False
    bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=0)
    a=np.empty(tam*tam*4,np.float32);im.pixels.foreach_get(a);a=a.reshape(tam,tam,4)[::-1];np.save(f'{W}/{sala}_{cam}_{tam}.npy',a.astype(np.float16));print(sala,cam,'cob',(a[...,3]>0).mean().round(3),'media',a[...,:3].mean().round(4),'p99',np.percentile(a[...,:3],99.5).round(3))
elif cmd=='glb':
    bpy.ops.wm.open_mainfile(filepath=BL);bpy.ops.object.select_all(action='DESELECT')
    for o in bpy.data.objects: 
        if o.name in GR+[sala+'_emis']:
            o.select_set(True)
            for m in list(o.data.materials):
                for n in list(m.node_tree.nodes):
                    if n.type=='TEX_IMAGE': m.node_tree.nodes.remove(n)
    bpy.ops.export_scene.gltf(filepath=f'{W}/{sala}.glb',use_selection=True,export_format='GLB',export_yup=True,export_tangents=False,export_materials='EXPORT',export_image_format='NONE',export_animations=False,export_apply=True);print(os.path.getsize(f'{W}/{sala}.glb')/1e6,'MB')
print(cmd,sala,round(time.time()-t0,1),'s')
