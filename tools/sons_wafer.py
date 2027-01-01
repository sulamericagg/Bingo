"""Sons do setor do wafer (sintese propria): farelo, corpo arrastando, sibilo e corneta. sons_wafer.py"""
import numpy as np,subprocess,os
from scipy.signal import butter,sosfilt
SR=44100;R=np.random.default_rng(12);O=os.path.dirname(os.path.abspath(__file__))+'/../jogo/assets/som/'
T=lambda s:np.arange(int(s*SR))/SR;N=lambda s:R.standard_normal(int(s*SR))
bp=lambda x,a,b:sosfilt(butter(2,[a,b],'band',fs=SR,output='sos'),x)
def lento(s,f): n=int(s*f)+3;return np.interp(np.arange(int(s*SR))/SR*f,np.arange(n),R.random(n))
def put(x,y,t,g=1): i=int(t*SR);m=min(len(y),len(x)-i);x[i:i+m]+=y[:m]*g
def grava(n,x,p): x=x/np.abs(x).max()*p;x[-900:]*=np.linspace(1,0,900);subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar',str(SR),'-ac','1','-i','-','-b:a','96k',O+n+'.mp3'],input=(x*32767).astype('<i2').tobytes(),check=True)
for i in range(3):   # biscoito seco partindo: muitos estalos curtos
    s=.5;x=np.zeros(int(s*SR))
    for _ in range(70): d=R.uniform(.002,.009);f=R.uniform(900,5200);y=bp(N(.04),f*.7,min(f*1.5,16000))*np.exp(-T(.04)/d);put(x,y,min(.44,R.exponential(.075)),R.uniform(.2,1)**2)
    grava(f'farelo{i}',x+.25*bp(N(s),120,420)*np.exp(-T(s)/.05),.9)
for i in range(3):   # corpo pesado de placas arrastando
    s=1.5;e=np.sin(np.pi*np.minimum(T(s)/s,1))**.7;x=bp(N(s),90,620)*lento(s,9)*1.3+bp(N(s),1400,4200)*np.clip(lento(s,22)-.45,0,1)*.9
    for _ in range(26): put(x,bp(N(.05),500+R.random()*900,3600)*np.exp(-T(.05)/.006),R.uniform(.05,1.4),R.uniform(.3,1.4))
    grava(f'arrasta{i}',x*e,.8)
s=1.3;x=bp(N(s),2600,7800)*np.sin(np.pi*T(s)/s)**1.5*(.7+.3*lento(s,30))+.5*bp(N(s),300,900)*lento(s,24)*np.sin(np.pi*T(s)/s);grava('sibilo',x,.75)
s=1.9;t=T(s);x=sum(np.sign(np.sin(2*np.pi*f*(1+.006*np.sin(2*np.pi*5.2*t))*t))*g for f,g in ((233,1),(277,.8),(349,.6)));x=np.tanh(bp(x,260,2400)*1.4)*np.minimum(1,t/.05)*np.minimum(1,(s-t)/.25);d=int(.11*SR);y=x.copy();y[d:]+=x[:-d]*.35;y[2*d:]+=x[:-2*d]*.2;grava('corneta',y,.7)
