"""Recorta a prancha "Cabo industrial" (arte da Team Ross) e monta as texturas do jogo, sem emenda nos dois sentidos."""
import cv2,numpy as np,os
D=os.path.dirname(os.path.abspath(__file__));im=cv2.imread(D+'/arte/cabo_pbr.png').astype(np.float32)/255;O=D+'/../jogo/assets/tex/'
X=((117,502),(522,907));Y=((69,522),(546,999),(1022,1477))
p=lambda c,l:im[Y[l][0]:Y[l][1],X[c][0]:X[c][1]]
def pronto(a,normal=False):
    a=cv2.resize(a,(576,512),interpolation=cv2.INTER_CUBIC);k=np.linspace(0,1,64)[None,:,None];a=np.concatenate([a[:,512:]*(1-k)+a[:,:64]*k,a[:,64:512]],1)   # volta do cabo
    b=a[::-1].copy()
    if normal: b[...,1]=1-b[...,1]
    return np.clip(np.concatenate([a,b],0),0,1)
cor=pronto(p(0,0));n=pronto(p(0,1),True);ro=pronto(p(1,1)).mean(2);me=pronto(p(0,2)).mean(2);em=pronto(p(1,2)).max(2)
em=cv2.dilate(em,np.ones((3,9)));em=np.clip(np.maximum(em,cv2.GaussianBlur(em,(0,0),11)*.9),0,1)   # o brilho vaza um pouco para a borracha, senao some de longe
# padrao do jogo: R,G = relevo; B = rugosidade
cv2.imwrite(O+'cabo_n.jpg',np.dstack([ro,n[...,1],n[...,2]])*255,[1,92]);cv2.imwrite(O+'cabo_c.jpg',cor*255,[1,90]);cv2.imwrite(O+'cabo_e.jpg',np.dstack([me*0,em,me])*255,[1,90])
