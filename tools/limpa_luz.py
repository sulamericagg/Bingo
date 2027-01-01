"""Tira o ruido dos mapas de luz e grava em jpg: valor = (luz/MAX)^(1/2.2)"""
import sys,os,numpy as np,pyoidn,json
from PIL import Image
from scipy.ndimage import distance_transform_edt
W=os.environ['TRAB'];OUT=sys.argv[1];T=int(sys.argv[2]);MAX={'lamp':6.,'ceu':8.}
rng=np.random.default_rng(0)
for s in (sys.argv[3] if len(sys.argv)>3 else 'AB'):
    for c in ('lamp','ceu'):
        p=f'{W}/{s}_{c}_{T}.npy'
        if not os.path.exists(p): continue
        a=np.load(p).astype(np.float32);m=a[...,3]>0;ix=distance_transform_edt(~m,return_distances=False,return_indices=True);r=np.ascontiguousarray(a[...,:3][ix[0],ix[1]])
        r=np.minimum(r,40);d=pyoidn.denoise(r,hdr=True,filter_type='RTLightmap');d=np.asarray(d)
        v=np.clip(d/MAX[c],0,1)**(1/2.2)*255;v=v+(rng.random(v.shape[:2])[...,None]-.5)
        q=f'{OUT}/{s}_{c}.jpg';Image.fromarray(np.clip(v+.5,0,255).astype(np.uint8)).save(q,quality=93,subsampling=0);print(q,os.path.getsize(q)//1024,'KB','p50',np.median(d).round(4),'p99',np.percentile(d,99).round(2))
