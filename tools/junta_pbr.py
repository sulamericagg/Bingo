"""Junta os mapas de um personagem no padrao do jogo (R,G = normal OpenGL; B = rugosidade) e grava no tamanho pedido.
  python tools/junta_pbr.py pasta/origem jogo/assets/modelos/nome 2048"""
import sys,cv2,numpy as np
o,d,t=sys.argv[1],sys.argv[2],int(sys.argv[3]);le=lambda s,f=1:cv2.resize(cv2.imread(o+s+'.jpg',f),(t,t),interpolation=cv2.INTER_AREA)
n=le('_n');r=le('_r',0);n[...,0]=r;c=le('_c')
cv2.imwrite(d+'_c.jpg',c,[1,88]);cv2.imwrite(d+'_n.jpg',n,[1,90]);print(d,n.reshape(-1,3).mean(0))
