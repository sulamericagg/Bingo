"""Troca texturas do jogo por materiais CC0 do Poly Haven, mantendo a cor media antiga (o mapa de luz continua valendo).
uso: polyhaven.py PASTA_BAIXADA jogo/assets/tex"""
import sys,cv2,numpy as np
D,O=sys.argv[1:3]
for nome,ph,forca,tam in (('madeira','dark_wooden_planks',.80,1024),('tabua','old_planks_02',.75,1024),('juta','hessian_230',.75,1024),('ferro','rusty_metal_04',.65,1024)):
    rd=lambda k,f=1:cv2.resize(cv2.imread(f'{D}/{ph}_{k}.jpg',f),(tam,tam),interpolation=cv2.INTER_AREA)
    c=rd('diff').astype(np.float32);n=rd('nor_gl');r=rd('rough',0);h=rd('disp',0)
    alvo=cv2.imread(f'{O}/{nome}_c.jpg').astype(np.float32).reshape(-1,3).mean(0);c*=1+(alvo/c.reshape(-1,3).mean(0)-1)*forca
    c*=alvo.mean()/c.mean();c=np.clip(c,0,255)
    lo,hi=np.percentile(h,(1,99));h=np.clip((h.astype(np.float32)-lo)/max(1,hi-lo)*255,0,255)
    w=lambda s,a,q:cv2.imwrite(f'{O}/{nome}_{s}.jpg',a.astype(np.uint8),[1,q])
    w('c',c,86);w('n',np.dstack([r,n[...,1],n[...,2]]),84);w('h',h,80);print(nome,alvo.round(),c.reshape(-1,3).mean(0).round())
