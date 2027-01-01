"""Sons da entrada (sintese propria): prego saindo, madeira rachando, tabua no chao, porta cedendo, roupa batida. sons_entrada.py"""
import numpy as np,subprocess,os
from scipy.signal import butter,sosfilt
SR=44100;R=np.random.default_rng(31);O=os.path.dirname(os.path.abspath(__file__))+'/../jogo/assets/som/'
T=lambda s:np.arange(int(s*SR))/SR;N=lambda s:R.standard_normal(int(s*SR))
bp=lambda x,a,b:sosfilt(butter(2,[a,b],'band',fs=SR,output='sos'),x)
def lento(s,f): n=int(s*f)+3;return np.interp(np.arange(int(s*SR))/SR*f,np.arange(n),R.random(n))
def put(x,y,t,g=1): i=int(t*SR);m=min(len(y),len(x)-i);x[i:i+m]+=y[:m]*g
def grava(n,x,p): x=x/np.abs(x).max()*p;x[-900:]*=np.linspace(1,0,900);subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar',str(SR),'-ac','1','-i','-','-b:a','96k',O+n+'.mp3'],input=(x*32767).astype('<i2').tobytes(),check=True)
def prego(s,f0,f1):
    t=T(s);ph=2*np.pi*np.cumsum(np.interp(t,[0,s*.8,s],[f0,f1,f1*1.25])*(1+.05*(lento(s,26)-.5)))/SR;ag=np.clip(lento(s,38)-.35,0,1)**.7   # agarra e solta
    x=(np.sin(ph)+.5*np.sin(2.76*ph)+.3*np.sin(5.4*ph+1))*ag*np.minimum(t/.05,1)*.6+bp(N(s),1200,5200)*ag*.35;e=np.zeros(int((s+.35)*SR));e[:len(x)]+=x*np.linspace(.35,1,len(x))
    put(e,bp(N(.12),300,2600)*np.exp(-T(.12)/.014),s-.01,3.2);put(e,np.sin(2*np.pi*2300*T(.3))*np.exp(-T(.3)/.05)*.4,s,1);return e
def racha(s,n):
    x=np.zeros(int(s*SR));t=0
    for k in range(n): d=R.uniform(.006,.022);f=R.uniform(260,1500);put(x,bp(N(.12),f*.6,f*2.2)*np.exp(-T(.12)/d),min(s-.13,t),R.uniform(.25,1)**1.5);t+=R.exponential(s*.45/n)*(1+k*.1)
    put(x,bp(N(.5),60,260)*np.exp(-T(.5)/.10),0,1.6);return x
if __name__=='__main__':
    grava('prego0',prego(.55,620,900),.8);grava('prego1',prego(.75,480,760),.8)
    for i,n in enumerate((16,26,48)): grava(f'racha{i}',racha(.9+.35*i,n),.92)
    for i in range(2):
        s=.9;x=np.zeros(int(s*SR))
        for t,g in ((0,1),(.13,.55),(.22,.35),(.29,.18)): f=R.uniform(170,230);put(x,(np.sin(2*np.pi*f*T(.2))*np.exp(-T(.2)/.03)+.6*bp(N(.2),400,2400)*np.exp(-T(.2)/.012)),t,g)
        grava(f'tabua{i}',x,.85)
    s=1.3;x=np.zeros(int(s*SR))
    for t in (.05,.28,.52,.80): put(x,bp(N(.16),220,2600)*np.exp(-T(.16)/.028)*np.minimum(T(.16)/.003,1),t,R.uniform(.7,1))
    grava('roupa',x+.05*bp(N(s),800,5000)*lento(s,9),.6)
