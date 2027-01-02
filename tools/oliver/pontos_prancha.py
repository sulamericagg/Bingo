import mediapipe as mp,numpy as np
from mediapipe.tasks import python as P;from mediapipe.tasks.python import vision as V
from PIL import Image,ImageDraw
import os;S=os.environ.get('TRAB','/tmp/oliver_1930');im=Image.open(S+'/rosto/ref/56-oliver-rosto.jpg').convert('RGB');print(im.size)
L=V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=P.BaseOptions(model_asset_path=S+'/ict/fl.task'),output_face_blendshapes=True,num_faces=1,min_face_detection_confidence=.2))
O={}
ex=Image.open(S+'/rosto/ref/57-oliver-expressoes.jpg').convert('RGB')
J=[('frente',im.crop((30,0,754,724))),('perfil',im.crop((700,0,1424,724))),('tresq',im.crop((1448,0,2172,724)))]+[(n,ex.crop((i%3*512,i//3*512,i%3*512+512,i//3*512+512))) for i,n in enumerate(('neutro','sorriso','medo','surpresa','tristeza','raiva'))]
W=Image.new('RGB',(2172,724))
for k,(n,c) in enumerate(J):
    b=c.resize((1024,1024),3);r=L.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.asarray(b).copy()))
    if not r.face_landmarks: print(n,'nada');continue
    p=np.array([[q.x,q.y,q.z] for q in r.face_landmarks[0]])*c.size[0];O[n]=p
    print(n,len(p),{b_.category_name:round(b_.score,2) for b_ in r.face_blendshapes[0] if b_.score>.25})
    if k<3:
        d=ImageDraw.Draw(c);[d.point((x,y),fill=(0,255,0)) for x,y,_ in p];[d.ellipse((p[i,0]-2,p[i,1]-2,p[i,0]+2,p[i,1]+2),outline=(255,0,0)) for i in (33,133,362,263,61,291,1,152,0,17,10)];W.paste(c,(k*724,0))
W.save(S+'/out/fl.png');np.savez(S+'/rosto/marcos.npz',**O)
