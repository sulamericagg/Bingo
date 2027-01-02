"""Grito de homem feito por sintese (voz provisoria ate o dublador gravar): cordas vocais asperas + ressonancias da boca aberta, e o final abafado pela gosma.
  python tools/grito.py saida.wav"""
import sys,numpy as np,wave
from scipy.signal import lfilter,butter,sosfilt
sr=24000;rng=np.random.default_rng(7)
def res(x,f,b): r=np.exp(-np.pi*b/sr);c=2*r*np.cos(2*np.pi*f/sr);return lfilter([1-r],[1,-c,r*r],x)
def grito(d,f0,f1,f2,asp=.5,voc=(820,1250,2650,3500)):
    n=int(d*sr);t=np.linspace(0,1,n);f=np.interp(t,[0,.12,.55,1],[f0,f1,f1*1.03,f2])*(1+.018*np.sin(2*np.pi*6.3*t*d)+.012*np.convolve(rng.normal(size=n),np.ones(260)/16,'same'))
    ph=np.cumsum(f)/sr;p=ph%1;g=np.where(p<.55,np.sin(np.pi*p/.55)**2*(p/.55),0);g=np.diff(g,prepend=0)*9
    sub=(np.floor(ph)%2)*.42*asp;g*=1-sub;g*=1+asp*.5*np.convolve(rng.normal(size=n),np.ones(60)/8,'same')
    x=g+rng.normal(size=n)*.10*(.4+asp)*(p<.5);y=sum(res(x,fc,b)*a for fc,b,a in zip(voc,(110,130,190,260),(1,.85,.55,.32)))
    e=np.interp(t,[0,.05,.75,1],[0,1,.85,0]);y=y*e;y/=abs(y).max();return np.tanh(y*(2.2+2*asp))/1.0
def sil(d): return np.zeros(int(d*sr))
def ar(d): n=int(d*sr);x=rng.normal(size=n);y=res(x,900,500)+res(x,1900,700)*.7;return y/abs(y).max()*.20*np.sin(np.linspace(0,np.pi,n))**.7
a=np.concatenate([grito(1.15,190,395,250,.55),ar(.28),grito(1.35,240,455,290,.85),ar(.22),grito(.55,260,410,330,.9),sil(.06),grito(1.5,250,430,190,1.,(700,1150,2500,3400))])
n=len(a);t=np.arange(n)/sr;lp=sosfilt(butter(3,520,fs=sr,output='sos'),a);k=np.clip((t-2.9)/1.7,0,1);a=a*(1-k)+lp*1.5*k
bo=np.sin(2*np.pi*np.cumsum(7+5*np.sin(t*9))/sr);a*=1-k*.45*(bo>.2);a/=abs(a).max()
w=wave.open(sys.argv[1],'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((a*.9*32767).astype('<i2').tobytes());print(n/sr)
