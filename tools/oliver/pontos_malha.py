from base import *
import mediapipe as mp
from mediapipe.tasks import python as Py;from mediapipe.tasks.python import vision as V
from PIL import Image
Q,T,UV,M=le();F,G,O=tri(Q,T);d=np.load(I+'ict.npz');v=d['base'].astype(float)
vis=np.isin(M[O],['M_Face','M_BackHead','M_ScleraLeft','M_ScleraRight','M_IrisLeft','M_IrisRight','M_MouthSocket','M_GumsTongue','M_Teeth']);F=F[vis];mo=M[O][vis]
print(set(M));cor=np.tile([.80,.60,.50],(len(F),1));cor[np.isin(mo,['M_ScleraLeft','M_ScleraRight'])]=[.95,.93,.9];cor[np.isin(mo,['M_IrisLeft','M_IrisRight'])]=[.15,.09,.06]
L68=[1225,1888,1052,367,1719,1722,2199,1447,966,3661,4390,3927,3924,2608,3272,4088,3443,268,493,1914,2044,1401,3615,4240,4114,2734,2509,978,4527,4942,4857,1140,2075,1147,4269,3360,1507,1542,1537,1528,1518,1511,3742,3751,3756,3721,3725,3732,5708,5695,2081,0,4275,6200,6213,6346,6461,5518,5957,5841,5702,5711,5533,6216,6207,6470,5517,5966]
cen=v[F].mean(1);br=v[L68[17:27]];dd=np.array([np.linalg.norm(cen[:,:2]-b[:2],axis=1) for b in br]).min(0);cor[(dd<.45)&(cen[:,2]>3)&(mo=='M_Face')]=[.2,.13,.1]
li=v[L68[48:68]];dl=np.array([np.linalg.norm(cen-b,axis=1) for b in li]).min(0);cor[(dl<.35)&(mo=='M_Face')]=[.75,.38,.36]
k=1024/34;P=np.c_[v[:,0]*k+512,-v[:,1]*k+512,v[:,2]*k];im,TT,BB,Z=pinta(P,normais(v,F),F,cor,1024,1024)
Image.fromarray((im*255).astype('u1')).save(S+'/out/ict.png')
L=V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=Py.BaseOptions(model_asset_path=I+'fl.task'),num_faces=1,min_face_detection_confidence=.2));r=L.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=(im*255).astype('u1').copy()))
p=np.array([[q.x,q.y] for q in r.face_landmarks[0]])*1024;x=np.clip(p[:,0].astype(int),0,1023);y=np.clip(p[:,1].astype(int),0,1023);t=TT[y,x];b=BB[y,x];ok=(t>=0);ok&=np.where(ok,mo[t]=='M_Face',False);print('pontos',len(p),'no rosto',ok.sum())
np.savez(Vv+'corr.npz',f=F[t],b=b,ok=ok,p=p);from PIL import ImageDraw;i2=Image.open(S+'/out/ict.png');d=ImageDraw.Draw(i2);[d.ellipse((a-2,c-2,a+2,c+2),fill=(0,160,0) if o else (255,0,0)) for (a,c),o in zip(p,ok)];i2.save(S+'/out/ict.png')
