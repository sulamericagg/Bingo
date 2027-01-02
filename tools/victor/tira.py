"""junta as fotos do visor numa tira (e a prancha, quando pedida)"""
from comum import *
import json,subprocess
from PIL import Image
def faz(saida,fotos,arq='victor_corpo.glb',seca=False,cols=None):
    import shutil;w=TRAB+"/www";os.makedirs(w,exist_ok=True);shutil.copy(AQUI+"/visor.html",w+"/index.html");os.path.exists(w+"/vendor") or shutil.copytree(AQUI+"/../../jogo/vendor",w+"/vendor");os.path.lexists(w+"/glb") or os.symlink(SAI+"glb",w+"/glb")
    o=subprocess.run(['node',AQUI+'/ve3.mjs','-',json.dumps(fotos),arq]+(['seca'] if seca else []),capture_output=True,text=True,env={**os.environ,'NODE_PATH':os.environ.get('NODE_PATH','/opt/node22/lib/node_modules')});print((o.stdout+o.stderr)[-900:]);pid=[l for l in o.stdout.splitlines() if l and l.split()[0].isdigit()][-1].split()[0];k=0;I=[]
    for f in fotos:
        if f.get('ref4') is not None:   # prancha 40, pose T
            v=f['ref4'];w,h=f.get('w',600),f.get('h',1206);E4=357.;e=f.get('alt',1.955)*E4/h;cy=715-f['alvo'][1]*E4;cx=(388,1055,1782)[v];im=Image.open(REF+'40-tpose-capsula-tres-vistas.jpg').convert('RGB');I.append(im.crop((int(cx-w*e/2),int(cy-h*e/2),int(cx+w*e/2),int(cy+h*e/2))).resize((w,h),Image.LANCZOS))
        elif f.get('ref') is not None:
            v=f['ref'];w,h=f.get('w',600),f.get('h',1206);e=f.get('alt',1.955)*ESC/h;cy=CHAO-f.get('alvo',[0,.95,0])[1]*ESC;cx=CX[v]+f.get('dx',0)*ESC;I.append(Image.open(REF+'03-corpo-tres-vistas.jpg').convert('RGB').crop((int(cx-w*e/2),int(cy-h*e/2),int(cx+w*e/2),int(cy+h*e/2))).resize((w,h),Image.LANCZOS))
        else: I.append(Image.open(SAI+f'f/{pid}_{k}.png').convert('RGB'));os.remove(SAI+f'f/{pid}_{k}.png');k+=1
    cols=cols or len(I);ln=[I[i:i+cols] for i in range(0,len(I),cols)];W=max(sum(i.width for i in l) for l in ln);T=Image.new('RGB',(W,sum(l[0].height for l in ln)));y=0
    for l in ln:
        x=0
        for i in l: T.paste(i,(x,y));x+=i.width
        y+=l[0].height
    T.save(SAI+saida)
AZ=(0,-90,180)
def tres(h=720,**k): w=int(h*.5);return [f for v in range(3) for f in (dict(ref=v,w=w,h=h,**k),dict(az=AZ[v],w=w,h=h,**k))]
if __name__=='__main__': faz(sys.argv[1],eval(sys.argv[2]),*(sys.argv[3:4]))
