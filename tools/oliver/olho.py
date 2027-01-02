from base import *
from PIL import Image
from scipy import ndimage as nd
S_=1024;y,x=np.mgrid[:S_,:S_]+.5;u=(x/S_-.5);v=(y/S_-.5);r=np.hypot(u,v);a=np.arctan2(v,u);rg=np.random.default_rng(3)
def rad(n,esc):  # ruido ao longo do raio
    t=rg.random((64,n));t=nd.gaussian_filter(t,(esc,.8),mode='wrap');t=(t-t.mean())/t.std();return nd.map_coordinates(t,[np.clip(r/.15,0,1)*63,(a+np.pi)/(2*np.pi)*n],order=1,mode='wrap')
ri=.150;rp=.052;f=.6*rad(220,7)+.5*rad(520,4)+.4*rad(90,3);q=np.clip((r-rp)/(ri-rp),0,1)
iris=np.array([60,37,23.])*(1+.20*f)[...,None]+np.array([26,16,8.])*(np.exp(-((q-.28)/.20)**2)*(1+.3*f))[...,None];iris*=(1-.62*np.clip((q-.74)/.26,0,1)**1.4)[...,None];iris*=(.72+.55*np.clip(v/ri*.5+.5,0,1))[...,None]
pu=np.clip((r-rp+.004*0)/.006,0,1);iris=iris*pu[...,None]+np.array([9,7,7.])*(1-pu)[...,None]
n=rg.random((S_,S_));nv=nd.gaussian_filter(n,26);nv=(nv-nv.mean())/nv.std();vv=np.zeros((S_,S_))
for _ in range(46):
    an=rg.uniform(0,6.283);p=np.array([.5+.46*np.cos(an),.5+.46*np.sin(an)])*S_;d=an+np.pi+rg.normal(0,.3);w=rg.uniform(.5,1.1)
    for k in range(rg.integers(60,190)):
        d+=rg.normal(0,.13);p=p+np.array([np.cos(d),np.sin(d)])*1.6;i,j=int(p[1]),int(p[0])
        if 0<=i<S_ and 0<=j<S_ and np.hypot(i/S_-.5,j/S_-.5)>.175: vv[i,j]=max(vv[i,j],w*(1-k/200))
vv=nd.gaussian_filter(vv,1.0)*2.2;sc=np.array([222,212,204.])*(1+.018*nv)[...,None];sc=sc*(1-.35*np.clip(vv,0,1)[...,None])+np.array([176,70,60.])*.35*np.clip(vv,0,1)[...,None];sc*=(1-.20*np.clip((r-.20)/.25,0,1))[...,None]
k=np.clip((r-ri+.006)/.014,0,1);k=k*k*(3-2*k);C=iris*(1-k)[...,None]+sc*k[...,None];lim=np.exp(-((r-ri)/.010)**2);C*=(1-.28*lim)[...,None];Image.fromarray(np.clip(C,0,255).astype('u1')).save(Vv+'o/olho_c.png')
