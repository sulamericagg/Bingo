"""Camada de papel velho (multiplica por cima do documento): dobras, manchas de cafe, borda queimada, pontos e fibra."""
import numpy as np,cv2
w,h=560,780;rs=np.random.RandomState(5);Y,X=np.mgrid[0:h,0:w].astype(np.float32)
def ru(e,s=0):
    a=cv2.resize(rs.rand(int(h/e)+3,int(w/e)+3).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC);return a
fr=sum(ru(e)*k for e,k in((160,.5),(70,.28),(28,.14),(9,.08)));m=np.ones((h,w),np.float32)
m-=.20*np.clip((fr-.5)*2.6,0,1)                     # amarelado em nuvem
m-=.07*(ru(1.6)-.5)+.06*(ru(3)-.5)                  # fibra
b=np.minimum(np.minimum(X,w-X),np.minimum(Y,h-Y))+(ru(22)-.5)*34+(ru(7)-.5)*12
m-=.55*np.exp(-np.clip(b,0,None)/13)+.20*np.exp(-np.clip(b,0,None)/60)
def dobra(d,f=1):                                   # dobra: sombra de um lado, luz do outro, gasta no meio
    global m;g=.6+.8*ru(40);m-=f*(.22*np.exp(-np.abs(d+1.2)/1.5)+.07*np.exp(-np.clip(d,0,None)/16)*(d>0))*g;m+=f*.16*np.exp(-np.abs(d-1.8)/1.3)*g
on=(ru(60)-.5)*3
dobra(Y-h/3+on);dobra(Y-2*h/3-on);dobra(X-w/2+on)
dobra((X-w)*.72+(Y-120)+on*4,.55*1)                 # canto amassado
for cx,cy,r,f in((430,610,74,.30),(446,596,71,.14)): # marca de xicara
    d=np.hypot(X-cx,Y-cy)+(ru(50)-.5)*9;m-=f*np.exp(-((d-r)/3.2)**2)*(.35+.9*ru(70))+.05*(d<r)
for i in range(7):
    cx,cy,r=rs.rand()*w,rs.rand()*h,10+rs.rand()*34;d=np.hypot(X-cx,Y-cy)+(ru(18)-.5)*r*.9;m-=.09*np.clip((r-d)/3,0,1)+.13*np.exp(-((d-r)/2.)**2)
for i in range(170): cv2.circle(m,(int(rs.rand()*w),int(rs.rand()*h)),int(rs.rand()<.12)+0,float(.45+.3*rs.rand()),-1)
m=np.clip(cv2.GaussianBlur(m,(0,0),.55),.12,1)
t=np.array([.50,.74,1.])                            # BGR: quanto mais escuro, mais marrom
o=1-(1-m)[...,None]*(1.25-.55*t);cv2.imwrite('/home/user/Bingo/jogo/assets/telas/papel.webp',(np.clip(o,0,1)*255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,82])
