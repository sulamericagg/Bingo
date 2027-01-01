"""Recorta as maos da prancha (fundo liso) com borda suave e tira a cor de fundo da borda."""
import sys,numpy as np,cv2
from PIL import Image
from scipy.ndimage import label,gaussian_filter
im=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32);H,W,_=im.shape
for n,(x0,y0,x1,y1) in dict(lanterna=(0,0,W//2,H//2),alavanca=(W//2,0,W,H//2),foto=(0,H//2,W//2,H),volante=(W//2,H//2,W,H)).items():
    a=im[y0:y1,x0:x1];h,w,_=a.shape;b=np.concatenate([a[:40].reshape(-1,3),a[:,:14].reshape(-1,3)]);
    # fundo como plano ajustado
    yy,xx=np.mgrid[0:h,0:w];bd=np.zeros((h,w),bool);bd[8:36]=1;bd[8:h//2,8:20]=1;bd[8:h//2,w-20:w-8]=1;M=np.stack([np.ones(bd.sum()),xx[bd]/w,yy[bd]/h],1);c=np.linalg.lstsq(M,a[bd],rcond=None)[0];bg=c[0]+c[1]*(xx/w)[...,None]+c[2]*(yy/h)[...,None]
    d=np.abs(a-bg).max(2);print(n,'fundo',c[0].round(),'resto',np.percentile(d[bd],99))
    fg=(gaussian_filter(d,.8)>11).astype(np.uint8);fg=cv2.morphologyEx(fg,cv2.MORPH_CLOSE,np.ones((5,5)));l,k=label(fg);sz=np.bincount(l.ravel());sz[0]=0;fg=(l==sz.argmax())
    # buracos: so fecha os pequenos ou nao parecidos com o fundo
    l,k=label(~fg)
    for i in range(1,k+1):
        q=l==i
        if q.sum()<260 or np.median(d[q])>9: fg|=q
    gc=np.where(cv2.erode(fg.astype(np.uint8),np.ones((9,9)))>0,1,np.where(cv2.dilate(fg.astype(np.uint8),np.ones((7,7)))>0,3,0)).astype(np.uint8)
    al=gaussian_filter(cv2.erode(fg.astype(np.uint8),np.ones((3,3))).astype(np.float32),.8);al=np.clip((al-.25)/.6,0,1);al[-2:]=al[-3]
    col=np.clip((a-bg*(1-al[...,None]))/np.maximum(al[...,None],.25),0,255);from scipy.ndimage import distance_transform_edt as E
    ix=E(al<.8,return_distances=False,return_indices=True);col=np.where((al<.8)[...,None],col[ix[0],ix[1]],col)
    r=np.dstack([col,al*255]).astype(np.uint8);ys,xs=np.where(al>.05);r=r[max(ys.min()-4,0):ys.max()+1,max(xs.min()-4,0):xs.max()+5];Image.fromarray(r).save(f'{sys.argv[2]}/{n}.webp',quality=92);print(n,r.shape,xs.min(),xs.max(),ys.min(),ys.max())
from PIL import ImageDraw
D=sys.argv[2]+'/'
def corta(src,nome,pol):
    a=Image.open(D+src+'.webp');m=Image.new('L',(a.width*4,a.height*4),0);ImageDraw.Draw(m).polygon([(x*4,y*4) for x,y in pol],fill=255);m=np.asarray(m.resize(a.size,Image.LANCZOS)).astype(np.float32)/255;r=np.asarray(a).astype(np.float32).copy();r[...,3]*=m;q=(r[...,0]>1.72*r[...,1]+6);q=cv2.dilate(cv2.morphologyEx(q.astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3))),np.ones((5,5)))>0;k=((r[...,3]>60)&~(q&(src=='volante'))).astype(np.uint8);k=cv2.morphologyEx(k,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(17,17)));l,_=label(k);b=np.bincount(l.ravel());b[0]=0;r[...,3]*=np.clip(gaussian_filter(cv2.dilate((l==b.argmax()).astype(np.uint8),np.ones((3,3))).astype(np.float32),.8)*1.3,0,1);ys,xs=np.where(r[...,3]>12);Image.fromarray(r.astype(np.uint8)).crop((xs.min(),ys.min(),xs.max()+1,ys.max()+1)).save(D+nome+'.webp',quality=92);print(nome,xs.min(),ys.min(),xs.max(),ys.max())
corta('alavanca','punho_e',[(0,0),(147,0),(147,46),(146,92),(120,96),(0,200),(0,410),(180,410),(182,340),(200,200),(296,150),(297,0),(147,0)])
corta('alavanca','punho_d',[(768,0),(606,0),(604,46),(606,96),(768,200),(768,410),(630,410),(560,330),(560,200),(455,150),(453,0),(606,0)])
corta('volante','mao_e',[(0,0),(272,0),(289,50),(272,66),(268,88),(292,92),(312,88),(328,100),(322,116),(300,124),(284,140),(268,158),(250,176),(226,190),(222,215),(196,236),(180,300),(172,420),(100,511),(0,511)])
corta('volante','mao_d',[(768,0),(560,0),(546,186),(543,224),(520,213),(490,205),(471,216),(474,234),(491,250),(492,300),(502,336),(514,362),(530,382),(566,420),(566,511),(768,511)])
