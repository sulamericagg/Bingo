"""Sons do telefone de disco (sintese propria): ida (catraca), volta (estalo do contato + zumbido do regulador) e batente. sons_disco.py"""
import numpy as np,subprocess,os
SR=44100;R=np.random.default_rng(5);O=os.path.dirname(os.path.abspath(__file__))+'/../jogo/assets/som/'
def res(s,fs,ds,gs): t=np.arange(int(s*SR))/SR;return sum(g*np.sin(2*np.pi*f*t+R.random()*6)*np.exp(-t/d) for f,d,g in zip(fs,ds,gs))
def ru(s,d): t=np.arange(int(s*SR))/SR;x=R.standard_normal(len(t));return (x-np.roll(x,1))*np.exp(-t/d)
def grava(n,x,p):
    x=x/np.abs(x).max()*p;x[-400:]*=np.linspace(1,0,400);q=(x*32767).astype('<i2').tobytes();subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar',str(SR),'-ac','1','-i','-','-b:a','96k',O+n+'.mp3'],input=q,check=True)
grava('disco_ida',.5*ru(.09,.004)+res(.09,(1450,2900,620),(.012,.006,.02),(1,.5,.6)),.6)
x=np.zeros(int(.13*SR));t=np.arange(len(x))/SR;x+=.10*np.sin(2*np.pi*168*t+.8*np.sin(2*np.pi*41*t))*np.sin(np.pi*t/.13);a=.8*ru(.06,.0025)+res(.06,(2250,3900,980),(.008,.004,.014),(1,.6,.7));x[:len(a)]+=a*.5;b=int(.061*SR);x[b:b+len(a)]+=a[:len(x)-b]*.28;grava('disco_volta',x,.65)
grava('disco_bate',.7*ru(.2,.006)+res(.2,(410,1130,2380,205),(.05,.03,.015,.06),(1,.7,.4,.9)),.8)
