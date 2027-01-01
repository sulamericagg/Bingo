"""Texturas dos moveis do Victor: desenho de desgaste enviado pela Team Ross (pacotes Escritorio 1930 e 2027) sobre veio e grao de foto (Poly Haven, CC0).
uso: escritorio_moveis_tex.py PASTA_POLYHAVEN PASTA_1930 PASTA_2027   -> tex/NOME_*.jpg (2027) e tex/limpo/NOME_*.jpg (1930)"""
import os,sys,numpy as np,cv2
PH,A30,A27=sys.argv[1:4];J=os.path.dirname(os.path.abspath(__file__))+'/../jogo/assets/tex/';N=1024;os.makedirs(J+'limpo',exist_ok=True)
rd=lambda p,f=1:cv2.resize(cv2.imread(p,f),(N,N),interpolation=cv2.INTER_AREA).astype(np.float32)
bl=lambda a,s:cv2.GaussianBlur(np.pad(a,((64,64),(64,64))+((0,0),)*(a.ndim-2),'wrap'),(0,0),s)[64:-64,64:-64]
def faz(nome,pasta,ph,tom,grao):
    d=rd(f'{PH}/d_{ph}.jpg');l=d.mean(2);det=l/np.maximum(bl(l,40),1);n=rd(f'{PH}/{ph}_nor_gl.jpg');ro=rd(f'{PH}/{ph}_rough.jpg',0);ro=ro/ro.mean()
    for A,sub,f in ((A30,'limpo/',.0),(A27,'',1.)):
        c=rd(f'{A}/{pasta}/BaseColor.png');m=c.mean((0,1));b=bl(c,3);c=b*(det[...,None]**grao)*(c/np.maximum(bl(c,2),1))**.8;c=c*(np.array(tom)/m.mean()*3/sum(tom)*sum(tom)/3)**1 if 0 else c*(sum(tom)/3/m.mean())
        r=rd(f'{A}/{pasta}/Roughness.png',0);r=np.clip(r*(.75+.25*ro)+(0 if f else -38),30,250);k=rd(f'{A}/{pasta}/Normal_OpenGL.png');x=(n-128)*.9+(k-128)*(1. if f else 0);x=np.clip(x+128,0,255)
        h=rd(f'{PH}/{ph}_disp.jpg',0);a,q=np.percentile(h,(1,99));h=np.clip((h-a)/max(1,q-a)*255,0,255)
        for s,i,q in (('c',c,88),('n',np.dstack([r,x[...,1],x[...,2]]),86),('h',h,80)): cv2.imwrite(f'{J}{sub}{nome}_{s}.jpg',np.clip(i,0,255).astype(np.uint8),[1,q])
faz('nogueira','Nogueira','dark_wood',(26,44,84),1.3);faz('couroverde','Couro_Verde','leather_red_02',(44,52,28),1.5);faz('courovinho','Couro_Vinho','leather_red_02',(26,26,70),1.5)
