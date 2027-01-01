"""Texturas e placas tiradas das pranchas de referencia: papelao mofado, zinco enferrujado, palha, corda de esfregao e placas esmaltadas."""
import os,numpy as np,cv2
D=os.path.dirname(os.path.abspath(__file__))
src=open(D+'/wafer_arte.py').read();exec(src[src.index('D='):src.index('v,u=np.mgrid')]);v,u=np.mgrid[0:N,0:N]/N
c3=lambda a:np.array(a,np.float32)[None,None]
# papelao: canelado fraquinho, manchas de agua com borda e mofo embaixo
g1,g2,g3,g4=ruido(4,5),ruido(60,3),ruido(7,4),ruido(110,2);can=.5+.5*np.sin(u*2*np.pi*96);fib=cv2.GaussianBlur(rng.random((N,N)).astype(np.float32),(0,0),sigmaX=.7,sigmaY=9);fib=(fib-fib.min())/(fib.max()-fib.min())
ag=np.clip((g1-.50)*14,0,1);bor=np.exp(-((g1-.535)/.016)**2);ras=np.clip((g3-.84)*30,0,1);mof=np.clip((ruido(5,5)-.62)*5,0,1)*np.clip(g2*2-.55,0,1)
cor=c3([72,112,148])*(.80+.16*can[...,None]*.5+.30*(fib[...,None]-.5)+.22*(g2[...,None]-.5));cor*=1-.10*ag[...,None]-.13*bor[...,None];cor=cor*(1-ras[...,None]*.9)+c3([96,142,180])*(.8+.3*can[...,None])*ras[...,None]*.9;cor=cor*(1-.72*mof[...,None])+c3([30,42,40])*.72*mof[...,None]
grava('papelao',cor,np.clip(.45+.10*can*(1+ras)+.10*g2-.22*ras+.08*fib,0,1),np.clip(.84+.1*g2-.2*ag,0,1),5)
# zinco galvanizado: flor de zinco, ferrugem com escorrido
pts=rng.random((420,2))*N;lab=np.zeros((N,N),np.float32);dm=np.full((N,N),1e9,np.float32);yy,xx=np.mgrid[0:N,0:N].astype(np.float32);ton=rng.random(420)
for (px,py),t in zip(pts,ton):
    dx=np.abs(xx-px);dx=np.minimum(dx,N-dx);dy=np.abs(yy-py);dy=np.minimum(dy,N-dy);d=dx*dx+dy*dy;m=d<dm;dm[m]=d[m];lab[m]=t
fer=np.clip((ruido(9,6)-.56)*6,0,1);esc=cv2.blur(np.roll(fer,60,0),(5,161));fe=np.clip(fer+.55*esc*ruido(50,2),0,1);ri=ruido(70,3)
cor=c3([128,130,126])*(.66+.09*lab[...,None]+.34*(ruido(8,4)[...,None]-.3));fc=c3([30,58,104])*(.45+.9*ri[...,None]);cor=cor*(1-fe[...,None])+fc*fe[...,None]
grava('zinco',cor,np.clip(.5+.03*lab+fe*(.25*ri-.02),0,1),np.clip(.40+.10*ruido(20,3)+.42*fe,0,1),6)
# palha e cordao (fibras na vertical)
def fios(nome,n,base,esc,tor=0):
    k=(u*n+(.9*np.sin(v*2*np.pi*3+np.floor(u*n)*2.1)*.18))%1;ind=np.floor(u*n).astype(int)%n;to=rng.random(n)[ind];per=np.sin(np.pi*k);tr=(.5+.5*np.sin((v*tor+k*1.0)*2*np.pi)) if tor else .5+.5*ruido(90,2)
    cor=c3(base)*(.42+.62*per[...,None]**.8)*(.62+.6*to[...,None])*(.78+.3*tr[...,None]);cor*=1-esc*np.clip(ruido(5,4)[...,None]*1.6-.6,0,1);grava(nome,cor,np.clip(per*.7+.25*tr,0,1),np.clip(.82+.1*to,0,1),7)
fios('palha',46,[62,122,158],.45);fios('cordao',18,[116,126,136],.5,26)
# ferro velho verde dos moveis
ver=np.clip((ruido(8,7)*.75+.25*ruido(50,3)-.55)*14,0,1);lasc=np.exp(-((ver-.5)/.2)**2);ri=ruido(60,3);cor=c3([92,108,98])*(.70+.35*(ruido(9,4)[...,None]));cor=cor*(1-ver[...,None])+c3([28,52,92])*(.45+.9*ri[...,None])*ver[...,None];cor+=c3([34,40,40])*lasc[...,None]*(1-ver[...,None]);esr=cv2.blur(np.roll(ver,50,0),(3,141));cor*=1-.35*esr[...,None]*(1-ver[...,None])
grava('aco',cor,np.clip(.62-.22*ver+.18*ver*ri+.05*ruido(30,2),0,1),np.clip(.46+.10*ri+.40*ver,0,1),8)
# placas esmaltadas: endireita a vista grande
P=cv2.imread(D+'/arte/prancha_placas.jpg')
for nome,q in dict(saida=((48,70),(424,114),(424,291),(48,324)),perigo=((848,66),(1238,107),(1238,288),(848,323)),fechado=((60,345),(442,386),(442,550),(60,584)),producao=((848,345),(1260,386),(1260,553),(848,583))).items():
    M=cv2.getPerspectiveTransform(np.float32(q),np.float32([(0,0),(768,0),(768,384),(0,384)]));i=cv2.warpPerspective(P,M,(768,384),flags=cv2.INTER_CUBIC);b=cv2.GaussianBlur(i,(0,0),1.6);cv2.imwrite(J+f'art/esm_{nome}.jpg',np.clip(i.astype(np.float32)*1.45-b*.45,0,255).astype(np.uint8),[1,90])
i=cv2.resize(P[623:739,404:593],(768,472),interpolation=cv2.INTER_CUBIC);cv2.imwrite(J+'art/esm_102.jpg',i,[1,90])
# tabua velha: veio na vertical, rachas, cinza por cima do marrom
def est(k,s,a): g=cv2.GaussianBlur(np.tile(rng.random((N,N)).astype(np.float32),(3,3)),(0,0),sigmaX=k,sigmaY=s)[N:2*N,N:2*N];g=(g-g.mean())/g.std();return g*a
w_=u*N+14*np.sin(2*np.pi*(v+ruido(3,2)*.8))+22*(ruido(4,3)-.5);map_=lambda a:cv2.remap(np.tile(a.astype(np.float32),(1,3)),(w_+N).astype(np.float32),(v*N).astype(np.float32),cv2.INTER_LINEAR)
ve=map_(est(1.1,70,.5)+est(4,160,.5));ra=map_((est(1.3,46,1)>2.05).astype(np.float32));ra=cv2.GaussianBlur(ra,(0,0),.8);ci=np.clip(ruido(5,5)*1.7-.45,0,1);cor=c3([52,76,104])*(1+.20*ve[...,None]);cor=cor*(1-.45*ci[...,None])+c3([96,106,112])*(.9+.2*ve[...,None])*.45*ci[...,None];cor*=(1-.8*np.clip(ra*1.6,0,1)[...,None])*(.72+.5*ruido(7,4)[...,None])
grava('tabua',cor,np.clip(.6+.07*ve-.5*ra,0,1),np.clip(.80+.05*ve,0,1),6)
# pano de chao encardido com listra
tr=.5+.25*np.sin(u*N*.9)+.25*np.sin(v*N*.9);li=np.clip(1-np.abs(np.abs((u*2)%1-.5)-.10)*26,0,1);su=ruido(5,5);cor=c3([128,142,150])*(.62+.3*tr[...,None])*(.55+.6*su[...,None]);cor=cor*(1-.6*li[...,None])+c3([38,36,112])*li[...,None]*.6*(.6+.5*su[...,None]);grava('trapo',cor,np.clip(.5+.25*tr+.2*ruido(9,3),0,1),np.full((N,N),.9,np.float32),4)
# juta grossa: fios trancados de verdade, manchas e fiapos
n_=72;wu=u*n_+ruido(6,3)*1.1+.18*np.sin(2*np.pi*(v*9+ruido(5,2)));wv=v*n_+ruido(7,3)*1.1+.18*np.sin(2*np.pi*(u*11+ruido(4,2)))
iu,iv=np.floor(wu).astype(int),np.floor(wv).astype(int);fu,fv=wu-iu-.5,wv-iv-.5;gr=rng.random((2,400)).astype(np.float32);lu=.36+.10*gr[0][iu%n_];lv=.36+.10*gr[1][iv%n_];al_=((iu+iv)%2==0)
bu=np.sqrt(np.clip(1-(fu/lu)**2,0,1));bv_=np.sqrt(np.clip(1-(fv/lv)**2,0,1));cu=np.cos(np.pi*fv)*.5;cv_=np.cos(np.pi*fu)*.5;hu=np.where(np.abs(fu)<lu,bu*.5+np.where(al_,cu,-cu)+.1,-1);hv=np.where(np.abs(fv)<lv,bv_*.5+np.where(al_,-cv_,cv_)+.1,-1)
H_=np.maximum(hu,hv);fio=np.where(hu>hv,gr[0][iu%n_],gr[1][iv%n_]);tw=np.where(hu>hv,np.sin(2*np.pi*(fv*3+fu*1.6)),np.sin(2*np.pi*(fu*3+fv*1.6)));alt_=np.clip((H_+.35)/1.3,0,1)+.05*tw*(H_>-.5)+.03*(ruido(90,3)-.5)
su=np.clip(ruido(4,5)*2.4-1.15,0,1);cla=.62+.35*fio+.55*(alt_-.5)+.10*tw;cor=c3([60,86,110])*cla[...,None]*(.80+.35*ruido(6,4)[...,None]);cor=cor*(1-.60*su[...,None])+c3([30,36,44])*.60*su[...,None]*(.5+.8*alt_[...,None]);cor*=np.clip(.25+1.15*alt_,0,1.15)[...,None]
grava('sacaria',cor,np.clip(alt_,0,1),np.clip(.86+.08*ruido(8,3),0,1),5)
