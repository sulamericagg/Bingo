"""Tira o ruido dos mapas de luz e grava em jpg: valor = (luz/MAX)^(1/2.2)"""
import sys,os,numpy as np,pyoidn,json
from PIL import Image
from scipy.ndimage import distance_transform_edt
import scipy.ndimage as nd
W=os.environ['TRAB'];OUT=sys.argv[1];T=int(sys.argv[2]);MAX={'lamp':6.,'ceu':8.}
rng=np.random.default_rng(0)
def finas(r,m):
    """faces de um ou dois texels: o tirador de ruido mistura com a vizinha e vira pontinho claro na quina. Aqui cada uma usa so a propria luz, com mediana"""
    l,n=nd.label(m);mx=nd.maximum(nd.distance_transform_cdt(m,'chessboard'),l,np.arange(1,n+1));o=np.zeros_like(r);fx=np.zeros(m.shape,bool)
    for k,s in enumerate(nd.find_objects(l)):
        if mx[k]>2: continue
        q=l[s]==k+1;v=r[s];yx=np.argwhere(q);x=yx[:,int(q.shape[1]>q.shape[0])];c=v[q];od=np.argsort(x,kind='stable');c=c[od];lu=c.mean(1);N=len(c);h=min(7,max(1,N//3))
        if N>2:
            P=np.pad(lu,(h,h),mode='reflect' if h<N else 'edge');w=np.lib.stride_tricks.sliding_window_view(P,2*h+1);md=np.median(w,1);ok=np.minimum(lu,md*1.35+1e-4);md2=np.convolve(np.pad(ok,(h,h),mode='edge'),np.ones(2*h+1)/(2*h+1),'valid');co=c.sum(0)/max(lu.sum(),1e-6);c=md2[:,None]*co
        z=np.empty_like(c);z[od]=c;o[s][q]=z;fx[s]|=q
    return fx,o
for s in (sys.argv[3] if len(sys.argv)>3 else 'AB'):
    for c in ('lamp','ceu'):
        p=f'{W}/{s}_{c}_{T}.npy'
        if not os.path.exists(p): continue
        a=np.load(p).astype(np.float32);m=a[...,3]>0;ix=distance_transform_edt(~m,return_distances=False,return_indices=True);r=np.ascontiguousarray(a[...,:3][ix[0],ix[1]])
        r=np.minimum(r,40);fx,fv=finas(r,m);r[fx]=fv[fx];r=np.ascontiguousarray(r[ix[0],ix[1]]);d=np.array(pyoidn.denoise(r,hdr=True,filter_type='RTLightmap'));d[fx]=fv[fx];d=d[ix[0],ix[1]]
        v=np.clip(d/MAX[c],0,1)**(1/2.2)*255;v=v+(rng.random(v.shape[:2])[...,None]-.5)
        q=f'{OUT}/{s}_{c}.jpg';Image.fromarray(np.clip(v+.5,0,255).astype(np.uint8)).save(q,quality=93,subsampling=0);print(q,os.path.getsize(q)//1024,'KB','p50',np.median(d).round(4),'p99',np.percentile(d,99).round(2))
