"""Copia um GLB tirando imagens e texturas embutidas no material: no jogo quem carrega a textura e o motor, no tamanho da qualidade escolhida.
  python tools/leva_glb.py origem.glb destino.glb"""
import sys,json,struct
b=open(sys.argv[1],'rb').read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n])
for k in ('images','textures','samplers','extensionsUsed','extensionsRequired'): j.pop(k,None)
j['materials']=[{'name':m['name']} for m in j.get('materials',[])]
t=json.dumps(j,separators=(',',':')).encode();t+=b' '*(-len(t)%4);r=b[20+n:]
open(sys.argv[2],'wb').write(struct.pack('<III',0x46546C67,2,20+len(t)+len(r))+struct.pack('<II',len(t),0x4E4F534A)+t+r)
