"""opcional: redetecta os 478 pontos numa imagem (mediapipe, Apache 2.0).
uso: python pontos.py face_landmarker.task imagem saida.json previa.png"""
import sys,json,mediapipe as mp,cv2
from mediapipe.tasks.python import vision,BaseOptions
d=vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path=sys.argv[1]),min_face_detection_confidence=.1,min_face_presence_confidence=.1))
i=cv2.imread(sys.argv[2]);h,w=i.shape[:2]
r=d.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=cv2.cvtColor(i,cv2.COLOR_BGR2RGB)))
L=r.face_landmarks;print(len(L))
if L:
    P=[[p.x*w,p.y*h,p.z*w] for p in L[0]];json.dump(P,open(sys.argv[3],'w'))
    for k,p in enumerate(P): cv2.circle(i,(int(p[0]),int(p[1])),3,(0,255,0),-1);(k%1==0) and cv2.putText(i,str(k),(int(p[0])+3,int(p[1])),0,.35,(255,0,0),1)
    cv2.imwrite(sys.argv[4],i[int(min(p[1] for p in P))-60:int(max(p[1] for p in P))+60,int(min(p[0] for p in P))-60:int(max(p[0] for p in P))+60])
