"""Separa a arte do titulo em camadas: homem, mao (agarra o painel do menu) e versao completa."""
import sys,numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import gaussian_filter
a=Image.open(sys.argv[1]).convert('RGB');O=sys.argv[2];E=2;big=a.resize((a.width*E,a.height*E),Image.LANCZOS)
a.save(O+'/titulo.jpg',quality=92)
def msk(p,f): m=Image.new('L',(a.width*4,a.height*4),0);ImageDraw.Draw(m).polygon([(x*4,y*4) for x,y in p],fill=255);return gaussian_filter(np.asarray(m.resize(a.size,Image.LANCZOS)).astype(np.float32)/255,f)
A=np.asarray(a).astype(np.float32);H,Wd,_=A.shape;yy,xx=np.mgrid[0:H,0:Wd]
logo=msk([(0,455),(160,445),(1010,455),(1228,560),(1238,700),(1238,765),(1205,818),(1125,838),(1040,884),(985,941),(0,941)],2.5)
braco=msk([(0,200),(985,200),(985,520),(0,520)],3);s=np.clip((xx-975)/70,0,1);B=A*(1-logo[...,None])*(1-braco[...,None])*(1-.75*np.clip((1240-xx)/260,0,1)*np.clip((yy-700)/120,0,1))[...,None]
Image.fromarray(np.clip(B[:,900:],0,255).astype(np.uint8)).save(O+'/homem.jpg',quality=92)
mao=[(165,395),(186,430),(184,455),(185,475),(190,495),(195,481),(201,465),(222,466),(241,455),(251,432),(270,429),(289,430),(287,455),(291,492),(296,520),(303,545),(315,575),(329,599),(329,570),(327,537),(337,526),(343,490),(344,450),(352,432),(400,440),(400,470),(396,500),(398,530),(402,562),(412,586),(432,626),(438,600),(442,579),(449,545),(450,500),(453,452),(500,441),(540,455),(552,480),(555,510),(551,545),(553,570),(563,579),(564,623),(575,610),(588,578),(599,562),(607,525),(604,500),(612,509),(640,523),(655,535),(700,545),(716,536),(736,505),(770,480),(820,471),(900,474),(925,478),(960,478),(960,250),(165,250)]
m=msk(mao,.7);lu=A.max(2);al=m*np.clip((lu-3)/16,0,1);al=np.maximum(al,m*np.clip(gaussian_filter((lu>14).astype(np.float32),3)*1.6-.5,0,1));al*=1-np.clip((xx-730)/170,0,1)**1.3
Image.fromarray(np.dstack([A,al*255]).astype(np.uint8)).crop((150,270,950,640)).save(O+'/mao.webp',quality=92);print('ok')
