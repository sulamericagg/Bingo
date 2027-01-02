"""Sons do fim: tosse (3), maca sendo puxada e sirene longe. Tudo sintetizado. uso: sons_final.py pasta_saida"""
import sys,subprocess,numpy as np
from scipy.signal import butter,sosfilt
SR=44100;R=np.random.default_rng(9);D=sys.argv[1]
def bp(x,a,b,o=2): return sosfilt(butter(o,[a,b],'band',fs=SR,output='sos'),x)
def lento(s,f): n=int(s*f)+3;return np.interp(np.arange(int(s*SR))/SR*f,np.arange(n),R.random(n))
def grava(n,x,p=.9): x=np.tanh(x/np.abs(x).max()*1.6);x=x/np.abs(x).max()*p;x[-900:]*=np.linspace(1,0,900);subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-b:a','96k',f'{D}/{n}.mp3'],input=x.astype(np.float32).tobytes(),check=True)
def golpe(d,f0,forca):   # glote estala, sopro pela garganta e um resto de voz rouca
    n=int(d*SR);t=np.arange(n)/SR;ru=R.standard_normal(n);ph=2*np.pi*np.cumsum(f0*(1-.35*t/d)*(1+.05*lento(d,40)))/SR;vo=sum(np.sin(k*ph)/k**.8 for k in range(1,16))*(.6+.4*R.standard_normal(n)*.5)
    e=np.minimum(t/.006,1)*(np.exp(-t/.045)+.42*np.exp(-t/(d*.30)));x=ru*1.4+vo*.55*np.exp(-t/(d*.35));y=sum(g*bp(x,f*.78,f*1.25) for f,g in ((560,1.),(1150,.75),(2450,.5),(3700,.25)))+.12*bp(ru,3000,9000);return y*e*forca
def inspira(d): n=int(d*SR);t=np.arange(n)/SR;return (.5*bp(R.standard_normal(n),700,1900)+.35*bp(R.standard_normal(n),2200,5000))*np.sin(np.pi*t/d)**1.5*.30*(.7+.6*lento(d,24))
for i,L in enumerate(([(.0,.30,128,1.),(.34,.24,118,.7)],[(.0,.26,135,.9),(.28,.22,126,.8),(.55,.34,112,1.)],[(.0,.28,130,1.),(.30,.22,122,.85),(.54,.22,118,.8),(.80,.46,104,1.)])):
    T=L[-1][0]+L[-1][1]+.75;x=np.zeros(int(T*SR))
    for t0,d,f,g in L: a=golpe(d,f,g);k=int(t0*SR);x[k:k+len(a)]+=a
    a=inspira(.55);k=int((L[-1][0]+L[-1][1]+.05)*SR);x[k:k+len(a)]+=a*np.abs(x).max()*1.3;grava(f'tosse{i}',x)
s=5.;n=int(s*SR);t=np.arange(n)/SR;x=bp(R.standard_normal(n),90,420)*(.4+.9*lento(s,5))*.8   # maca: rodinhas no piso quebrado
for k in range(38): q=int(R.uniform(0,s-.2)*SR);m=int(.12*SR);u=np.arange(m)/SR;f=R.uniform(900,2600);x[q:q+m]+=R.uniform(.1,.5)*np.exp(-u/.02)*(np.sin(2*np.pi*f*u)+.6*np.sin(2*np.pi*f*1.53*u))
x+=.10*np.sin(2*np.pi*np.cumsum(1500+260*lento(s,3))/SR)*lento(s,4)**3;grava('maca',x,.8)
s=9.;n=int(s*SR);t=np.arange(n)/SR;f=760+330*np.sin(2*np.pi*t/3.6);ph=2*np.pi*np.cumsum(f)/SR;x=bp(np.sign(np.sin(ph))*.5+np.sin(ph),300,1500)*(.5+.5*np.sin(np.pi*t/s));y=x.copy()
for dl,g in ((.11,.4),(.23,.3),(.37,.2)): k=int(dl*SR);y[k:]+=x[:-k]*g
grava('sirene',bp(y,200,1100),.5)
