"""Capitulo 3: textura do wafer (placa com relevo), do recheio em camadas, placas, folhas e cartaz do setor."""
import os,numpy as np,cv2
D=os.path.dirname(os.path.abspath(__file__));J=D+'/../jogo/assets/';rng=np.random.default_rng(4)
N=1024;cel=8
def ruido(esc,ok=4):
    r=np.zeros((N,N),np.float32)
    for o in range(ok):
        k=max(2,int(esc*2**o));a=rng.random((k,k)).astype(np.float32);a=np.pad(a,((2,2),(2,2)),'wrap');b=cv2.resize(a,None,fx=N/k,fy=N/k,interpolation=cv2.INTER_CUBIC);f=int(2*N/k);r+=b[f:f+N,f:f+N]/2**o
    return (r-r.min())/(r.max()-r.min())
def grava(nome,cor,h,rug,f):
    """padrao do jogo: R,G = relevo; B = rugosidade"""
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*f;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*f;n=np.dstack([-gx,gy,np.ones_like(h)]);n/=np.linalg.norm(n,axis=2,keepdims=True)
    cv2.imwrite(J+f'tex/{nome}_c.jpg',np.clip(cor,0,255).astype(np.uint8),[1,91]);cv2.imwrite(J+f'tex/{nome}_n.jpg',np.dstack([rug*255,(n[...,1]*.5+.5)*255,(n[...,0]*.5+.5)*255]).astype(np.uint8),[1,93]);cv2.imwrite(J+f'tex/{nome}_h.jpg',cv2.resize((h*255).astype(np.uint8),(512,512),interpolation=cv2.INTER_AREA),[1,90])
v,u=np.mgrid[0:N,0:N]/N;dx=np.abs((u*cel)%1-.5)*2;dy=np.abs((v*cel)%1-.5)*2;m=np.maximum(dx,dy)   # 1 na nervura, 0 no fundo do quadradinho
ner=1/(1+np.exp(-(m-.74)*26));g1,g2,g3=ruido(6),ruido(40,3),ruido(3)
bolha=np.clip((ruido(90,2)-.72)*6,0,1);h=np.clip(ner*.8+g2*.12-bolha*.16+.05,0,1)
base=cv2.resize(cv2.imread(D+'/arte/wafer_cor.jpg'),(N,N)).astype(np.float32);tom=cv2.GaussianBlur(base,(0,0),90)
tosta=np.clip(g1*1.3-.25,0,1)*.55+np.clip(g3*1.6-.8,0,1)*.6     # partes queimadas
cor=tom*(.58+.52*ner[...,None]+.10*(g2[...,None]-.5));cor=cor*(1-tosta[...,None]*np.array([.72,.62,.48]));cor*=(1-.35*bolha[...,None])
bolor=np.clip((ruido(5,5)-.66)*5,0,1)*np.clip(ruido(60,2)*1.6-.3,0,1);cor=cor*(1-bolor[...,None]*.55)+np.array([92,112,104])*bolor[...,None]*.55
grava('wafer',cor,h,np.clip(.72+.2*g2-.18*tosta,0,1),7.5)
# recheio: folhas finas de wafer e creme seco, com bolhas na massa
F=6;t=(v*F+.045*(ruido(5,3)-.5)*2)%1;massa=(t<.46).astype(np.float32);massa=cv2.GaussianBlur(massa,(0,0),2.2);poro=np.clip((ruido(70,3)-.52)*5,0,1);esc=np.clip((ruido(9,4)-.45)*2,0,1)
cm=np.array([58,116,178.])*(.78+.4*g2[...,None])*(1-.55*poro[...,None]);cc=np.array([26,38,70.])*(.75+.6*ruido(20,3)[...,None]);cor=cm*massa[...,None]+cc*(1-massa[...,None]);cor*=1-.35*esc[...,None]
h=np.clip(massa*.55+.3*g2-poro*massa*.35+(1-massa)*.18*ruido(24,3)+.1,0,1);grava('camadas',cor,h,np.clip(massa*.82+(1-massa)*.42,0,1),6.5)
# cartaz e embalagem em fundo escuro
for a,b,tam in (('Wafer-Cartaz-Estragado','cartaz_wafer',(724,1024)),('Wafer-Embalagem-Estragada','caixa_wafer',(1024,512))):
    i=cv2.imread(D+f'/arte/{a}.png',cv2.IMREAD_UNCHANGED);
    if i.shape[2]==4:
        ys,xs=np.where(i[...,3]>40);i=i[ys.min():ys.max(),xs.min():xs.max()];al=i[...,3:]/255.;i=i[...,:3]*al+np.array([38,52,74.])*(1-al)
    cv2.imwrite(J+f'art/{b}.jpg',cv2.resize(i.astype(np.uint8),tam,interpolation=cv2.INTER_AREA),[1,90])
t=open(D+'/placas.py').read();OUT=J+'art';a=t.index("logo=Image.open");ini=t.index('import sys');b=t.index('def placa(');c=t.index("placa('placa_cacau'");d=t.index('def papel(');e=t.index("papel('mapa'")
import sys;sys.argv=['x','.',OUT];exec(t[ini:a]+t[b:c]+t[d:e])
placa('placa_forno','FORNO DE WAFER','SETOR 04  •  USE LUVAS');placa('placa_deposito','DEPÓSITO','NÃO EMPILHE MAIS DE CINCO');placa('placa_prensa','SALA DA PRENSA','SILÊNCIO DURANTE A PRENSAGEM');placa('placa_caramelo','CARAMELO','SETOR 05')
papel('doc_forno','RECEITA DA PLACA','Forno de wafer  •  '+ANO,['Ponha a forma na boca do forno.','Abra o gás e aperte o acendedor.','Segure o ponteiro no verde até a placa soltar. Se passar, ela queima.','Os carimbos da placa abrem a sala da prensa.'],'Setor 04')
papel('doc_prensa','PRENSA DE WAFER','Sala da prensa  •  '+ANO,['Ela só trabalha com os três moldes no lugar.','Pise no pedal para soltar a trava.','A sineta chama o operador para debaixo do prato. Só depois baixe a alavanca, na cabine.'],'Setor 04',mao='Ande devagar. Ela escuta.')
